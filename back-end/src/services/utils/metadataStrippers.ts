import { ImageFormat } from "../../dtos/app.dtos";
import {
  BufferSliceCollector,
  buildAsciiBuffer,
  buildIsoBox,
  buildWebpRiffOutput,
  classifyIlocItems,
  computeGifColorTableSize,
  computeSerializedIlocSize,
  findTopLevelBoxes,
  GIF_ICC_APPLICATION_IDENTIFIER,
  GIF_XMP_APPLICATION_IDENTIFIER,
  IlocItem,
  isGifApplicationExtension,
  isGifHeader,
  IsoBox,
  matchesPrefix,
  ParsedIloc,
  parseIinfBox,
  parseIlocBox,
  parseIsoBoxes,
  parsePrimaryItemId,
  parseWebpChunks,
  PNG_SIGNATURE,
  readNullTerminatedString,
  readUInt16Or32,
  rebaseIlocItems,
  rebuildMdatBox,
  serializeIlocBox,
  skipGifExtensionBlock,
  skipGifSubBlocks,
  WEBP_VP8X_EXIF_FLAG,
  WEBP_VP8X_ICC_FLAG,
  WEBP_VP8X_XMP_FLAG,
  WebpChunk,
  writeUInt16Or32
} from "./imageContainers";


export enum ImageMetadataType
{
  ALL = "all",
  EXIF = "exif",
  ICC = "icc",
  IPTC = "iptc",
  XMP = "xmp",
  JFIF = "jfif"
}

export type StripTypeSet = ReadonlySet<ImageMetadataType>;

export const ALL_METADATA_TYPES: StripTypeSet = new Set<ImageMetadataType>([ ImageMetadataType.ALL ]);

interface InspectedIinf
{

  readonly version: number;
  readonly keptInfeBoxes: readonly IsoBox[];
  readonly removedItemIds: Set<number>;

}

interface RebuiltIpco
{

  readonly removedIccPropertyCount: number;
  readonly propertyIndexMap: Map<number, number>;
  readonly rebuiltBox: Buffer;

}

interface RebuiltIprp
{

  readonly removedIccPropertyCount: number;
  readonly rebuiltBox: Buffer;

}

interface MetaRebuildContext
{

  readonly iinfBox: IsoBox | undefined;
  readonly inspectedIinf: InspectedIinf | undefined;
  readonly iprpBox: IsoBox | undefined;
  readonly rebuiltIprp: RebuiltIprp | undefined;
  readonly ilocBox: IsoBox | undefined;
  readonly parsedIloc: ParsedIloc | undefined;
  readonly keptIlocItems: readonly IlocItem[];
  readonly removedItemIds: ReadonlySet<number>;

}

const PNG_ALL_METADATA_CHUNKS = new Set<string>([ "tEXt", "zTXt", "iTXt", "eXIf", "iCCP", "tIME" ]);
const PNG_XMP_KEYWORD = "XML:com.adobe.xmp";

const JPEG_JFIF_HEADER = buildAsciiBuffer("JFIF\0");
const JPEG_EXIF_HEADER = buildAsciiBuffer("Exif\0\0");
const JPEG_XMP_HEADER = buildAsciiBuffer("http://ns.adobe.com/xap/1.0/\0");
const JPEG_XMP_EXTENSION_HEADER = buildAsciiBuffer("http://ns.adobe.com/xmp/extension/\0");
const JPEG_ICC_HEADER = buildAsciiBuffer("ICC_PROFILE\0");
const JPEG_IPTC_HEADER = buildAsciiBuffer("Photoshop 3.0\0");


function shouldStrip(types: StripTypeSet, targetType: ImageMetadataType): boolean
{
  return types.has(ImageMetadataType.ALL) === true || types.has(targetType) === true;
}


/* ============================================================================
 * JPEG — Single-pass marker segment walker
 * ============================================================================ */

function shouldDropJpegSegment(image: Buffer, marker: number, payloadStart: number, payloadLength: number, types: StripTypeSet): boolean
{
  switch (marker)
  {
    case 0xE0:
      return shouldStrip(types, ImageMetadataType.JFIF) === true && matchesPrefix(image, payloadStart, payloadLength, JPEG_JFIF_HEADER);
    case 0xE1:
      return types.has(ImageMetadataType.ALL) === true
        || (shouldStrip(types, ImageMetadataType.EXIF) === true && matchesPrefix(image, payloadStart, payloadLength, JPEG_EXIF_HEADER))
        || (shouldStrip(types, ImageMetadataType.XMP) === true && (matchesPrefix(image, payloadStart, payloadLength, JPEG_XMP_HEADER) || matchesPrefix(image, payloadStart, payloadLength, JPEG_XMP_EXTENSION_HEADER)));
    case 0xE2:
      return shouldStrip(types, ImageMetadataType.ICC) === true && matchesPrefix(image, payloadStart, payloadLength, JPEG_ICC_HEADER);
    case 0xED:
      return shouldStrip(types, ImageMetadataType.IPTC) === true && matchesPrefix(image, payloadStart, payloadLength, JPEG_IPTC_HEADER);
    case 0xFE:
      return types.has(ImageMetadataType.ALL) === true;
    default:
      return false;
  }
}

function stripJpegMetadata(image: Buffer, types: StripTypeSet): Buffer
{
  if (image.length < 4 || image[0] !== 0xFF || image[1] !== 0xD8)
  {
    return image;
  }

  const collector = new BufferSliceCollector(image);
  let offset = 2;

  while (offset < image.length && image[offset] === 0xFF)
  {
    const segmentStart = offset;
    let markerOffset = offset + 1;
    // We skip any 0xFF fill bytes before the marker code (ITU-T T.81 §B.1.1.2).
    while (markerOffset < image.length && image[markerOffset] === 0xFF)
    {
      markerOffset += 1;
    }
    if (markerOffset >= image.length)
    {
      break;
    }

    const marker = image[markerOffset];
    // Stops at Start of Scan (0xDA) or End of Image (0xD9) to keep the rest of the stream verbatim.
    if (marker === 0xDA || marker === 0xD9)
    {
      break;
    }
    // Skips standalone markers without a 2-byte length field.
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD8))
    {
      offset = markerOffset + 1;
      continue;
    }
    if (markerOffset + 3 > image.length)
    {
      break;
    }

    const segmentLength = image.readUInt16BE(markerOffset + 1);
    const segmentEnd = markerOffset + 1 + segmentLength;
    if (segmentLength < 2 || segmentEnd > image.length)
    {
      break;
    }
    if (shouldDropJpegSegment(image, marker, markerOffset + 3, segmentLength - 2, types) === true)
    {
      collector.drop(segmentStart, segmentEnd);
    }
    offset = segmentEnd;
  }

  return collector.finish();
}


/* ============================================================================
 * PNG — Single-pass chunk walker (preserves original CRCs verbatim)
 * ============================================================================ */

function shouldDropPngChunk(image: Buffer, chunkType: string, dataStart: number, dataLength: number, types: StripTypeSet): boolean
{
  if (types.has(ImageMetadataType.ALL) === true)
  {
    return PNG_ALL_METADATA_CHUNKS.has(chunkType);
  }
  if (chunkType === "iCCP")
  {
    return types.has(ImageMetadataType.ICC);
  }
  if (chunkType === "eXIf")
  {
    return types.has(ImageMetadataType.EXIF);
  }
  if (chunkType === "tEXt" || chunkType === "zTXt" || chunkType === "iTXt")
  {
    const keyword = readNullTerminatedString(image, dataStart, dataStart + Math.min(dataLength, 80), "latin1").value;
    return (types.has(ImageMetadataType.XMP) === true && keyword === PNG_XMP_KEYWORD) || (types.has(ImageMetadataType.IPTC) === true && keyword.toLowerCase().includes("iptc") === true);
  }
  return false;
}

function stripPngMetadata(image: Buffer, types: StripTypeSet): Buffer
{
  if (image.length < PNG_SIGNATURE.length || image.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE) === false)
  {
    return image;
  }

  const collector = new BufferSliceCollector(image);
  let offset = PNG_SIGNATURE.length;

  while (offset + 12 <= image.length)
  {
    const dataLength = image.readUInt32BE(offset);
    const chunkTotal = 12 + dataLength;
    if (offset + chunkTotal > image.length)
    {
      // Bails out cleanly with the original buffer when a chunk is truncated.
      return image;
    }

    const chunkType = image.toString("ascii", offset + 4, offset + 8);
    if (chunkType === "IEND")
    {
      break;
    }
    if (shouldDropPngChunk(image, chunkType, offset + 8, dataLength, types) === true)
    {
      collector.drop(offset, offset + chunkTotal);
    }
    offset += chunkTotal;
  }

  return collector.finish();
}


/* ============================================================================
 * WebP — Single-pass RIFF chunk walker with VP8X flag maintenance (RFC 9649)
 * ============================================================================ */

function shouldDropWebpChunk(fourCc: string, types: StripTypeSet): boolean
{
  if (fourCc === "ICCP")
  {
    return shouldStrip(types, ImageMetadataType.ICC);
  }
  if (fourCc === "EXIF")
  {
    return shouldStrip(types, ImageMetadataType.EXIF);
  }
  // Handles both standard RFC 9649 "XMP " and non-standard "XMP\0" emitted by some encoders.
  if (fourCc === "XMP " || fourCc === "XMP\0")
  {
    return shouldStrip(types, ImageMetadataType.XMP);
  }
  return false;
}

function buildPatchedVp8xSlice(image: Buffer, vp8xChunk: WebpChunk, keptChunks: readonly WebpChunk[]): Buffer | undefined
{
  const clearedMask = (keptChunks.some(chunk => chunk.fourCc === "ICCP") === false ? WEBP_VP8X_ICC_FLAG : 0)
    | (keptChunks.some(chunk => chunk.fourCc === "EXIF") === false ? WEBP_VP8X_EXIF_FLAG : 0)
    | (keptChunks.some(chunk => chunk.fourCc === "XMP " || chunk.fourCc === "XMP\0") === false ? WEBP_VP8X_XMP_FLAG : 0);
  const vp8xFlags = image[vp8xChunk.dataStart] & ~clearedMask;
  const canSimplifyToSimpleWebp = vp8xFlags === 0 && keptChunks.length === 1 && (keptChunks[0].fourCc === "VP8 " || keptChunks[0].fourCc === "VP8L");
  if (canSimplifyToSimpleWebp === true)
  {
    return undefined;
  }
  const patchedVp8x = Buffer.from(image.subarray(vp8xChunk.start, vp8xChunk.end));
  patchedVp8x[8] = vp8xFlags;
  return patchedVp8x;
}

function buildStrippedWebpOutput(image: Buffer, keptChunks: readonly WebpChunk[], vp8xChunk: WebpChunk | undefined): Buffer
{
  const outputSlices: Buffer[] = [];
  if (vp8xChunk !== undefined)
  {
    const patchedVp8x = buildPatchedVp8xSlice(image, vp8xChunk, keptChunks);
    if (patchedVp8x !== undefined)
    {
      outputSlices.push(patchedVp8x);
    }
  }

  for (let index = 0; index < keptChunks.length; index++)
  {
    const chunk = keptChunks[index];
    outputSlices.push(image.subarray(chunk.start, chunk.end));
    // Ensures an odd-sized chunk followed by another chunk has its mandatory RIFF pad byte.
    if ((chunk.dataSize & 1) === 1 && chunk.end - chunk.dataStart === chunk.dataSize && index < keptChunks.length - 1)
    {
      outputSlices.push(Buffer.alloc(1));
    }
  }

  return buildWebpRiffOutput(outputSlices);
}

function stripWebpMetadata(image: Buffer, types: StripTypeSet): Buffer
{
  const chunks = parseWebpChunks(image);
  if (chunks === undefined)
  {
    return image;
  }

  const keptChunks: WebpChunk[] = [];
  let vp8xChunk: WebpChunk | undefined;
  let hasDroppedChunk = false;

  for (const chunk of chunks)
  {
    if (shouldDropWebpChunk(chunk.fourCc, types) === true)
    {
      hasDroppedChunk = true;
    }
    else if (chunk.fourCc === "VP8X" && vp8xChunk === undefined && chunk.dataSize >= 10)
    {
      vp8xChunk = chunk;
    }
    else
    {
      keptChunks.push(chunk);
    }
  }

  return hasDroppedChunk === false ? image : buildStrippedWebpOutput(image, keptChunks, vp8xChunk);
}


/* ============================================================================
 * GIF — Single-pass GIF87a/GIF89a block walker (preserves animation & loops)
 * ============================================================================ */

function shouldDropGifExtensionBlock(image: Buffer, offset: number, types: StripTypeSet, extraGifApplicationIdentifiers: readonly Buffer[]): boolean
{
  const label = image[offset + 1];
  if (label === 0xFE)
  {
    return types.has(ImageMetadataType.ALL);
  }
  if (isGifApplicationExtension(image, offset, GIF_XMP_APPLICATION_IDENTIFIER) === true)
  {
    return shouldStrip(types, ImageMetadataType.XMP);
  }
  if (isGifApplicationExtension(image, offset, GIF_ICC_APPLICATION_IDENTIFIER) === true)
  {
    return shouldStrip(types, ImageMetadataType.ICC);
  }
  return types.has(ImageMetadataType.ALL) === true && extraGifApplicationIdentifiers.some(identifier => isGifApplicationExtension(image, offset, identifier) === true) === true;
}

function stripGifMetadata(image: Buffer, types: StripTypeSet, extraGifApplicationIdentifiers: readonly Buffer[] = []): Buffer
{
  if (isGifHeader(image) === false)
  {
    return image;
  }

  let offset = 13 + computeGifColorTableSize(image[10]);
  if (offset > image.length)
  {
    return image;
  }

  const collector = new BufferSliceCollector(image);
  while (offset < image.length)
  {
    const introducer = image[offset];
    if (introducer === 0x3B)
    {
      break;
    }
    if (introducer === 0x2C)
    {
      const lzwDataStart = offset + 10 <= image.length ? offset + 10 + computeGifColorTableSize(image[offset + 9]) + 1 : -1;
      const nextOffset = lzwDataStart !== -1 && lzwDataStart <= image.length ? skipGifSubBlocks(image, lzwDataStart) : -1;
      if (nextOffset === -1)
      {
        return image;
      }
      offset = nextOffset;
      continue;
    }
    if (introducer !== 0x21 || offset + 2 > image.length)
    {
      return image;
    }

    const shouldDrop = shouldDropGifExtensionBlock(image, offset, types, extraGifApplicationIdentifiers);
    const nextOffset = skipGifExtensionBlock(image, offset);
    if (nextOffset === -1)
    {
      return image;
    }
    if (shouldDrop === true)
    {
      collector.drop(offset, nextOffset);
    }
    offset = nextOffset;
  }

  return collector.finish();
}


/* ============================================================================
 * ISOBMFF (AVIF & HEIF) — Lossless container box rewriter
 * ============================================================================ */

function inspectIinfBox(buffer: Buffer, iinfBox: IsoBox, types: StripTypeSet): InspectedIinf | undefined
{
  const parsedIinf = parseIinfBox(buffer, iinfBox);
  if (parsedIinf === undefined)
  {
    return undefined;
  }

  const keptInfeBoxes: IsoBox[] = [];
  const removedItemIds = new Set<number>();
  for (const entry of parsedIinf.entries)
  {
    let shouldDrop = false;
    if (entry.itemId !== undefined && entry.itemType === "Exif" && shouldStrip(types, ImageMetadataType.EXIF) === true)
    {
      shouldDrop = true;
    }
    else if (entry.itemId !== undefined && entry.itemType === "mime" && entry.itemTypeOffset !== undefined && shouldStrip(types, ImageMetadataType.XMP) === true)
    {
      // We skip the null-terminated item_name, then inspect the null-terminated content_type.
      const itemName = readNullTerminatedString(buffer, entry.itemTypeOffset + 4, entry.box.end, "ascii");
      const contentType = readNullTerminatedString(buffer, itemName.nextOffset, entry.box.end, "ascii");
      shouldDrop = contentType.value.toLowerCase().startsWith("application/rdf+xml");
    }

    if (shouldDrop === true && entry.itemId !== undefined)
    {
      removedItemIds.add(entry.itemId);
    }
    else
    {
      keptInfeBoxes.push(entry.box);
    }
  }

  return { version: parsedIinf.version, keptInfeBoxes, removedItemIds };
}

function rebuildIinfBox(buffer: Buffer, iinfBox: IsoBox, inspectedIinf: InspectedIinf): Buffer
{
  const countSize: 2 | 4 = inspectedIinf.version === 0 ? 2 : 4;
  const fullBoxHeader = Buffer.allocUnsafe(4 + countSize);
  buffer.subarray(iinfBox.dataStart, iinfBox.dataStart + 4).copy(fullBoxHeader, 0);
  writeUInt16Or32(fullBoxHeader, 4, countSize, inspectedIinf.keptInfeBoxes.length);
  return buildIsoBox("iinf", [ fullBoxHeader, ...inspectedIinf.keptInfeBoxes.map(infeBox => buffer.subarray(infeBox.start, infeBox.end)) ]);
}

function rebuildIrefReferenceBox(buffer: Buffer, referenceBox: IsoBox, idSize: 2 | 4, removedItemIds: ReadonlySet<number>): Buffer | null | undefined
{
  if (referenceBox.end - referenceBox.dataStart < idSize + 2)
  {
    return undefined;
  }
  const fromItemId = readUInt16Or32(buffer, referenceBox.dataStart, idSize);
  if (removedItemIds.has(fromItemId) === true)
  {
    return null;
  }
  const referenceCount = buffer.readUInt16BE(referenceBox.dataStart + idSize);
  const listStart = referenceBox.dataStart + idSize + 2;
  if (listStart + referenceCount * idSize > referenceBox.end)
  {
    return undefined;
  }

  const keptTargetIds: number[] = [];
  for (let index = 0; index < referenceCount; index++)
  {
    const targetItemId = readUInt16Or32(buffer, listStart + index * idSize, idSize);
    if (removedItemIds.has(targetItemId) === false)
    {
      keptTargetIds.push(targetItemId);
    }
  }
  if (keptTargetIds.length === 0)
  {
    return null;
  }
  if (keptTargetIds.length === referenceCount)
  {
    return buffer.subarray(referenceBox.start, referenceBox.end);
  }

  const referencePayload = Buffer.allocUnsafe(idSize + 2 + keptTargetIds.length * idSize);
  writeUInt16Or32(referencePayload, 0, idSize, fromItemId);
  referencePayload.writeUInt16BE(keptTargetIds.length, idSize);
  for (let index = 0; index < keptTargetIds.length; index++)
  {
    writeUInt16Or32(referencePayload, idSize + 2 + index * idSize, idSize, keptTargetIds[index]);
  }
  return buildIsoBox(referenceBox.type, [ referencePayload ]);
}

function rebuildIrefBox(buffer: Buffer, irefBox: IsoBox, removedItemIds: ReadonlySet<number>): Buffer | null | undefined
{
  if (irefBox.end - irefBox.dataStart < 4)
  {
    return undefined;
  }
  const idSize: 2 | 4 = buffer[irefBox.dataStart] === 0 ? 2 : 4;
  const referenceBoxes = parseIsoBoxes(buffer, irefBox.dataStart + 4, irefBox.end);
  if (referenceBoxes === undefined)
  {
    return undefined;
  }

  const rebuiltReferenceBoxes: Buffer[] = [];
  for (const referenceBox of referenceBoxes)
  {
    const rebuiltReference = rebuildIrefReferenceBox(buffer, referenceBox, idSize, removedItemIds);
    if (rebuiltReference === undefined)
    {
      return undefined;
    }
    if (rebuiltReference !== null)
    {
      rebuiltReferenceBoxes.push(rebuiltReference);
    }
  }

  return rebuiltReferenceBoxes.length === 0 ? null : buildIsoBox("iref", [ buffer.subarray(irefBox.dataStart, irefBox.dataStart + 4), ...rebuiltReferenceBoxes ]);
}

function rebuildIpcoBox(buffer: Buffer, ipcoBox: IsoBox, types: StripTypeSet): RebuiltIpco | undefined
{
  const properties = parseIsoBoxes(buffer, ipcoBox.dataStart, ipcoBox.end);
  if (properties === undefined)
  {
    return undefined;
  }

  const propertyIndexMap = new Map<number, number>();
  const keptSlices: Buffer[] = [];
  let removedIccPropertyCount = 0;
  let nextOneBasedIndex = 0;

  for (let index = 0; index < properties.length; index++)
  {
    const property = properties[index];
    const colourType = property.type === "colr" && property.end - property.dataStart >= 4 ? buffer.toString("ascii", property.dataStart, property.dataStart + 4) : undefined;
    // Strips embedded ICC profiles ("rICC" / "prof") while preserving "nclx" color signaling.
    if (shouldStrip(types, ImageMetadataType.ICC) === true && (colourType === "rICC" || colourType === "prof"))
    {
      removedIccPropertyCount += 1;
    }
    else
    {
      nextOneBasedIndex += 1;
      propertyIndexMap.set(index + 1, nextOneBasedIndex);
      keptSlices.push(buffer.subarray(property.start, property.end));
    }
  }

  const rebuiltBox = removedIccPropertyCount === 0 ? buffer.subarray(ipcoBox.start, ipcoBox.end) : buildIsoBox("ipco", keptSlices);
  return { removedIccPropertyCount, propertyIndexMap, rebuiltBox };
}

function rebuildIpmaBox(buffer: Buffer, ipmaBox: IsoBox, propertyIndexMap: ReadonlyMap<number, number>, removedItemIds: ReadonlySet<number>): Buffer | undefined
{
  const sourcePayloadSize = ipmaBox.end - ipmaBox.dataStart;
  if (sourcePayloadSize < 8)
  {
    return undefined;
  }
  const idSize: 2 | 4 = buffer[ipmaBox.dataStart] < 1 ? 2 : 4;
  const hasLargePropertyIndex = (buffer.readUIntBE(ipmaBox.dataStart + 1, 3) & 1) !== 0;
  const associationByteSize = hasLargePropertyIndex === true ? 2 : 1;
  const essentialMask = hasLargePropertyIndex === true ? 0x8000 : 0x80;
  const indexMask = hasLargePropertyIndex === true ? 0x7FFF : 0x7F;
  const entryCount = buffer.readUInt32BE(ipmaBox.dataStart + 4);

  const output = Buffer.allocUnsafe(sourcePayloadSize);
  buffer.subarray(ipmaBox.dataStart, ipmaBox.dataStart + 4).copy(output, 0);
  let readCursor = ipmaBox.dataStart + 8;
  let writeCursor = 8;
  let keptEntryCount = 0;

  for (let entryIndex = 0; entryIndex < entryCount; entryIndex++)
  {
    if (readCursor + idSize + 1 > ipmaBox.end)
    {
      return undefined;
    }
    const itemId = readUInt16Or32(buffer, readCursor, idSize);
    const associationCount = buffer[readCursor + idSize];
    readCursor += idSize + 1;
    if (readCursor + associationCount * associationByteSize > ipmaBox.end)
    {
      return undefined;
    }
    if (removedItemIds.has(itemId) === true)
    {
      readCursor += associationCount * associationByteSize;
      continue;
    }

    const entryStart = writeCursor;
    writeUInt16Or32(output, writeCursor, idSize, itemId);
    writeCursor += idSize + 1;
    let keptAssociationCount = 0;

    for (let associationIndex = 0; associationIndex < associationCount; associationIndex++)
    {
      const encodedAssociation = hasLargePropertyIndex === true ? buffer.readUInt16BE(readCursor) : buffer[readCursor];
      readCursor += associationByteSize;
      const oldPropertyIndex = encodedAssociation & indexMask;
      const mappedIndex = oldPropertyIndex === 0 ? 0 : propertyIndexMap.get(oldPropertyIndex);
      if (mappedIndex === undefined)
      {
        continue;
      }
      const updatedAssociation = (encodedAssociation & essentialMask) | (mappedIndex & indexMask);
      if (hasLargePropertyIndex === true)
      {
        output.writeUInt16BE(updatedAssociation, writeCursor);
      }
      else
      {
        output[writeCursor] = updatedAssociation;
      }
      writeCursor += associationByteSize;
      keptAssociationCount += 1;
    }

    if (keptAssociationCount === 0)
    {
      // Rewinds the entry header when every property association for this item was stripped.
      writeCursor = entryStart;
    }
    else
    {
      output[entryStart + idSize] = keptAssociationCount;
      keptEntryCount += 1;
    }
  }

  output.writeUInt32BE(keptEntryCount, 4);
  return buildIsoBox("ipma", [ output.subarray(0, writeCursor) ]);
}

function inspectAndRebuildIprpBox(buffer: Buffer, iprpBox: IsoBox, types: StripTypeSet, removedItemIds: ReadonlySet<number>): RebuiltIprp | undefined
{
  const iprpChildren = parseIsoBoxes(buffer, iprpBox.dataStart, iprpBox.end);
  if (iprpChildren === undefined)
  {
    return undefined;
  }

  const ipcoBox = iprpChildren.find(child => child.type === "ipco");
  const rebuiltIpco = ipcoBox === undefined ? undefined : rebuildIpcoBox(buffer, ipcoBox, types);
  if (ipcoBox !== undefined && rebuiltIpco === undefined)
  {
    return undefined;
  }

  const removedIccPropertyCount = rebuiltIpco === undefined ? 0 : rebuiltIpco.removedIccPropertyCount;
  if (removedIccPropertyCount === 0 && removedItemIds.size === 0)
  {
    return { removedIccPropertyCount: 0, rebuiltBox: buffer.subarray(iprpBox.start, iprpBox.end) };
  }

  const propertyIndexMap = rebuiltIpco === undefined ? new Map<number, number>() : rebuiltIpco.propertyIndexMap;
  const rebuiltChildren: Buffer[] = [];
  for (const child of iprpChildren)
  {
    if (child === ipcoBox && rebuiltIpco !== undefined)
    {
      rebuiltChildren.push(rebuiltIpco.rebuiltBox);
    }
    else if (child.type === "ipma")
    {
      const rebuiltIpma = rebuildIpmaBox(buffer, child, propertyIndexMap, removedItemIds);
      if (rebuiltIpma === undefined)
      {
        return undefined;
      }
      rebuiltChildren.push(rebuiltIpma);
    }
    else
    {
      rebuiltChildren.push(buffer.subarray(child.start, child.end));
    }
  }

  return { removedIccPropertyCount, rebuiltBox: buildIsoBox("iprp", rebuiltChildren) };
}

function buildMetaBoxParts(image: Buffer, metaBox: IsoBox, metaChildren: readonly IsoBox[], context: MetaRebuildContext): {
  readonly parts: Buffer[];
  readonly ilocPartIndex: number;
  readonly payloadSize: number
} | undefined
{
  const parts: Buffer[] = [ image.subarray(metaBox.dataStart, metaBox.dataStart + 4) ];
  let ilocPartIndex = -1;
  let payloadSize = 4;

  for (const child of metaChildren)
  {
    if (child === context.ilocBox && context.parsedIloc !== undefined)
    {
      ilocPartIndex = parts.length;
      parts.push(Buffer.alloc(0));
      payloadSize += computeSerializedIlocSize(context.parsedIloc, context.keptIlocItems);
    }
    else if (child === context.iinfBox && context.inspectedIinf !== undefined)
    {
      const rebuiltIinf = rebuildIinfBox(image, child, context.inspectedIinf);
      parts.push(rebuiltIinf);
      payloadSize += rebuiltIinf.length;
    }
    else if (child.type === "iref")
    {
      const rebuiltIref = rebuildIrefBox(image, child, context.removedItemIds);
      if (rebuiltIref === undefined)
      {
        return undefined;
      }
      if (rebuiltIref !== null)
      {
        parts.push(rebuiltIref);
        payloadSize += rebuiltIref.length;
      }
    }
    else
    {
      const slice = child === context.iprpBox && context.rebuiltIprp !== undefined ? context.rebuiltIprp.rebuiltBox : image.subarray(child.start, child.end);
      parts.push(slice);
      payloadSize += slice.length;
    }
  }

  return { parts, ilocPartIndex, payloadSize };
}

function stripIsoBmffMetadata(image: Buffer, types: StripTypeSet): Buffer
{
  const topLevel = findTopLevelBoxes(image);
  const metaChildren = topLevel === undefined ? undefined : parseIsoBoxes(image, topLevel.metaBox.dataStart + 4, topLevel.metaBox.end);
  if (topLevel === undefined || metaChildren === undefined)
  {
    return image;
  }

  const { topBoxes, metaBox, mdatBoxes } = topLevel;
  const iinfBox = metaChildren.find(child => child.type === "iinf");
  const iprpBox = metaChildren.find(child => child.type === "iprp");
  const ilocBox = metaChildren.find(child => child.type === "iloc");
  const pitmBox = metaChildren.find(child => child.type === "pitm");

  const inspectedIinf = iinfBox === undefined ? undefined : inspectIinfBox(image, iinfBox, types);
  const removedItemIds = inspectedIinf === undefined ? new Set<number>() : inspectedIinf.removedItemIds;
  const primaryItemId = pitmBox === undefined ? undefined : parsePrimaryItemId(image, pitmBox);
  if ((iinfBox !== undefined && inspectedIinf === undefined) || (primaryItemId !== undefined && removedItemIds.has(primaryItemId) === true))
  {
    return image;
  }

  const rebuiltIprp = iprpBox === undefined ? undefined : inspectAndRebuildIprpBox(image, iprpBox, types, removedItemIds);
  const removedIccPropertyCount = rebuiltIprp === undefined ? 0 : rebuiltIprp.removedIccPropertyCount;
  if ((iprpBox !== undefined && rebuiltIprp === undefined) || (removedItemIds.size === 0 && removedIccPropertyCount === 0))
  {
    return image;
  }

  const parsedIloc = ilocBox === undefined ? undefined : parseIlocBox(image, ilocBox);
  const classifiedIloc = parsedIloc === undefined
    ? { keptItems: [], excisedRanges: [] }
    : classifyIlocItems(parsedIloc, removedItemIds, mdatBoxes);
  if ((ilocBox !== undefined && parsedIloc === undefined) || classifiedIloc === undefined)
  {
    return image;
  }

  const metaRebuild = buildMetaBoxParts(image, metaBox, metaChildren, {
    iinfBox,
    inspectedIinf,
    iprpBox,
    rebuiltIprp,
    ilocBox,
    parsedIloc,
    keptIlocItems: classifiedIloc.keptItems,
    removedItemIds
  });
  if (metaRebuild === undefined)
  {
    return image;
  }

  if (parsedIloc !== undefined && metaRebuild.ilocPartIndex !== -1)
  {
    const metaSizeDelta = (8 + metaRebuild.payloadSize) - (metaBox.end - metaBox.start);
    const rebasedItems = rebaseIlocItems(parsedIloc, classifiedIloc.keptItems, metaBox.start, metaSizeDelta, classifiedIloc.excisedRanges);
    const rebuiltIlocBuffer = serializeIlocBox(parsedIloc, rebasedItems);
    if (rebuiltIlocBuffer === undefined)
    {
      return image;
    }
    metaRebuild.parts[metaRebuild.ilocPartIndex] = rebuiltIlocBuffer;
  }

  const rebuiltMetaBox = buildIsoBox("meta", metaRebuild.parts);
  const outputParts = topBoxes.map(box => box === metaBox ? rebuiltMetaBox : (box.type === "mdat" ? rebuildMdatBox(image, box, classifiedIloc.excisedRanges) : image.subarray(box.start, box.end)));
  return Buffer.concat(outputParts);
}


/* ============================================================================
 * Unified entry point
 * ============================================================================ */

export function stripImageMetadata(image: Buffer, imageFormat: ImageFormat, typeSet: StripTypeSet, extraGifApplicationIdentifiers: readonly Buffer[] = []): Buffer
{
  if (typeSet.size === 0)
  {
    return image;
  }

  switch (imageFormat)
  {
    case ImageFormat.JPEG:
      return stripJpegMetadata(image, typeSet);
    case ImageFormat.PNG:
      return stripPngMetadata(image, typeSet);
    case ImageFormat.WEBP:
      return stripWebpMetadata(image, typeSet);
    case ImageFormat.GIF:
      return stripGifMetadata(image, typeSet, extraGifApplicationIdentifiers);
    case ImageFormat.AVIF:
    case ImageFormat.HEIF:
      return stripIsoBmffMetadata(image, typeSet);
    default:
      throw new Error(`Unsupported image format '${imageFormat}' for stripping metadata`);
  }
}
