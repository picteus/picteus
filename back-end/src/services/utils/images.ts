import fs from "node:fs";

import sharp, { FitEnum, FormatEnum, Metadata, ResizeOptions, Sharp, SharpOptions } from "sharp";
import exif from "exif-reader";
import { parse as parseIcc } from "icc";
import heicDecode from "heic-decode";
import Exifr from "exifr";
import { XMLParser } from "fast-xml-parser";

import { logger } from "../../logger";
import { Json } from "../../bos";
import { ImageFormat, NumericRange } from "../../dtos/app.dtos";
import { parametersChecker } from "./parametersChecker";
import { ALL_METADATA_TYPES, ImageMetadataType, stripImageMetadata, StripTypeSet } from "./metadataStrippers";
import {
  extractIsoBmffExifPayload,
  extractWebpExifPayload,
  injectIsoBmffExifPayload,
  injectWebpExifPayload
} from "./imageContainers";
import {
  applicationMetadataGifIdentifier,
  applicationMetadataPropertyName,
  cleanExifProperties,
  extractApplicationMetadata,
  jpegUserCommentId,
  jpegUserCommentName,
  mergeExifIfdTags,
  normalizeTiffExifBuffer,
  readApplicationMetadata,
  removeApplicationMetadata,
  supportsApplicationMetadata,
  writeApplicationMetadata,
  writeMetadataJpeg,
  writeMetadataPng
} from "./applicationMetadata";


export {
  ImageMetadataType,
  StripTypeSet,
  applicationMetadataPropertyName,
  jpegUserCommentId,
  jpegUserCommentName,
  readApplicationMetadata,
  removeApplicationMetadata,
  supportsApplicationMetadata,
  writeApplicationMetadata
};


const { parse: parseExifr } = Exifr;


type DefinedBitmapFormat = keyof FormatEnum;
export type BitmapFormat = undefined | DefinedBitmapFormat;
type BasisBitmapMetadata = Pick<Metadata, "format" | "compression" | "exif" | "icc" | "iptc" | "xmp" | "width" | "height" | "tifftagPhotoshop">
export type BitmapMetadata = BasisBitmapMetadata & { format: BitmapFormat };

export enum ErrorCause {Internal, NotImplemented, InvalidImage}

export class ImageError extends Error
{

  public readonly cause: ErrorCause;

  constructor(message: string, code: ErrorCause)
  {
    super(message);
    this.cause = code;
  }

}

export type DefinedResizeFormat = "JPEG" | "PNG" | "WEBP" | "GIF" | "AVIF" | "HEIF";

export type ResizeFormat = DefinedResizeFormat | undefined;

export type ResizeRender = "inbox" | "outbox" | "crop" | "map" | undefined;

export type ImageMiscellaneousMetadata =
  {
    format: ImageFormat,
    all: Json | undefined,
    exif: Json | undefined,
    icc: Json | undefined,
    iptc: Json | undefined,
    xmp: Json | undefined,
    tiffTagPhotoshop: string | undefined,
    applicationMetadata: Json | undefined,
    width: number | undefined,
    height: number | undefined
  };

export enum ImageMetadataAlgorithm
{
  sharp = "sharp",
  internal = "internal"
}

function computeSharpOptions(): SharpOptions
{
  return { failOn: "none" };
}

export async function computeMetadataVisSharp(filePathOrBuffer: string | Buffer): Promise<BitmapMetadata>
{
  try
  {
    const {
      format,
      compression,
      exif,
      icc,
      iptc,
      xmp,
      width,
      height,
      tifftagPhotoshop
    } = await sharp(filePathOrBuffer, computeSharpOptions()).metadata();
    return { format: format, compression, exif, icc, iptc, xmp, width, height, tifftagPhotoshop };
  }
  catch (error)
  {
    throw new ImageError(`Unable to parse the image metadata. Reason: '${(error as Error).message}'`, ErrorCause.InvalidImage);
  }
}

function translateImageFormat(metadataFormat: DefinedBitmapFormat, metadataCompression: "av1" | "hevc" | undefined): ImageFormat
{
  if (metadataFormat === "heif" && metadataCompression === "av1")
  {
    // TODO: understand why the metadata of AVIF images produced by sharp generate an "heif" format and a "av1" compression
    return ImageFormat.AVIF;
  }
  const imageFormatUpperCase = metadataFormat.toUpperCase();
  return imageFormatUpperCase as ImageFormat;
}

function computeFormatViaSharp(metadata: BitmapMetadata, logChunk: string): ImageFormat
{
  const metadataFormat: BitmapFormat = metadata.format;
  const defaultFormat = ImageFormat.PNG;
  if (metadataFormat === undefined)
  {
    logger.warn(`Could not determine the format of the image${logChunk}: defaulting to '${defaultFormat}'`);
  }
  return metadataFormat === undefined ? defaultFormat : translateImageFormat(metadataFormat, metadata.compression);
}

export async function computeFormat(filePathOrBuffer: string | Buffer): Promise<ImageFormat>
{
  const metadata: BitmapMetadata = await computeMetadataVisSharp(filePathOrBuffer);
  return computeFormatViaSharp(metadata, Buffer.isBuffer(filePathOrBuffer) === true ? "" : ` '${filePathOrBuffer}'`);
}

function mergeExifrSegments(exifrSegments: Json | undefined): Json | undefined
{
  if (exifrSegments === undefined)
  {
    return undefined;
  }
  const merged: Json = {};
  for (const [ segmentKey, segmentValue ] of Object.entries(exifrSegments))
  {
    // We skip 'ifd1' to match exifr's mergeOutput behavior
    if (segmentKey === "ifd1" || segmentValue === undefined || segmentValue === null)
    {
      continue;
    }
    if (segmentKey === "makerNote" || segmentKey === "userComment" || segmentKey === "errors" || typeof segmentValue !== "object" || Array.isArray(segmentValue) === true || ArrayBuffer.isView(segmentValue) === true)
    {
      merged[segmentKey] = segmentValue;
    }
    else
    {
      Object.assign(merged, segmentValue);
    }
  }
  return Object.keys(merged).length === 0 ? undefined : merged;
}

export async function readExifMetadata(imageBuffer: Buffer, exifBuffer: Buffer | undefined, imageFormat: ImageFormat): Promise<{
  allJsonObject: Json | undefined,
  exifJsonObject: Json | undefined,
  exifrExifAndIptc: Json | undefined,
  applicationMetadata: Json | undefined
}>
{
  const unmergedExifrOptions =
    {
      tiff: true,
      xmp: true,
      icc: true,
      iptc: true,
      jfif: true,
      ihdr: true,
      ifd1: false,
      exif: true,
      gps: true,
      interop: true,
      makerNote: true,
      userComment: true,
      mergeOutput: false
    } as const;

  let exifrSegments: Json | undefined;
  let allJsonObject: Json | undefined;
  // For WebP, exifr does not understand the RIFF container directly, so we feed it the normalized raw TIFF EXIF bytes; GIF has no EXIF segment.
  const exifrInput: Buffer | undefined = imageFormat === ImageFormat.WEBP ? (exifBuffer === undefined ? undefined : normalizeTiffExifBuffer(exifBuffer)) : ((imageFormat === ImageFormat.GIF ? undefined : imageBuffer));

  if (exifrInput !== undefined)
  {
    try
    {
      // We parse all metadata segments once in unmerged form so 'all', 'exif', 'iptc', and application metadata share a single exifr pass
      exifrSegments = await parseExifr(exifrInput, unmergedExifrOptions);
      allJsonObject = mergeExifrSegments(exifrSegments);
      cleanExifProperties(allJsonObject);
      if (allJsonObject !== undefined && Object.keys(allJsonObject).length === 0)
      {
        allJsonObject = undefined;
      }
    }
    catch (error)
    {
      if (imageFormat !== ImageFormat.WEBP)
      {
        parametersChecker.throwInternalError(`Cannot read the image metadata${error === undefined ? "" : `. Reason: '${(error as Error).message}'`}`);
      }
    }
  }

  const exifrJsonObject = exifrSegments === undefined ? undefined : exifrSegments.exif;
  const exifReaderJsonObject = exifBuffer === undefined ? undefined : exif(exifBuffer);
  const exifJsonObject: Json | undefined = exifrJsonObject !== undefined ? exifrJsonObject : exifReaderJsonObject;
  if (exifJsonObject !== undefined)
  {
    cleanExifProperties(exifJsonObject);
  }
  const applicationMetadata = supportsApplicationMetadata(imageFormat) === false ? undefined : extractApplicationMetadata(exifrSegments, imageFormat, imageBuffer);
  return { allJsonObject, exifJsonObject, exifrExifAndIptc: exifrSegments, applicationMetadata };
}

// An interesting library for managing images metadata is "exiftool-vendored", see https://photostructure.github.io/exiftool-vendored.js/index.html
// The documentation about the IPTC metadata is available at https://iptc.org/standards/photo-metadata/iptc-standard/
// An interesting article describing the EXIF and IPTC metadata is https://fotoloco.fr/exif-et-iptc-les-metadonnees-integrees-a-vos-photos/
export async function readMetadata(filePathOrBuffer: string | Buffer): Promise<ImageMiscellaneousMetadata>
{
  // We read the file once into a Buffer so sharp and exifr operate on the same in-memory bytes without redundant disk I/O
  const buffer: Buffer = Buffer.isBuffer(filePathOrBuffer) === true ? filePathOrBuffer as Buffer : await fs.promises.readFile(filePathOrBuffer);
  const metadata: BitmapMetadata = await computeMetadataVisSharp(buffer);
  const imageFormat: ImageFormat = computeFormatViaSharp(metadata, Buffer.isBuffer(filePathOrBuffer) === true ? "" : ` '${filePathOrBuffer}'`);
  const {
    allJsonObject,
    exifJsonObject,
    exifrExifAndIptc,
    applicationMetadata
  } = await readExifMetadata(buffer, metadata.exif, imageFormat);
  return {
    format: imageFormat,
    all: allJsonObject,
    exif: exifJsonObject,
    icc: metadata.icc === undefined ? undefined : parseIcc(metadata.icc),
    iptc: exifrExifAndIptc === undefined ? undefined : exifrExifAndIptc.iptc,
    xmp: metadata.xmp === undefined ? undefined : new XMLParser().parse(metadata.xmp.toString()),
    tiffTagPhotoshop: metadata.tifftagPhotoshop?.toString(),
    applicationMetadata,
    width: metadata.width,
    height: metadata.height
  };
}

async function stripMetadataWithSharp(image: Buffer): Promise<Buffer>
{
  const theSharp: Sharp = sharp(image, computeSharpOptions());
  return await theSharp.toBuffer();
}

export async function stripMetadata(image: Buffer, imageFormat: ImageFormat, algorithm: ImageMetadataAlgorithm = ImageMetadataAlgorithm.internal, typeSet: StripTypeSet = ALL_METADATA_TYPES): Promise<Buffer>
{
  if (algorithm === ImageMetadataAlgorithm.internal)
  {
    return stripImageMetadata(image, imageFormat, typeSet, [ applicationMetadataGifIdentifier ]);
  }
  if (algorithm === ImageMetadataAlgorithm.sharp)
  {
    if (typeSet.size === 0 || typeSet.has(ImageMetadataType.ALL) === false)
    {
      throw new Error(`When resorting to the '${algorithm}' algorithm, only the stripping of all metadata is supported`);
    }
    if (imageFormat !== ImageFormat.JPEG)
    {
      throw new Error(`Unsupported algorithm '${algorithm}' for stripping metadata of a ${imageFormat} image`);
    }
    return await stripMetadataWithSharp(image);
  }
  throw new Error(`Unsupported algorithm '${algorithm}' for stripping metadata of a ${imageFormat} image`);
}

export async function writeMetadata(filePathOrBuffer: string | Buffer, imageFormat: ImageFormat, metadata: Record<string, string>): Promise<Buffer>
{
  const buffer: Buffer = Buffer.isBuffer(filePathOrBuffer) === true ? filePathOrBuffer as Buffer : await fs.promises.readFile(filePathOrBuffer);
  switch (imageFormat)
  {
    case ImageFormat.PNG:
      return writeMetadataPng(buffer, metadata);
    case ImageFormat.JPEG:
      return writeMetadataJpeg(buffer, metadata);
    case ImageFormat.WEBP:
      return injectWebpExifPayload(buffer, mergeExifIfdTags(extractWebpExifPayload(buffer), "Exif", metadata));
    case ImageFormat.AVIF:
    case ImageFormat.HEIF:
      return injectIsoBmffExifPayload(buffer, mergeExifIfdTags(extractIsoBmffExifPayload(buffer), "Exif", metadata));
    default:
      throw new Error(`Unsupported image format '${imageFormat}' for writing metadata`);
  }
}


async function extractBufferFromAvif(buffer: Buffer): Promise<Buffer>
{
  // TODO: implement this properly with a dedicated AVIF decodec library
  return buffer;
}

async function extractBufferFromHeif(buffer: Buffer): Promise<{ buffer: Buffer; width: number; height: number }>
{
  const images = await heicDecode.all({ buffer });
  if (images.length !== 1)
  {
    throw new ImageError(`The image contains several frames`, ErrorCause.NotImplemented);
  }
  const image = images[0];
  const { data, width, height } = await image.decode();
  const outputBuffer = Buffer.from(data);
  return { buffer: outputBuffer, width, height };
}

export type FormatAndBuffer =
  {
    format: DefinedResizeFormat,
    buffer: Buffer
  };

export async function guessFormat(entity: string, input: string | Buffer): Promise<DefinedResizeFormat>
{
  let metadata: Metadata;
  try
  {
    metadata = await sharp(input, computeSharpOptions()).metadata();
  }
  catch (error)
  {
    throw new ImageError(`Unable to parse the metadata for the ${entity}. Reason: '${(error as Error).message}'`, ErrorCause.InvalidImage);
  }
  if (metadata.format === undefined)
  {
    throw new ImageError(`Cannot determine the format of the ${entity}`, ErrorCause.Internal);
  }
  const format: ImageFormat = translateImageFormat(metadata.format, metadata.compression);
  logger.debug(`The ${entity} format is '${format}'`);
  return format;
}


export async function resize(entity: string, input: string | Buffer, format: ResizeFormat, width: number | undefined, height: number | undefined, render: ResizeRender, quality: NumericRange<1, 100> | undefined, effort: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | undefined, enlargeable: boolean | undefined, keepMetadata: boolean | undefined): Promise<FormatAndBuffer>
{
  // The documentation about "sharp" is available at https://sharp.pixelplumbing.com
  // It is important to set the "failOnError" flag to "false", otherwise a popup dialog box occurs when the image seems to be corrupted (discussion at https://github.com/lovell/sharp/issues/793, documentation at http://sharp.pixelplumbing.com/en/stable/api-constructor/)
  const sharpOptions: SharpOptions = computeSharpOptions();
  const options: ResizeOptions =
    {
      withoutEnlargement: enlargeable === false
    };
  if (render !== undefined)
  {
    let fit: keyof FitEnum;
    switch (render)
    {
      case "inbox":
      default:
        fit = "inside";
        break;
      case "outbox":
        fit = "outside";
        break;
      case "crop":
        fit = "cover";
        break;
      case "map":
        fit = "fill";
        break;
    }
    options.fit = fit;
  }
  const inputBuffer: Buffer = Buffer.isBuffer(input) === true ? input as Buffer : await fs.promises.readFile(input as string);
  const originalFormat = await guessFormat(entity, inputBuffer);
  let currentBuffer: Buffer = inputBuffer;
  if (originalFormat === "AVIF" || originalFormat === "HEIF")
  {
    logger.debug(`Converting the ${entity} in PNG format`);
    if (originalFormat === "AVIF")
    {
      currentBuffer = await extractBufferFromAvif(currentBuffer);
    }
    else if (originalFormat === "HEIF")
    {
      // Because we know that the conversion of an image from the HEIF to the PNG format does not work, we introduce this work-around, see https://github.com/lovell/sharp/issues/4050
      const { buffer, width, height } = await extractBufferFromHeif(currentBuffer);
      currentBuffer = buffer;
      sharpOptions.raw =
        {
          width: width,
          height: height,
          channels: 4
        };
    }
  }
  if (format === undefined)
  {
    format = originalFormat;
  }

  const theSharp: Sharp = sharp(currentBuffer, sharpOptions);
  const resized: Sharp = theSharp.resize(width, height, options);

  let formatted: Sharp;
  switch (format)
  {
    default:
      throw new ImageError(`The image format '${format}' is not supported`, ErrorCause.NotImplemented);
    case "JPEG":
      formatted = resized.jpeg({ quality });
      break;
    case "PNG":
      formatted = resized.png({ effort: effort ?? 6 });
      break;
    case "WEBP":
      formatted = resized.webp({ quality, lossless: false, effort: effort ?? 3 });
      break;
    case "GIF":
      formatted = resized.gif({ effort: effort ?? 6 });
      break;
    case "AVIF":
      formatted = resized.avif({ quality, lossless: false, effort: effort ?? 3 });
      break;
    case "HEIF":
      // We force the compression to "av1", because it seems that the "libvips" library is not installed, as described on https://github.com/lovell/sharp/issues/3346
      formatted = resized.heif({ quality, lossless: false, effort: effort ?? 3, compression: "av1" });
      break;
  }
  try
  {
    const sharpMetadata: Sharp = keepMetadata !== true ? formatted : formatted.keepMetadata();
    const buffer: Buffer = await sharpMetadata.toBuffer();
    return { format: format as DefinedResizeFormat, buffer };
  }
  catch (error)
  {
    // It is very likely that the input image is not an image or its format is not supported
    throw new ImageError(`An unexpected error occurred while attempting to resize with the format '${format}' the ${entity}. Reason: '${(error as Error).message}'`, ErrorCause.Internal);
  }
}

// We do not want any caching, see the documentation at https://sharp.pixelplumbing.com/en/stable/api-utility/
sharp.cache(false);
