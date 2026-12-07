import { crc32 } from "node:zlib";


export interface WebpChunk
{

  readonly fourCc: string;
  readonly start: number;
  readonly end: number;
  readonly dataStart: number;
  readonly dataSize: number;

}

export interface WebpBitstreamDimensions
{

  readonly width: number;
  readonly height: number;
  readonly hasAlpha: boolean;

}

export interface IsoBox
{

  readonly type: string;
  readonly start: number;
  readonly headerSize: number;
  readonly dataStart: number;
  readonly end: number;

}

export interface IlocExtent
{

  readonly extentOffset: number;
  readonly extentLength: number;

}

export interface IlocItem
{

  readonly itemId: number;
  readonly constructionMethod: number;
  readonly dataReferenceIndex: number;
  readonly baseOffset: number;
  readonly extents: readonly IlocExtent[];

}

export interface ParsedIloc
{

  readonly version: number;
  readonly boxFlags: number;
  readonly offsetSize: number;
  readonly lengthSize: number;
  readonly baseOffsetSize: number;
  readonly indexSize: number;
  readonly items: readonly IlocItem[];

}

export interface ByteRange
{

  readonly start: number;
  readonly end: number;

}

export interface TopLevelIsoBoxes
{

  readonly topBoxes: readonly IsoBox[];
  readonly metaBox: IsoBox;
  readonly mdatBoxes: readonly IsoBox[];

}

export interface ParsedInfeEntry
{

  readonly box: IsoBox;
  readonly itemId: number | undefined;
  readonly itemType: string | undefined;
  readonly itemTypeOffset: number | undefined;

}

export interface ParsedIinf
{

  readonly version: number;
  readonly entries: readonly ParsedInfeEntry[];

}

export interface ClassifiedIlocItems
{

  readonly keptItems: readonly IlocItem[];
  readonly excisedRanges: readonly ByteRange[];

}

export function buildAsciiBuffer(value: string): Buffer
{
  return Buffer.from(value, "ascii");
}

export const PNG_SIGNATURE = Buffer.from([ 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A ]);

export const GIF_87A_SIGNATURE = buildAsciiBuffer("GIF87a");
export const GIF_89A_SIGNATURE = buildAsciiBuffer("GIF89a");
export const GIF_XMP_APPLICATION_IDENTIFIER = buildAsciiBuffer("XMP DataXMP");
export const GIF_ICC_APPLICATION_IDENTIFIER = buildAsciiBuffer("ICCRGBG1012");

export const WEBP_VP8X_ICC_FLAG = 0x20;
export const WEBP_VP8X_ALPHA_FLAG = 0x10;
export const WEBP_VP8X_EXIF_FLAG = 0x08;
export const WEBP_VP8X_XMP_FLAG = 0x04;


/* ============================================================================
 * Shared binary helpers
 * ============================================================================ */

export function computeTotalLength(buffers: readonly Buffer[]): number
{
  return buffers.reduce((total, buffer) => total + buffer.length, 0);
}

export function matchesPrefix(buffer: Buffer, offset: number, availableLength: number, prefix: Buffer): boolean
{
  return availableLength >= prefix.length && offset + prefix.length <= buffer.length && buffer.subarray(offset, offset + prefix.length).equals(prefix);
}

export function readNullTerminatedString(buffer: Buffer, start: number, end: number, encoding: "ascii" | "latin1"): {
  readonly value: string;
  readonly nextOffset: number
}
{
  const nullIndex = buffer.indexOf(0x00, start);
  const valueEnd = nullIndex === -1 || nullIndex >= end ? end : nullIndex;
  return { value: buffer.toString(encoding, start, valueEnd), nextOffset: valueEnd < end ? valueEnd + 1 : end };
}

export function readUInt16Or32(buffer: Buffer, offset: number, byteSize: 2 | 4): number
{
  return byteSize === 2 ? buffer.readUInt16BE(offset) : buffer.readUInt32BE(offset);
}

export function writeUInt16Or32(buffer: Buffer, offset: number, byteSize: 2 | 4, value: number): void
{
  if (byteSize === 2)
  {
    buffer.writeUInt16BE(value, offset);
  }
  else
  {
    buffer.writeUInt32BE(value, offset);
  }
}

export function readUIntSized(buffer: Buffer, offset: number, byteSize: number): number | undefined
{
  if (byteSize === 0)
  {
    return 0;
  }
  if (byteSize === 4)
  {
    return buffer.readUInt32BE(offset);
  }
  if (byteSize === 8)
  {
    const value = buffer.readBigUInt64BE(offset);
    return value > BigInt(Number.MAX_SAFE_INTEGER) ? undefined : Number(value);
  }
  return undefined;
}

export function writeUIntSized(buffer: Buffer, offset: number, byteSize: number, value: number): boolean
{
  if (byteSize === 0)
  {
    return value === 0;
  }
  if (byteSize === 4 && value >= 0 && value <= 0xFFFFFFFF)
  {
    buffer.writeUInt32BE(value, offset);
    return true;
  }
  if (byteSize === 8 && value >= 0)
  {
    buffer.writeBigUInt64BE(BigInt(value), offset);
    return true;
  }
  return false;
}

export class BufferSliceCollector
{

  private readonly slices: Buffer[] = [];

  private cursor: number = 0;

  private hasDroppedSlice: boolean = false;

  constructor(private readonly source: Buffer)
  {
  }

  drop(start: number, end: number): void
  {
    if (start > this.cursor)
    {
      this.slices.push(this.source.subarray(this.cursor, start));
    }
    this.cursor = end;
    this.hasDroppedSlice = true;
  }

  collectSlices(): Buffer[]
  {
    if (this.cursor < this.source.length)
    {
      this.slices.push(this.source.subarray(this.cursor));
      this.cursor = this.source.length;
    }
    return this.slices;
  }

  finish(): Buffer
  {
    return this.hasDroppedSlice === false ? this.source : Buffer.concat(this.collectSlices());
  }

}


/* ============================================================================
 * PNG container primitives and lossless tEXt chunk writer (ISO/IEC 15948)
 * ============================================================================ */

function buildPngTextChunk(keyword: string, value: string): Buffer
{
  const keywordBuffer = Buffer.from(keyword, "latin1");
  const valueBuffer = Buffer.from(value, "latin1");
  const dataLength = keywordBuffer.length + 1 + valueBuffer.length;
  const chunk = Buffer.allocUnsafe(12 + dataLength);
  chunk.writeUInt32BE(dataLength, 0);
  chunk.write("tEXt", 4, 4, "ascii");
  keywordBuffer.copy(chunk, 8);
  chunk[8 + keywordBuffer.length] = 0x00;
  valueBuffer.copy(chunk, 9 + keywordBuffer.length);
  // Computes the IEEE 802.3 CRC-32 over the 4-byte chunk type and payload (ISO/IEC 15948 §5.3).
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + dataLength)), 8 + dataLength);
  return chunk;
}

function filterPngTextChunksAfterIhdr(image: Buffer, removedKeywords: ReadonlySet<string>): { readonly ihdrEnd: number; readonly tail: Buffer; readonly collector: BufferSliceCollector }
{
  if (image.length < PNG_SIGNATURE.length + 12 || image.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE) === false)
  {
    throw new Error("Invalid PNG image container");
  }

  const ihdrDataLength = image.readUInt32BE(PNG_SIGNATURE.length);
  const ihdrType = image.toString("ascii", PNG_SIGNATURE.length + 4, PNG_SIGNATURE.length + 8);
  const ihdrEnd = PNG_SIGNATURE.length + 12 + ihdrDataLength;
  if (ihdrType !== "IHDR" || ihdrEnd > image.length)
  {
    throw new Error("Invalid PNG IHDR chunk");
  }

  const tail = image.subarray(ihdrEnd);
  const collector = new BufferSliceCollector(tail);
  let offset = 0;

  while (offset + 12 <= tail.length)
  {
    const dataLength = tail.readUInt32BE(offset);
    const chunkTotal = 12 + dataLength;
    if (offset + chunkTotal > tail.length)
    {
      throw new Error("Truncated PNG chunk");
    }

    const chunkType = tail.toString("ascii", offset + 4, offset + 8);
    if (chunkType === "IEND")
    {
      break;
    }
    if (chunkType === "tEXt")
    {
      const keyword = readNullTerminatedString(tail, offset + 8, offset + 8 + Math.min(dataLength, 80), "latin1").value;
      if (removedKeywords.has(keyword) === true)
      {
        collector.drop(offset, offset + chunkTotal);
      }
    }
    offset += chunkTotal;
  }

  return { ihdrEnd, tail, collector };
}

export function injectPngTextChunks(image: Buffer, entries: Record<string, string>): Buffer
{
  const entryPairs = Object.entries(entries);
  if (entryPairs.length === 0)
  {
    if (image.length < PNG_SIGNATURE.length + 12 || image.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE) === false)
    {
      throw new Error("Invalid PNG image container");
    }
    return image;
  }

  const { ihdrEnd, collector } = filterPngTextChunksAfterIhdr(image, new Set<string>(Object.keys(entries)));
  // Inserts new tEXt chunks immediately after IHDR (before IDAT) so streaming metadata readers find them without scanning pixel data.
  const newTextChunks = entryPairs.map(([ keyword, value ]) => buildPngTextChunk(keyword, value));
  return Buffer.concat([ image.subarray(0, ihdrEnd), ...newTextChunks, ...collector.collectSlices() ]);
}

export function removePngTextChunks(image: Buffer, keywords: readonly string[]): Buffer
{
  if (keywords.length === 0)
  {
    if (image.length < PNG_SIGNATURE.length + 12 || image.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE) === false)
    {
      throw new Error("Invalid PNG image container");
    }
    return image;
  }

  const { ihdrEnd, tail, collector } = filterPngTextChunksAfterIhdr(image, new Set<string>(keywords));
  const filteredTail = collector.finish();
  return filteredTail === tail ? image : Buffer.concat([ image.subarray(0, ihdrEnd), filteredTail ]);
}


/* ============================================================================
 * WebP / RIFF container primitives and lossless EXIF reader / writer (RFC 9649)
 * ============================================================================ */

export function parseWebpChunks(image: Buffer): readonly WebpChunk[] | undefined
{
  if (image.length < 12 || image.toString("ascii", 0, 4) !== "RIFF" || image.toString("ascii", 8, 12) !== "WEBP")
  {
    return undefined;
  }

  const chunks: WebpChunk[] = [];
  let offset = 12;

  while (offset + 8 <= image.length)
  {
    const fourCc = image.toString("ascii", offset, offset + 4);
    const dataSize = image.readUInt32LE(offset + 4);
    const dataEnd = offset + 8 + dataSize;
    if (dataEnd > image.length)
    {
      return undefined;
    }
    const paddingLength = dataSize & 1;
    const chunkEnd = Math.min(dataEnd + paddingLength, image.length);
    chunks.push({ fourCc, start: offset, end: chunkEnd, dataStart: offset + 8, dataSize });
    offset = dataEnd + paddingLength;
  }

  return chunks;
}

export function buildWebpChunk(fourCc: string, payload: Buffer): Buffer
{
  const header = Buffer.allocUnsafe(8);
  header.write(fourCc, 0, 4, "ascii");
  header.writeUInt32LE(payload.length, 4);
  return (payload.length & 1) === 1 ? Buffer.concat([ header, payload, Buffer.alloc(1) ]) : Buffer.concat([ header, payload ]);
}

export function buildWebpRiffOutput(chunkSlices: readonly Buffer[]): Buffer
{
  const riffHeader = Buffer.allocUnsafe(12);
  riffHeader.write("RIFF", 0, 4, "ascii");
  riffHeader.writeUInt32LE(4 + computeTotalLength(chunkSlices), 4);
  riffHeader.write("WEBP", 8, 4, "ascii");
  return Buffer.concat([ riffHeader, ...chunkSlices ]);
}

export function extractWebpExifPayload(image: Buffer): Buffer | undefined
{
  const chunks = parseWebpChunks(image);
  const exifChunk = chunks?.find(chunk => chunk.fourCc === "EXIF");
  return exifChunk === undefined ? undefined : image.subarray(exifChunk.dataStart, exifChunk.dataStart + exifChunk.dataSize);
}

export function parseWebpBitstreamDimensions(image: Buffer, chunks: readonly WebpChunk[]): WebpBitstreamDimensions | undefined
{
  const hasAlphaChunk = chunks.some(chunk => chunk.fourCc === "ALPH");
  for (const chunk of chunks)
  {
    if (chunk.fourCc === "VP8 " && chunk.dataSize >= 10)
    {
      // Verifies the VP8 key-frame start code 0x9D 0x01 0x2A before reading dimensions (RFC 6386 §9.1).
      if (image[chunk.dataStart + 3] === 0x9D && image[chunk.dataStart + 4] === 0x01 && image[chunk.dataStart + 5] === 0x2A)
      {
        const width = image.readUInt16LE(chunk.dataStart + 6) & 0x3FFF;
        const height = image.readUInt16LE(chunk.dataStart + 8) & 0x3FFF;
        return { width, height, hasAlpha: hasAlphaChunk };
      }
    }
    if (chunk.fourCc === "VP8L" && chunk.dataSize >= 5 && image[chunk.dataStart] === 0x2F)
    {
      const packedHeader = image.readUInt32LE(chunk.dataStart + 1);
      const width = (packedHeader & 0x3FFF) + 1;
      const height = ((packedHeader >>> 14) & 0x3FFF) + 1;
      const hasAlpha = hasAlphaChunk === true || ((packedHeader >>> 28) & 1) !== 0;
      return { width, height, hasAlpha };
    }
  }
  return undefined;
}

function buildSyntheticVp8xChunk(dimensions: WebpBitstreamDimensions): Buffer
{
  const payload = Buffer.alloc(10);
  payload[0] = WEBP_VP8X_EXIF_FLAG | (dimensions.hasAlpha === true ? WEBP_VP8X_ALPHA_FLAG : 0);
  payload.writeUIntLE(dimensions.width - 1, 4, 3);
  payload.writeUIntLE(dimensions.height - 1, 7, 3);
  return buildWebpChunk("VP8X", payload);
}

export function injectWebpExifPayload(image: Buffer, tiffExifBuffer: Buffer): Buffer
{
  const chunks = parseWebpChunks(image);
  if (chunks === undefined)
  {
    throw new Error("Invalid WebP image container");
  }

  let vp8xChunk: WebpChunk | undefined;
  const keptChunks: WebpChunk[] = [];
  for (const chunk of chunks)
  {
    if (chunk.fourCc === "EXIF")
    {
      continue;
    }
    if (chunk.fourCc === "VP8X" && vp8xChunk === undefined && chunk.dataSize >= 10)
    {
      vp8xChunk = chunk;
    }
    else
    {
      keptChunks.push(chunk);
    }
  }

  const outputSlices: Buffer[] = [];
  if (vp8xChunk !== undefined)
  {
    const patchedVp8x = Buffer.from(image.subarray(vp8xChunk.start, vp8xChunk.end));
    patchedVp8x[8] = image[vp8xChunk.dataStart] | WEBP_VP8X_EXIF_FLAG;
    outputSlices.push(patchedVp8x);
  }
  else
  {
    const dimensions = parseWebpBitstreamDimensions(image, chunks);
    if (dimensions === undefined)
    {
      throw new Error("Unable to determine WebP canvas dimensions for VP8X header");
    }
    outputSlices.push(buildSyntheticVp8xChunk(dimensions));
  }

  for (const chunk of keptChunks)
  {
    outputSlices.push(image.subarray(chunk.start, chunk.end));
    // Ensures an odd-sized trailing chunk gets its mandatory RIFF pad byte before the appended EXIF chunk.
    if ((chunk.dataSize & 1) === 1 && chunk.end - chunk.dataStart === chunk.dataSize)
    {
      outputSlices.push(Buffer.alloc(1));
    }
  }

  outputSlices.push(buildWebpChunk("EXIF", tiffExifBuffer));
  return buildWebpRiffOutput(outputSlices);
}


/* ============================================================================
 * GIF87a / GIF89a container primitives and Application Extension reader / writer
 * ============================================================================ */

export function isGifHeader(image: Buffer): boolean
{
  if (image.length < 13)
  {
    return false;
  }
  const signature = image.subarray(0, 6);
  return signature.equals(GIF_87A_SIGNATURE) === true || signature.equals(GIF_89A_SIGNATURE) === true;
}

export function computeGifColorTableSize(packedByte: number): number
{
  return (packedByte & 0x80) !== 0 ? 3 * (1 << ((packedByte & 0x07) + 1)) : 0;
}

export function skipGifSubBlocks(image: Buffer, startOffset: number): number
{
  let offset = startOffset;
  while (offset < image.length)
  {
    const blockSize = image[offset];
    offset += 1;
    if (blockSize === 0)
    {
      return offset;
    }
    offset += blockSize;
    if (offset > image.length)
    {
      return -1;
    }
  }
  return -1;
}

export function isGifApplicationExtension(image: Buffer, offset: number, applicationIdentifier: Buffer): boolean
{
  return offset + 3 + applicationIdentifier.length <= image.length
    && image[offset + 1] === 0xFF
    && image[offset + 2] === applicationIdentifier.length
    && image.subarray(offset + 3, offset + 3 + applicationIdentifier.length).equals(applicationIdentifier) === true;
}

export function skipGifExtensionBlock(image: Buffer, offset: number): number
{
  const isXmpExtension = isGifApplicationExtension(image, offset, GIF_XMP_APPLICATION_IDENTIFIER);
  let nextOffset = skipGifSubBlocks(image, offset + 2);
  if (nextOffset === -1)
  {
    return -1;
  }
  // Consumes a second trailing 0x00 byte emitted by Adobe's GIF XMP magic trailer when alignment stops on the first.
  if (isXmpExtension === true && nextOffset < image.length && image[nextOffset] === 0x00)
  {
    nextOffset += 1;
  }
  return nextOffset;
}

export function readGifSubBlocks(image: Buffer, startOffset: number): {
  readonly payload: Buffer;
  readonly nextOffset: number
} | undefined
{
  const chunks: Buffer[] = [];
  let offset = startOffset;
  while (offset < image.length)
  {
    const blockSize = image[offset];
    offset += 1;
    if (blockSize === 0)
    {
      return { payload: Buffer.concat(chunks), nextOffset: offset };
    }
    if (offset + blockSize > image.length)
    {
      return undefined;
    }
    chunks.push(image.subarray(offset, offset + blockSize));
    offset += blockSize;
  }
  return undefined;
}

export function encodeGifSubBlocks(payload: Buffer): Buffer
{
  const slices: Buffer[] = [];
  let offset = 0;
  while (offset < payload.length)
  {
    const chunkLength = Math.min(255, payload.length - offset);
    slices.push(Buffer.from([ chunkLength ]), payload.subarray(offset, offset + chunkLength));
    offset += chunkLength;
  }
  slices.push(Buffer.from([ 0x00 ]));
  return Buffer.concat(slices);
}

function buildGifApplicationExtensionBlock(applicationIdentifier: Buffer, payload: Buffer): Buffer
{
  return Buffer.concat([
    Buffer.from([ 0x21, 0xFF, applicationIdentifier.length ]),
    applicationIdentifier,
    encodeGifSubBlocks(payload)
  ]);
}

function skipGifImageDescriptorBlock(image: Buffer, offset: number): number
{
  const lzwDataStart = offset + 10 <= image.length ? offset + 10 + computeGifColorTableSize(image[offset + 9]) + 1 : -1;
  return lzwDataStart !== -1 && lzwDataStart <= image.length ? skipGifSubBlocks(image, lzwDataStart) : -1;
}

export function extractGifApplicationExtensionPayload(image: Buffer, applicationIdentifier: Buffer): Buffer | undefined
{
  if (isGifHeader(image) === false)
  {
    return undefined;
  }
  let offset = 13 + computeGifColorTableSize(image[10]);
  if (offset > image.length)
  {
    return undefined;
  }

  while (offset < image.length)
  {
    const introducer = image[offset];
    if (introducer === 0x3B)
    {
      return undefined;
    }
    if (introducer === 0x2C)
    {
      const nextOffset = skipGifImageDescriptorBlock(image, offset);
      if (nextOffset === -1)
      {
        return undefined;
      }
      offset = nextOffset;
      continue;
    }
    if (introducer !== 0x21 || offset + 2 > image.length)
    {
      return undefined;
    }
    if (isGifApplicationExtension(image, offset, applicationIdentifier) === true)
    {
      const subBlocks = readGifSubBlocks(image, offset + 3 + applicationIdentifier.length);
      return subBlocks === undefined ? undefined : subBlocks.payload;
    }
    const nextOffset = skipGifExtensionBlock(image, offset);
    if (nextOffset === -1)
    {
      return undefined;
    }
    offset = nextOffset;
  }

  return undefined;
}

function filterGifApplicationExtensionBlocks(image: Buffer, applicationIdentifier: Buffer): { readonly collector: BufferSliceCollector; readonly trailerOffset: number }
{
  if (isGifHeader(image) === false)
  {
    throw new Error("Invalid GIF image container");
  }
  let offset = 13 + computeGifColorTableSize(image[10]);
  if (offset > image.length)
  {
    throw new Error("Invalid GIF logical screen descriptor");
  }

  const collector = new BufferSliceCollector(image);
  let trailerOffset = image.length;

  while (offset < image.length)
  {
    const introducer = image[offset];
    if (introducer === 0x3B)
    {
      trailerOffset = offset;
      break;
    }
    if (introducer === 0x2C)
    {
      const nextOffset = skipGifImageDescriptorBlock(image, offset);
      if (nextOffset === -1)
      {
        throw new Error("Invalid GIF image descriptor block");
      }
      offset = nextOffset;
      continue;
    }
    if (introducer !== 0x21 || offset + 2 > image.length)
    {
      throw new Error("Invalid GIF extension block");
    }

    const isMatchingExtension = isGifApplicationExtension(image, offset, applicationIdentifier);
    const nextOffset = skipGifExtensionBlock(image, offset);
    if (nextOffset === -1)
    {
      throw new Error("Unterminated GIF extension block");
    }
    if (isMatchingExtension === true)
    {
      collector.drop(offset, nextOffset);
    }
    offset = nextOffset;
  }

  return { collector, trailerOffset };
}

export function injectGifApplicationExtensionBlock(image: Buffer, applicationIdentifier: Buffer, payload: Buffer): Buffer
{
  const { collector, trailerOffset } = filterGifApplicationExtensionBlocks(image, applicationIdentifier);
  collector.drop(trailerOffset, image.length);
  const prefixSlices = collector.collectSlices();
  const extensionBlock = buildGifApplicationExtensionBlock(applicationIdentifier, payload);
  const trailerSlice = trailerOffset < image.length ? image.subarray(trailerOffset) : Buffer.from([ 0x3B ]);
  const output = Buffer.concat([ ...prefixSlices, extensionBlock, trailerSlice ]);
  // Upgrades GIF87a to GIF89a so Application Extension blocks conform to the GIF89a specification.
  if (output.subarray(0, 6).equals(GIF_87A_SIGNATURE) === true)
  {
    GIF_89A_SIGNATURE.copy(output, 0);
  }
  return output;
}

export function removeGifApplicationExtensionBlock(image: Buffer, applicationIdentifier: Buffer): Buffer
{
  const { collector } = filterGifApplicationExtensionBlocks(image, applicationIdentifier);
  return collector.finish();
}


/* ============================================================================
 * ISOBMFF (AVIF & HEIF) container primitives and lossless EXIF reader / writer
 * ============================================================================ */

export function parseIsoBoxes(buffer: Buffer, start: number, end: number): IsoBox[] | undefined
{
  const boxes: IsoBox[] = [];
  let offset = start;

  while (offset < end)
  {
    if (offset + 8 > end)
    {
      return undefined;
    }
    const size32 = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    let headerSize = 8;
    let boxSize: number;

    if (size32 === 1)
    {
      const size64 = offset + 16 <= end ? readUIntSized(buffer, offset + 8, 8) : undefined;
      if (size64 === undefined)
      {
        return undefined;
      }
      boxSize = size64;
      headerSize = 16;
    }
    else
    {
      boxSize = size32 === 0 ? end - offset : size32;
    }

    if (type === "uuid")
    {
      headerSize += 16;
    }
    if (boxSize < headerSize || offset + boxSize > end)
    {
      return undefined;
    }

    boxes.push({ type, start: offset, headerSize, dataStart: offset + headerSize, end: offset + boxSize });
    offset += boxSize;
  }

  return boxes;
}

export function buildIsoBox(type: string, payloadParts: readonly Buffer[]): Buffer
{
  const header = Buffer.allocUnsafe(8);
  header.writeUInt32BE(8 + computeTotalLength(payloadParts), 0);
  header.write(type, 4, 4, "ascii");
  return Buffer.concat([ header, ...payloadParts ]);
}

export function findTopLevelBoxes(image: Buffer): TopLevelIsoBoxes | undefined
{
  const topBoxes = parseIsoBoxes(image, 0, image.length);
  if (topBoxes === undefined || topBoxes.length === 0 || topBoxes[0].type !== "ftyp")
  {
    return undefined;
  }

  let metaBox: IsoBox | undefined;
  const mdatBoxes: IsoBox[] = [];
  for (const box of topBoxes)
  {
    // Bails out on animated ISOBMFF sequences containing moov/stco/co64 chunk offset tables, or multiple meta boxes.
    if (box.type === "moov" || (box.type === "meta" && metaBox !== undefined))
    {
      return undefined;
    }
    if (box.type === "meta")
    {
      metaBox = box;
    }
    else if (box.type === "mdat")
    {
      mdatBoxes.push(box);
    }
  }

  return metaBox === undefined || metaBox.end - metaBox.dataStart < 4 ? undefined : { topBoxes, metaBox, mdatBoxes };
}

export function parsePrimaryItemId(buffer: Buffer, pitmBox: IsoBox): number | undefined
{
  if (pitmBox.end - pitmBox.dataStart < 6)
  {
    return undefined;
  }
  const idSize: 2 | 4 = buffer[pitmBox.dataStart] === 0 ? 2 : 4;
  return pitmBox.end - pitmBox.dataStart < 4 + idSize ? undefined : readUInt16Or32(buffer, pitmBox.dataStart + 4, idSize);
}

export function parseInfeBox(buffer: Buffer, infeBox: IsoBox): ParsedInfeEntry
{
  if (infeBox.type !== "infe" || infeBox.end - infeBox.dataStart < 8)
  {
    return { box: infeBox, itemId: undefined, itemType: undefined, itemTypeOffset: undefined };
  }
  const infeVersion = buffer[infeBox.dataStart];
  if (infeVersion !== 2 && infeVersion !== 3)
  {
    return { box: infeBox, itemId: undefined, itemType: undefined, itemTypeOffset: undefined };
  }
  const idSize: 2 | 4 = infeVersion === 2 ? 2 : 4;
  const headerStart = infeBox.dataStart + 4;
  if (headerStart + idSize + 6 > infeBox.end)
  {
    return { box: infeBox, itemId: undefined, itemType: undefined, itemTypeOffset: undefined };
  }
  const itemId = readUInt16Or32(buffer, headerStart, idSize);
  const itemTypeOffset = headerStart + idSize + 2;
  const itemType = buffer.toString("ascii", itemTypeOffset, itemTypeOffset + 4);
  return { box: infeBox, itemId, itemType, itemTypeOffset };
}

export function parseIinfBox(buffer: Buffer, iinfBox: IsoBox): ParsedIinf | undefined
{
  if (iinfBox.end - iinfBox.dataStart < 6)
  {
    return undefined;
  }
  const version = buffer[iinfBox.dataStart];
  const entriesStart = iinfBox.dataStart + 4 + (version === 0 ? 2 : 4);
  const infeBoxes = entriesStart <= iinfBox.end ? parseIsoBoxes(buffer, entriesStart, iinfBox.end) : undefined;
  if (infeBoxes === undefined)
  {
    return undefined;
  }
  return { version, entries: infeBoxes.map(infeBox => parseInfeBox(buffer, infeBox)) };
}

function isValidIlocFieldSize(size: number): boolean
{
  return size === 0 || size === 4 || size === 8;
}

export function parseIlocBox(buffer: Buffer, ilocBox: IsoBox): ParsedIloc | undefined
{
  if (ilocBox.end - ilocBox.dataStart < 8)
  {
    return undefined;
  }
  const version = buffer[ilocBox.dataStart];
  const offsetLengthByte = buffer[ilocBox.dataStart + 4];
  const baseOffsetIndexByte = buffer[ilocBox.dataStart + 5];
  const offsetSize = (offsetLengthByte >>> 4) & 0x0F;
  const lengthSize = offsetLengthByte & 0x0F;
  const baseOffsetSize = (baseOffsetIndexByte >>> 4) & 0x0F;
  const indexSize = version >= 1 ? (baseOffsetIndexByte & 0x0F) : 0;
  if (version > 2 || isValidIlocFieldSize(offsetSize) === false || isValidIlocFieldSize(lengthSize) === false || isValidIlocFieldSize(baseOffsetSize) === false || indexSize !== 0)
  {
    return undefined;
  }

  const idSize: 2 | 4 = version < 2 ? 2 : 4;
  const constructionMethodSize = version >= 1 ? 2 : 0;
  let cursor = ilocBox.dataStart + 6;
  if (cursor + idSize > ilocBox.end)
  {
    return undefined;
  }
  const itemCount = readUInt16Or32(buffer, cursor, idSize);
  cursor += idSize;

  const items: IlocItem[] = [];
  for (let itemIndex = 0; itemIndex < itemCount; itemIndex++)
  {
    if (cursor + idSize + constructionMethodSize + 4 + baseOffsetSize > ilocBox.end)
    {
      return undefined;
    }
    const itemId = readUInt16Or32(buffer, cursor, idSize);
    cursor += idSize;
    const constructionMethod = version >= 1 ? (buffer.readUInt16BE(cursor) & 0x0F) : 0;
    cursor += constructionMethodSize;
    const dataReferenceIndex = buffer.readUInt16BE(cursor);
    cursor += 2;
    const baseOffset = readUIntSized(buffer, cursor, baseOffsetSize);
    cursor += baseOffsetSize;
    const extentCount = buffer.readUInt16BE(cursor);
    cursor += 2;
    if (baseOffset === undefined || cursor + extentCount * (offsetSize + lengthSize) > ilocBox.end)
    {
      return undefined;
    }

    const extents: IlocExtent[] = [];
    for (let extentIndex = 0; extentIndex < extentCount; extentIndex++)
    {
      const extentOffset = readUIntSized(buffer, cursor, offsetSize);
      const extentLength = readUIntSized(buffer, cursor + offsetSize, lengthSize);
      cursor += offsetSize + lengthSize;
      if (extentOffset === undefined || extentLength === undefined)
      {
        return undefined;
      }
      extents.push({ extentOffset, extentLength });
    }
    items.push({ itemId, constructionMethod, dataReferenceIndex, baseOffset, extents });
  }

  return {
    version,
    boxFlags: buffer.readUIntBE(ilocBox.dataStart + 1, 3),
    offsetSize,
    lengthSize,
    baseOffsetSize,
    indexSize,
    items
  };
}

export function computeSerializedIlocSize(iloc: ParsedIloc, items: readonly IlocItem[]): number
{
  const idSize = iloc.version < 2 ? 2 : 4;
  const fixedItemSize = idSize + (iloc.version >= 1 ? 2 : 0) + 4 + iloc.baseOffsetSize;
  const extentByteSize = iloc.offsetSize + iloc.lengthSize;
  return items.reduce((total, item) => total + fixedItemSize + item.extents.length * extentByteSize, 14 + idSize);
}

export function serializeIlocBox(iloc: ParsedIloc, items: readonly IlocItem[]): Buffer | undefined
{
  const totalSize = computeSerializedIlocSize(iloc, items);
  const idSize: 2 | 4 = iloc.version < 2 ? 2 : 4;
  const output = Buffer.allocUnsafe(totalSize);
  output.writeUInt32BE(totalSize, 0);
  output.write("iloc", 4, 4, "ascii");
  output[8] = iloc.version;
  output.writeUIntBE(iloc.boxFlags, 9, 3);
  output[12] = ((iloc.offsetSize & 0x0F) << 4) | (iloc.lengthSize & 0x0F);
  output[13] = ((iloc.baseOffsetSize & 0x0F) << 4) | (iloc.indexSize & 0x0F);
  writeUInt16Or32(output, 14, idSize, items.length);

  let cursor = 14 + idSize;
  for (const item of items)
  {
    writeUInt16Or32(output, cursor, idSize, item.itemId);
    cursor += idSize;
    if (iloc.version >= 1)
    {
      output.writeUInt16BE(item.constructionMethod & 0x0F, cursor);
      cursor += 2;
    }
    output.writeUInt16BE(item.dataReferenceIndex, cursor);
    cursor += 2;
    if (writeUIntSized(output, cursor, iloc.baseOffsetSize, item.baseOffset) === false)
    {
      return undefined;
    }
    cursor += iloc.baseOffsetSize;
    output.writeUInt16BE(item.extents.length, cursor);
    cursor += 2;
    for (const extent of item.extents)
    {
      if (writeUIntSized(output, cursor, iloc.offsetSize, extent.extentOffset) === false || writeUIntSized(output, cursor + iloc.offsetSize, iloc.lengthSize, extent.extentLength) === false)
      {
        return undefined;
      }
      cursor += iloc.offsetSize + iloc.lengthSize;
    }
  }

  return output;
}

export function mergeByteRanges(ranges: readonly ByteRange[]): ByteRange[]
{
  if (ranges.length <= 1)
  {
    return [ ...ranges ];
  }
  const sorted = [ ...ranges ].sort((left, right) => left.start - right.start);
  const merged: ByteRange[] = [ sorted[0] ];
  for (let index = 1; index < sorted.length; index++)
  {
    const current = sorted[index];
    const last = merged[merged.length - 1];
    if (current.start <= last.end)
    {
      if (current.end > last.end)
      {
        merged[merged.length - 1] = { start: last.start, end: current.end };
      }
    }
    else
    {
      merged.push(current);
    }
  }
  return merged;
}

export function doRangesOverlap(left: ByteRange, right: ByteRange): boolean
{
  return left.start < right.end && right.start < left.end;
}

export function classifyIlocItems(parsedIloc: ParsedIloc, removedItemIds: ReadonlySet<number>, mdatBoxes: readonly IsoBox[]): ClassifiedIlocItems | undefined
{
  const keptItems: IlocItem[] = [];
  const keptFileRanges: ByteRange[] = [];
  const candidateExcisedRanges: ByteRange[] = [];

  for (const item of parsedIloc.items)
  {
    if (removedItemIds.has(item.itemId) === false)
    {
      if (item.constructionMethod === 2 || item.dataReferenceIndex !== 0)
      {
        return undefined;
      }
      keptItems.push(item);
      if (item.constructionMethod === 0)
      {
        for (const extent of item.extents)
        {
          const start = item.baseOffset + extent.extentOffset;
          keptFileRanges.push({ start, end: start + extent.extentLength });
        }
      }
    }
    else if (item.constructionMethod === 0 && item.dataReferenceIndex === 0)
    {
      for (const extent of item.extents)
      {
        if (extent.extentLength > 0)
        {
          const start = item.baseOffset + extent.extentOffset;
          candidateExcisedRanges.push({ start, end: start + extent.extentLength });
        }
      }
    }
  }

  // Excises only metadata ranges lying strictly within an mdat payload without overlapping any kept item.
  const safeExcisedRanges = candidateExcisedRanges.filter(range => mdatBoxes.some(mdatBox => range.start >= mdatBox.dataStart && range.end <= mdatBox.end) === true && keptFileRanges.some(keptRange => doRangesOverlap(range, keptRange)) === false);
  return { keptItems, excisedRanges: mergeByteRanges(safeExcisedRanges) };
}

export function mapFileOffset(oldOffset: number, metaBoxStart: number, metaSizeDelta: number, excisedRanges: readonly ByteRange[]): number
{
  let newOffset = metaBoxStart < oldOffset ? oldOffset + metaSizeDelta : oldOffset;
  for (const excisedRange of excisedRanges)
  {
    if (excisedRange.end > oldOffset)
    {
      break;
    }
    newOffset -= (excisedRange.end - excisedRange.start);
  }
  return newOffset;
}

export function rebaseIlocItems(parsedIloc: ParsedIloc, keptItems: readonly IlocItem[], metaBoxStart: number, metaSizeDelta: number, excisedRanges: readonly ByteRange[]): IlocItem[]
{
  const mapOffset = (oldOffset: number): number => mapFileOffset(oldOffset, metaBoxStart, metaSizeDelta, excisedRanges);
  return keptItems.map(item =>
  {
    if (item.constructionMethod !== 0)
    {
      return item;
    }
    if (parsedIloc.offsetSize === 0)
    {
      return { ...item, baseOffset: mapOffset(item.baseOffset) };
    }
    if (parsedIloc.baseOffsetSize === 0)
    {
      return {
        ...item,
        extents: item.extents.map(extent => ({
          extentOffset: mapOffset(extent.extentOffset),
          extentLength: extent.extentLength
        }))
      };
    }

    const newAbsoluteOffsets = item.extents.map(extent => mapOffset(item.baseOffset + extent.extentOffset));
    const firstDelta = item.extents.length === 0 ? 0 : (newAbsoluteOffsets[0] - (item.baseOffset + item.extents[0].extentOffset));
    const hasUniformShift = item.extents.every((extent, index) => (newAbsoluteOffsets[index] - (item.baseOffset + extent.extentOffset)) === firstDelta);
    if (hasUniformShift === true && item.baseOffset + firstDelta >= 0)
    {
      return { ...item, baseOffset: item.baseOffset + firstDelta };
    }
    return {
      ...item,
      baseOffset: 0,
      extents: item.extents.map((extent, index) => ({
        extentOffset: newAbsoluteOffsets[index],
        extentLength: extent.extentLength
      }))
    };
  });
}

export function rebuildMdatBox(image: Buffer, mdatBox: IsoBox, excisedRanges: readonly ByteRange[], appendedPayload?: Buffer): Buffer
{
  const mdatExcisedRanges = excisedRanges.filter(range => range.start >= mdatBox.dataStart && range.end <= mdatBox.end);
  if (mdatExcisedRanges.length === 0 && appendedPayload === undefined)
  {
    return image.subarray(mdatBox.start, mdatBox.end);
  }

  const collector = new BufferSliceCollector(image.subarray(mdatBox.dataStart, mdatBox.end));
  for (const range of mdatExcisedRanges)
  {
    collector.drop(range.start - mdatBox.dataStart, range.end - mdatBox.dataStart);
  }
  const payloadSlices = collector.collectSlices();
  if (appendedPayload !== undefined)
  {
    payloadSlices.push(appendedPayload);
  }

  // Preserves the original mdat header size (8 or 16) so the header size delta is always 0.
  const newBoxSize = mdatBox.headerSize + computeTotalLength(payloadSlices);
  if (mdatBox.headerSize === 8 && newBoxSize > 0xFFFFFFFF)
  {
    throw new Error("ISOBMFF mdat box size exceeds 32-bit limit");
  }
  const mdatHeader = Buffer.allocUnsafe(mdatBox.headerSize);
  mdatHeader.write("mdat", 4, 4, "ascii");
  if (mdatBox.headerSize === 16)
  {
    mdatHeader.writeUInt32BE(1, 0);
    mdatHeader.writeBigUInt64BE(BigInt(newBoxSize), 8);
  }
  else
  {
    mdatHeader.writeUInt32BE(newBoxSize, 0);
  }
  return Buffer.concat([ mdatHeader, ...payloadSlices ]);
}

function findPrimaryExifItemId(image: Buffer, parsedIinf: ParsedIinf, irefBox: IsoBox | undefined, primaryItemId: number | undefined): number | undefined
{
  const exifItemIds = parsedIinf.entries
    .filter(entry => entry.itemType === "Exif" && entry.itemId !== undefined)
    .map(entry => entry.itemId as number);
  if (exifItemIds.length === 0)
  {
    return undefined;
  }
  if (exifItemIds.length === 1 || irefBox === undefined || primaryItemId === undefined || irefBox.end - irefBox.dataStart < 4)
  {
    return exifItemIds[0];
  }

  const exifItemIdSet = new Set<number>(exifItemIds);
  const idSize: 2 | 4 = image[irefBox.dataStart] === 0 ? 2 : 4;
  const referenceBoxes = parseIsoBoxes(image, irefBox.dataStart + 4, irefBox.end);
  if (referenceBoxes !== undefined)
  {
    for (const referenceBox of referenceBoxes)
    {
      if (referenceBox.type !== "cdsc" || referenceBox.end - referenceBox.dataStart < idSize + 2)
      {
        continue;
      }
      const fromItemId = readUInt16Or32(image, referenceBox.dataStart, idSize);
      if (exifItemIdSet.has(fromItemId) === false)
      {
        continue;
      }
      const referenceCount = image.readUInt16BE(referenceBox.dataStart + idSize);
      const listStart = referenceBox.dataStart + idSize + 2;
      if (listStart + referenceCount * idSize > referenceBox.end)
      {
        continue;
      }
      for (let index = 0; index < referenceCount; index++)
      {
        if (readUInt16Or32(image, listStart + index * idSize, idSize) === primaryItemId)
        {
          return fromItemId;
        }
      }
    }
  }

  return exifItemIds[0];
}

export function extractIsoBmffExifPayload(image: Buffer): Buffer | undefined
{
  const topLevel = findTopLevelBoxes(image);
  const metaChildren = topLevel === undefined ? undefined : parseIsoBoxes(image, topLevel.metaBox.dataStart + 4, topLevel.metaBox.end);
  if (metaChildren === undefined)
  {
    return undefined;
  }

  const iinfBox = metaChildren.find(child => child.type === "iinf");
  const ilocBox = metaChildren.find(child => child.type === "iloc");
  const irefBox = metaChildren.find(child => child.type === "iref");
  const pitmBox = metaChildren.find(child => child.type === "pitm");
  const idatBox = metaChildren.find(child => child.type === "idat");
  const parsedIinf = iinfBox === undefined ? undefined : parseIinfBox(image, iinfBox);
  const parsedIloc = ilocBox === undefined ? undefined : parseIlocBox(image, ilocBox);
  if (parsedIinf === undefined || parsedIloc === undefined)
  {
    return undefined;
  }

  const primaryItemId = pitmBox === undefined ? undefined : parsePrimaryItemId(image, pitmBox);
  const exifItemId = findPrimaryExifItemId(image, parsedIinf, irefBox, primaryItemId);
  const exifIlocItem = exifItemId === undefined ? undefined : parsedIloc.items.find(item => item.itemId === exifItemId);
  if (exifIlocItem === undefined || exifIlocItem.dataReferenceIndex !== 0 || (exifIlocItem.constructionMethod !== 0 && exifIlocItem.constructionMethod !== 1))
  {
    return undefined;
  }
  if (exifIlocItem.constructionMethod === 1 && idatBox === undefined)
  {
    return undefined;
  }

  const baseAnchor = exifIlocItem.constructionMethod === 1 && idatBox !== undefined ? idatBox.dataStart : 0;
  const extentSlices: Buffer[] = [];
  for (const extent of exifIlocItem.extents)
  {
    const start = baseAnchor + exifIlocItem.baseOffset + extent.extentOffset;
    const end = start + extent.extentLength;
    if (start < 0 || end > image.length)
    {
      return undefined;
    }
    extentSlices.push(image.subarray(start, end));
  }

  const exifItemData = extentSlices.length === 1 ? extentSlices[0] : Buffer.concat(extentSlices);
  if (exifItemData.length < 4)
  {
    return undefined;
  }
  // Skips the 4-byte exif_tiff_header_offset prefix defined by ISO/IEC 23008-12 §A.2.1.
  const tiffStart = 4 + exifItemData.readUInt32BE(0);
  return tiffStart < exifItemData.length ? exifItemData.subarray(tiffStart) : undefined;
}

function buildExifInfeBox(itemId: number): Buffer
{
  const isLargeId = itemId > 0xFFFF;
  const idSize: 2 | 4 = isLargeId === true ? 4 : 2;
  const payload = Buffer.allocUnsafe(4 + idSize + 2 + 4 + 1);
  // Sets version 2 (16-bit ID) or 3 (32-bit ID) and hidden item flag 0x000001 per ISO/IEC 23008-12 §6.4.
  payload[0] = isLargeId === true ? 3 : 2;
  payload.writeUIntBE(1, 1, 3);
  writeUInt16Or32(payload, 4, idSize, itemId);
  payload.writeUInt16BE(0, 4 + idSize);
  payload.write("Exif", 4 + idSize + 2, 4, "ascii");
  payload[4 + idSize + 6] = 0x00;
  return buildIsoBox("infe", [ payload ]);
}

function buildIinfWithAppendedInfe(image: Buffer, iinfBox: IsoBox, parsedIinf: ParsedIinf, appendedInfeBox: Buffer): Buffer
{
  const newCount = parsedIinf.entries.length + 1;
  const outputVersion = parsedIinf.version === 0 && newCount > 0xFFFF ? 1 : parsedIinf.version;
  const countSize: 2 | 4 = outputVersion === 0 ? 2 : 4;
  const fullBoxHeader = Buffer.allocUnsafe(4 + countSize);
  fullBoxHeader[0] = outputVersion;
  image.subarray(iinfBox.dataStart + 1, iinfBox.dataStart + 4).copy(fullBoxHeader, 1);
  writeUInt16Or32(fullBoxHeader, 4, countSize, newCount);
  const existingInfeSlices = parsedIinf.entries.map(entry => image.subarray(entry.box.start, entry.box.end));
  return buildIsoBox("iinf", [ fullBoxHeader, ...existingInfeSlices, appendedInfeBox ]);
}

function buildCdscReferenceBox(fromItemId: number, toItemId: number, idSize: 2 | 4): Buffer
{
  const payload = Buffer.allocUnsafe(idSize + 2 + idSize);
  writeUInt16Or32(payload, 0, idSize, fromItemId);
  payload.writeUInt16BE(1, idSize);
  writeUInt16Or32(payload, idSize + 2, idSize, toItemId);
  return buildIsoBox("cdsc", [ payload ]);
}

function buildIrefWithCdsc(image: Buffer, irefBox: IsoBox | undefined, exifItemId: number, primaryItemId: number): Buffer
{
  const needsLargeId = exifItemId > 0xFFFF || primaryItemId > 0xFFFF;
  if (irefBox === undefined)
  {
    const idSize: 2 | 4 = needsLargeId === true ? 4 : 2;
    const header = Buffer.alloc(4);
    header[0] = needsLargeId === true ? 1 : 0;
    return buildIsoBox("iref", [ header, buildCdscReferenceBox(exifItemId, primaryItemId, idSize) ]);
  }

  const existingVersion = image[irefBox.dataStart];
  if (existingVersion === 0 && needsLargeId === true)
  {
    throw new Error("ISOBMFF iref version 0 cannot store 32-bit item identifiers");
  }
  const idSize: 2 | 4 = existingVersion === 0 ? 2 : 4;
  return buildIsoBox("iref", [
    image.subarray(irefBox.dataStart, irefBox.end),
    buildCdscReferenceBox(exifItemId, primaryItemId, idSize)
  ]);
}

function allocateNextItemId(parsedIinf: ParsedIinf, parsedIloc: ParsedIloc, primaryItemId: number): number
{
  let maxItemId = primaryItemId;
  for (const entry of parsedIinf.entries)
  {
    if (entry.itemId !== undefined && entry.itemId > maxItemId)
    {
      maxItemId = entry.itemId;
    }
  }
  for (const item of parsedIloc.items)
  {
    if (item.itemId > maxItemId)
    {
      maxItemId = item.itemId;
    }
  }
  return maxItemId + 1;
}

interface ExifMetaRebuildResult
{

  readonly metaParts: Buffer[];
  readonly ilocPartIndex: number;
  readonly metaPayloadSize: number;

}

function buildMetaBoxPartsForExifInjection(
  image: Buffer,
  metaBox: IsoBox,
  metaChildren: readonly IsoBox[],
  ilocBox: IsoBox,
  iinfBox: IsoBox,
  irefBox: IsoBox | undefined,
  parsedIinf: ParsedIinf,
  outputIloc: ParsedIloc,
  keptItems: readonly IlocItem[],
  placeholderExifItem: IlocItem,
  exifItemId: number,
  primaryItemId: number | undefined,
  isCreatingNewExifItem: boolean
): ExifMetaRebuildResult
{
  const metaParts: Buffer[] = [ image.subarray(metaBox.dataStart, metaBox.dataStart + 4) ];
  let ilocPartIndex = -1;
  let metaPayloadSize = 4;

  for (const child of metaChildren)
  {
    if (child === ilocBox)
    {
      ilocPartIndex = metaParts.length;
      metaParts.push(Buffer.alloc(0));
      metaPayloadSize += computeSerializedIlocSize(outputIloc, [ ...keptItems, placeholderExifItem ]);
    }
    else if (child === iinfBox && isCreatingNewExifItem === true)
    {
      const rebuiltIinf = buildIinfWithAppendedInfe(image, iinfBox, parsedIinf, buildExifInfeBox(exifItemId));
      metaParts.push(rebuiltIinf);
      metaPayloadSize += rebuiltIinf.length;
    }
    else if (child === irefBox && isCreatingNewExifItem === true)
    {
      const rebuiltIref = buildIrefWithCdsc(image, irefBox, exifItemId, primaryItemId as number);
      metaParts.push(rebuiltIref);
      metaPayloadSize += rebuiltIref.length;
    }
    else
    {
      const slice = image.subarray(child.start, child.end);
      metaParts.push(slice);
      metaPayloadSize += slice.length;
    }
  }

  if (isCreatingNewExifItem === true && irefBox === undefined)
  {
    const newIref = buildIrefWithCdsc(image, undefined, exifItemId, primaryItemId as number);
    metaParts.push(newIref);
    metaPayloadSize += newIref.length;
  }

  return { metaParts, ilocPartIndex, metaPayloadSize };
}

export function injectIsoBmffExifPayload(image: Buffer, tiffExifBuffer: Buffer): Buffer
{
  const topLevel = findTopLevelBoxes(image);
  const metaChildren = topLevel === undefined ? undefined : parseIsoBoxes(image, topLevel.metaBox.dataStart + 4, topLevel.metaBox.end);
  if (topLevel === undefined || metaChildren === undefined || topLevel.mdatBoxes.length === 0)
  {
    throw new Error("Unsupported or invalid ISOBMFF container");
  }

  const { topBoxes, metaBox, mdatBoxes } = topLevel;
  const iinfBox = metaChildren.find(child => child.type === "iinf");
  const ilocBox = metaChildren.find(child => child.type === "iloc");
  const irefBox = metaChildren.find(child => child.type === "iref");
  const pitmBox = metaChildren.find(child => child.type === "pitm");
  const parsedIinf = iinfBox === undefined ? undefined : parseIinfBox(image, iinfBox);
  const parsedIloc = ilocBox === undefined ? undefined : parseIlocBox(image, ilocBox);
  if (iinfBox === undefined || ilocBox === undefined || parsedIinf === undefined || parsedIloc === undefined)
  {
    throw new Error("ISOBMFF container is missing required iinf or iloc box");
  }
  if (parsedIloc.lengthSize === 0)
  {
    throw new Error("ISOBMFF container uses zero-length iloc extents");
  }

  const primaryItemId = pitmBox === undefined ? undefined : parsePrimaryItemId(image, pitmBox);
  const existingExifItemId = findPrimaryExifItemId(image, parsedIinf, irefBox, primaryItemId);
  const isCreatingNewExifItem = existingExifItemId === undefined;
  if (isCreatingNewExifItem === true && primaryItemId === undefined)
  {
    throw new Error("ISOBMFF container is missing required pitm box");
  }

  const exifItemId = existingExifItemId !== undefined ? existingExifItemId : allocateNextItemId(parsedIinf, parsedIloc, primaryItemId as number);
  const removedItemIds = existingExifItemId !== undefined ? new Set<number>([ existingExifItemId ]) : new Set<number>();
  const classifiedIloc = classifyIlocItems(parsedIloc, removedItemIds, mdatBoxes);
  if (classifiedIloc === undefined)
  {
    throw new Error("ISOBMFF container uses unsupported iloc construction method or external data reference");
  }

  // Ensures no kept file-offset item resides past the target mdat box where the new EXIF payload will be appended.
  const targetMdatBox = mdatBoxes[mdatBoxes.length - 1];
  const hasExtentPastTargetMdat = classifiedIloc.keptItems.some(item => item.constructionMethod === 0 && item.extents.some(extent => item.baseOffset + extent.extentOffset >= targetMdatBox.end));
  if (hasExtentPastTargetMdat === true)
  {
    throw new Error("ISOBMFF container has item extents located after the last mdat box");
  }

  // Prepends the mandatory 4-byte zero exif_tiff_header_offset per ISO/IEC 23008-12 §A.2.1.
  const exifItemPayload = Buffer.concat([ Buffer.alloc(4), tiffExifBuffer ]);
  const outputIloc: ParsedIloc =
    {
      ...parsedIloc,
      version: exifItemId > 0xFFFF && parsedIloc.version < 2 ? 2 : parsedIloc.version,
      offsetSize: parsedIloc.offsetSize === 0 ? 4 : parsedIloc.offsetSize
    };
  const placeholderExifItem: IlocItem =
    {
      itemId: exifItemId,
      constructionMethod: 0,
      dataReferenceIndex: 0,
      baseOffset: 0,
      extents: [ { extentOffset: 0, extentLength: exifItemPayload.length } ]
    };

  const { metaParts, ilocPartIndex, metaPayloadSize } = buildMetaBoxPartsForExifInjection(
    image,
    metaBox,
    metaChildren,
    ilocBox,
    iinfBox,
    irefBox,
    parsedIinf,
    outputIloc,
    classifiedIloc.keptItems,
    placeholderExifItem,
    exifItemId,
    primaryItemId,
    isCreatingNewExifItem
  );

  const metaSizeDelta = (8 + metaPayloadSize) - (metaBox.end - metaBox.start);
  const rebasedKeptItems = rebaseIlocItems(parsedIloc, classifiedIloc.keptItems, metaBox.start, metaSizeDelta, classifiedIloc.excisedRanges);
  const finalExifOffset = mapFileOffset(targetMdatBox.end, metaBox.start, metaSizeDelta, classifiedIloc.excisedRanges);
  const finalExifItem: IlocItem =
    {
      ...placeholderExifItem,
      extents: [ { extentOffset: finalExifOffset, extentLength: exifItemPayload.length } ]
    };

  const rebuiltIlocBuffer = serializeIlocBox(outputIloc, [ ...rebasedKeptItems, finalExifItem ]);
  if (rebuiltIlocBuffer === undefined)
  {
    throw new Error("Unable to serialize updated ISOBMFF iloc box");
  }
  metaParts[ilocPartIndex] = rebuiltIlocBuffer;

  const rebuiltMetaBox = buildIsoBox("meta", metaParts);
  const outputParts = topBoxes.map(box =>
  {
    if (box === metaBox)
    {
      return rebuiltMetaBox;
    }
    if (box === targetMdatBox)
    {
      return rebuildMdatBox(image, box, classifiedIloc.excisedRanges, exifItemPayload);
    }
    if (box.type === "mdat")
    {
      return rebuildMdatBox(image, box, classifiedIloc.excisedRanges);
    }
    return image.subarray(box.start, box.end);
  });
  return Buffer.concat(outputParts);
}
