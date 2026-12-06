import { promisify } from "node:util";
import { unzip } from "node:zlib";
import { Readable } from "node:stream";

import tar from "tar-fs";
import AdmZip from "adm-zip";

import { CompressedType, computeCompressedType, getTemporaryDirectoryPath } from "./downloader";
import { Extension, Manifest } from "../../dtos/extension.dtos";
import { parametersChecker } from "./parametersChecker";
import { logger } from "../../logger";
import { ExtensionRegistry } from "../extensionRegistry";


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
