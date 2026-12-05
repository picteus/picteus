import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { unzip } from "node:zlib";
import { Readable } from "node:stream";

import { fdir } from "fdir";
import tar from "tar-fs";
import AdmZip from "adm-zip";
import { Injectable } from "@nestjs/common";

import { logger } from "../logger";
import { paths } from "../paths";
import { plainToInstanceViaJSON } from "../utils";
import {
  Extension,
  ExtensionManual,
  ExtensionState,
  Manifest,
  ManifestCapability,
  ManifestEvent,
  ManifestExtensionCommand,
  ManifestRuntimeEnvironment
} from "../dtos/app.dtos";
import {
  CompressedType,
  computeCompressedType,
  getTemporaryDirectoryPath,
  inflateGzippedTarball,
  inflateZip
} from "./utils/downloader";
import { parametersChecker } from "./utils/parametersChecker";
import { ImageEventAction } from "./notifierService";


export type ExtendedManifest = Manifest & { readonly directoryPath: string };

export type ManifestPathArchive = { readonly manifest: Manifest, readonly filePath: string, readonly archive: Buffer };

export type SdkInfo = { readonly filePath: string, readonly version: string };

export type ImageEvent = { readonly imageId: string, readonly action: ImageEventAction };

export type ExtensionMessage =
  {
    readonly extensionId: string,
    readonly eventKind: ManifestEvent,
    readonly type: "started" | "stopped" | "error" | "fatal",
    readonly value: string
  };

@Injectable()
export class ExtensionRegistry
{

  static readonly manifestFileName = "manifest.json";

  static readonly manualFileName = "MANUAL.md";

  static shellVariableName = "shell";

  static nodeVariableName = "node";

  static venvPythonVariableName = "venvPython";

  private static readonly pausedFileName = ".paused";

  private static readonly preInstalledExtensionIds = new Set<string>([ "image-commons", "color-embeddings", "embeddings" ]);

  static async getSdkInfo(environment: ManifestRuntimeEnvironment): Promise<SdkInfo>
  {
    let directoryName: string;
    let fileExtension: string;
    let language: string;
    switch (environment)
    {
      default:
        throw new Error(`Unsupported runtime environment '${environment}' for computing the SDK file path`);
      case ManifestRuntimeEnvironment.Node:
        directoryName = "typescript";
        fileExtension = "tgz";
        language = "TypeScript";
        break;
      case ManifestRuntimeEnvironment.Python:
        directoryName = "python";
        fileExtension = "tar.gz";
        language = "Python";
        break;
    }
    const sdkDirectoryPath = path.join(paths.sdkDirectoryPath, directoryName);
    logger.debug(`Searching for the internal '${environment}' extension SDK in directory '${sdkDirectoryPath}'`);
    const filePaths = await new fdir().withFullPaths().glob(`**/*.${fileExtension}`).crawl(sdkDirectoryPath).withPromise();
    if (filePaths.length === 0)
    {
      throw new Error(`Missing internal '${environment}' ${language} extension SDK`);
    }
    else if (filePaths.length !== 1)
    {
      throw new Error(`Multiple internal '${environment}' ${language} extension SDKs`);
    }
    const filePath = filePaths[0];
    const fileName = path.basename(filePath);
    const match = fileName.match(`.*-(.*)\.${fileExtension}`);
    if (match === null)
    {
      throw new Error(`Cannot extract the SDK version from the '${environment}' ${language} extension internal SDK file '${filePath}'`);
    }
    const version = match[1];
    logger.debug(`Found the '${environment}' ${language} extension SDK with version '${version}' through the file '${filePath}'`);
    return { filePath, version: version };
  }

  static computeVariablePlaceholder(key: string): string
  {
    return `$\{${key}}`;
  }

  static from(manifest: Manifest, directoryPath: string): ExtendedManifest
  {
    return { ...manifest, directoryPath };
  }

  static async inflateExtensionArchive(isGzippedTarball: boolean, archiveFilePath: string, targetDirectoryPath: string, directoryName: string): Promise<string>
  {
    let newDirectoryPath: string;
    let toRenameDirectoryPath: string;
    const logFragment = "extension archive";
    if (isGzippedTarball === true)
    {
      await inflateGzippedTarball(archiveFilePath, targetDirectoryPath, logFragment);
      newDirectoryPath = path.join(targetDirectoryPath, directoryName);
      toRenameDirectoryPath = path.join(targetDirectoryPath, "package");
    }
    else
    {
      await inflateZip(archiveFilePath, targetDirectoryPath, logFragment);
      newDirectoryPath = path.join(path.join(targetDirectoryPath, ".."), directoryName);
      toRenameDirectoryPath = targetDirectoryPath;
    }
    fs.renameSync(toRenameDirectoryPath, newDirectoryPath);
    return newDirectoryPath;
  }

  constructor()
  {
    logger.debug("Instantiating an ExtensionsRegistry");
  }

  async parseManifest(filePath: string): Promise<ExtendedManifest>
  {
    const content = await fs.promises.readFile(filePath, { encoding: "utf8" });
    const manifestJson: Manifest = JSON.parse(content);
    const manifest: Manifest = plainToInstanceViaJSON(Manifest, manifestJson);
    const directoryPath = path.resolve(filePath, "..");
    return ExtensionRegistry.from(manifest, directoryPath);
  }

  async listPrebuiltExtensionArchivePaths(withPreinstalled: boolean): Promise<ManifestPathArchive[]>
  {
    if (fs.existsSync(paths.builtInExtensionsDirectoryPath) === false)
    {
      return [];
    }
    const archiveFilePaths = new fdir().withFullPaths().withMaxDepth(0).glob("**/*.zip", "**/*.tgz", "**/*.tar.gz").crawl(paths.builtInExtensionsDirectoryPath).sync().sort();
    const manifestArchives: ManifestPathArchive[] = [];
    for (const archiveFilePath of archiveFilePaths)
    {
      const archive = await fs.promises.readFile(archiveFilePath);
      const manifest = await new ExtensionArchiveReader(archive).extractManifest();
      const shouldBePreinstalled = ExtensionRegistry.preInstalledExtensionIds.has(manifest.id);
      if (withPreinstalled !== shouldBePreinstalled)
      {
        continue;
      }
      manifestArchives.push({ manifest, filePath: archiveFilePath, archive });
    }
    return manifestArchives;
  }

  async list(includePaused: boolean, sortResult: boolean = false): Promise<ExtendedManifest[]>
  {
    logger.debug(`Listing the ${includePaused === true ? "" : "active "}extensions in directory '${paths.installedExtensionsDirectoryPath}'${includePaused === true ? " including the paused ones" : ""}`);
    // We also take into considerations the symbolic links
    const filePaths = new fdir().withFullPaths().withSymlinks().withMaxDepth(1).glob(`./**/${ExtensionRegistry.manifestFileName}`).crawl(paths.installedExtensionsDirectoryPath).sync();
    logger.info(`Found ${filePaths.length} extension(s)`);
    const manifests: ExtendedManifest[] = [];
    for (const filePath of filePaths)
    {
      let extendedManifest: ExtendedManifest;
      try
      {
        extendedManifest = await this.parseManifest(filePath);
      }
      catch (error)
      {
        // This is a corrupted manifest file, hence we skip it
        logger.warn(`The extension manifest '${filePath}' is JSON-malformed`, error);
        continue;
      }
      const directoryName = path.basename(extendedManifest.directoryPath);
      if (extendedManifest.id !== directoryName)
      {
        logger.warn(`The manifest with id '${extendedManifest.id}' is located in a folder with a different name '${directoryName}'`);
        continue;
      }
      if (includePaused === true || this.isPaused(extendedManifest.id) === false)
      {
        manifests.push(extendedManifest);
      }
    }
    if (sortResult === true)
    {
      return manifests.sort((manifest1: ExtendedManifest, manifest2: ExtendedManifest) =>
      {
        return manifest1.id.localeCompare(manifest2.id);
      });
    }
    else
    {
      return manifests;
    }
  }

  exists(id: string): boolean
  {
    if (id.length === 0)
    {
      return false;
    }
    return fs.existsSync(this.computeManifestFilePath(id));
  }

  checkExists(id: string, parameterName: string = "id"): void
  {
    if (this.exists(id) === false)
    {
      parametersChecker.throwBadParameter(parameterName, id, "there is no extension with that identifier");
    }
  }

  async get(id: string): Promise<ExtendedManifest | undefined>
  {
    if (this.exists(id) === false)
    {
      return undefined;
    }
    return await this.parseManifest(this.computeManifestFilePath(id));
  }

  async getOrThrow(id: string, parameterName: string = "id"): Promise<ExtendedManifest>
  {
    const manifest = await this.get(id);
    if (manifest === undefined)
    {
      parametersChecker.throwBadParameter(parameterName, id, "there is no extension with that identifier");
    }
    return manifest;
  }

  async getExtensionsWithCapability(capability: ManifestCapability, includePaused: boolean): Promise<ExtendedManifest[]>
  {
    return (await this.list(includePaused)).filter((manifest) =>
    {
      return manifest.instructions.filter((instructions) => instructions.events.indexOf(ManifestEvent.ProcessStarted) !== -1).find((instruction) =>
        instruction.capabilities !== undefined && instruction.capabilities.map((capability) =>
          capability.id).indexOf(capability.id) !== -1) !== undefined;
    });
  }

  async getManual(manifest: Manifest): Promise<ExtensionManual | undefined>
  {
    const readmeFilePath = path.join(this.computeExtensionDirectoryPath(manifest.id), ExtensionRegistry.manualFileName);
    if (fs.existsSync(readmeFilePath) === false)
    {
      return undefined;
    }
    const instructions = await fs.promises.readFile(readmeFilePath, { encoding: "utf8" });
    return new ExtensionManual(instructions);
  }

  getState(id: string): ExtensionState
  {
    return this.isPaused(id) === true ? ExtensionState.Paused : ExtensionState.Enabled;
  }

  getExtensionWriteState(directoryPath: string): ExtensionState
  {
    return fs.existsSync(path.join(directoryPath, ExtensionRegistry.pausedFileName)) ? ExtensionState.Paused : ExtensionState.Enabled;
  }

  isPaused(id: string): boolean
  {
    return fs.existsSync(this.computePausedFilePath(id));
  }

  checkNotPaused(id: string, parameterName: string = "id"): void
  {
    if (this.isPaused(id) === true)
    {
      parametersChecker.throwBadParameter(parameterName, id, "the extension is paused");
    }
  }

  getCommand(manifest: Manifest, commandId: string): ManifestExtensionCommand | undefined
  {
    for (const instructions of manifest.instructions)
    {
      const command = instructions.commands?.find((command) =>
      {
        return command.id == commandId;
      });
      if (command !== undefined)
      {
        return command;
      }
    }
    return undefined;
  }

  writeExtensionState(directoryPath: string, state: ExtensionState): void
  {
    const filePath = path.join(directoryPath, ExtensionRegistry.pausedFileName);
    if (state === ExtensionState.Paused)
    {
      fs.writeFileSync(filePath, "");
    }
    else if (fs.existsSync(filePath) === true)
    {
      fs.rmSync(filePath);
    }
  }

  changeState(id: string, state: ExtensionState): void
  {
    return this.writeExtensionState(this.computeExtensionDirectoryPath(id), state);
  }

  computeExtensionDirectoryPath(id: string): string
  {
    return path.join(paths.installedExtensionsDirectoryPath, id);
  }

  private computePausedFilePath(id: string): string
  {
    return path.join(this.computeExtensionDirectoryPath(id), ExtensionRegistry.pausedFileName);
  }

  private computeManifestFilePath(id: string): string
  {
    return path.join(this.computeExtensionDirectoryPath(id), ExtensionRegistry.manifestFileName);
  }

}

export class ExtensionArchiveReader
{

  readonly archive: Buffer;

  readonly type: CompressedType;

  directoryPrefix?: string;

  extractFunction?: (directoryPath: string) => Promise<void>;

  constructor(archive: Buffer, doCheckBinaryWeight: boolean = false)
  {
    this.archive = archive;
    if (doCheckBinaryWeight)
    {
      if (archive.length > Extension.ARCHIVE_MAXIMUM_BINARY_WEIGHT_IN_BYTES)
      {
        throw new Error(`The provided extension archive exceeds the maximum allowed binary weight of ${Extension.ARCHIVE_MAXIMUM_BINARY_WEIGHT_IN_BYTES} bytes`);
      }
    }
    const type = computeCompressedType(this.archive);
    if (type === null)
    {
      parametersChecker.throwBadParameterError("The body MIME type cannot be determined");
    }
    this.type = type;
    logger.debug(`The archive compressed type is '${type}'`);
  }

  async extractFile(fileName: string): Promise<string | undefined>
  {
    const buffer = await this.extractFileBuffer(fileName);
    return buffer === undefined ? undefined : buffer.toString("utf8");
  }

  async extractFileBuffer(fileName: string): Promise<Buffer | undefined>
  {
    const isExpectedEntry = (file: string) =>
    {
      if (file === fileName)
      {
        return "";
      }
      else if (file.endsWith("/" + fileName) === true)
      {
        return file.substring(0, file.length - ("/" + fileName).length);
      }
      else
      {
        return undefined;
      }
    };
    let fileBuffer: Buffer | undefined;
    if (this.type === "tar.gz")
    {
      // This is not a zip content but might be a compressed tarball
      const do_unzip = promisify(unzip);
      const buffer: Buffer = await do_unzip(new Uint8Array(this.archive));
      const stream = Readable.from(buffer);
      const extract = tar.extract(getTemporaryDirectoryPath());
      stream.pipe(extract);
      for await (const entry of extract)
      {
        const header = entry.header;
        if (header.type === "file")
        {
          const possibleDirectoryPrefix = isExpectedEntry(header.name);
          if (possibleDirectoryPrefix !== undefined)
          {
            this.directoryPrefix = possibleDirectoryPrefix;
            const chunks: Buffer[] = [];
            for await (const chunk of entry)
            {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            fileBuffer = Buffer.concat(chunks);
            this.extractFunction = async (directoryPath: string) =>
            {
              return new Promise<void>((resolve, reject) =>
              {
                Readable.from(buffer).pipe(tar.extract(directoryPath)).on("finish", resolve).on("error", reject);
              });
            };
            break;
          }
        }
        entry.resume();
      }
    }
    else if (this.type === "zip")
    {
      let zip: AdmZip;
      try
      {
        zip = new AdmZip(this.archive);
      }
      catch (error)
      {
        parametersChecker.throwBadParameterError("The body is not a zip content");
      }
      const zipEntries: AdmZip.IZipEntry[] = zip.getEntries();
      for (const zipEntry of zipEntries)
      {
        if (zipEntry.isDirectory === false)
        {
          const possibleDirectoryPrefix = isExpectedEntry(zipEntry.entryName);
          if (possibleDirectoryPrefix !== undefined)
          {
            this.directoryPrefix = possibleDirectoryPrefix;
            fileBuffer = zipEntry.getData();
            this.extractFunction = async (directoryPath: string) =>
            {
              zip.extractAllTo(directoryPath, true);
            };
            break;
          }
        }
      }
    }
    return fileBuffer;
  }

  async extractManifest(): Promise<Manifest>
  {
    const manifestRawString: string | undefined = await this.extractFile(ExtensionRegistry.manifestFileName);
    if (manifestRawString === undefined)
    {
      parametersChecker.throwBadParameterError(`The body zip content does not contain the manifest '${ExtensionRegistry.manifestFileName}' file`);
    }

    let manifestObject;
    try
    {
      manifestObject = JSON.parse(manifestRawString);
    }
    catch (error)
    {
      parametersChecker.throwBadParameterError(`The archive contains a manifest '${ExtensionRegistry.manifestFileName}' file which is not a valid JSON content`);
    }
    return manifestObject;
  }

}
