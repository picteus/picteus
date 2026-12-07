import fs from "node:fs";

import piexif from "piexifjs";
import Exifr from "exifr";

import { logger } from "../../logger";
import { Json } from "../../bos";
import { ImageFormat } from "../../dtos/app.dtos";
import {
  buildAsciiBuffer,
  extractGifApplicationExtensionPayload,
  extractIsoBmffExifPayload,
  extractWebpExifPayload,
  injectGifApplicationExtensionBlock,
  injectIsoBmffExifPayload,
  injectPngTextChunks,
  injectWebpExifPayload,
  removeGifApplicationExtensionBlock,
  removePngTextChunks
} from "./imageContainers";
import { ImageMetadataType, stripImageMetadata } from "./metadataStrippers";


const { parse: parseExifr } = Exifr;

// We monkey-patch missing Exif/Interop properties (values taken from https://exiftool.org/TagNames/EXIF.html)
piexif.ExifIFD.OffsetTimeOriginal = 0x9011;
piexif.TAGS.Exif[0x9011] = { name: "OffsetTimeOriginal", type: "Ascii" };
piexif.InteropIFD.InteropVersion = 0x0002;
piexif.TAGS.Interop[0x0002] = { name: "InteropVersion", type: "Undefined" };

// noinspection JSUnresolvedReference
export const jpegUserCommentId: number = piexif.ExifIFD.UserComment;

// noinspection JSUnresolvedReference
const piexifUserComment: string = piexif.TAGS.Exif[jpegUserCommentId].name;
export const jpegUserCommentName: string = piexifUserComment.charAt(0).toLowerCase() + piexifUserComment.substring(1);

const targetPrinterId: number = piexif.ImageIFD.TargetPrinter;
const piexifTargetPrinter: string = piexif.TAGS.Image[targetPrinterId].name;

export const applicationMetadataPropertyName = "picteus";

// GIF89a §26 fixes the Application Extension header to 11 bytes (8-byte identifier + 3-byte authentication code).
export const applicationMetadataGifIdentifier = buildAsciiBuffer(applicationMetadataPropertyName.padEnd(11, " "));

const EXIF_HEADER_PREFIX = buildAsciiBuffer("Exif\0\0");
const APPLICATION_METADATA_READ_OPTIONS =
  {
    mergeOutput: false,
    jfif: false,
    exif: false
  } as const;


async function resolveBuffer(filePathOrBuffer: string | Buffer): Promise<Buffer>
{
  return Buffer.isBuffer(filePathOrBuffer) === true ? filePathOrBuffer : await fs.promises.readFile(filePathOrBuffer);
}

function encodeInBase64IfNecessary(text: string): string
{
  return /^[\x00-\xFF]+$/.test(text) === false ? Buffer.from(text).toString("base64") : text;
}

function stripNullCharacters(characters: readonly number[]): string
{
  return characters
    .filter(code => code !== 0)
    .map(character => String.fromCharCode(character))
    .join("");
}

function cleanExifProperty(property: unknown): string | null | undefined
{
  if (property === undefined || property === null)
  {
    return undefined;
  }
  if (Array.isArray(property) === true && property.every(item => item instanceof Error) === true)
  {
    return null;
  }

  const asciiPrefix = "ASCII";
  const unicodePrefix = "UNICODE";

  if (Array.isArray(property) === true || Buffer.isBuffer(property) === true || ArrayBuffer.isView(property) === true)
  {
    const arrayObject: unknown[] = Buffer.isBuffer(property) === true
      ? [ ...property ]
      : (ArrayBuffer.isView(property) === true ? Array.from(property as Uint8Array | Uint16Array | Uint32Array) : property as unknown[]);
    const hasNonNumber = arrayObject.some(item => typeof item !== "number");
    if (hasNonNumber === true)
    {
      for (const item of arrayObject)
      {
        if (typeof item === "object" && item !== null)
        {
          cleanExifProperties(item as Record<string, unknown>);
        }
      }
      return undefined;
    }

    const numericValues = arrayObject as number[];
    const decodedValue = String.fromCharCode(...numericValues);
    if (decodedValue.startsWith(asciiPrefix) === true || decodedValue.startsWith(unicodePrefix) === true)
    {
      const cleaned = stripNullCharacters(numericValues);
      return cleaned.substring((decodedValue.startsWith(asciiPrefix) === true ? asciiPrefix : unicodePrefix).length);
    }
    return undefined;
  }

  if (typeof property === "string" && property.startsWith(unicodePrefix) === true)
  {
    const cleaned = stripNullCharacters(Array.from(property).map(character => character.charCodeAt(0)));
    return cleaned.substring(unicodePrefix.length);
  }
  if (typeof property === "object")
  {
    cleanExifProperties(property as Record<string, unknown>);
  }
  return undefined;
}

export function cleanExifProperties(properties: Record<string, unknown> | undefined | null): void
{
  if (properties === undefined || properties === null)
  {
    return;
  }

  const keys = Object.keys(properties);
  for (const key of keys)
  {
    const result = cleanExifProperty(properties[key]);
    if (result === null)
    {
      delete properties[key];
    }
    else if (result !== undefined)
    {
      properties[key] = result;
    }
  }
}

export function normalizeTiffExifBuffer(exifBuffer: Buffer): Buffer
{
  if (exifBuffer.length >= EXIF_HEADER_PREFIX.length && exifBuffer.subarray(0, EXIF_HEADER_PREFIX.length).equals(EXIF_HEADER_PREFIX) === true)
  {
    return exifBuffer.subarray(EXIF_HEADER_PREFIX.length);
  }
  return exifBuffer;
}

export function mergeExifIfdTags(existingExifPayload: Buffer | undefined, ifdProfile: "0th" | "Exif", tags: Record<string | number, string>): Buffer
{
  let previousExif: Record<string, unknown> = {};
  if (existingExifPayload !== undefined && existingExifPayload.length > 0)
  {
    const tiffBytes = normalizeTiffExifBuffer(existingExifPayload);
    const exifBinary = Buffer.concat([ EXIF_HEADER_PREFIX, tiffBytes ]).toString("binary");
    try
    {
      previousExif = piexif.load(exifBinary) as Record<string, unknown>;
      cleanExifProperties(previousExif);
    }
    catch (error)
    {
      logger.warn(`Could not parse existing EXIF payload before merging tags. Reason: '${(error as Error).message}'`);
      previousExif = {};
    }
  }

  const existingProfile = (previousExif[ifdProfile] as Record<string | number, unknown> | undefined) ?? {};
  const mergedExif = { ...previousExif, [ifdProfile]: { ...existingProfile, ...tags } };
  // noinspection JSUnresolvedReference
  const dumpedExifBinary: string = piexif.dump(mergedExif);
  return normalizeTiffExifBuffer(Buffer.from(dumpedExifBinary, "binary"));
}

export function writeMetadataPng(buffer: Buffer, metadata: Record<string, string>): Buffer
{
  return injectPngTextChunks(buffer, metadata);
}

// A library for writing JPEG XMP metadata is "jpeg-xmp-writer", see https://github.com/Mtillmann/jpeg-xmp-writer
export function writeMetadataJpeg(buffer: Buffer, metadata: Record<string, string>): Buffer
{
  const encoding = "binary";
  const binaryImage = buffer.toString(encoding);
  const newExif = { Exif: metadata };
  // noinspection JSUnresolvedReference,JSVoidFunctionReturnValueUsed
  const updatedBinaryImage = piexif.insert(piexif.dump(newExif), binaryImage);
  return Buffer.from(updatedBinaryImage, encoding);
}

export function isExifApplicationMetadataFormat(imageFormat: ImageFormat): boolean
{
  return imageFormat === ImageFormat.JPEG || imageFormat === ImageFormat.WEBP || imageFormat === ImageFormat.AVIF || imageFormat === ImageFormat.HEIF;
}

export function supportsApplicationMetadata(imageFormat: ImageFormat): boolean
{
  return imageFormat === ImageFormat.PNG || imageFormat === ImageFormat.GIF || isExifApplicationMetadataFormat(imageFormat) === true;
}

function decodeEncodedJsonString(encodedValue: unknown): Json | undefined
{
  const holder: Record<string, unknown> = { value: encodedValue };
  cleanExifProperties(holder);
  if (typeof holder.value !== "string")
  {
    return undefined;
  }

  let value: string = holder.value;
  // We handle the case when the string was encoded in base64
  const base64Buffer = Buffer.from(value, "base64");
  if (base64Buffer.toString("base64") === value)
  {
    // We decode the base64-encoded payload
    value = base64Buffer.toString();
  }

  try
  {
    return JSON.parse(value) as Json;
  }
  catch (error)
  {
    logger.warn("Could not parse the application metadata in JSON");
    return undefined;
  }
}

export function extractApplicationMetadata(exifrSegments: Json | undefined, imageFormat: ImageFormat, imageBuffer: Buffer | undefined): Json | undefined
{
  if (imageFormat === ImageFormat.GIF)
  {
    if (imageBuffer === undefined)
    {
      return undefined;
    }
    const payload = extractGifApplicationExtensionPayload(imageBuffer, applicationMetadataGifIdentifier);
    if (payload === undefined)
    {
      return undefined;
    }
    try
    {
      return JSON.parse(payload.toString("utf8")) as Json;
    }
    catch (error)
    {
      logger.warn("Could not parse the GIF application metadata in JSON");
      return undefined;
    }
  }

  if (imageFormat === ImageFormat.PNG)
  {
    if (exifrSegments === undefined || exifrSegments.ihdr === undefined || exifrSegments.ihdr[applicationMetadataPropertyName] === undefined)
    {
      return undefined;
    }
    return decodeEncodedJsonString(exifrSegments.ihdr[applicationMetadataPropertyName]);
  }

  if (isExifApplicationMetadataFormat(imageFormat) === true)
  {
    if (exifrSegments === undefined || exifrSegments.ifd0 === undefined || exifrSegments.ifd0[piexifTargetPrinter] === undefined)
    {
      return undefined;
    }
    const parsedJson = decodeEncodedJsonString(exifrSegments.ifd0[piexifTargetPrinter]);
    return parsedJson === undefined ? undefined : parsedJson[applicationMetadataPropertyName] as Json | undefined;
  }

  throw new Error(`Unsupported image format '${imageFormat}' for reading the application metadata`);
}

export async function readApplicationMetadata(filePathOrBuffer: string | Buffer, imageFormat: ImageFormat): Promise<Json | undefined>
{
  if (imageFormat === ImageFormat.GIF)
  {
    const buffer = await resolveBuffer(filePathOrBuffer);
    return extractApplicationMetadata(undefined, imageFormat, buffer);
  }

  if (imageFormat === ImageFormat.WEBP)
  {
    const buffer = await resolveBuffer(filePathOrBuffer);
    const exifPayload = extractWebpExifPayload(buffer);
    if (exifPayload === undefined)
    {
      return undefined;
    }
    const exifrSegments = await parseExifr(normalizeTiffExifBuffer(exifPayload), {
      ...APPLICATION_METADATA_READ_OPTIONS,
      ihdr: false
    });
    return extractApplicationMetadata(exifrSegments, imageFormat, buffer);
  }

  if (imageFormat === ImageFormat.PNG || imageFormat === ImageFormat.JPEG || imageFormat === ImageFormat.AVIF || imageFormat === ImageFormat.HEIF)
  {
    const exifrSegments = await parseExifr(filePathOrBuffer, {
      ...APPLICATION_METADATA_READ_OPTIONS,
      ihdr: imageFormat === ImageFormat.PNG
    });
    return extractApplicationMetadata(exifrSegments, imageFormat, undefined);
  }

  throw new Error(`Unsupported image format '${imageFormat}' for reading the application metadata`);
}

function writeApplicationMetadataJpeg(buffer: Buffer, encodedPayload: string): Buffer
{
  // The documentation about the JPEG metadata markers is available at https://dev.exiv2.org/projects/exiv2/wiki/The_Metadata_in_JPEG_files and the one about EXIF metadata is available at https://exiftool.org/TagNames/EXIF.html
  const base64 = "base64";
  const dataUrl = `data:image/jpeg;${base64},${buffer.toString(base64)}`;
  const previousExif = piexif.load(dataUrl) as Record<string, unknown>;
  cleanExifProperties(previousExif);
  const zerothProfile = "0th";
  const existingZeroth = (previousExif[zerothProfile] as Record<string | number, unknown> | undefined) ?? {};
  const updatedZeroth = { ...existingZeroth, [targetPrinterId]: encodedPayload };
  const newExif = { ...previousExif, [zerothProfile]: updatedZeroth };
  const encoding = "binary";
  const binaryImage = buffer.toString(encoding);
  // noinspection JSUnresolvedReference,JSVoidFunctionReturnValueUsed
  const updatedBinaryImage = piexif.insert(piexif.dump(newExif), binaryImage);
  return Buffer.from(updatedBinaryImage, encoding);
}

export async function writeApplicationMetadata(filePathOrBuffer: string | Buffer, imageFormat: ImageFormat, metadata: Json): Promise<Buffer>
{
  const buffer = await resolveBuffer(filePathOrBuffer);
  if (imageFormat === ImageFormat.PNG)
  {
    return writeMetadataPng(buffer, { [applicationMetadataPropertyName]: encodeInBase64IfNecessary(JSON.stringify(metadata)) });
  }
  if (imageFormat === ImageFormat.GIF)
  {
    return injectGifApplicationExtensionBlock(buffer, applicationMetadataGifIdentifier, Buffer.from(JSON.stringify(metadata), "utf8"));
  }

  const encodedExifPayload = encodeInBase64IfNecessary(JSON.stringify({ [applicationMetadataPropertyName]: metadata }));
  if (imageFormat === ImageFormat.JPEG)
  {
    return writeApplicationMetadataJpeg(buffer, encodedExifPayload);
  }
  if (imageFormat === ImageFormat.WEBP)
  {
    const mergedTiffExif = mergeExifIfdTags(extractWebpExifPayload(buffer), "0th", { [targetPrinterId]: encodedExifPayload });
    return injectWebpExifPayload(buffer, mergedTiffExif);
  }
  if (imageFormat === ImageFormat.AVIF || imageFormat === ImageFormat.HEIF)
  {
    const mergedTiffExif = mergeExifIfdTags(extractIsoBmffExifPayload(buffer), "0th", { [targetPrinterId]: encodedExifPayload });
    return injectIsoBmffExifPayload(buffer, mergedTiffExif);
  }

  throw new Error(`Unsupported image format '${imageFormat}' for writing the application metadata`);
}

function isEmptyExifDict(exifDict: Record<string, unknown>): boolean
{
  const ifdKeys = [ "0th", "Exif", "GPS", "Interop", "1st" ];
  const hasIfdTag = ifdKeys.some(key =>
  {
    const section = exifDict[key];
    return section !== undefined && section !== null && typeof section === "object" && Object.keys(section as Record<string, unknown>).length > 0;
  });
  const hasThumbnail = exifDict["thumbnail"] !== undefined && exifDict["thumbnail"] !== null && exifDict["thumbnail"] !== "";
  return hasIfdTag === false && hasThumbnail === false;
}

function removeExifTargetPrinterTag(existingExifPayload: Buffer | undefined): Buffer | null | undefined
{
  if (existingExifPayload === undefined || existingExifPayload.length === 0)
  {
    return undefined;
  }
  const tiffBytes = normalizeTiffExifBuffer(existingExifPayload);
  const exifBinary = Buffer.concat([ EXIF_HEADER_PREFIX, tiffBytes ]).toString("binary");
  let previousExif: Record<string, unknown>;
  try
  {
    previousExif = piexif.load(exifBinary) as Record<string, unknown>;
    cleanExifProperties(previousExif);
  }
  catch (error)
  {
    logger.warn(`Could not parse existing EXIF payload before removing application metadata. Reason: '${(error as Error).message}'`);
    return undefined;
  }

  const zerothProfile = "0th";
  const existingZeroth = previousExif[zerothProfile] as Record<string | number, unknown> | undefined;
  if (existingZeroth === undefined || existingZeroth[targetPrinterId] === undefined)
  {
    return undefined;
  }

  const updatedZeroth = { ...existingZeroth };
  delete updatedZeroth[targetPrinterId];
  const updatedExif: Record<string, unknown> = { ...previousExif, [zerothProfile]: updatedZeroth };
  if (isEmptyExifDict(updatedExif) === true)
  {
    return null;
  }
  // noinspection JSUnresolvedReference
  const dumpedExifBinary: string = piexif.dump(updatedExif);
  return normalizeTiffExifBuffer(Buffer.from(dumpedExifBinary, "binary"));
}

function removeApplicationMetadataJpeg(buffer: Buffer): Buffer
{
  const base64 = "base64";
  const dataUrl = `data:image/jpeg;${base64},${buffer.toString(base64)}`;
  const previousExif = piexif.load(dataUrl) as Record<string, unknown>;
  cleanExifProperties(previousExif);
  const zerothProfile = "0th";
  const existingZeroth = previousExif[zerothProfile] as Record<string | number, unknown> | undefined;
  if (existingZeroth === undefined || existingZeroth[targetPrinterId] === undefined)
  {
    return buffer;
  }
  const updatedZeroth = { ...existingZeroth };
  delete updatedZeroth[targetPrinterId];
  const updatedExif: Record<string, unknown> = { ...previousExif, [zerothProfile]: updatedZeroth };
  if (isEmptyExifDict(updatedExif) === true)
  {
    return stripImageMetadata(buffer, ImageFormat.JPEG, new Set([ ImageMetadataType.EXIF ]));
  }
  const encoding = "binary";
  const binaryImage = buffer.toString(encoding);
  // noinspection JSUnresolvedReference,JSVoidFunctionReturnValueUsed
  const updatedBinaryImage = piexif.insert(piexif.dump(updatedExif), binaryImage);
  return Buffer.from(updatedBinaryImage, encoding);
}

export async function removeApplicationMetadata(filePathOrBuffer: string | Buffer, imageFormat: ImageFormat): Promise<Buffer>
{
  const buffer = await resolveBuffer(filePathOrBuffer);
  if (imageFormat === ImageFormat.PNG)
  {
    return removePngTextChunks(buffer, [ applicationMetadataPropertyName ]);
  }
  if (imageFormat === ImageFormat.GIF)
  {
    return removeGifApplicationExtensionBlock(buffer, applicationMetadataGifIdentifier);
  }
  if (imageFormat === ImageFormat.JPEG)
  {
    return removeApplicationMetadataJpeg(buffer);
  }
  if (imageFormat === ImageFormat.WEBP)
  {
    const updatedTiffExif = removeExifTargetPrinterTag(extractWebpExifPayload(buffer));
    if (updatedTiffExif === undefined)
    {
      return buffer;
    }
    return updatedTiffExif === null
      ? stripImageMetadata(buffer, ImageFormat.WEBP, new Set([ ImageMetadataType.EXIF ]))
      : injectWebpExifPayload(buffer, updatedTiffExif);
  }
  if (imageFormat === ImageFormat.AVIF || imageFormat === ImageFormat.HEIF)
  {
    const updatedTiffExif = removeExifTargetPrinterTag(extractIsoBmffExifPayload(buffer));
    if (updatedTiffExif === undefined)
    {
      return buffer;
    }
    return updatedTiffExif === null
      ? stripImageMetadata(buffer, imageFormat, new Set([ ImageMetadataType.EXIF ]))
      : injectIsoBmffExifPayload(buffer, updatedTiffExif);
  }

  throw new Error(`Unsupported image format '${imageFormat}' for removing the application metadata`);
}
