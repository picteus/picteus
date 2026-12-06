import fs from "node:fs";
import path from "node:path";

import { fdir } from "fdir";
import { Injectable } from "@nestjs/common";

import { logger } from "../logger";
import { paths } from "../paths";
import { plainToInstanceViaJSON } from "../utils";
import {
  ExtensionManual,
  ExtensionState,
  Manifest,
  ManifestCapability,
  ManifestEvent,
  ManifestExtensionCommand,
  ManifestRuntimeEnvironment
} from "../dtos/app.dtos";
import { inflateGzippedTarball, inflateZip } from "./utils/downloader";
import { parametersChecker } from "./utils/parametersChecker";
import { ExtensionArchiveReader } from "./utils/extensionArchiveReader";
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

type CachedManifestEntry =
  {
    readonly modificationTimeNs: bigint,
    readonly sizeInBytes: bigint,
    readonly inodeNumber: bigint,
    readonly manifest: ExtendedManifest
  };

class ManifestCache
{

  private readonly perFilePathEntriesMap = new Map<string, CachedManifestEntry>();

  async read(filePath: string): Promise<ExtendedManifest>
  {
    const resolvedFilePath = path.resolve(filePath);
    const stats = await fs.promises.stat(resolvedFilePath, { bigint: true });
    return await this.readWithStats(resolvedFilePath, stats);
  }

  async readIfFile(filePath: string): Promise<ExtendedManifest | undefined>
  {
    const resolvedFilePath = path.resolve(filePath);
    let stats: fs.BigIntStats;
    try
    {
      stats = await fs.promises.stat(resolvedFilePath, { bigint: true });
    }
    catch (error)
    {
      const errorCode = (error as NodeJS.ErrnoException).code;
      if (errorCode === "ENOENT" || errorCode === "ENOTDIR")
      {
        this.perFilePathEntriesMap.delete(resolvedFilePath);
        return undefined;
      }
      throw error;
    }
    if (stats.isFile() === false)
    {
      this.perFilePathEntriesMap.delete(resolvedFilePath);
      return undefined;
    }
    return await this.readWithStats(resolvedFilePath, stats);
  }

  pruneDirectory(rootDirectoryPath: string, retainedFilePaths: ReadonlySet<string>): void
  {
    const resolvedRootDirectoryPath = path.resolve(rootDirectoryPath);
    const resolvedRootPrefix = resolvedRootDirectoryPath.endsWith(path.sep) === true ? resolvedRootDirectoryPath : resolvedRootDirectoryPath + path.sep;
    for (const cachedFilePath of this.perFilePathEntriesMap.keys())
    {
      if (cachedFilePath.startsWith(resolvedRootPrefix) === true && retainedFilePaths.has(cachedFilePath) === false)
      {
        this.perFilePathEntriesMap.delete(cachedFilePath);
      }
    }
  }

  private async readWithStats(resolvedFilePath: string, stats: fs.BigIntStats): Promise<ExtendedManifest>
  {
    const cachedEntry = this.perFilePathEntriesMap.get(resolvedFilePath);
    if (
      cachedEntry !== undefined &&
      cachedEntry.modificationTimeNs === stats.mtimeNs &&
      cachedEntry.sizeInBytes === stats.size &&
      cachedEntry.inodeNumber === stats.ino
    )
    {
      return cachedEntry.manifest;
    }

    try
    {
      const content = await fs.promises.readFile(resolvedFilePath, { encoding: "utf8" });
      const manifestJson: Manifest = JSON.parse(content);
      const manifest: Manifest = plainToInstanceViaJSON(Manifest, manifestJson);
      const directoryPath = path.resolve(resolvedFilePath, "..");
      const extendedManifest = ExtensionRegistry.from(manifest, directoryPath);
      this.perFilePathEntriesMap.set(resolvedFilePath, {
        modificationTimeNs: stats.mtimeNs,
        sizeInBytes: stats.size,
        inodeNumber: stats.ino,
        manifest: extendedManifest
      });
      return extendedManifest;
    }
    catch (error)
    {
      this.perFilePathEntriesMap.delete(resolvedFilePath);
      throw error;
    }
  }

}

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

  private readonly manifestCache = new ManifestCache();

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
    return await this.manifestCache.read(filePath);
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
    const rootDirectoryPath = paths.installedExtensionsDirectoryPath;
    logger.debug(`Listing the ${includePaused === true ? "" : "active "}extensions in directory '${rootDirectoryPath}'${includePaused === true ? " including the paused ones" : ""}`);
    let directoryEntries: fs.Dirent[];
    try
    {
      directoryEntries = await fs.promises.readdir(rootDirectoryPath, { withFileTypes: true });
    }
    catch (error)
    {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
      {
        this.manifestCache.pruneDirectory(rootDirectoryPath, new Set<string>());
        logger.info("Found 0 extension(s)");
        return [];
      }
      throw error;
    }

    // We consider both regular subdirectories and symbolic links pointing to unpacked extension folders
    const candidateEntries = directoryEntries.filter(directoryEntry => directoryEntry.isDirectory() === true || directoryEntry.isSymbolicLink() === true);
    const retainedFilePaths = new Set<string>(candidateEntries.map(directoryEntry => path.resolve(rootDirectoryPath, directoryEntry.name, ExtensionRegistry.manifestFileName)));
    this.manifestCache.pruneDirectory(rootDirectoryPath, retainedFilePaths);

    let directoryNames = candidateEntries.map(directoryEntry => directoryEntry.name);
    if (includePaused === false)
    {
      const isPausedFlags = await Promise.all(directoryNames.map(directoryName => this.isDirectoryPaused(path.resolve(rootDirectoryPath, directoryName))));
      directoryNames = directoryNames.filter((_directoryName, index) => isPausedFlags[index] === false);
    }

    const loadedManifests = await Promise.all(directoryNames.map(directoryName => this.loadExtensionManifest(rootDirectoryPath, directoryName)));
    const manifests = loadedManifests.filter((manifest): manifest is ExtendedManifest => manifest !== undefined);
    logger.debug(`Found ${manifests.length} extension(s)`);

    if (sortResult === true)
    {
      return manifests.sort((manifest1: ExtendedManifest, manifest2: ExtendedManifest) => manifest1.id.localeCompare(manifest2.id));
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
    return await this.manifestCache.readIfFile(this.computeManifestFilePath(id));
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

  private async loadExtensionManifest(rootDirectoryPath: string, directoryName: string): Promise<ExtendedManifest | undefined>
  {
    const manifestFilePath = path.resolve(rootDirectoryPath, directoryName, ExtensionRegistry.manifestFileName);
    let extendedManifest: ExtendedManifest | undefined;
    try
    {
      extendedManifest = await this.manifestCache.readIfFile(manifestFilePath);
    }
    catch (error)
    {
      // We skip corrupted manifest files rather than failing the entire listing
      logger.warn(`The extension manifest '${manifestFilePath}' is JSON-malformed`, error);
      return undefined;
    }
    if (extendedManifest === undefined)
    {
      return undefined;
    }
    if (extendedManifest.id !== directoryName)
    {
      logger.warn(`The manifest with id '${extendedManifest.id}' is located in a folder with a different name '${directoryName}'`);
      return undefined;
    }
    return extendedManifest;
  }

  private async isDirectoryPaused(directoryPath: string): Promise<boolean>
  {
    try
    {
      await fs.promises.access(path.join(directoryPath, ExtensionRegistry.pausedFileName));
      return true;
    }
    catch
    {
      return false;
    }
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

