import path from "node:path";
import fs from "node:fs";
import { buffer as streamBuffer } from "node:stream/consumers";
import { randomUUID } from "node:crypto";

import { validate } from "class-validator";
import { ForbiddenException, StreamableFile } from "@nestjs/common";
import HttpCodes from "http-codes";
import sharp from "sharp";
import heicDecode from "heic-decode";
import { pickPort } from "pick-port";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "@jest/globals";

import { paths } from "../src/paths";
import { plainToInstanceViaJSON } from "../src/utils";
import {
  AiModelModality,
  ApplicationMetadata,
  ApplicationMetadataGeneration,
  ApplicationMetadataItem,
  AssetKind,
  AssetReference,
  CommandEntity,
  ConstantsRegistry,
  ExtensionState,
  FieldLengths,
  fileWithProtocol,
  GenerationInputSlot,
  GenerationRecipe,
  Image,
  ImageEmbedding,
  ImageFeature,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageFormat,
  ImageFormats,
  ImageMetadata,
  ImageResizeRender,
  ImageSummary,
  Json,
  ManifestCapability,
  ManifestCapabilityCaptionsDetails,
  ManifestCapabilityEligibleTagsDetails,
  ManifestCapabilityId,
  ManifestEmbeddingsCapability,
  ManifestEvent,
  ManifestImageFeaturesCapability,
  ManifestImageTagsCapability,
  NumericRange,
  PromptKind,
  RepositoryMode,
  SearchFeatureComparisonOperator,
  SearchFeatureCondition,
  SearchFeatureLogicalOperator,
  SearchFeaturesResult,
  SearchFilter,
  SearchImagesOrigin,
  SearchOriginKind,
  SearchParameters,
  SearchRepositoriesOrigin,
  SearchSortingProperty,
  SearchTagsResult,
  TextualPrompt,
  toFileExtension,
  toFilePath,
  toMimeType
} from "../src/dtos/app.dtos";
import { toImageFormat } from "../src/bos";
import {
  applicationMetadataPropertyName,
  computeFormat,
  ImageMetadataAlgorithm,
  ImageMetadataType,
  jpegUserCommentId,
  jpegUserCommentName,
  readApplicationMetadata,
  readMetadata,
  removeApplicationMetadata,
  resize,
  ResizeRender,
  stripMetadata,
  writeApplicationMetadata,
  writeMetadata
} from "../src/services/utils/images";
import { ApiScope, PolicyContext } from "../src/app.guards";
import { ServiceError } from "../src/app.exceptions";
import { ImageAttachmentService } from "../src/services/app.service";
import { Base, Core, Defaults, ImageFeeder } from "./base";
import { EventEntity, ImageEventAction } from "../src/services/notifierService";
import { ChromaServerInstance, startChromaServer } from "./utils/chromaServer";
import { getPythonFilePath, pythonVersion } from "../src/services/utils/pythonWrapper";


const { OK, BAD_REQUEST, INTERNAL_SERVER_ERROR } = HttpCodes;


type ImageCase =
  {
    readonly format: ImageFormat,
    readonly fileName: string,
    readonly caption: string,
    readonly width: number,
    readonly height: number,
    readonly metadataItem?: { key: string, value: string | number }
  };

const imageFeeder = new ImageFeeder();
const EXIF_APPLICATION_METADATA_FORMATS = new Set<ImageFormat>([ ImageFormat.JPEG, ImageFormat.WEBP, ImageFormat.AVIF, ImageFormat.HEIF ]);

interface AncillaryMetadata
{

  readonly icc?: unknown;
  readonly iptc?: unknown;
  readonly xmp?: unknown;

}

function expectSameAncillaryMetadata(actualMetadata: AncillaryMetadata, expectedMetadata: AncillaryMetadata): void
{
  expect(actualMetadata.icc).toEqual(expectedMetadata.icc);
  expect(actualMetadata.iptc).toEqual(expectedMetadata.iptc);
  expect(actualMetadata.xmp).toEqual(expectedMetadata.xmp);
}

const imageCases: ImageCase[] =
  [
    {
      format: ImageFormat.PNG,
      fileName: imageFeeder.pngImageFileName,
      caption: "a painting of a man holding a gun",
      width: 1024,
      height: 1024,
      metadataItem: { key: "ColorType", value: "Palette" }
    },
    {
      format: ImageFormat.JPEG,
      fileName: imageFeeder.jpegWithJpegExtensionImageFileName,
      caption: "a statue of a bear in a bath tub",
      width: 800,
      height: 744,
      metadataItem: { key: "JFIFVersion", value: 257 }
    },
    {
      format: ImageFormat.WEBP,
      fileName: imageFeeder.webpWithoutMetadataImageFileName,
      caption: "a woman is standing in front of a table with a white table cloth",
      width: 536,
      height: 423
    },
    {
      format: ImageFormat.GIF,
      fileName: imageFeeder.gifImageFileName,
      caption: "a painting of a boat and a bird",
      width: 480,
      height: 365
    },
    {
      format: ImageFormat.AVIF,
      fileName: imageFeeder.avifFileName,
      caption: "a parrot is standing on a colorful background",
      width: 1000,
      height: 667
    },
    {
      format: ImageFormat.HEIF,
      fileName: imageFeeder.heifFileName,
      caption: "a rocky mountain with a mountain range",
      width: 640,
      height: 426,
      metadataItem: { key: "ResolutionUnit", value: "inches" }
    }
  ];

describe("Image bare", () =>
{

  const core = new Core();

  const imageFeeder = new ImageFeeder();

  beforeAll(async () =>
  {
    await Core.beforeAll();
  });

  beforeEach(async () =>
  {
    await core.beforeEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterEach(async () =>
  {
    await core.afterEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterAll(async () =>
  {
    await Core.afterAll();
  });

  interface ImageCase
  {
    fileName: string;
    exif: boolean;
    userComment: string | undefined;
    icc: boolean;
    iptc: boolean;
    xmp: boolean;
  }

  test.each(
    [
      {
        fileName: imageFeeder.pngImageFileName,
        exif: false,
        userComment: undefined,
        icc: false,
        iptc: false,
        xmp: false
      },
      {
        fileName: imageFeeder.jpegWithJpegExtensionImageFileName,
        exif: false,
        userComment: undefined,
        icc: false,
        iptc: false,
        xmp: false
      },
      {
        fileName: imageFeeder.jpegIptcImageFileName,
        exif: true,
        userComment: undefined,
        icc: false,
        iptc: true,
        xmp: true
      },
      {
        fileName: imageFeeder.jpegIccImageFileName,
        exif: true,
        userComment: undefined,
        icc: true,
        iptc: true,
        xmp: true
      },
      {
        fileName: imageFeeder.jpegUserCommentImageFileName,
        userComment: "Create a surreal photo of a gorgeous sixties retro woman in a colorful dress kissing a big robot, it s a cloudy day, day in Paris, dark pastel colors, 35mm vintage kodak photography, easynegative, detailxl, CyberRealistic_Negative, perfecteyes, perfect eyes, skin blemish, detailed skin, FRESHIDEAS Illustration 62#, dark, chiaroscuro, low-key\nNegative prompt:  bad hands, bad anatomy, ((deformed)), blurry, bad quality, worst quality, low quality, signature, text, watermark, logo, easynegative, doors, door\nSteps: 28, Sampler: DPM++ 2M Karras, CFG scale: 5.3, Seed: 2421159222, Size: 832x1216, Clip skip: 2, Created Date: 2024-09-11T10:05:18.1716636Z, Civitai resources: [{\"type\":\"checkpoint\",\"modelVersionId\":641087,\"modelName\":\"ZavyChromaXL\",\"modelVersionName\":\"v9.0\"},{\"type\":\"embed\",\"weight\":1,\"modelVersionId\":9208,\"modelName\":\"EasyNegative\",\"modelVersionName\":\"EasyNegative\"},{\"type\":\"embed\",\"weight\":1,\"modelVersionId\":539032,\"modelName\":\"Detail \\u002B\\u002B\",\"modelVersionName\":\"Overall Detail XL\"},{\"type\":\"lora\",\"weight\":0.4,\"modelVersionId\":678485,\"modelName\":\"Midjourney mimic\",\"modelVersionName\":\"v2.0\"},{\"type\":\"embed\",\"weight\":1,\"modelVersionId\":82745,\"modelName\":\"CyberRealistic Negative\",\"modelVersionName\":\"v1.0\"},{\"type\":\"lora\",\"weight\":0.2,\"modelVersionId\":129711,\"modelName\":\"Concept: Perfect Eyes\",\"modelVersionName\":\"v1.0\"},{\"type\":\"lora\",\"weight\":0.25,\"modelVersionId\":148926,\"modelName\":\"Polyhedron_all SDXL 1.0 / skin, hands, eyes (m/f)\",\"modelVersionName\":\"v1.0\"},{\"type\":\"lora\",\"weight\":0.2,\"modelVersionId\":656437,\"modelName\":\"FRESH IDEAS @ 1980s vintage fashion shoot\",\"modelVersionName\":\"v1.0\"},{\"type\":\"lora\",\"weight\":0.3,\"modelVersionId\":332071,\"modelName\":\"Zavy\\u0027s Dark Atmospheric Contrast - SDXL\",\"modelVersionName\":\"v1.0\"},{\"type\":\"embed\",\"modelVersionId\":106916,\"modelName\":\"Civitai Safe Helper\",\"modelVersionName\":\"v1.0\"}], Civitai metadata: {}",
        exif: true,
        icc: false,
        iptc: false,
        xmp: false
      },
      {
        fileName: "image-userComment-binary.jpg",
        userComment: "Screenshot",
        exif: true,
        icc: true,
        iptc: false,
        xmp: false
      },
      {
        fileName: imageFeeder.webpWithMetadataImageFileName,
        userComment: undefined,
        exif: true,
        icc: false,
        iptc: false,
        xmp: false
      },
      {
        fileName: imageFeeder.webpWithoutMetadataImageFileName,
        userComment: undefined,
        exif: false,
        icc: false,
        iptc: false,
        xmp: false
      },
      {
        fileName: imageFeeder.avifFileName,
        userComment: undefined,
        exif: false,
        icc: false,
        iptc: false,
        xmp: false
      },
      {
        fileName: imageFeeder.avifWithMetadataImageFileName,
        userComment: undefined,
        exif: true,
        icc: false,
        iptc: false,
        xmp: false
      },
      {
        fileName: imageFeeder.heifFileName,
        userComment: undefined,
        exif: true,
        icc: false,
        iptc: false,
        xmp: true
      }
    ]
  )("metadata with image '$fileName'", async (imageCase: ImageCase) =>
  {
    const imageFilePath = imageFeeder.copyImage(core.getWorkingDirectoryPath(), imageCase.fileName);
    const imageFormat = await computeFormat(imageFilePath);
    const isExifFormat = imageFormat === ImageFormat.JPEG || imageFormat === ImageFormat.WEBP || imageFormat === ImageFormat.AVIF || imageFormat === ImageFormat.HEIF;

    const originalMetadata = await readMetadata(imageFilePath);
    expect(originalMetadata.format).toBe(imageFormat);
    expect(originalMetadata.exif !== undefined).toBe(imageCase.exif);
    expect(originalMetadata.all?.userComment).toBe(imageCase.userComment);
    expect(originalMetadata.icc !== undefined).toBe(imageCase.icc);
    expect(originalMetadata.iptc !== undefined).toBe(imageCase.iptc);
    expect(originalMetadata.xmp !== undefined).toBe(imageCase.xmp);

    const key = "key";
    const value = "value";
    const innerMetadata = { [key]: value };
    const metadata = isExifFormat === true ? { [jpegUserCommentId]: JSON.stringify(innerMetadata) } : innerMetadata;
    {
      fs.writeFileSync(imageFilePath, await writeMetadata(imageFilePath, imageFormat, metadata));
      const parsedMetadata = await readMetadata(imageFilePath);
      expect(parsedMetadata.all).toBeDefined();
      const all = parsedMetadata.all!;
      if (imageFormat === ImageFormat.PNG)
      {
        expect(all[key]).toBe(value);
      }
      else if (isExifFormat === true)
      {
        expect(JSON.parse(all[jpegUserCommentName])[key]).toBe(value);
      }
    }
    {
      const buffer = fs.readFileSync(imageFilePath);
      const algorithms: {
        readonly algorithm: ImageMetadataAlgorithm;
        readonly withSharp: boolean
      }[] = imageFormat === ImageFormat.JPEG ? [
          { algorithm: ImageMetadataAlgorithm.internal, withSharp: false },
          { algorithm: ImageMetadataAlgorithm.sharp, withSharp: true }
        ]
        : [ { algorithm: ImageMetadataAlgorithm.internal, withSharp: false } ];
      for (const { algorithm, withSharp } of algorithms)
      {
        const strippedBuffer = await stripMetadata(buffer, imageFormat, algorithm);
        const parsedMetadata = await readMetadata(strippedBuffer);
        if (withSharp === false)
        {
          expect(strippedBuffer.length).toBeLessThanOrEqual(buffer.length);
        }
        if (imageFormat === ImageFormat.PNG)
        {
          expect(parsedMetadata.all).toBeDefined();
        }
        else
        {
          expect(parsedMetadata.all).toBeUndefined();
        }
        if (parsedMetadata.all !== undefined)
        {
          if (imageFormat === ImageFormat.PNG)
          {
            expect(parsedMetadata.all[key]).toBeUndefined();
          }
          else if (isExifFormat === true)
          {
            expect(parsedMetadata.all[jpegUserCommentName]).toBeUndefined();
          }
        }
        expect(parsedMetadata.exif).toBeUndefined();
        expect(parsedMetadata.icc).toBeUndefined();
        expect(parsedMetadata.iptc).toBeUndefined();
        expect(parsedMetadata.xmp).toBeUndefined();
        expect(parsedMetadata.tiffTagPhotoshop).toBeUndefined();
      }
    }
  });

  test("stripMetadata", async () =>
  {
    async function verifyLosslessStrip(originalBuffer: Buffer, imageFormat: ImageFormat, shouldVerifyPixels: boolean, isAnimated: boolean): Promise<Buffer>
    {
      const strippedBuffer = await stripMetadata(originalBuffer, imageFormat);
      expect(strippedBuffer.length).toBeLessThan(originalBuffer.length);
      await imageFeeder.verifyNoMetadata(strippedBuffer, imageFormat);
      if (shouldVerifyPixels === true)
      {
        await verifyIdenticalPixels(originalBuffer, strippedBuffer, imageFormat, isAnimated);
      }
      // Verifies the zero-copy fast path when no metadata remains.
      expect(await stripMetadata(strippedBuffer, imageFormat)).toBe(strippedBuffer);
      return strippedBuffer;
    }

    async function createBufferWithExifAndIcc(sourceImageFileName: string, targetImageFormat: ImageFormat, exifDescription: string): Promise<Buffer>
    {
      const pipeline = sharp(imageFeeder.getImageFilePath(sourceImageFileName)).withExif({ IFD0: { ImageDescription: exifDescription } }).withIccProfile("srgb");
      if (targetImageFormat === ImageFormat.PNG)
      {
        return pipeline.png().toBuffer();
      }
      else if (targetImageFormat === ImageFormat.WEBP)
      {
        return pipeline.webp().toBuffer();
      }
      else
      {
        return pipeline.avif({ effort: 0 }).toBuffer();
      }
    }

    function buildJpegApp1Segment(payload: Buffer): Buffer
    {
      const header = Buffer.alloc(4);
      header[0] = 0xFF;
      header[1] = 0xE1;
      header.writeUInt16BE(payload.length + 2, 2);
      return Buffer.concat([ header, payload ]);
    }

    function buildGifMetadataExtensions(): { commentExtension: Buffer; xmpExtension: Buffer; iccExtension: Buffer }
    {
      const commentText = Buffer.from("Secret GIF comment", "ascii");
      const commentExtension = Buffer.concat([ Buffer.from([ 0x21, 0xFE, commentText.length ]), commentText, Buffer.from([ 0x00 ]) ]);
      const xmpPayload = Buffer.from("<x:xmpmeta>Secret GIF XMP</x:xmpmeta>", "ascii");
      const magicTrailer = Buffer.alloc(258);
      magicTrailer[0] = 0x01;
      for (let byteValue = 255; byteValue >= 1; byteValue--)
      {
        magicTrailer[256 - byteValue] = byteValue;
      }
      magicTrailer[256] = 0x00;
      magicTrailer[257] = 0x00;
      const xmpExtension = Buffer.concat([ Buffer.from([ 0x21, 0xFF, 0x0B ]), Buffer.from("XMP DataXMP", "ascii"), xmpPayload, magicTrailer ]);
      const iccChunk = Buffer.from("FAKE_ICC_PROFILE", "ascii");
      const iccExtension = Buffer.concat([ Buffer.from([ 0x21, 0xFF, 0x0B ]), Buffer.from("ICCRGBG1012", "ascii"), Buffer.from([ iccChunk.length ]), iccChunk, Buffer.from([ 0x00 ]) ]);
      return { commentExtension, xmpExtension, iccExtension };
    }

    async function verifyJpegStripping(): Promise<void>
    {
      const jpegBuffer = imageFeeder.readImage(imageFeeder.jpegIccImageFileName);
      const strippedAll = await verifyLosslessStrip(jpegBuffer, ImageFormat.JPEG, false, false);
      // Verifies pixel-identical decoding on an sRGB JPEG — "imageFeeder.jpegIccImageFileName" carries a synthetic LCMS ICC profile that shifts colors when stripped
      await verifyLosslessStrip(imageFeeder.readImage(imageFeeder.jpegIptcImageFileName), ImageFormat.JPEG, true, false);

      // Verifies selective ICC and EXIF stripping.
      const strippedIccOnly = await stripMetadata(jpegBuffer, ImageFormat.JPEG, ImageMetadataAlgorithm.internal, new Set([ ImageMetadataType.ICC ]));
      const iccOnlyMetadata = await readMetadata(strippedIccOnly);
      expect(iccOnlyMetadata.icc).toBeUndefined();
      expect(iccOnlyMetadata.exif).toBeDefined();
      expect(iccOnlyMetadata.iptc).toBeDefined();
      expect(iccOnlyMetadata.xmp).toBeDefined();

      const strippedExifOnly = await stripMetadata(jpegBuffer, ImageFormat.JPEG, ImageMetadataAlgorithm.internal, new Set([ ImageMetadataType.EXIF ]));
      const exifOnlyMetadata = await readMetadata(strippedExifOnly);
      expect(exifOnlyMetadata.exif).toBeUndefined();
      expect(exifOnlyMetadata.icc).toBeDefined();
      expect(exifOnlyMetadata.xmp).toBeDefined();

      // Verifies back-to-back APP1 segments (EXIF immediately followed by XMP).
      const fakeExifApp1 = buildJpegApp1Segment(Buffer.from("Exif\0\0MM\0*\0\0\0\x08\0\0\0\0\0\0", "latin1"));
      const fakeXmpApp1 = buildJpegApp1Segment(Buffer.from("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>", "ascii"));
      const jpegBackToBackApp1 = Buffer.concat([ strippedAll.subarray(0, 2), fakeExifApp1, fakeXmpApp1, strippedAll.subarray(2) ]);
      expect((await stripMetadata(jpegBackToBackApp1, ImageFormat.JPEG)).equals(strippedAll)).toBe(true);
      const jpegWithoutXmpOnly = await stripMetadata(jpegBackToBackApp1, ImageFormat.JPEG, ImageMetadataAlgorithm.internal, new Set([ ImageMetadataType.XMP ]));
      expect(jpegWithoutXmpOnly.equals(Buffer.concat([ strippedAll.subarray(0, 2), fakeExifApp1, strippedAll.subarray(2) ]))).toBe(true);
    }

    async function verifyPngStripping(): Promise<void>
    {
      const pngWithExifAndIcc = await createBufferWithExifAndIcc(imageFeeder.pngImageFileName, ImageFormat.PNG, "Secret PNG EXIF");
      const pngWithAllMetadata = await writeMetadata(pngWithExifAndIcc, ImageFormat.PNG, { secretKey: "secretValue" });
      const beforePngMetadata = await readMetadata(pngWithAllMetadata);
      expect(beforePngMetadata.exif).toBeDefined();
      expect(beforePngMetadata.icc).toBeDefined();
      expect(beforePngMetadata.all?.secretKey).toBe("secretValue");

      const strippedPng = await verifyLosslessStrip(pngWithAllMetadata, ImageFormat.PNG, true, false);
      const afterPngMetadata = await readMetadata(strippedPng);
      expect(afterPngMetadata.all?.secretKey).toBeUndefined();
      expect(afterPngMetadata.width).toBe(beforePngMetadata.width);
      expect(afterPngMetadata.height).toBe(beforePngMetadata.height);

      // Verifies that selective ICC stripping preserves EXIF and tEXt.
      const pngWithoutIcc = await stripMetadata(pngWithAllMetadata, ImageFormat.PNG, ImageMetadataAlgorithm.internal, new Set([ ImageMetadataType.ICC ]));
      const pngWithoutIccMetadata = await readMetadata(pngWithoutIcc);
      expect(pngWithoutIccMetadata.icc).toBeUndefined();
      expect(pngWithoutIccMetadata.exif).toBeDefined();
      expect(pngWithoutIccMetadata.all?.secretKey).toBe("secretValue");
    }

    async function verifyWebpStripping(): Promise<void>
    {
      const webpBuffer = imageFeeder.readImage(imageFeeder.webpWithMetadataImageFileName);
      expect((await readMetadata(webpBuffer)).exif).toBeDefined();
      await verifyLosslessStrip(webpBuffer, ImageFormat.WEBP, true, false);

      // Verifies VP8X flag maintenance during selective EXIF stripping with ICC preserved.
      const webpWithExifAndIcc = await createBufferWithExifAndIcc(imageFeeder.webpWithoutMetadataImageFileName, ImageFormat.WEBP, "Secret WebP EXIF");
      const webpWithoutExif = await stripMetadata(webpWithExifAndIcc, ImageFormat.WEBP, ImageMetadataAlgorithm.internal, new Set([ ImageMetadataType.EXIF ]));
      const webpWithoutExifMetadata = await readMetadata(webpWithoutExif);
      expect(webpWithoutExifMetadata.exif).toBeUndefined();
      expect(webpWithoutExifMetadata.icc).toBeDefined();
      await verifyIdenticalPixels(webpWithExifAndIcc, webpWithoutExif, ImageFormat.WEBP, false);
    }

    async function verifyGifStripping(): Promise<void>
    {
      await verifyLosslessStrip(imageFeeder.readImage(imageFeeder.gifWithMetadataImageFileName), ImageFormat.GIF, true, false);

      // Verifies animated GIF stripping preserves all frames and the loop extension.
      const originalGif = imageFeeder.readImage(imageFeeder.gifImageFileName);
      const trailerIndex = originalGif.length - 1;
      expect(originalGif[trailerIndex]).toBe(0x3B);
      const { commentExtension, xmpExtension, iccExtension } = buildGifMetadataExtensions();
      const gifWithMetadata = Buffer.concat([ originalGif.subarray(0, trailerIndex), commentExtension, xmpExtension, iccExtension, Buffer.from([ 0x3B ]) ]);
      const strippedGif = await verifyLosslessStrip(gifWithMetadata, ImageFormat.GIF, true, true);
      expect(strippedGif.equals(originalGif)).toBe(true);
      const sharpGifMetadata = await sharp(strippedGif, { animated: true }).metadata();
      expect(sharpGifMetadata.pages).toBe(15);

      // Verifies that selective XMP stripping preserves Comment and ICC extensions.
      const gifWithoutXmp = await stripMetadata(gifWithMetadata, ImageFormat.GIF, ImageMetadataAlgorithm.internal, new Set([ ImageMetadataType.XMP ]));
      expect(gifWithoutXmp.equals(Buffer.concat([ originalGif.subarray(0, trailerIndex), commentExtension, iccExtension, Buffer.from([ 0x3B ]) ]))).toBe(true);
    }

    async function verifyHeifStripping(): Promise<void>
    {
      const heifBuffer = imageFeeder.readImage(imageFeeder.heifFileName);
      const beforeHeifMetadata = await readMetadata(heifBuffer);
      expect(beforeHeifMetadata.exif).toBeDefined();
      expect(beforeHeifMetadata.xmp).toBeDefined();
      await verifyLosslessStrip(heifBuffer, ImageFormat.HEIF, true, false);

      // Verifies selective EXIF and XMP stripping on HEIF.
      const heifWithoutExif = await stripMetadata(heifBuffer, ImageFormat.HEIF, ImageMetadataAlgorithm.internal, new Set([ ImageMetadataType.EXIF ]));
      const heifWithoutExifMetadata = await readMetadata(heifWithoutExif);
      expect(heifWithoutExifMetadata.exif).toBeUndefined();
      expect(heifWithoutExifMetadata.xmp).toBeDefined();

      const heifWithoutXmp = await stripMetadata(heifBuffer, ImageFormat.HEIF, ImageMetadataAlgorithm.internal, new Set([ ImageMetadataType.XMP ]));
      const heifWithoutXmpMetadata = await readMetadata(heifWithoutXmp);
      expect(heifWithoutXmpMetadata.exif).toBeDefined();
      expect(heifWithoutXmpMetadata.xmp).toBeUndefined();
    }

    async function verifyAvifStripping(): Promise<void>
    {
      const realAvifWithMetadata = imageFeeder.readImage(imageFeeder.avifWithMetadataImageFileName);
      const beforeRealAvifMetadata = await readMetadata(realAvifWithMetadata);
      expect(beforeRealAvifMetadata.exif).toBeDefined();
      expect(beforeRealAvifMetadata.all).toBeDefined();
      await verifyLosslessStrip(realAvifWithMetadata, ImageFormat.AVIF, true, false);

      const avifWithMetadata = await createBufferWithExifAndIcc(imageFeeder.avifFileName, ImageFormat.AVIF, "Secret AVIF EXIF");
      const beforeAvifMetadata = await readMetadata(avifWithMetadata);
      expect(beforeAvifMetadata.exif).toBeDefined();
      expect(beforeAvifMetadata.icc).toBeDefined();
      await verifyLosslessStrip(avifWithMetadata, ImageFormat.AVIF, true, false);

      // Verifies that selective EXIF stripping preserves ICC on AVIF.
      const avifWithoutExif = await stripMetadata(avifWithMetadata, ImageFormat.AVIF, ImageMetadataAlgorithm.internal, new Set([ ImageMetadataType.EXIF ]));
      const avifWithoutExifMetadata = await readMetadata(avifWithoutExif);
      expect(avifWithoutExifMetadata.exif).toBeUndefined();
      expect(avifWithoutExifMetadata.icc).toBeDefined();
    }

    await verifyJpegStripping();
    await verifyPngStripping();
    await verifyWebpStripping();
    await verifyGifStripping();
    await verifyHeifStripping();
    await verifyAvifStripping();

    // Verifies that malformed or truncated inputs fail safely without throwing.
    const truncatedBuffer = Buffer.from([ 0x00, 0x01, 0x02, 0x03 ]);
    for (const imageFormat of Object.values(ImageFormat))
    {
      expect(await stripMetadata(truncatedBuffer, imageFormat)).toBe(truncatedBuffer);
    }
  });

  test("applicationMetadata", async () =>
  {
    const automatic1111FilePath = path.join(core.getWorkingDirectoryPath(), `image-${randomUUID()}`);
    await imageFeeder.prepareAutomatic1111Image(automatic1111FilePath);
    const comfyUiFilePath = path.join(core.getWorkingDirectoryPath(), `image-${randomUUID()}`);
    await imageFeeder.prepareComfyUiImage(comfyUiFilePath);

    interface ApplicationMetadataCase
    {

      readonly buffer: Buffer;
      readonly isAnimated: boolean;
      readonly expectedPages?: number;

    }

    const cases: readonly ApplicationMetadataCase[] =
      [
        { buffer: imageFeeder.readImage(imageFeeder.jpegIptcImageFileName), isAnimated: false },
        { buffer: imageFeeder.readImage(imageFeeder.jpegUserCommentImageFileName), isAnimated: false },
        { buffer: imageFeeder.readImage(imageFeeder.jpegWithJpegExtensionImageFileName), isAnimated: false },
        { buffer: imageFeeder.readImage(imageFeeder.pngImageFileName), isAnimated: false },
        { buffer: fs.readFileSync(automatic1111FilePath), isAnimated: false },
        { buffer: fs.readFileSync(comfyUiFilePath), isAnimated: false },
        { buffer: imageFeeder.readImage(imageFeeder.webpWithoutMetadataImageFileName), isAnimated: false },
        { buffer: imageFeeder.readImage(imageFeeder.webpWithMetadataImageFileName), isAnimated: false },
        { buffer: imageFeeder.readImage(imageFeeder.avifFileName), isAnimated: false },
        { buffer: imageFeeder.readImage(imageFeeder.avifWithMetadataImageFileName), isAnimated: false },
        { buffer: imageFeeder.readImage(imageFeeder.heifFileName), isAnimated: false },
        { buffer: imageFeeder.readImage(imageFeeder.heicFileName), isAnimated: false },
        { buffer: imageFeeder.readImage(imageFeeder.gifImageFileName), isAnimated: true, expectedPages: 15 },
        { buffer: imageFeeder.readImage(imageFeeder.gifWithMetadataImageFileName), isAnimated: false }
      ];

    async function expectNoApplicationMetadata(candidateBuffer: Buffer, imageFormat: ImageFormat, metadata: { readonly applicationMetadata?: unknown }): Promise<void>
    {
      expect(await readApplicationMetadata(candidateBuffer, imageFormat)).toBeUndefined();
      expect(metadata.applicationMetadata).toBeUndefined();
    }

    async function verifyIdenticalPixelsAndPages(originalBuffer: Buffer, candidateBuffer: Buffer, imageFormat: ImageFormat, isAnimated: boolean, expectedPages: number | undefined): Promise<void>
    {
      await verifyIdenticalPixels(originalBuffer, candidateBuffer, imageFormat, isAnimated);
      if (expectedPages !== undefined)
      {
        expect((await sharp(candidateBuffer, { animated: true }).metadata()).pages).toBe(expectedPages);
      }
    }

    for (const { buffer, isAnimated, expectedPages } of cases)
    {
      const imageFormat = await computeFormat(buffer);
      const originalMetadata = await readMetadata(buffer);
      await expectNoApplicationMetadata(buffer, imageFormat, originalMetadata);

      const asciiApplicationMetadata = { key: "value" };
      const modifiedBuffer = await writeApplicationMetadata(buffer, imageFormat, asciiApplicationMetadata);
      const modifiedMetadata = await readMetadata(modifiedBuffer);
      expect(await readApplicationMetadata(modifiedBuffer, imageFormat)).toEqual(asciiApplicationMetadata);
      expect(modifiedMetadata.applicationMetadata).toEqual(asciiApplicationMetadata);

      if (modifiedMetadata.all !== undefined)
      {
        const modifiedMetadataAll = { ...modifiedMetadata.all };
        if (imageFormat === ImageFormat.PNG)
        {
          delete modifiedMetadataAll[applicationMetadataPropertyName];
        }
        else if (EXIF_APPLICATION_METADATA_FORMATS.has(imageFormat) === true)
        {
          delete modifiedMetadataAll["TargetPrinter"];
        }
        expect(modifiedMetadataAll).toEqual(originalMetadata.all ?? {});
      }
      else
      {
        expect(originalMetadata.all).toBeUndefined();
      }
      expectSameAncillaryMetadata(modifiedMetadata, originalMetadata);

      // We overwrite with a Unicode value and verify round-trip, pixel identity, animation frames, removal, and metadata stripping.
      const unicodeApplicationMetadata = { key: "高清" };
      const overwrittenBuffer = await writeApplicationMetadata(modifiedBuffer, imageFormat, unicodeApplicationMetadata);
      expect(await readApplicationMetadata(overwrittenBuffer, imageFormat)).toEqual(unicodeApplicationMetadata);
      expect((await readMetadata(overwrittenBuffer)).applicationMetadata).toEqual(unicodeApplicationMetadata);
      await verifyIdenticalPixelsAndPages(buffer, overwrittenBuffer, imageFormat, isAnimated, expectedPages);

      const removedBuffer = await removeApplicationMetadata(overwrittenBuffer, imageFormat);
      const removedMetadata = await readMetadata(removedBuffer);
      await expectNoApplicationMetadata(removedBuffer, imageFormat, removedMetadata);
      expect(removedMetadata.all).toEqual(originalMetadata.all);
      expectSameAncillaryMetadata(removedMetadata, originalMetadata);
      await verifyIdenticalPixelsAndPages(buffer, removedBuffer, imageFormat, isAnimated, expectedPages);

      const strippedBuffer = await stripMetadata(overwrittenBuffer, imageFormat);
      await expectNoApplicationMetadata(strippedBuffer, imageFormat, await readMetadata(strippedBuffer));
    }
  });

  test.each(imageCases)("resize image '$fileName'", async ({ fileName }) =>
  {
    const sizes = [ undefined, 100, 200 ];
    for (const requestedFormat of [ undefined, ...ImageFormats ])
    {
      for (const requestedWidth of sizes)
      {
        for (const requestedHeight of sizes)
        {
          for (const requestedRender of [ undefined, "inbox" as ResizeRender ])
          {
            const filePath = path.join(imageFeeder.imagesDirectoryPath, fileName);
            const imageMiscellaneousMetadata = await readMetadata(filePath);
            const imageFormat = await computeFormat(filePath);
            expect(imageMiscellaneousMetadata.width).toBeDefined();
            expect(imageMiscellaneousMetadata.height).toBeDefined();
            const resizedFormatAndBuffer = await resize("image", filePath, requestedFormat, requestedWidth, requestedHeight, requestedRender, undefined, undefined, undefined, undefined);
            expect(resizedFormatAndBuffer.format).toEqual(requestedFormat ?? imageFormat);
            const resizedImageMiscellaneousMetadata = await readMetadata(resizedFormatAndBuffer.buffer);
            const imageRatio = imageMiscellaneousMetadata.width! / imageMiscellaneousMetadata.height!;
            const withAndHeightDefined = requestedWidth !== undefined && requestedHeight !== undefined;
            const nodDimensionDefined = requestedWidth === undefined && requestedHeight === undefined;
            const idealRatio = withAndHeightDefined === true ? (requestedWidth / requestedHeight) : undefined;
            const expectedRatio = idealRatio === undefined ? undefined : (imageRatio >= idealRatio ? imageRatio : idealRatio);
            const expectedWidth = nodDimensionDefined === true ? imageMiscellaneousMetadata.width : (withAndHeightDefined === true ? (requestedRender === undefined ? requestedWidth : ((imageRatio >= expectedRatio! ? requestedWidth : Math.round(requestedHeight * imageRatio)))) : (requestedWidth !== undefined ? requestedWidth : Math.round(requestedHeight! * imageRatio)));
            expect(resizedImageMiscellaneousMetadata.width).toEqual(expectedWidth);
            const expectedHeight = nodDimensionDefined === true ? imageMiscellaneousMetadata.height : (withAndHeightDefined === true ? (requestedRender === undefined ? requestedHeight : ((imageRatio < expectedRatio! ? requestedHeight : Math.round(requestedWidth / imageRatio!)))) : (requestedHeight !== undefined ? requestedHeight : Math.round(requestedWidth! / imageRatio)));
            expect(resizedImageMiscellaneousMetadata.height).toEqual(expectedHeight);
          }
        }
      }
    }
  });

  async function verifyIdenticalPixels(originalBuffer: Buffer, modifiedBuffer: Buffer, imageFormat: ImageFormat, isAnimated: boolean): Promise<void>
  {
    if (imageFormat === ImageFormat.HEIF)
    {
      // We decode HEIF buffers through heic-decode because Sharp does not decode HEVC streams on all platforms.
      const decodedOriginal = await (await heicDecode.all({ buffer: originalBuffer }))[0].decode();
      const decodedModified = await (await heicDecode.all({ buffer: modifiedBuffer }))[0].decode();
      expect(Buffer.from(decodedOriginal.data).equals(Buffer.from(decodedModified.data))).toBe(true);
    }
    else
    {
      const sharpOptions = isAnimated === true ? { animated: true } : {};
      const originalPixels = await sharp(originalBuffer, sharpOptions).raw().toBuffer();
      const modifiedPixels = await sharp(modifiedBuffer, sharpOptions).raw().toBuffer();
      expect(originalPixels.equals(modifiedPixels)).toBe(true);
    }
  }

});

describe("Image with module", () =>
{

  const base = new Base(false);

  let chromaServerInstance: ChromaServerInstance;

  beforeAll(async () =>
  {
    const chromaPortNumber = await pickPort({ type: "tcp", minPort: 7000, maxPort: 8000 });
    paths.vectorDatabasePortNumber = chromaPortNumber;
    chromaServerInstance = await startChromaServer(
      {
        portNumber: chromaPortNumber,
        process:
          {
            host: "127.0.0.1",
            pythonExecutablePath: await getPythonFilePath(pythonVersion),
            persistPath: path.join(Core.testsDirectoryPath, "chroma")
          },
        shouldAllowReset: true
      }
    );
    await Base.beforeAll();
    paths.useVectorDatabase = true;
  }, Core.beforeAfterTimeoutInMilliseconds);

  beforeEach(async () =>
  {
    await base.beforeEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterEach(async () =>
  {
    try
    {
      if (base.hasModule() === true)
      {
        const extensions = await base.getExtensionController().list();
        for (const extension of extensions)
        {
          await base.getVectorDatabaseAccessor().deleteExtensionEmbeddings(extension.manifest.id);
        }
      }
    }
    finally
    {
      await base.afterEach();
    }
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterAll(async () =>
  {
    await Base.afterAll();
    if (chromaServerInstance !== undefined)
    {
      await chromaServerInstance.stop();
    }
    paths.useVectorDatabase = false;
  });

  test("search", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName);
    const fileName = base.imageFeeder.pngImageFileName;
    const imageFilePath = path.join(directoryPath, fileName);
    await base.imageFeeder.prepareComfyUiImage(imageFilePath);
    const repository = await base.prepareEmptyRepository(directoryPath);
    const withFeaturesAndTagsImageFilePath = base.imageFeeder.copyImage(directoryPath, base.imageFeeder.webpWithoutMetadataImageFileName);
    await base.waitUntilImage(repository.id, withFeaturesAndTagsImageFilePath, true);
    const otherImageFilePath = base.imageFeeder.copyImage(directoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName);
    await base.waitUntilImage(repository.id, otherImageFilePath, true);
    const image = await base.getRepositoryController().getImageByUrl(fileWithProtocol + imageFilePath);
    const withFeaturesAndTagsImage = await base.getRepositoryController().getImageByUrl(fileWithProtocol + withFeaturesAndTagsImageFilePath);
    const otherImage = await base.getRepositoryController().getImageByUrl(fileWithProtocol + otherImageFilePath);
    const extension = await base.prepareExtension();
    const otherExtension = await base.prepareExtension("other");
    const stringFeature = new ImageFeature(ImageFeatureType.IDENTITY, ImageFeatureFormat.STRING, "identity", "123456789");
    const integerFeature = new ImageFeature(ImageFeatureType.ANNOTATION, ImageFeatureFormat.INTEGER, "rating", 5);
    const floatFeature = new ImageFeature(ImageFeatureType.ANNOTATION, ImageFeatureFormat.FLOAT, "popularity", 3.14);
    const booleanFeature = new ImageFeature(ImageFeatureType.ANNOTATION, ImageFeatureFormat.BOOLEAN, "validated", false);
    const features = [ stringFeature, integerFeature, floatFeature, booleanFeature ];
    await base.getImageController().setFeatures(Base.allPolicyContext, image.id, extension.manifest.id, features);
    await base.getImageController().setFeatures(Base.allPolicyContext, image.id, otherExtension.manifest.id, features);
    await base.getImageController().setFeatures(Base.allPolicyContext, withFeaturesAndTagsImage.id, extension.manifest.id, features);
    const tags = [ "tag1", "tag2" ];
    await base.getImageController().setTags(Base.allPolicyContext, image.id, extension.manifest.id, tags);
    await base.getImageController().setTags(Base.allPolicyContext, image.id, otherExtension.manifest.id, tags);
    await base.getImageController().setTags(Base.allPolicyContext, withFeaturesAndTagsImage.id, extension.manifest.id, tags);
    const collection = await base.getCollectionController().create("name", undefined, {
      origin: new SearchRepositoriesOrigin([ repository.id ])
    });

    const imagesCount = 3;
    const withFeaturesAndTagsCount = 2;
    const onlyOne = 1;
    const zero = 0;
    const inName = { inName: true, inMetadata: false, inFeatures: false };
    const inMetadata = { inName: false, inMetadata: true, inFeatures: false };
    const inFeatures = { inName: false, inMetadata: false, inFeatures: true };
    const inAll = { inName: true, inMetadata: true, inFeatures: true };
    const inNone = { inName: false, inMetadata: false, inFeatures: false };
    const imageController = base.getImageController();
    const searchIds = imageController.searchIds.bind(imageController);
    const searchFeatures = (parameters: SearchParameters, extensionsIds?: string[]) =>
    {
      return imageController.searchFeatures.bind(imageController)(extensionsIds, parameters);
    };
    const searchTags = (parameters: SearchParameters, extensionsIds?: string[]) =>
    {
      return imageController.searchTags.bind(imageController)(extensionsIds, parameters);
    };
    const searchMediaUrl = (parameters: SearchParameters) =>
    {
      return imageController.searchMediaUrl.bind(imageController)(parameters, { format: ImageFormat.PNG });
    };
    const webServices: ((parameters: SearchParameters, extensionsIds?: string[]) => Promise<{
      items: unknown[],
      totalCount: number
    }>)[] = [ imageController.searchSummaries.bind(imageController), imageController.searchImages.bind(imageController), searchIds, searchFeatures, searchTags, searchMediaUrl ];
    for (const webService of webServices)
    {
      {
        // We assess with invalid parameters
        await expect(async () =>
        {
          await webService(SearchParameters.withSearchCriteria({ keyword: { text: "text", ...inNone } }));
        }).rejects.toThrow(new ServiceError(`The parameter 'keyword' is invalid because it contains only false properties`, BAD_REQUEST, base.badParameterCode));
        {
          // We assess with a non-existing repository
          const dummyId = "dummyId";
          await expect(async () =>
          {
            await webService(SearchParameters.withRepositoryIdAndSearchCriteria(dummyId));
          }).rejects.toThrow(new ServiceError(`The parameter 'ids' with value ['${dummyId}'] is invalid because some of those identifiers do not correspond to an existing repository`, BAD_REQUEST, base.badParameterCode));
        }
      }
      {
        // We assess with no filter
        expect((await webService({})).items.length).toBe(imagesCount);
        // We assess only with the repository identifier filter
        expect((await webService(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id))).items.length).toBe(imagesCount);
      }
      {
        for (const feature of features)
        {
          const useCases =
            [
              {
                logicalOperator: SearchFeatureLogicalOperator.AND,
                comparisonOperator: SearchFeatureComparisonOperator.DIFFERENT,
                extensionId: undefined,
                value: ConstantsRegistry.imageFeatureNullValue,
                count: withFeaturesAndTagsCount
              },
              {
                logicalOperator: SearchFeatureLogicalOperator.NOT,
                comparisonOperator: SearchFeatureComparisonOperator.DIFFERENT,
                extensionId: undefined,
                value: ConstantsRegistry.imageFeatureNullValue,
                count: onlyOne
              },
              {
                logicalOperator: SearchFeatureLogicalOperator.AND,
                comparisonOperator: SearchFeatureComparisonOperator.DIFFERENT,
                extensionId: undefined,
                value: feature.value,
                count: zero
              },
              {
                logicalOperator: SearchFeatureLogicalOperator.AND,
                comparisonOperator: SearchFeatureComparisonOperator.EQUALS,
                extensionId: undefined,
                value: typeof feature.value === "boolean" ? !feature.value : (typeof feature.value === "number" ? (feature.value + 1) : (`${feature.value}other`)),
                count: zero
              },
              {
                logicalOperator: SearchFeatureLogicalOperator.AND,
                comparisonOperator: SearchFeatureComparisonOperator.EQUALS,
                extensionId: otherExtension.manifest.id,
                value: feature.value,
                count: onlyOne
              },
              {
                logicalOperator: SearchFeatureLogicalOperator.AND,
                comparisonOperator: SearchFeatureComparisonOperator.EQUALS,
                extensionId: "inexistent",
                value: feature.value,
                count: zero
              }
            ];
          for (const useCase of useCases)
          {
            expect((await webService({
              filter:
                {
                  criteria:
                    {
                      features:
                        {
                          operator: useCase.logicalOperator,
                          conditions:
                            [
                              {
                                extensionId: useCase.extensionId,
                                format: feature.format,
                                name: feature.name,
                                operator: useCase.comparisonOperator,
                                value: useCase.value
                              }
                            ]
                        }
                    }
                }
            })).items.length).toBe(useCase.count);
          }
        }
      }
      {
        // We make sure that the image file name is searched in
        expect((await webService(SearchParameters.withSearchCriteria({ keyword: { text: fileName, ...inName } }))).items.length).toBe(onlyOne);
        expect((await webService(SearchParameters.withSearchCriteria({ keyword: { text: fileName.toUpperCase(), ...inName } }))).items.length).toBe(onlyOne);
      }
      {
        // We make sure that the image "metadata" are searched in
        const metadataKeyword = "Deflate/Inflate";
        expect((await webService(SearchParameters.withSearchCriteria({ keyword: { text: metadataKeyword, ...inMetadata } }))).items.length).toBe(onlyOne);
        expect((await webService(SearchParameters.withSearchCriteria({ keyword: { text: metadataKeyword.toUpperCase(), ...inMetadata } }))).items.length).toBe(onlyOne);
      }
      {
        // We make sure that the string-based image "features" are searched in
        expect((await webService(SearchParameters.withSearchCriteria({ keyword: { text: stringFeature.value as string, ...inFeatures } }))).items.length).toBe(withFeaturesAndTagsCount);
        expect((await webService(SearchParameters.withSearchCriteria({ keyword: { text: (stringFeature.value as string).toLowerCase(), ...inFeatures } }))).items.length).toBe(withFeaturesAndTagsCount);
        expect((await webService(SearchParameters.withSearchCriteria({ keyword: { text: "dummy" + fileName, ...inAll } }))).items.length).toBe(zero);
        // This is an edge case with an empty text
        expect((await webService(SearchParameters.withSearchCriteria({ keyword: { text: "", ...inAll } }))).items.length).toBe(imagesCount);
      }
      {
        // We assess the image "features"
        for (const feature of features)
        {
          const comparisonOperators: SearchFeatureComparisonOperator[] = Object.values(SearchFeatureComparisonOperator).filter(key => isNaN(Number(key))) as SearchFeatureComparisonOperator [];
          for (const comparisonOperator of comparisonOperators)
          {
            const condition: SearchFeatureCondition =
              {
                type: feature.type,
                format: feature.format,
                name: feature.name,
                operator: comparisonOperator,
                value: feature.value
              };
            if ((comparisonOperator === SearchFeatureComparisonOperator.CONTAINS && feature.format !== ImageFeatureFormat.STRING) || ((comparisonOperator === SearchFeatureComparisonOperator.GREATER_THAN || comparisonOperator === SearchFeatureComparisonOperator.GREATER_THAN_OR_EQUAL || comparisonOperator === SearchFeatureComparisonOperator.LESS_THAN || comparisonOperator === SearchFeatureComparisonOperator.LESS_THAN_OR_EQUAL) && feature.format !== ImageFeatureFormat.INTEGER && feature.format !== ImageFeatureFormat.FLOAT))
            {
              await expect(async () =>
              {
                await webService({
                  filter:
                    {
                      criteria:
                        {
                          features:
                            {
                              operator: SearchFeatureLogicalOperator.AND,
                              conditions: [ condition ]
                            }
                        }

                    }
                });
              }).rejects.toThrow(new ServiceError(`The '${condition.operator}' operator is not compatible with the '${condition.format}' format`, BAD_REQUEST, base.badParameterCode));
            }
            else
            {
              if (condition.operator === SearchFeatureComparisonOperator.DIFFERENT)
              {
                continue;
              }

              async function checkCondition(condition: SearchFeatureCondition)
              {
                const shouldNotMatch = condition.operator === SearchFeatureComparisonOperator.DIFFERENT || condition.operator === SearchFeatureComparisonOperator.GREATER_THAN || condition.operator === SearchFeatureComparisonOperator.LESS_THAN;
                expect((await webService(SearchParameters.withSearchCriteria({
                  features: {
                    operator: SearchFeatureLogicalOperator.AND,
                    conditions: [ condition ]
                  }
                }))).items.length).toBe(shouldNotMatch === true ? zero : withFeaturesAndTagsCount);
                expect((await webService(SearchParameters.withSearchCriteria({
                  features: {
                    operator: SearchFeatureLogicalOperator.NOT,
                    conditions: [ condition ]
                  }
                }))).items.length).toBe(shouldNotMatch === false ? onlyOne : imagesCount);
              }

              await checkCondition(condition);
              await checkCondition({
                format: condition.format,
                name: condition.name,
                operator: condition.operator,
                value: condition.value
              });
              await checkCondition({ format: condition.format, operator: condition.operator, value: condition.value });
            }
          }
        }

        // We assess with advanced image "features" requests
        expect((await webService({
          filter:
            {
              criteria:
                {
                  features:
                    {
                      operator: SearchFeatureLogicalOperator.OR,
                      conditions:
                        [
                          {
                            format: stringFeature.format,
                            operator: SearchFeatureComparisonOperator.EQUALS,
                            value: stringFeature.value
                          }
                        ],
                      features:
                        {
                          operator: SearchFeatureLogicalOperator.OR,
                          conditions:
                            [
                              {
                                format: integerFeature.format,
                                operator: SearchFeatureComparisonOperator.EQUALS,
                                value: integerFeature.value
                              },
                              {
                                format: floatFeature.format,
                                operator: SearchFeatureComparisonOperator.GREATER_THAN,
                                value: floatFeature.value
                              }
                            ]
                        }
                    }
                }
            }
        })).items.length).toBe(withFeaturesAndTagsCount);
        expect((await webService(
          {
            filter:
              {
                criteria:
                  {
                    features:
                      {
                        operator: SearchFeatureLogicalOperator.AND,
                        conditions:
                          [
                            {
                              format: stringFeature.format,
                              operator: SearchFeatureComparisonOperator.EQUALS,
                              value: stringFeature.value
                            },
                            {
                              format: integerFeature.format,
                              operator: SearchFeatureComparisonOperator.EQUALS,
                              value: integerFeature.value
                            }
                          ]
                      }
                  }
              }
          })).items.length).toBe(zero);
        expect((await webService(
          {
            filter:
              {
                criteria:
                  {
                    features:
                      {
                        operator: SearchFeatureLogicalOperator.NOT,
                        conditions:
                          [
                            {
                              format: stringFeature.format,
                              operator: SearchFeatureComparisonOperator.EQUALS,
                              value: stringFeature.value
                            }
                          ]
                      }

                  }
              }
          })).items.length).toBe(onlyOne);
      }
      {
        // We add a repository and an image on it
        const { repository: newRepository } = await base.prepareRepositoryWithImage(base.imageFeeder.webpWithoutMetadataImageFileName, "new");
        expect((await webService(new SearchParameters(new SearchFilter(undefined, new SearchRepositoriesOrigin([ repository.id, newRepository.id ]))))).items.length).toBe(imagesCount + 1);
        expect((await webService(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id))).items.length).toBe(imagesCount);
        expect((await webService(new SearchParameters(new SearchFilter(undefined, new SearchImagesOrigin([ image.id ]))))).items.length).toBe(onlyOne);
        await base.getRepositoryController().delete(newRepository.id);
      }
      {
        // We assess via a collection
        expect((await webService(new SearchParameters(undefined, collection.id))).items.length).toBe(imagesCount);
      }
      if (webService === searchIds || webService === searchFeatures || webService === searchTags)
      {
        const extractId = (object: any): string | undefined =>
        {
          return typeof object === "string" ? object : ("id" in object ? object.id as string : undefined);
        };
        const extensionIdsArray = [ [ extension.manifest.id ], [], undefined ];
        for (const extensionIds of extensionIdsArray)
        {
          const searchParameters: SearchParameters =
            {
              filter:
                {
                  sorting: { property: SearchSortingProperty.ImportDate, isAscending: true }
                }
            };
          const rawResult = await webService(searchParameters, extensionIds);
          expect(rawResult.totalCount).toEqual(imagesCount);
          const items = rawResult.items;
          expect(items.length).toEqual(imagesCount);
          expect(extractId(items[0])).toEqual(image.id);
          expect(extractId(items[1])).toEqual(withFeaturesAndTagsImage.id);
          expect(extractId(items[2])).toEqual(otherImage.id);
          if (webService !== searchIds)
          {
            const result: SearchFeaturesResult | SearchTagsResult = rawResult as SearchFeaturesResult | SearchTagsResult;
            if (webService === searchFeatures)
            {
              const extensionFeatures = features.map(attribute =>
              {
                return { ...attribute, id: extension.manifest.id };
              });
              const otherExtensionFeatures = features.map(attribute =>
              {
                return { ...attribute, id: otherExtension.manifest.id };
              });
              expect(result.items[0].attribute).toEqual((extensionIds === undefined || extensionIds.length === 0) ? extensionFeatures.concat(otherExtensionFeatures) : extensionFeatures);
              expect(result.items[1].attribute).toEqual(extensionFeatures);
            }
            if (webService === searchTags)
            {
              const extensionTags = tags.map(attribute =>
              {
                return { value: attribute, id: extension.manifest.id };
              });
              const otherExtensionTags = tags.map(attribute =>
              {
                return { value: attribute, id: otherExtension.manifest.id };
              });
              expect(result.items[0].attribute).toEqual((extensionIds === undefined || extensionIds.length === 0) ? extensionTags.concat(otherExtensionTags) : extensionTags);
              expect(result.items[1].attribute).toEqual(extensionTags);
            }
            expect(result.items[2].attribute).toEqual([]);
          }
        }
      }
    }
  }, base.largeTimeoutInMilliseconds);

  test("get", async () =>
  {
    {
      // We assess with invalid parameters
      const inexistentId = "inexistentId";
      await expect(async () =>
      {
        await base.getImageController().get(inexistentId);
      }).rejects.toThrow(new ServiceError(`The parameter 'id' with value '${inexistentId}' is invalid because there is no image with that identifier`, BAD_REQUEST, base.badParameterCode));
    }
    {
      // We assess with valid parameters
      const { image: entity } = await base.prepareRepositoryWithImage(base.imageFeeder.jpegWithJpegExtensionImageFileName);
      const returnedEntity = await base.getImageController().get(entity.id);
      expect(returnedEntity).toBeDefined();
      expect(returnedEntity.id).toEqual(entity.id);
    }
  });

  test("getReferences", async () =>
  {
    const imageController = base.getImageController();
    const repositoryController = base.getRepositoryController();

    {
      // We assess with an unknown image identifier
      const inexistentImageId = randomUUID();
      await expect(async () =>
      {
        await imageController.getReferences(inexistentImageId);
      }).rejects.toThrow(base.createInvalidIdError(inexistentImageId, "there is no image with that identifier"));
    }

    const extension = await base.prepareExtension();
    const extensionId = extension.manifest.id;
    const { repository, images: [ sourceImage, unrelatedImage ] } = await base.prepareRepositoryWithImages([ base.imageFeeder.pngImageFileName, base.imageFeeder.gifImageFileName ]);
    const imageBytes = base.imageFeeder.readImage(base.imageFeeder.pngImageFileName);
    const modelId = "reference-model";
    const recipeSource = "picteus";

    async function storeTestImage(name: string, parentId?: string): Promise<Image>
    {
      return await repositoryController.storeImage(
        repository.id,
        name,
        undefined,
        undefined,
        undefined,
        parentId,
        undefined,
        undefined,
        imageBytes
      );
    }

    function createJsonRecipeFeature(promptText: string, inputAssets: string[], featureName?: string): ImageFeature
    {
      const recipe = new GenerationRecipe(
        1,
        [ modelId ],
        new TextualPrompt(promptText),
        undefined,
        undefined,
        recipeSource,
        inputAssets
      );
      return new ImageFeature(ImageFeatureType.RECIPE, ImageFeatureFormat.JSON, featureName, JSON.stringify(recipe));
    }

    async function verifyReferences(
      imageId: string,
      expectedChildImageIds: string[],
      expectedRecipeReferencingImageIds: string[]
    ): Promise<void>
    {
      const references = await imageController.getReferences(imageId);
      expect(references.childImageIds).toHaveLength(expectedChildImageIds.length);
      expect(new Set(references.childImageIds)).toEqual(new Set(expectedChildImageIds));
      expect(references.recipeReferencingImageIds).toHaveLength(expectedRecipeReferencingImageIds.length);
      expect(new Set(references.recipeReferencingImageIds)).toEqual(new Set(expectedRecipeReferencingImageIds));
      expect(references.generationJobIds).toEqual([]);
    }

    {
      // We verify an image with no children, no referencing recipes, and no generation jobs returns empty lists
      await verifyReferences(sourceImage.id, [], []);
    }

    const childImage = await storeTestImage("child-image", sourceImage.id);

    {
      // We verify childImageIds tracks parentId references independently from recipes and generation jobs
      await verifyReferences(sourceImage.id, [ childImage.id ], []);
      await verifyReferences(childImage.id, [], []);
    }

    {
      // We verify recipeReferencingImageIds tracks JSON recipe inputAssets with distinctness and ignores prompt-only mentions
      const recipeOnlyImage = await storeTestImage("recipe-only-image");
      await imageController.setFeatures(
        Base.allPolicyContext,
        recipeOnlyImage.id,
        extensionId,
        [
          createJsonRecipeFeature("Primary upscale", [ sourceImage.id, sourceImage.id ], "primary"),
          createJsonRecipeFeature("Secondary upscale", [ sourceImage.id, sourceImage.id ], "secondary")
        ]
      );
      await imageController.setFeatures(
        Base.allPolicyContext,
        unrelatedImage.id,
        extensionId,
        [ createJsonRecipeFeature(`Mentions ${sourceImage.id} in prompt text only`, [ unrelatedImage.id ]) ]
      );

      await verifyReferences(sourceImage.id, [ childImage.id ], [ recipeOnlyImage.id ]);

      // We attach a referencing JSON recipe to childImage as well and verify both childImageIds and recipeReferencingImageIds reflect it
      await imageController.setFeatures(
        Base.allPolicyContext,
        childImage.id,
        extensionId,
        [ createJsonRecipeFeature("Refine", [ sourceImage.id ]) ]
      );

      await verifyReferences(sourceImage.id, [ childImage.id ], [ childImage.id, recipeOnlyImage.id ]);
      await verifyReferences(unrelatedImage.id, [], [ unrelatedImage.id ]);
    }
  });

  test("modify", async () =>
  {
    const { image } = await base.prepareRepositoryWithImage(base.imageFeeder.jpegWithJpegExtensionImageFileName);
    {
      // We assess with an invalid image
      await expect(async () =>
      {
        await base.getImageController().modify(image.id, Buffer.from("dummy"));
      }).rejects.toThrow(new ServiceError("The provided file is not a supported image. Reason: 'Unable to parse the image metadata. Reason: 'Input buffer contains unsupported image format''", BAD_REQUEST, base.badParameterCode));
    }
    {
      // We assess with a too-large image
      await expect(async () =>
      {
        await base.getImageController().modify(image.id, Buffer.alloc(base.imageMaximumBinaryWeightInBytes + 1));
      }).rejects.toThrow(new ServiceError(`The provided image exceeds the maximum allowed binary weight of ${base.imageMaximumBinaryWeightInBytes} bytes`, BAD_REQUEST, base.badParameterCode));
    }
    {
      // We assess with valid parameters
      const buffer = base.imageFeeder.readImage(base.imageFeeder.jpegWithJpgExtensionImageFileName);
      const modifiedImage = await base.getImageController().modify(image.id, buffer);
      expect(modifiedImage.sizeInBytes).toEqual(buffer.length);
      const modifiedBuffer = fs.readFileSync(toFilePath(image.url));
      expect(modifiedBuffer).toEqual(buffer);
    }
    {
      // We assess with an image with a different format
      const newImageFilePath = path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.pngImageFileName);
      const newImageFormat = await computeFormat(newImageFilePath);
      await expect(async () =>
      {
        await base.getImageController().modify(image.id, fs.readFileSync(newImageFilePath));
      }).rejects.toThrow(new ServiceError(`Cannot change the image format '${image.format}' into '${newImageFormat}'`, BAD_REQUEST, base.badParameterCode));
    }
  });

  test("delete", async () =>
  {
    const extension = await base.prepareExtension();
    const { image } = await base.prepareRepositoryWithImage(base.imageFeeder.jpegWithJpegExtensionImageFileName);
    await base.getImageController().setTags(Base.allPolicyContext, image.id, extension.manifest.id, [ "tag" ]);
    await base.getImageController().setFeatures(Base.allPolicyContext, image.id, extension.manifest.id, [ new ImageFeature(ImageFeatureType.CAPTION, ImageFeatureFormat.STRING, "name", "string") ]);
    await base.getImageController().setEmbeddings(Base.allPolicyContext, image.id, extension.manifest.id, [ new ImageEmbedding("default", [ 1, 2, 3 ]) ]);
    const filter =
      {
        criteria: { formats: [ ImageFormat.PNG ] },
        origin:
          {
            kind: SearchOriginKind.Images,
            ids: [ image.id ]
          }
      };
    const collection = await base.getCollectionController().create("name", undefined, filter);

    {
      // We assess with an inexistent image
      const inexistentImageId = randomUUID();
      await expect(async () =>
      {
        await base.getImageController().delete(inexistentImageId);
      }).rejects.toThrow(new ServiceError(`The parameter 'id' with value '${inexistentImageId}' is invalid because there is no image with that identifier`, BAD_REQUEST, base.badParameterCode));
    }
    {
      // We assess with an existing image, omitting shouldDeleteFile (defaults to false)
      const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.Deleted, undefined, true);
      await base.getImageController().delete(image.id);
      expect(fs.existsSync(toFilePath(image.url))).toEqual(true);
      await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.Deleted, { id: image.id });
      expect((await base.getImageController().searchSummaries({})).items.length).toBe(0);
      expect((await base.getRegularDatabaseProvider().imageMetadata.findMany()).length).toBe(0);
      expect((await base.getRegularDatabaseProvider().imageTag.findMany()).length).toBe(0);
      expect((await base.getRegularDatabaseProvider().imageFeature.findMany()).length).toBe(0);
      expect((await base.getVectorDatabaseAccessor().getEmbeddings(image.id, extension.manifest.id)).length).toBe(0);
      {
        // We check that the image has been removed from the collection, leaving the rest of the filter intact
        const updatedCollection = await base.getCollectionController().get(collection.id);
        expect(updatedCollection.filter.origin?.ids).toEqual([]);
        expect(updatedCollection.filter.criteria).toEqual(filter.criteria);
      }
    }
    {
      // We assess with an existing image with shouldDeleteFile set to true
      const { image: otherImage } = await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName, "other");
      await base.getImageController().delete(otherImage.id, true);
      expect(fs.existsSync(toFilePath(otherImage.url))).toEqual(false);
      expect((await base.getImageController().searchSummaries({})).items.length).toBe(0);
    }
  });

  test("download", async () =>
  {
    const invalidResizeStripError = base.createInvalidParameterError("stripMetadata", false, "it must be set to 'true' when the 'width' or 'height' parameter is defined");
    const invalidFormatStripError = base.createInvalidParameterError("stripMetadata", false, "it must be set to 'true' when the 'format' parameter is different from the original image format");

    function verifyDownloadHeaders(streamableFile: StreamableFile, summary: ImageSummary, expectedImageFormat: ImageFormat): void
    {
      const expectedFileName = summary.name.substring(0, summary.name.lastIndexOf(".") + 1) + toFileExtension(expectedImageFormat);
      base.verifyStreamableFileHeaders(streamableFile, expectedFileName, toMimeType(expectedImageFormat));
    }

    async function verifyStrippedDownloadMetadata(downloadedBuffer: Buffer, targetImageFormat: ImageFormat, metadataKey: string): Promise<void>
    {
      const parsedMetadata = await base.imageFeeder.verifyNoMetadata(downloadedBuffer, targetImageFormat);
      if (targetImageFormat === ImageFormat.PNG)
      {
        expect(parsedMetadata.all).toBeDefined();
        expect(parsedMetadata.all![metadataKey]).toBeUndefined();
      }
    }

    async function verifyCustomImageMetadata(downloadedBuffer: Buffer, targetImageFormat: ImageFormat, hasDifferentFormat: boolean, isResizeRequired: boolean, shouldStripMetadata: boolean, metadataKey: string, metadataValue: string): Promise<void>
    {
      if (hasDifferentFormat === true || isResizeRequired === true || shouldStripMetadata === true)
      {
        await verifyStrippedDownloadMetadata(downloadedBuffer, targetImageFormat, metadataKey);
        return;
      }
      const parsedMetadata = await readMetadata(downloadedBuffer);
      expect(parsedMetadata.all).toBeDefined();
      const allMetadata = parsedMetadata.all!;
      if (targetImageFormat === ImageFormat.JPEG)
      {
        expect(JSON.parse(allMetadata[jpegUserCommentName])[metadataKey]).toBe(metadataValue);
      }
      else if (targetImageFormat === ImageFormat.PNG)
      {
        expect(allMetadata[metadataKey]).toBe(metadataValue);
      }
    }

    async function verifyFullDownloadMatrix(summary: ImageSummary, originalBuffer: Buffer, metadataKey: string, metadataValue: string): Promise<void>
    {
      const originalImageFormat = toImageFormat(summary.format);
      const shouldStripMetadataOptions: (boolean | undefined)[] = [ undefined, true, false ];
      const requestedImageFormats: (ImageFormat | undefined)[] = [ undefined, ImageFormat.PNG, ImageFormat.JPEG, ImageFormat.WEBP ];
      const requestedSizes: (number | undefined)[] = [ undefined, 100, 200 ];
      const requestedRenders: (ImageResizeRender | undefined)[] = [ undefined, ImageResizeRender.Inbox, ImageResizeRender.Outbox ];

      for (const shouldStripMetadataOption of shouldStripMetadataOptions)
      {
        for (const requestedImageFormat of requestedImageFormats)
        {
          for (const requestedWidth of requestedSizes)
          {
            for (const requestedHeight of requestedSizes)
            {
              for (const requestedRender of requestedRenders)
              {
                const shouldStripMetadata = shouldStripMetadataOption === true;
                const isResizeRequired = requestedWidth !== undefined || requestedHeight !== undefined;
                if (isResizeRequired === true && shouldStripMetadata === false)
                {
                  await expect(() => base.getImageController().download(summary.id, requestedImageFormat, requestedWidth, requestedHeight, requestedRender, shouldStripMetadataOption)).rejects.toThrow(invalidResizeStripError);
                  continue;
                }
                const hasDifferentFormat = requestedImageFormat !== undefined && requestedImageFormat !== originalImageFormat;
                if (hasDifferentFormat === true && shouldStripMetadata === false)
                {
                  await expect(() => base.getImageController().download(summary.id, requestedImageFormat, requestedWidth, requestedHeight, requestedRender, shouldStripMetadataOption)).rejects.toThrow(invalidFormatStripError);
                  continue;
                }
                const streamableFile = await base.getImageController().download(summary.id, requestedImageFormat, requestedWidth, requestedHeight, requestedRender, shouldStripMetadataOption);
                const targetImageFormat = requestedImageFormat ?? originalImageFormat;
                verifyDownloadHeaders(streamableFile, summary, targetImageFormat);
                const downloadedBuffer = await streamBuffer(streamableFile.getStream());
                if (hasDifferentFormat === false)
                {
                  expect(downloadedBuffer.length).toBeLessThanOrEqual(originalBuffer.length);
                }
                if (shouldStripMetadata === false && hasDifferentFormat === false)
                {
                  expect(downloadedBuffer.equals(originalBuffer)).toBe(true);
                }
                await verifyCustomImageMetadata(downloadedBuffer, targetImageFormat, hasDifferentFormat, isResizeRequired, shouldStripMetadata, metadataKey, metadataValue);
              }
            }
          }
        }
      }
    }

    async function verifyAllTargetCodecDownloads(summary: ImageSummary, metadataKey: string): Promise<void>
    {
      const originalImageFormat = toImageFormat(summary.format);
      for (const targetImageFormat of Object.values(ImageFormat))
      {
        if (targetImageFormat !== originalImageFormat)
        {
          await expect(() => base.getImageController().download(summary.id, targetImageFormat, undefined, undefined, undefined, false)).rejects.toThrow(invalidFormatStripError);
        }
        const streamableFile = await base.getImageController().download(summary.id, targetImageFormat, 50, 50, ImageResizeRender.Inbox, true);
        verifyDownloadHeaders(streamableFile, summary, targetImageFormat);
        const downloadedBuffer = await streamBuffer(streamableFile.getStream());
        expect(downloadedBuffer.length).toBeGreaterThan(0);
        await verifyStrippedDownloadMetadata(downloadedBuffer, targetImageFormat, metadataKey);
      }
    }

    async function verifyCodecStripMetadataDownload(summary: ImageSummary, originalBuffer: Buffer, metadataKey: string): Promise<void>
    {
      const originalImageFormat = toImageFormat(summary.format);
      await expect(() => base.getImageController().download(summary.id, undefined, 50, undefined, undefined, false)).rejects.toThrow(invalidResizeStripError);
      const shouldStripMetadataOptions: (boolean | undefined)[] = [ undefined, false, true ];
      for (const shouldStripMetadataOption of shouldStripMetadataOptions)
      {
        const shouldStripMetadata = shouldStripMetadataOption === true;
        const streamableFile = await base.getImageController().download(summary.id, undefined, undefined, undefined, undefined, shouldStripMetadataOption);
        verifyDownloadHeaders(streamableFile, summary, originalImageFormat);
        const downloadedBuffer = await streamBuffer(streamableFile.getStream());
        if (shouldStripMetadata === false)
        {
          // Verifies that pass-through downloads stream original bytes identically.
          expect(downloadedBuffer.equals(originalBuffer)).toBe(true);
        }
        else
        {
          // Verifies that stripped downloads shrink the payload and remove all metadata blocks.
          expect(downloadedBuffer.length).toBeLessThan(originalBuffer.length);
          await verifyStrippedDownloadMetadata(downloadedBuffer, originalImageFormat, metadataKey);
        }
      }
    }

    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const metadataKey = "key";
    const metadataValue = "value";
    const customMetadata: Record<string, string> = { [metadataKey]: metadataValue };
    const pngImageFilePath = base.imageFeeder.copyImage(directoryPath, base.imageFeeder.pngImageFileName);
    await base.imageFeeder.writeImageMetadata(pngImageFilePath, ImageFormat.PNG, customMetadata);
    const jpegImageFilePath = base.imageFeeder.copyImage(directoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName);
    await base.imageFeeder.writeImageMetadata(jpegImageFilePath, ImageFormat.JPEG, { [jpegUserCommentId]: JSON.stringify(customMetadata) });
    // We copy fixture images with embedded metadata for codecs that do not support synthetic metadata writing yet.
    base.imageFeeder.copyImages(directoryPath, [ base.imageFeeder.webpWithMetadataImageFileName, base.imageFeeder.gifWithMetadataImageFileName, base.imageFeeder.avifWithMetadataImageFileName, base.imageFeeder.heifFileName ]);
    await base.prepareEmptyRepository(directoryPath);

    const summaries = (await base.getImageController().searchSummaries({})).items;
    for (const summary of summaries)
    {
      const originalBuffer = fs.readFileSync(toFilePath(summary.url));
      const originalImageFormat = toImageFormat(summary.format);
      if (originalImageFormat === ImageFormat.PNG || originalImageFormat === ImageFormat.JPEG)
      {
        await verifyFullDownloadMatrix(summary, originalBuffer, metadataKey, metadataValue);
      }
      else
      {
        await verifyCodecStripMetadataDownload(summary, originalBuffer, metadataKey);
      }
      // We verify that every source codec can be downloaded into every available target codec with stripMetadata enabled.
      await verifyAllTargetCodecDownloads(summary, metadataKey);
    }
  }, base.largeTimeoutInMilliseconds);

  test.each(imageCases)("metadata with image=$fileName", async ({ fileName, metadataItem }: ImageCase) =>
  {
    const { image } = await base.prepareRepositoryWithImage(fileName);
    const metadata = await base.getImageController().getMetadata(image.id);
    if (metadataItem === undefined)
    {
      expect(metadata.all).toBeUndefined();
    }
    else
    {
      expect(metadata.all).toBeDefined();
      const allMetadata = JSON.parse(metadata.all!);
      console.dir(allMetadata);
      expect(allMetadata[metadataItem.key]).toEqual(metadataItem.value);
    }
  });

  test("features", async () =>
  {
    const { image, extensionId } = await preparedRepositoryAndExtension();
    const imageId = image.id;
    const name = "name";
    const imageFeature = new ImageFeature(ImageFeatureType.CAPTION, ImageFeatureFormat.STRING, name, "value");

    {
      // We assess with invalid parameters
      {
        // We assess with a non-existing extension
        const nonExistingId = "non-existing-id";
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, nonExistingId, [ imageFeature ]);
        }).rejects.toThrow(new ServiceError(`The parameter 'extensionId' with value '${nonExistingId}' is invalid because that extension is not installed`, BAD_REQUEST, base.badParameterCode));
      }
      {
        // We assess with too many features
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, Array(32 + 1).fill(imageFeature));
        }).rejects.toThrow(new ServiceError("The features exceeds the maximum amount of items, which is 32", BAD_REQUEST, base.badParameterCode));
      }
      {
        // We assess with a feature with an empty name
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(ImageFeatureType.CAPTION, ImageFeatureFormat.STRING, "", "value") ]);
        }).rejects.toThrow(new ServiceError("The parameter '[0].name' with value '' is invalid because it is empty", BAD_REQUEST, base.badParameterCode));
      }
      {
        // We assess with a feature with an empty value
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(ImageFeatureType.CAPTION, ImageFeatureFormat.STRING, name, "") ]);
        }).rejects.toThrow(new ServiceError("The parameter '[0].value' with value '' is invalid because it is empty", BAD_REQUEST, base.badParameterCode));
      }
      {
        // We assess with a too long value
        const maximumCharactersCount = 512 * 1_024;
        const errors = await validate(plainToInstanceViaJSON(ImageFeature, new ImageFeature(ImageFeatureType.CAPTION, ImageFeatureFormat.STRING, name, "a".repeat(maximumCharactersCount + 1))));
        expect(errors.length).toEqual(1);
        const validationError = errors[0];
        expect(validationError.property).toEqual("value");
        expect(validationError.constraints).toBeDefined();
        expect(validationError.constraints!.typeBasedValidator).toEqual("value must be shorter than or equal to " + maximumCharactersCount + " characters");
      }
      {
        {
          // We assess with a mismatching "integer", "float", "boolean" and "string"
          const cases =
            [
              { type: ImageFeatureFormat.INTEGER, value: "notInteger", errorSuffix: "an integer" },
              { type: ImageFeatureFormat.FLOAT, value: "notFloat", errorSuffix: "a float" },
              { type: ImageFeatureFormat.BOOLEAN, value: "notBoolean", errorSuffix: "a boolean" },
              { type: ImageFeatureFormat.STRING, value: 3.14, errorSuffix: "a string" }
            ];
          for (const aCase of cases)
          {
            await expect(async () =>
            {
              await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(ImageFeatureType.ANNOTATION, aCase.type, undefined, aCase.value) ]);
            }).rejects.toThrow(new ServiceError(`The parameter '[0].value' is invalid because it should be ${aCase.errorSuffix}`, BAD_REQUEST, base.badParameterCode));
          }
        }

        // We assess with a mismatching between the "type" and the "format" for the "caption" type
        for (const featureFormat of [ ImageFeatureFormat.JSON, ImageFeatureFormat.XML, ImageFeatureFormat.BINARY ])
        {
          await expect(async () =>
          {
            await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(ImageFeatureType.CAPTION, featureFormat, undefined, "dummyAttachment") ]);
          }).rejects.toThrow(new ServiceError(`The parameter '[0].format' with value '${featureFormat}' is invalid because it should be one of ['string', 'markdown', 'html'] when the feature type is 'caption'`, BAD_REQUEST, base.badParameterCode));
        }
      }

      // We assess with a mismatching between the "type" and the "format" for the "description" and "comment" types
      for (const type of [ ImageFeatureType.DESCRIPTION, ImageFeatureType.COMMENT ])
      {
        for (const featureFormat of [ ImageFeatureFormat.JSON, ImageFeatureFormat.XML, ImageFeatureFormat.BINARY ])
        {
          await expect(async () =>
          {
            await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, featureFormat, undefined, "dummyAttachment") ]);
          }).rejects.toThrow(new ServiceError(`The parameter '[0].format' with value '${featureFormat}' is invalid because it should be one of ['string', 'markdown', 'html'] when the feature type is '${type}'`, BAD_REQUEST, base.badParameterCode));
        }
      }

      // We assess with a mismatching between the "type" and the "format" for the "recipe" type
      for (const featureFormat of [ ImageFeatureFormat.STRING, ImageFeatureFormat.XML, ImageFeatureFormat.MARKDOWN, ImageFeatureFormat.HTML, ImageFeatureFormat.BINARY ])
      {
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(ImageFeatureType.RECIPE, featureFormat, undefined, "dummyAttachment") ]);
        }).rejects.toThrow(new ServiceError(`The parameter '[0].format' with value '${featureFormat}' is invalid because it should be one of ['json', 'ui'] when the feature type is 'recipe'`, BAD_REQUEST, base.badParameterCode));
      }

      // We assess with malformed JSON content
      for (const type of [ ImageFeatureType.METADATA, ImageFeatureType.RECIPE, ImageFeatureType.OTHER ])
      {
        const value = "malformedJSON";
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, ImageFeatureFormat.JSON, undefined, value) ]);
        }).rejects.toThrow(new ServiceError(`The parameter '[0].value' is invalid because it should be a well-formed JSON content`, BAD_REQUEST, base.badParameterCode));
      }

      // We assess with malformed YAML content
      for (const type of [ ImageFeatureType.METADATA, ImageFeatureType.OTHER ])
      {
        const value = `malformed:\n\tproperty: YAML`;
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, ImageFeatureFormat.YAML, undefined, value) ]);
        }).rejects.toThrow(new ServiceError(`The parameter '[0].value' is invalid because it should be a well-formed YAML content`, BAD_REQUEST, base.badParameterCode));
      }

      // We assess with malformed XML content
      for (const type of [ ImageFeatureType.METADATA, ImageFeatureType.OTHER ])
      {
        const value = "malformedXML";
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, ImageFeatureFormat.XML, undefined, value) ]);
        }).rejects.toThrow(new ServiceError(`The parameter '[0].value' with value '${value}' is invalid because it should be a well-formed XML content`, BAD_REQUEST, base.badParameterCode));
      }

      // We assess with malformed UI content
      for (const aCase of [
        { value: "malformedJson", because: "it should be a well-formed JSON content" },
        { value: `{"malformedUiKey": "value"}`, because: "it does not comply with the UI schema" }
      ])
      {
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(ImageFeatureType.OTHER, ImageFeatureFormat.UI, undefined, aCase.value) ]);
        }).rejects.toThrow(new ServiceError(`The parameter '[0].value' is invalid because ${aCase.because}`, BAD_REQUEST, base.badParameterCode));
      }

      {
        // We assess with a "recipe" type and a value which does not respect the schema
        const type = ImageFeatureType.RECIPE;
        const format = ImageFeatureFormat.JSON;
        {
          const value = JSON.stringify({ key: "value" });
          await expect(async () =>
          {
            await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, format, undefined, value) ]);
          }).rejects.toThrow(new ServiceError(`The parameter '[0].value' is invalid because it does not comply with the recipe schema`, BAD_REQUEST, base.badParameterCode));
        }
        const prompt = new TextualPrompt("prompt");
        for (const modelTag of [ "", "a model", "model:version1:version2", "model!", "model?" ])
        {
          const value = JSON.stringify(new GenerationRecipe(1, [ modelTag ], prompt));
          await expect(async () =>
          {
            await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, format, undefined, value) ]);
          }).rejects.toThrow(new ServiceError(`The parameter '[0].value' is invalid because it does not comply with the recipe schema`, BAD_REQUEST, base.badParameterCode));
        }
        {
          for (const recipe of [ new GenerationRecipe(1, [], prompt, "a".repeat(FieldLengths.l64 + 1)), new GenerationRecipe(1, [], prompt, undefined, "malformed URL"), new GenerationRecipe(2, [], prompt, undefined, undefined, "malformed software"), new GenerationRecipe(1, [], prompt, undefined, undefined, undefined, [ "" ]), new GenerationRecipe(1, [], prompt, undefined, undefined, undefined, undefined, -1) ])
          {
            const value = JSON.stringify(recipe);
            await expect(async () =>
            {
              await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, format, undefined, value) ]);
            }).rejects.toThrow(new ServiceError(`The parameter '[0].value' is invalid because it does not comply with the recipe schema`, BAD_REQUEST, base.badParameterCode));
          }
        }
      }

      if (Core.disabled)
      {
        // TODO: re-enable this once we have a proper Markdown validator
        for (const type of [ ImageFeatureType.DESCRIPTION, ImageFeatureType.COMMENT, ImageFeatureType.METADATA, ImageFeatureType.OTHER ])
        {
          const value = "malformedMarkdown()[";
          await expect(async () =>
          {
            await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, ImageFeatureFormat.MARKDOWN, undefined, value) ]);
          }).rejects.toThrow(new ServiceError(`The parameter '[0].value' is invalid because it should be a well-formed Markdown content`, BAD_REQUEST, base.badParameterCode));
        }
      }
    }

    {
      // We assess with valid parameters
      {
        // We assess with no feature
        await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, []);
        expect((await base.getImageController().getAllFeatures(imageId)).length).toEqual(0);
        expect((await base.getImageController().get(imageId)).features.length).toEqual(0);
        const persistedFeatures = await base.getRegularDatabaseProvider().imageFeature.findMany({ where: { imageId } });
        expect(persistedFeatures.length).toEqual(1);
        expect(persistedFeatures[0].stringValue).toEqual("");
        expect(persistedFeatures[0].name).toEqual(null);
        expect(persistedFeatures[0].type).toEqual("other");
        expect(persistedFeatures[0].format).toEqual("string");
      }

      {
        // We assess with a valid content
        const stringImageFeature = imageFeature;
        const integerImageFeature = new ImageFeature(ImageFeatureType.ANNOTATION, ImageFeatureFormat.INTEGER, "integer", 11);
        const floatImageFeature = new ImageFeature(ImageFeatureType.ANNOTATION, ImageFeatureFormat.FLOAT, "float", 3.14);
        const booleanImageFeature = new ImageFeature(ImageFeatureType.ANNOTATION, ImageFeatureFormat.BOOLEAN, "boolean", true);
        const markdownImageFeature = new ImageFeature(ImageFeatureType.METADATA, ImageFeatureFormat.MARKDOWN, undefined, `# Title\n##Subtitle\nHere is some **markdown** _content!`);
        const jsonImageFeature = new ImageFeature(ImageFeatureType.METADATA, ImageFeatureFormat.JSON, undefined, `{"key":"value"}`);
        const yamlImageFeature = new ImageFeature(ImageFeatureType.METADATA, ImageFeatureFormat.YAML, undefined, `YAML:\n  - A human-readable data serialization language\n  - https://en.wikipedia.org/wiki/YAML`);
        const xmlImageFeature = new ImageFeature(ImageFeatureType.OTHER, ImageFeatureFormat.XML, "xml", `<element attribute="value"></element>`);
        const uiImageFeature = new ImageFeature(ImageFeatureType.OTHER, ImageFeatureFormat.UI, "ui", `{"schemaVersion":"1.0","elements":[{"value":"This is a string","type":"string","representation":"plain"}]}`);
        const imageFeatures = [ stringImageFeature, integerImageFeature, floatImageFeature, booleanImageFeature, markdownImageFeature, jsonImageFeature, yamlImageFeature, xmlImageFeature, uiImageFeature ];
        const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.FeaturesUpdated, undefined, true);
        await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, imageFeatures);
        await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.FeaturesUpdated, { id: imageId });
        const image = await base.getImageController().get(imageId);
        expect(image.features.length).toBe(imageFeatures.length);
        for (let index = 0; index < image.features.length; index++)
        {
          expect(image.features[index]).toEqual({ id: extensionId, ...imageFeatures[index] });
        }
        const allImageFeatures = await base.getImageController().getAllFeatures(imageId);
        expect(allImageFeatures.length).toBe(imageFeatures.length);
        for (let index = 0; index < image.features.length; index++)
        {
          expect(allImageFeatures[index]).toEqual({ id: extensionId, ...imageFeatures[index] });
        }
      }

      {
        // We assess with a valid recipe
        const model = "mod-_.el";
        const company = "comp-_.any";
        const version = "1-_.5";
        for (const modelTag of [ model, `${company}/${model}`, `${model}:${version}`, `${company}/${model}:${version}` ])
        {
          for (const kind of [ PromptKind.Textual, PromptKind.Instructions ])
          {
            const recipe = base.imageFeeder.computeRecipe(kind, modelTag);
            await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(ImageFeatureType.RECIPE, ImageFeatureFormat.JSON, undefined, JSON.stringify(recipe)) ]);
            const features = await base.getImageController().getAllFeatures(imageId);
            expect(features.length).toEqual(1);
            const feature = features[0];
            expect(feature.id).toEqual(extensionId);
            expect(feature.type).toEqual(ImageFeatureType.RECIPE);
            expect(feature.format).toEqual(ImageFeatureFormat.JSON);
            expect(feature.value).toEqual(JSON.stringify(recipe));
          }
        }
      }

      const secondExtension = await base.prepareExtension("second");
      const secondExtensionId = secondExtension.manifest.id;
      {
        // We assess the single extension features retrieval
        await base.getImageController().setFeatures(Base.allPolicyContext, imageId, secondExtensionId, [ new ImageFeature(ImageFeatureType.OTHER, ImageFeatureFormat.STRING, undefined, "string") ]);
        const allFeatures = await base.getImageController().getAllFeatures(imageId);
        for (const anExtensionId of [ extensionId, secondExtensionId ])
        {
          const features = await base.getImageController().getFeatures(imageId, anExtensionId);
          const expectedExtensionFeatures = allFeatures.filter(feature => feature.id === anExtensionId);
          expect(features.length).toEqual(expectedExtensionFeatures.length);
          for (let index = 0; index < features.length; index++)
          {
            const { id, ...extensionImageFeature } = expectedExtensionFeatures[index];
            expect(features[index]).toEqual(extensionImageFeature);
          }
        }
      }

      {
        // We ensure some features
        const existingFeatures = await base.getImageController().getFeatures(image.id, extensionId);
        const featureName = "color";
        const newFeature = new ImageFeature(ImageFeatureType.PHYSICS, ImageFeatureFormat.STRING, featureName, "#123456");
        await base.getImageController().ensureFeatures(Base.allPolicyContext, image.id, extensionId, [ newFeature ]);
        expect(await base.getImageController().getFeatures(image.id, extensionId)).toEqual([ ...existingFeatures, newFeature ]);
        // We change the value of an existing feature
        const updatedFeature = new ImageFeature(ImageFeatureType.PHYSICS, ImageFeatureFormat.STRING, featureName, "#654321");
        await base.getImageController().ensureFeatures(Base.allPolicyContext, image.id, extensionId, [ updatedFeature ]);
        expect(await base.getImageController().getFeatures(image.id, extensionId)).toEqual([ ...existingFeatures, updatedFeature ]);
        // We ensure a feature with a different type
        const otherTypeFeature = new ImageFeature(ImageFeatureType.OTHER, ImageFeatureFormat.STRING, featureName, "#ABCDEF");
        await base.getImageController().ensureFeatures(Base.allPolicyContext, image.id, extensionId, [ otherTypeFeature ]);
        expect(await base.getImageController().getFeatures(image.id, extensionId)).toEqual([ ...existingFeatures, updatedFeature, otherTypeFeature ]);
        // We ensure a feature with a different format
        const otherFormatFeature = new ImageFeature(ImageFeatureType.OTHER, ImageFeatureFormat.BOOLEAN, featureName, true);
        await base.getImageController().ensureFeatures(Base.allPolicyContext, image.id, extensionId, [ otherFormatFeature ]);
        expect(await base.getImageController().getFeatures(image.id, extensionId)).toEqual([ ...existingFeatures, updatedFeature, otherTypeFeature, otherFormatFeature ]);
        // We ensure a feature with a different name
        const otherNameFeature = new ImageFeature(ImageFeatureType.OTHER, ImageFeatureFormat.BOOLEAN, "other", true);
        await base.getImageController().ensureFeatures(Base.allPolicyContext, image.id, extensionId, [ otherNameFeature ]);
        expect(await base.getImageController().getFeatures(image.id, extensionId)).toEqual([ ...existingFeatures, updatedFeature, otherTypeFeature, otherFormatFeature, otherNameFeature ]);
        // We ensure a feature with no name
        const noNameFeature = new ImageFeature(ImageFeatureType.OTHER, ImageFeatureFormat.BOOLEAN, undefined, true);
        await base.getImageController().ensureFeatures(Base.allPolicyContext, image.id, extensionId, [ noNameFeature ]);
        expect(await base.getImageController().getFeatures(image.id, extensionId)).toEqual([ ...existingFeatures, updatedFeature, otherTypeFeature, otherFormatFeature, otherNameFeature, noNameFeature ]);
      }

      {
        // We uninstall the second extension and make sure that its features have been deleted
        await base.getExtensionController().uninstall(secondExtensionId);
        const features = await base.getImageController().getAllFeatures(imageId);
        const extensionIds = new Set<string>(features.map(feature => feature.id));
        expect(extensionIds.size).toEqual(1);
        expect(extensionIds.values().next().value).toEqual(extensionId);
        await expect(async () =>
        {
          await base.getImageController().getFeatures(imageId, secondExtensionId);
        }).rejects.toThrow(new ServiceError(`The parameter 'extensionId' with value '${secondExtensionId}' is invalid because that extension is not installed`, BAD_REQUEST, base.badParameterCode));
      }

      {
        // We delete the image and check that the features are deleted
        const filePath = toFilePath(image.url);
        // We wait for the image to be considered as deleted by the server
        await base.waitUntilImage(image.repositoryId, filePath, false, () =>
        {
          fs.rmSync(filePath);
        });
        expect((await base.getModuleProvider(ImageAttachmentService).list(imageId)).length).toEqual(0);
      }
    }
  });

  test("tags", async () =>
  {
    const {
      repository,
      image
    } = await base.prepareRepositoryWithImage(base.imageFeeder.jpegWithJpegExtensionImageFileName, Defaults.emptyDirectoryName, RepositoryMode.Enabled);
    const extension = await base.prepareExtension();
    const extensionId = extension.manifest.id;

    const imageId = image.id;
    {
      // We assess with invalid parameters
      {
        const inexistentExtensionId = randomUUID();
        await expect(async () =>
        {
          await base.getImageController().setTags(Base.allPolicyContext, imageId, inexistentExtensionId, []);
        }).rejects.toThrow(new ServiceError(`The parameter 'extensionId' with value '${inexistentExtensionId}' is invalid because that extension is not installed`, BAD_REQUEST, base.badParameterCode));
      }
      {
        const inexistentImageId = randomUUID();
        await expect(async () =>
        {
          await base.getImageController().setTags(Base.allPolicyContext, inexistentImageId, extensionId, []);
        }).rejects.toThrow(new ServiceError(`The parameter 'id' with value '${inexistentImageId}' is invalid because there is no image with that identifier`, BAD_REQUEST, base.badParameterCode));
      }
      {
        const tag = "";
        await expect(async () =>
        {
          await base.getImageController().setTags(Base.allPolicyContext, imageId, extensionId, [ tag ]);
        }).rejects.toThrow(new ServiceError(`The parameter 'tags[0]' with value '${tag}' is invalid because it is empty`, BAD_REQUEST, base.badParameterCode));
      }
      {
        const tag = "a".repeat(64 + 1);
        await expect(async () =>
        {
          await base.getImageController().setTags(Base.allPolicyContext, imageId, extensionId, [ tag ]);
        }).rejects.toThrow(new ServiceError(`The parameter 'tags[0]' with value '${tag}' is invalid because it exceeds 64 characters`, BAD_REQUEST, base.badParameterCode));
      }
      {
        const tag = "\\";
        await expect(async () =>
        {
          await base.getImageController().setTags(Base.allPolicyContext, imageId, extensionId, [ tag ]);
        }).rejects.toThrow(new ServiceError(`The parameter 'tags[0]' with value '${tag}' is invalid because it contains illegal characters`, BAD_REQUEST, base.badParameterCode));
      }

      await expect(async () =>
      {
        await base.getImageController().setTags(Base.allPolicyContext, imageId, extensionId, [ "" ]);
      }).rejects.toThrow(new ServiceError(`The parameter 'tags[0]' with value '' is invalid because it is empty`, BAD_REQUEST, base.badParameterCode));

      await expect(async () =>
      {
        await base.getImageController().setTags(Base.allPolicyContext, imageId, extensionId, Array(256 + 1).fill("tag").map((tag, index) =>
        {
          return tag + index;
        }));
      }).rejects.toThrow(new ServiceError("The tags exceeds the maximum amount of items, which is 256", BAD_REQUEST, base.badParameterCode));

      await expect(async () =>
      {
        await base.getImageController().setTags(Base.allPolicyContext, imageId, extensionId, [ "tag", "tag" ]);
      }).rejects.toThrow(new ServiceError("The tags contain duplicate values", BAD_REQUEST, base.badParameterCode));
    }

    const checkTags = async (expectedTags: string[]) =>
    {
      const extensionImageTags = (await base.getImageController().getAllTags(imageId)).sort();
      expect(extensionImageTags.length).toEqual(expectedTags.length);
      const sortedExpectedTags = expectedTags.sort();
      sortedExpectedTags.forEach((expectedTag, index) =>
      {
        expect(extensionImageTags[index].id).toEqual(extensionId);
        expect(extensionImageTags[index].value).toEqual(expectedTag);
      });
      const persistedImage = await base.getRegularDatabaseProvider().images.findUnique({
        where: { id: imageId },
        include: { tags: true }
      });
      const persistedTags = persistedImage!.tags.filter((tag) => tag.extensionId === extensionId);
      expect(persistedTags.length).toEqual(expectedTags.length == 0 ? 1 : expectedTags.length);
      expect(persistedTags.map(persistedTag => persistedTag.value).sort()).toEqual(expectedTags.length === 0 ? [ "" ] : sortedExpectedTags);
    };

    const firstTags = [ "tag4" ];
    {
      const tag1 = "tag.1";
      const secondTags = [ "tag-2:with/special", tag1 ];
      const thirdTags = [ tag1, "tag_3" ];
      {
        const emptyTags: string[] = [];
        {
          await base.getImageController().setTags(Base.allPolicyContext, imageId, extensionId, emptyTags);
          await checkTags(emptyTags);
          expect((await base.getImageController().get(imageId)).tags).toEqual(emptyTags);
        }
        {
          const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.TagsUpdated, undefined, true);
          await base.getImageController().ensureTags(Base.allPolicyContext, imageId, extensionId, [ tag1 ]);
          await checkTags([ tag1 ]);
          await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.TagsUpdated, { id: imageId });
        }
        {
          await base.getImageController().setTags(Base.allPolicyContext, imageId, extensionId, emptyTags);
          await base.getImageController().ensureTags(Base.allPolicyContext, imageId, extensionId, firstTags);
          await checkTags(firstTags);
        }
        {
          await base.getImageController().ensureTags(Base.allPolicyContext, imageId, extensionId, secondTags);
          await checkTags(firstTags.concat(secondTags).sort((tag1, tag2) =>
          {
            return tag1.localeCompare(tag2);
          }));
        }
        {
          const allTags = Array.from(new Set(firstTags.concat(secondTags).concat(thirdTags))).sort((tag1, tag2) =>
          {
            return tag1.localeCompare(tag2);
          });
          await base.getImageController().ensureTags(Base.allPolicyContext, imageId, extensionId, thirdTags);
          await checkTags(allTags);
        }
        {
          await base.getImageController().setTags(Base.allPolicyContext, imageId, extensionId, firstTags);
          await checkTags(firstTags);
        }
      }
    }
    // We install a second extension
    const extensionTag = "newExtensionTag";
    const commandId = "commandId";
    const secondExtension = await base.prepareExtension("second", [ ManifestEvent.ProcessStarted, ManifestEvent.ImageRunCommand ], [
        {
          id: commandId,
          on: { entity: CommandEntity.Images, withTags: [ extensionTag ] },
          specifications: [ { locale: "en", label: "Command" } ]
        }
      ]
    );
    const secondExtensionId = secondExtension.manifest.id;
    {
      // We check that it is not possible to run an image command, which expects a tag to be defined while the image does not have it
      const imageIds = [ imageId ];
      const commandRunParameters = {
        command: {},
        search: { filter: { origin: { kind: SearchOriginKind.Images, ids: imageIds } } }
      };
      await expect(async () =>
      {
        await base.getExtensionController().runImageCommand(Base.allPolicyContext, secondExtensionId, commandId, commandRunParameters);
      }).rejects.toThrow(new ServiceError(`The parameter 'imageIds' with value [${imageIds.map(imageId => `'${imageId}'`).join(", ")}] is invalid because one or more image do not have the required tags`, BAD_REQUEST, base.badParameterCode));
      // We set the missing tag
      await base.getImageController().ensureTags(Base.allPolicyContext, imageId, secondExtensionId, [ extensionTag ]);
      // We check that it is now possible to run the previous image command
      await base.getExtensionController().runImageCommand(Base.allPolicyContext, secondExtensionId, commandId, commandRunParameters);
    }
    {
      // We assess the single extension features retrieval
      await base.getImageController().setTags(Base.allPolicyContext, imageId, secondExtensionId, [ "secondExtensionTag" ]);
      const allTags = await base.getImageController().getAllTags(imageId);
      for (const anExtensionId of [ extensionId, secondExtensionId ])
      {
        const tags = await base.getImageController().getTags(imageId, anExtensionId);
        const expectedExtensionTags = allTags.filter(tag => tag.id === anExtensionId).map(tag => tag.value);
        expect(tags.length).toEqual(expectedExtensionTags.length);
        for (let index = 0; index < tags.length; index++)
        {
          expect(tags[index]).toEqual(expectedExtensionTags[index]);
        }
      }
    }
    {
      // We uninstall the second extension and check that the corresponding tags are not available anymore
      await base.getExtensionController().uninstall(secondExtensionId);
      await checkTags(firstTags);
      await expect(async () =>
      {
        await base.getImageController().getTags(imageId, secondExtensionId);
      }).rejects.toThrow(new ServiceError(`The parameter 'extensionId' with value '${secondExtensionId}' is invalid because that extension is not installed`, BAD_REQUEST, base.badParameterCode));
    }
    {
      // We delete the image and make sure that the tags are deleted along with it
      await base.getRepositoryController().setMode(repository.id, RepositoryMode.Watching);
      await base.waitUntilRepositoryWatching(repository.id);
      const filePath = toFilePath(image.url);
      await base.waitUntilImage(repository.id, filePath, false, () =>
      {
        fs.rmSync(filePath);
      });
      expect((await base.getRegularDatabaseProvider().imageTag.findMany({ where: { extensionId: extensionId } })).length).toEqual(0);
    }
  });

  test("recipes", async () =>
  {
    const { image, extensionId } = await preparedRepositoryAndExtension();
    const imageId = image.id;
    const secondExtension = await base.prepareExtension("second");
    const secondExtensionId = secondExtension.manifest.id;
    const extensionRecipe = base.imageFeeder.computeRecipe(PromptKind.Textual);
    await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(ImageFeatureType.RECIPE, ImageFeatureFormat.JSON, undefined, JSON.stringify(extensionRecipe)) ]);
    const secondExtensionRecipe = base.imageFeeder.computeRecipe(PromptKind.Instructions);
    await base.getImageController().setFeatures(Base.allPolicyContext, imageId, secondExtensionId, [ new ImageFeature(ImageFeatureType.RECIPE, ImageFeatureFormat.JSON, undefined, JSON.stringify(secondExtensionRecipe)) ]);

    const recipes = await base.getImageController().getAllRecipes(imageId);
    expect(recipes.length).toEqual(2);
    expect(recipes[0]).toEqual(extensionRecipe);
    expect(recipes[1]).toEqual(secondExtensionRecipe);
  });

  test("embeddings", async () =>
  {
    const { image, extensionId } = await preparedRepositoryAndExtension();
    const imageId = image.id;
    const imageEmbeddings = [ new ImageEmbedding("default", [ 1, 2, 3, 4, 5 ]) ];

    function expectEmbedding(embeddings: ImageEmbedding[], expectedEmbeddings: ImageEmbedding[]): void
    {
      expect(embeddings.length).toEqual(expectedEmbeddings.length);
      for (const expectedEmbedding of expectedEmbeddings)
      {
        const matchingEmbedding = embeddings.find(embedding => embedding.id === expectedEmbedding.id);
        expect(matchingEmbedding).toBeDefined();
        for (let innerIndex = 0; innerIndex < expectedEmbedding.values.length; innerIndex++)
        {
          expect(Math.abs(matchingEmbedding!.values[innerIndex] - expectedEmbedding.values[innerIndex])).toBeLessThanOrEqual(1e-5);
        }
      }
    }

    {
      // We assess with a non-existing extension
      const nonExistingId = "non-existing-id";
      await expect(async () =>
      {
        await base.getImageController().setEmbeddings(Base.allPolicyContext, imageId, nonExistingId, imageEmbeddings);
      }).rejects.toThrow(new ServiceError(`The parameter 'extensionId' with value '${nonExistingId}' is invalid because that extension is not installed`, BAD_REQUEST, base.badParameterCode));
    }
    {
      await expect(async () =>
      {
        await base.getImageController().setEmbeddings(Base.allPolicyContext, imageId, extensionId, Array(2).fill(imageEmbeddings[0]));
      }).rejects.toThrow(new ServiceError("The embeddings contains duplicate identifiers", BAD_REQUEST, base.badParameterCode));
    }
    {
      await expect(async () =>
      {
        await base.getImageController().setEmbeddings(Base.allPolicyContext, imageId, extensionId, [ ...Array(16 + 1).keys().map(index => new ImageEmbedding("e-" + index, [ 1, 2, 3 ])) ]);
      }).rejects.toThrow(new ServiceError("The embeddings exceeds the maximum amount of items, which is 16", BAD_REQUEST, base.badParameterCode));
    }
    {
      // We assess with a too-long embeddings dimension
      await expect(async () =>
      {
        await base.getImageController().setEmbeddings(Base.allPolicyContext, imageId, extensionId, [ new ImageEmbedding("default", [ ...Array(4_097).keys() ]) ]);
      }).rejects.toThrow(new ServiceError("The embeddings vector cannot have a dimension larger than 4096", BAD_REQUEST, base.badParameterCode));
    }
    {
      // We assess with non-existing embeddings
      const emptyEmbeddings = await base.getImageController().getEmbeddings(imageId, extensionId);
      expect(emptyEmbeddings.id).toEqual(extensionId);
      expect(emptyEmbeddings.embeddings).toEqual([]);
    }
    {
      const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.EmbeddingsUpdated, undefined, true);
      await base.getImageController().setEmbeddings(Base.allPolicyContext, imageId, extensionId, imageEmbeddings);
      await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.EmbeddingsUpdated, { id: imageId });
      const updatedImageEmbeddings = await base.getImageController().getEmbeddings(imageId, extensionId);
      expect(updatedImageEmbeddings.id).toEqual(extensionId);
      expectEmbedding(updatedImageEmbeddings.embeddings, imageEmbeddings);
      const addedImageEmbeddings = await base.getImageController().getEmbeddings(imageId, extensionId);
      expect(addedImageEmbeddings.id).toEqual(extensionId);
      expectEmbedding(addedImageEmbeddings.embeddings, imageEmbeddings);
      const allImageEmbeddings = await base.getImageController().getAllEmbeddings(imageId);
      expect(allImageEmbeddings.length).toEqual(1);
      expect(allImageEmbeddings[0].id).toEqual(extensionId);
      expectEmbedding(allImageEmbeddings[0].embeddings, imageEmbeddings);
    }
    {
      // We assess with non-homogeneous embeddings
      await expect(async () =>
      {
        await base.getImageController().setEmbeddings(Base.allPolicyContext, imageId, extensionId, [ new ImageEmbedding("default", [ 1 ]) ]);
      }).rejects.toThrow(new ServiceError(`The embeddings length 1 is not the expected one 5`, BAD_REQUEST, base.badParameterCode));
    }
    {
      // We assess with multiple embeddings for the same extension
      const multipleImageEmbeddings = [ new ImageEmbedding("first", [ 1, 2, 3, 4, 5 ]), new ImageEmbedding("second", [ 5, 4, 3, 2, 1 ]) ];
      await base.getImageController().setEmbeddings(Base.allPolicyContext, imageId, extensionId, multipleImageEmbeddings);
      const extensionIds = await base.getVectorDatabaseAccessor().getExtensionIds();
      expect(extensionIds.filter(extensionIdItem => extensionIdItem === extensionId).length).toEqual(1);
      const multipleAllImageEmbeddings = await base.getImageController().getAllEmbeddings(imageId);
      expect(multipleAllImageEmbeddings.length).toEqual(1);
      expect(multipleAllImageEmbeddings[0].id).toEqual(extensionId);
      expect(multipleAllImageEmbeddings[0].embeddings.length).toEqual(2);
      expectEmbedding(multipleAllImageEmbeddings[0].embeddings, multipleImageEmbeddings);
    }
    {
      // We delete the image and check that the embeddings are deleted
      const filePath = toFilePath(image.url);
      // We wait for the image to be considered deleted by the server
      await base.waitUntilImage(image.repositoryId, filePath, false, () =>
      {
        fs.rmSync(filePath);
      });
      expect((await base.getVectorDatabaseAccessor().getEmbeddings(imageId, extensionId)).length).toBe(0);
    }
  });

  test("closestImages and closestEmbeddingsImages", async () =>
  {
    const { image: image1, extensionId } = await preparedRepositoryAndExtension();
    const repositoryId = image1.repositoryId;
    const image1Id = image1.id;
    const name = "default";
    const imageEmbedding1 = new ImageEmbedding(name, [ 1, 2, 3, 4, 5 ]);
    const imageEmbeddings = [ imageEmbedding1 ];

    {
      // We assess the "closestImages" method with non-existing embeddings
      await expect(async () =>
      {
        await base.getImageController().closestImages(image1Id, extensionId, name, 1);
      }).rejects.toThrow(new ServiceError(`There are no embeddings for the image with id '${image1Id}' and the extension with id '${extensionId}' and AI model '${name}'`, BAD_REQUEST, base.badParameterCode));
    }

    await base.getImageController().setEmbeddings(Base.allPolicyContext, image1Id, extensionId, imageEmbeddings);

    {
      const errorMessage = "The parameter 'count' with value '0' is invalid because it is lower than 1";
      {
        // We assess the "closestImages" method with an invalid count
        await expect(async () =>
        {
          await base.getImageController().closestImages(image1Id, extensionId, name, 0);
        }).rejects.toThrow(new ServiceError(errorMessage, BAD_REQUEST, base.badParameterCode));
      }
      {
        // We assess the "closestEmbeddingsImages" method with an invalid count
        await expect(async () =>
        {
          await base.getImageController().closestEmbeddingsImages(extensionId, 0, imageEmbedding1);
        }).rejects.toThrow(new ServiceError(errorMessage, BAD_REQUEST, base.badParameterCode));
      }
    }

    const image2Id = (await base.addImage(repositoryId, base.imageFeeder.jpegWithJpegExtensionImageFileName)).id;
    const image2Embeddings = [ new ImageEmbedding(name, [ 1, 2, 3, 4, 6 ]) ];
    await base.getImageController().setEmbeddings(Base.allPolicyContext, image2Id, extensionId, image2Embeddings);
    const image3Id = (await base.addImage(repositoryId, base.imageFeeder.webpWithoutMetadataImageFileName)).id;
    const image3Embeddings = [ new ImageEmbedding(name, [ 1, 2, 3, 5, 6 ]) ];
    await base.getImageController().setEmbeddings(Base.allPolicyContext, image3Id, extensionId, image3Embeddings);

    {
      // We assess the "closestImages" method
      const closestImages = await base.getImageController().closestImages(image1Id, extensionId, name, 2);
      expect(closestImages.length).toEqual(2);
      expect(closestImages[0].image.id).toEqual(image3Id);
      expect(closestImages[1].image.id).toEqual(image2Id);
      const singleClosestImage = await base.getImageController().closestImages(image1Id, extensionId, name, 1);
      expect(singleClosestImage.length).toEqual(1);
      expect(singleClosestImage[0].image.id).toEqual(image3Id);
    }
    {
      // We assess the "closestEmbeddingsImages" method
      const closestImages = await base.getImageController().closestEmbeddingsImages(extensionId, 3, imageEmbedding1);
      expect(closestImages.length).toEqual(3);
      expect(closestImages[0].image.id).toEqual(image1Id);
      expect(closestImages[1].image.id).toEqual(image3Id);
      expect(closestImages[2].image.id).toEqual(image2Id);
    }
    {
      // We assess that images in a disabled repository are excluded from closestImages and closestEmbeddingsImages
      const {
        repository: repository2,
        image: image4
      } = await base.prepareRepositoryWithImage(base.imageFeeder.gifImageFileName, "repo2", RepositoryMode.Enabled);
      await base.getImageController().setEmbeddings(Base.allPolicyContext, image4.id, extensionId, [ new ImageEmbedding(name, [ 1, 2, 3, 4, 5 ]) ]);
      expect((await base.getImageController().closestEmbeddingsImages(extensionId, 10, imageEmbedding1)).length).toEqual(4);
      await base.getRepositoryController().setMode(repository2.id, RepositoryMode.Disabled);
      await expect(async () =>
      {
        await base.getImageController().closestImages(image4.id, extensionId, name, 1);
      }).rejects.toThrow(new ServiceError(`The repository with id '${repository2.id}' is disabled`, BAD_REQUEST, base.badParameterCode));
      const closestToImage1WhileDisabled = await base.getImageController().closestImages(image1Id, extensionId, name, 10);
      expect(closestToImage1WhileDisabled.map(item => item.image.id)).toEqual([ image3Id, image2Id ]);
      const closestEmbeddingsWhileDisabled = await base.getImageController().closestEmbeddingsImages(extensionId, 10, imageEmbedding1);
      expect(closestEmbeddingsWhileDisabled.map(item => item.image.id)).toEqual([ image1Id, image3Id, image2Id ]);
      await base.getRepositoryController().setMode(repository2.id, RepositoryMode.Enabled);
      expect((await base.getImageController().closestEmbeddingsImages(extensionId, 10, imageEmbedding1)).length).toEqual(4);
    }
  });

  test.each(imageCases)("image with format=$format", async ({ format, fileName, caption }: ImageCase) =>
  {
    async function testImage(fileName: string, imageFormat: ImageFormat, _caption: string, allMetadataAssessment: ((all: string) => void) | undefined)
    {
      const { image } = await base.prepareRepositoryWithImage(fileName);
      expect(image.format).toEqual(imageFormat);
      expect(image.mimeType()).toEqual("image/" + imageFormat.toLowerCase());
      if (allMetadataAssessment !== undefined)
      {
        allMetadataAssessment(image.metadata.all!);
      }
      expect(image.features.length).toEqual(0);
    }

    await testImage(fileName, format, computeExpectedCaption(caption), (all: string) =>
    {
      if (format === ImageFormat.PNG || format === ImageFormat.JPEG)
      {
        expect(all).toBeDefined();
        if (format === ImageFormat.PNG)
        {
          expect(JSON.parse(all)["ImageWidth"]).toEqual(1024);
        }
      }
    });
  });

  test("computeImageDetails", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    {
      const filePath = path.join(directoryPath, `${base.imageFeeder.pngImageFileName}-${randomUUID()}`);
      const userComment = await base.imageFeeder.prepareAutomatic1111Image(filePath);
      const details = await base.getSearchService().computeImageDetails(filePath);

      expect(details.metadata.all).toBeDefined();
      const allMetadata = JSON.parse(details.metadata.all!);
      expect(allMetadata.userComment).toEqual(userComment);
      expect(details.sourceUrl).toBeUndefined();
    }
    {
      const filePath = path.join(directoryPath, `${base.imageFeeder.pngImageFileName}-${randomUUID()}`);
      const { prompt, workflow } = await base.imageFeeder.prepareComfyUiImage(filePath);
      const sourceUrl = "https://image.com/url";
      const details = await base.getSearchService().computeImageDetails(filePath, sourceUrl);

      expect(details.metadata.all).toBeDefined();
      const allMetadata = JSON.parse(details.metadata.all!);
      expect(JSON.parse(allMetadata.prompt)).toEqual(prompt);
      expect(JSON.parse(allMetadata.workflow)).toEqual(workflow);
      expect(details.sourceUrl).toEqual(sourceUrl);
    }
  });

  test("attachment", async () =>
  {
    const { repository, image } = await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName, "directory");
    const imageId = image.id;
    const format = ImageFormat.JPEG;
    const mimeType = toMimeType(format);

    {
      // We assess with an inexistent extension
      const extensionId = "extension-id";
      await expect(async () =>
      {
        await base.getImageAttachmentController().create(Base.allPolicyContext, imageId, extensionId, mimeType, fs.readFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.pngImageFileName)));
      }).rejects.toThrow(new ServiceError(`The parameter 'extensionId' with value '${extensionId}' is invalid because that extension is not installed`, BAD_REQUEST, base.badParameterCode));
    }

    const extensionId = (await base.prepareExtension("extension")).manifest.id;

    {
      // We assess with a too-large attachment
      await expect(async () =>
      {
        await base.getImageAttachmentController().create(Base.allPolicyContext, imageId, extensionId, mimeType, Buffer.from(Array(1024 * 1024 + 1).fill(0)));
      }).rejects.toThrow(new ServiceError("The provided attachment exceeds the maximum allowed binary weight of 1048576 bytes", BAD_REQUEST, base.badParameterCode));
    }

    const attachmentPrefix = "attachment://";
    {
      // We assess to create an attachment with a mismatching MIME type
      {
        const attachmentBuffer = Buffer.from("dummy");
        await expect(async () =>
        {
          await base.getImageAttachmentController().create(Base.allPolicyContext, imageId, extensionId, mimeType, attachmentBuffer);
        }).rejects.toThrow(new ServiceError("The payload MIME type cannot be determined", BAD_REQUEST, base.badParameterCode));
      }
      {
        const attachmentBuffer = fs.readFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.pngImageFileName));
        await expect(async () =>
        {
          await base.getImageAttachmentController().create(Base.allPolicyContext, imageId, extensionId, mimeType, attachmentBuffer);
        }).rejects.toThrow(new ServiceError(`The parameter 'mimeType' with value '${mimeType}' is invalid because the payload MIME type does not match`, BAD_REQUEST, base.badParameterCode));
      }
    }
    let attachmentUri: string;
    {
      // We properly download the attachment
      const attachmentBuffer = fs.readFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName));
      attachmentUri = await base.getImageAttachmentController().create(Base.allPolicyContext, imageId, extensionId, mimeType, attachmentBuffer);
      const streamableFile = await base.getImageAttachmentController().download(attachmentUri);
      base.verifyStreamableFileHeaders(streamableFile, `${attachmentUri.substring(attachmentPrefix.length)}.${toFileExtension(format)}`, toMimeType(format));
      const returnedBuffer = await streamBuffer(streamableFile.getStream());
      const base64 = "base64";
      expect(returnedBuffer.toString(base64)).toEqual(attachmentBuffer.toString(base64));
    }
    {
      // We attempt to download with an inexistent URI
      const uri = attachmentPrefix + "1234567890";
      await expect(async () =>
      {
        await base.getImageAttachmentController().download(uri);
      }).rejects.toThrow(new ServiceError(`The parameter 'uri' with value '${uri}' is invalid because there is no attachment with that URI`, BAD_REQUEST, base.badParameterCode));
    }
    {
      // We attempt to download with an invalid URI
      const uri = "attachment://dummy";
      await expect(async () =>
      {
        await base.getImageAttachmentController().download(uri);
      }).rejects.toThrow(new ServiceError(`The parameter 'uri' with value '${uri}' is invalid because its suffix is not an integer`, BAD_REQUEST, base.badParameterCode));
    }
    {
      // We attempt to download with an invalid URI
      const uri = "invalidUri";
      await expect(async () =>
      {
        await base.getImageAttachmentController().download(uri);
      }).rejects.toThrow(new ServiceError(`The parameter 'uri' with value '${uri}' is invalid because it does not start with '${attachmentPrefix}'`, BAD_REQUEST, base.badParameterCode));
    }
    const {
      repository: otherRepository,
      image: otherImage
    } = await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName, "other", RepositoryMode.Enabled);
    const otherImageAttachmentUri = await base.getImageAttachmentController().create(Base.allPolicyContext, otherImage.id, extensionId, mimeType, fs.readFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName)));
    const otherExtensionId = (await base.prepareExtension("other")).manifest.id;
    const otherExtensionAttachmentUri = await base.getImageAttachmentController().create(Base.allPolicyContext, imageId, otherExtensionId, mimeType, fs.readFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName)));
    // We attempt to set a binary feature with an invalid attachment URI
    for (const type of [ ImageFeatureType.METADATA, ImageFeatureType.OTHER ])
    {
      {
        const value = "dummyUri";
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, ImageFeatureFormat.BINARY, undefined, value) ]);
        }).rejects.toThrow(new ServiceError(`The parameter '[0].value' with value '${value}' is invalid because it does not start with '${attachmentPrefix}'`, BAD_REQUEST, base.badParameterCode));
      }
      {
        const value = attachmentPrefix + "123string";
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, ImageFeatureFormat.BINARY, undefined, value) ]);
        }).rejects.toThrow(new ServiceError(`The parameter '[0].value' with value '${value}' is invalid because its suffix is not an integer`, BAD_REQUEST, base.badParameterCode));
      }
      {
        const value = attachmentPrefix + 123;
        await expect(async () =>
        {
          await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, ImageFeatureFormat.BINARY, undefined, value) ]);
        }).rejects.toThrow(new ServiceError(`The parameter '[0].value' with value '${value}' is invalid because there is no attachment with that URI`, BAD_REQUEST, base.badParameterCode));
      }
      await expect(async () =>
      {
        await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, ImageFeatureFormat.BINARY, undefined, otherImageAttachmentUri) ]);
      }).rejects.toThrow(new ServiceError(`The parameter '[0].value' with value '${otherImageAttachmentUri}' is invalid because the attachment with that URI is not bound to the image with id '${imageId}'`, BAD_REQUEST, base.badParameterCode));
      await expect(async () =>
      {
        await base.getImageController().setFeatures(Base.allPolicyContext, imageId, extensionId, [ new ImageFeature(type, ImageFeatureFormat.BINARY, undefined, otherExtensionAttachmentUri) ]);
      }).rejects.toThrow(new ServiceError(`The parameter '[0].value' with value '${otherExtensionAttachmentUri}' is invalid because the attachment with that URI is not bound to the extension with id '${extensionId}'`, BAD_REQUEST, base.badParameterCode));
    }
    {
      // We change the features and assess the presence of their corresponding attachements
      await base.getImageController().setFeatures(Base.allPolicyContext, imageId, otherExtensionId, [ new ImageFeature(ImageFeatureType.METADATA, ImageFeatureFormat.BINARY, undefined, otherExtensionAttachmentUri) ]);
      expect((await base.getModuleProvider(ImageAttachmentService).list(imageId)).length).toEqual(2);
      await base.getImageController().setFeatures(Base.allPolicyContext, imageId, otherExtensionId, []);
      const entities = await base.getModuleProvider(ImageAttachmentService).list(imageId);
      expect(entities.length).toEqual(1);
      expect(attachmentPrefix + entities[0].id).toEqual(attachmentUri);
    }
    {
      // We assess that attachment operations on a disabled repository are rejected
      await base.getRepositoryController().setMode(otherRepository.id, RepositoryMode.Disabled);
      await expect(async () =>
      {
        await base.getImageAttachmentController().create(Base.allPolicyContext, otherImage.id, extensionId, mimeType, fs.readFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName)));
      }).rejects.toThrow(new ServiceError(`The repository with id '${otherRepository.id}' is disabled`, BAD_REQUEST, base.badParameterCode));
      await expect(async () =>
      {
        await base.getImageAttachmentController().download(otherImageAttachmentUri);
      }).rejects.toThrow(new ServiceError(`The repository with id '${otherRepository.id}' is disabled`, BAD_REQUEST, base.badParameterCode));
      await base.getRepositoryController().setMode(otherRepository.id, RepositoryMode.Enabled);
      expect(await base.getImageAttachmentController().download(otherImageAttachmentUri)).toBeDefined();
      expect(repository.id).toBeDefined();
    }
  });

  test("applicationMetadata", async () =>
  {
    const extension1 = await base.prepareExtension("id1");
    const extension2 = await base.prepareExtension("id2");
    const extension1Id = extension1.manifest.id;
    const extension2Id = extension2.manifest.id;
    const imageController = base.getImageController();
    const repository = await base.prepareEmptyRepository();

    async function ingestBuffer(fileName: string, buffer: Buffer): Promise<{ id: string, filePath: string }>
    {
      const filePath = path.join(toFilePath(repository.url), fileName);
      fs.writeFileSync(filePath, buffer);
      const image = await base.waitUntilImage(repository.id, filePath, true);
      return { id: image.id, filePath };
    }

    async function expectGetApplicationMetadataError(imageId: string, expectedError: Error | (new (...constructorArguments: never[]) => Error)): Promise<void>
    {
      await expect(async () =>
      {
        await imageController.getApplicationMetadata(imageId);
      }).rejects.toThrow(expectedError);
    }

    async function expectSetApplicationMetadataError(policyContext: PolicyContext, imageId: string, extensionId: string, values: unknown, expectedError: Error | (new (...constructorArguments: never[]) => Error)): Promise<void>
    {
      await expect(async () =>
      {
        await imageController.setApplicationMetadata(policyContext, imageId, extensionId, values as (GenerationRecipe | Json)[]);
      }).rejects.toThrow(expectedError);
    }

    // We verify that ingesting an image carrying embedded application metadata extracts Metadata / Recipe features and preserves all items.
    let storedImageId: string;
    {
      const value1 = { key: "value" };
      const value1Recipe = new GenerationRecipe(2, [ "model-1" ], new TextualPrompt("prompt-1"));
      const value2 = new GenerationRecipe(2, [ "model-2" ], new TextualPrompt("prompt-2"));
      const value2Generation = new ApplicationMetadataGeneration(
        "model-2-technical-id",
        [ new GenerationInputSlot("reference", [ new AssetReference(AssetKind.Image, randomUUID()) ]) ]
      );
      const expectedItems: ApplicationMetadataItem[] =
        [
          new ApplicationMetadataItem(extension1Id, value1),
          new ApplicationMetadataItem(extension1Id, value1Recipe),
          new ApplicationMetadataItem(extension2Id, value2, value2Generation)
        ];
      const image = await base.getRepositoryController().storeImage(repository.id, undefined, undefined, undefined, JSON.stringify(new ApplicationMetadata(expectedItems)), undefined, undefined, undefined, fs.readFileSync(base.imageFeeder.getImageFilePath(base.imageFeeder.pngImageFileName)));
      storedImageId = image.id;

      // We copy the stored image into the watched repository so file discovery ingests it.
      const { id: ingestedImageId } = await ingestBuffer(`${image.name}-new.${toFileExtension(image.format)}`, fs.readFileSync(toFilePath(image.url)));
      const features = await imageController.getAllFeatures(ingestedImageId);
      const expectedFeatureTypes: ImageFeatureType[] = [ ImageFeatureType.METADATA, ImageFeatureType.RECIPE, ImageFeatureType.RECIPE ];
      expect(features.length).toEqual(expectedItems.length);
      for (let index = 0; index < features.length; index++)
      {
        const feature = features[index];
        expect(feature.id).toEqual(expectedItems[index].extensionId);
        expect(feature.name).toBeUndefined();
        expect(feature.type).toEqual(expectedFeatureTypes[index]);
        expect(feature.format).toEqual(ImageFeatureFormat.JSON);
        expect(feature.value).toEqual(JSON.stringify(expectedItems[index].value));
      }
      expect(await imageController.getAllRecipes(ingestedImageId)).toEqual([ value1Recipe, value2 ]);
      expect(await imageController.getApplicationMetadata(ingestedImageId)).toEqual(new ApplicationMetadata(expectedItems));
    }

    // We verify invalid parameters, ownership, schema, malformed metadata, and repository state checks.
    {
      const sampleValues: Json[] = [ { key: "value" } ];
      const inexistentImageId = randomUUID();
      const missingImageError = new ServiceError(`The parameter 'id' with value '${inexistentImageId}' is invalid because there is no image with that identifier`, BAD_REQUEST, base.badParameterCode);
      await expectGetApplicationMetadataError(inexistentImageId, missingImageError);
      await expectSetApplicationMetadataError(Base.allPolicyContext, inexistentImageId, extension1Id, sampleValues, missingImageError);

      const inexistentExtensionId = randomUUID();
      await expectSetApplicationMetadataError(Base.allPolicyContext, storedImageId, inexistentExtensionId, sampleValues, new ServiceError(`The parameter 'extensionId' with value '${inexistentExtensionId}' is invalid because that extension is not installed`, BAD_REQUEST, base.badParameterCode));

      const extension1PolicyContext = Base.createExtensionPolicyContext(extension1Id, [ ApiScope.ImageApplicationMetadataWrite ]);
      await expectSetApplicationMetadataError(extension1PolicyContext, storedImageId, extension2Id, sampleValues, ForbiddenException);

      const invalidSchemaError = new ServiceError("The parameter 'applicationMetadata' is invalid because it does not comply with the application metadata schema", BAD_REQUEST, base.badParameterCode);
      const invalidValuesList: readonly unknown[] =
        [
          undefined,
          null,
          "not-an-array",
          42,
          { key: "not-an-array" },
          [ undefined ],
          [ null ],
          [ "not-an-object" ],
          [ 42 ],
          [ [ "nested-array" ] ],
          [ { schemaVersion: 99, modelTags: [], prompt: { kind: "textual", text: "bad" } } ]
        ];
      for (const invalidValues of invalidValuesList)
      {
        await expectSetApplicationMetadataError(Base.allPolicyContext, storedImageId, extension1Id, invalidValues, invalidSchemaError);
      }

      // We verify that invalid "generation" metadata in "storeImage()" is rejected by schema validation.
      const invalidGenerationMetadataPayloads: readonly Record<string, unknown>[] =
        [
          { items: [ { extensionId: extension1Id, generation: { aiModelTechnicalId: "" }, value: { key: "value" } } ] },
          { items: [ { extensionId: extension1Id, generation: { aiModelTechnicalId: "valid-model", inputSlots: [ { slotId: "reference", assets: [ { kind: "image", id: "not-a-uuid" } ] } ] }, value: { key: "value" } } ] }
        ];
      for (const invalidPayload of invalidGenerationMetadataPayloads)
      {
        const serializedPayload = JSON.stringify(invalidPayload);
        await expect(async () =>
        {
          await base.getRepositoryController().storeImage(repository.id, undefined, undefined, undefined, serializedPayload, undefined, undefined, undefined, base.imageFeeder.readImage(base.imageFeeder.pngImageFileName));
        }).rejects.toThrow(base.createInvalidParameterError("applicationMetadata", serializedPayload, "it does not comply with the application metadata schema"));
      }

      // We verify that malformed embedded application metadata causes getApplicationMetadata to throw a wrapped internal error.
      const malformedBuffer = await writeApplicationMetadata(base.imageFeeder.readImage(base.imageFeeder.pngImageFileName), ImageFormat.PNG, { invalid: true });
      const { id: malformedImageId, filePath: malformedFilePath } = await ingestBuffer(`malformed-${randomUUID()}.png`, malformedBuffer);
      await expectGetApplicationMetadataError(malformedImageId, new ServiceError(`Could not parse the application metadata of the image in file '${malformedFilePath}'. Reason: 'Cannot read properties of undefined (reading 'length')'`, INTERNAL_SERVER_ERROR, base.internalErrorCode));

      await base.getRepositoryController().setMode(repository.id, RepositoryMode.Disabled);
      await expectSetApplicationMetadataError(Base.allPolicyContext, storedImageId, extension1Id, sampleValues, new ServiceError(`The repository with id '${repository.id}' is disabled`, BAD_REQUEST, base.badParameterCode));
      await base.getRepositoryController().setMode(repository.id, RepositoryMode.Enabled);
    }

    // We verify "getApplicationMetadata()" and "setApplicationMetadata()" round-trips across all supported image formats.
    {
      function expectNoTemporaryFiles(directoryPath: string): void
      {
        expect(fs.readdirSync(directoryPath).filter(entry => entry.endsWith(".tmp"))).toEqual([]);
      }

      function parseExifWithoutBigEndian(exifJson: string): Json
      {
        const parsedExif: Json = JSON.parse(exifJson);
        delete parsedExif["bigEndian"];
        return parsedExif;
      }

      function expectPersistedApplicationMetadata(actualMetadata: ImageMetadata, imageFormat: ImageFormat): void
      {
        if (imageFormat === ImageFormat.PNG)
        {
          expect(actualMetadata.all).toBeDefined();
          expect(JSON.parse(actualMetadata.all!)[applicationMetadataPropertyName]).toBeDefined();
        }
        else if (EXIF_APPLICATION_METADATA_FORMATS.has(imageFormat) === true)
        {
          expect(actualMetadata.all).toBeDefined();
          expect(JSON.parse(actualMetadata.all!)["TargetPrinter"]).toBeDefined();
          expect(actualMetadata.exif).toBeDefined();
        }
      }

      function expectRestoredMetadata(actualMetadata: ImageMetadata, originalMetadata: ImageMetadata): void
      {
        expect(actualMetadata.all).toEqual(originalMetadata.all);
        if (originalMetadata.exif === undefined)
        {
          expect(actualMetadata.exif).toBeUndefined();
        }
        else
        {
          expect(actualMetadata.exif).toBeDefined();
          expect(parseExifWithoutBigEndian(actualMetadata.exif!)).toEqual(parseExifWithoutBigEndian(originalMetadata.exif));
        }
        expectSameAncillaryMetadata(actualMetadata, originalMetadata);
      }

      const recipe1 = new GenerationRecipe(2, [ "model-1" ], new TextualPrompt("a mountain landscape"));
      const freeValue1 = { step: 1, tag: "initial" };
      const initialExtension1Items: ApplicationMetadataItem[] =
        [
          new ApplicationMetadataItem(extension1Id, recipe1),
          new ApplicationMetadataItem(extension1Id, freeValue1)
        ];
      const reorderedInitialValues: Json[] =
        [
          {
            prompt: { text: "a mountain landscape", kind: PromptKind.Textual },
            modelTags: [ "model-1" ],
            schemaVersion: 2
          },
          { tag: "initial", step: 1 }
        ];
      const freeValueUpdated = { key: "高清", nested: { count: 2 } };
      const updatedExtension1Item = new ApplicationMetadataItem(extension1Id, freeValueUpdated);
      const recipe2 = new GenerationRecipe(2, [ "model-2" ], new TextualPrompt("an ocean sunset"));
      const freeValue2 = { source: "extension2" };
      const extension2Items: ApplicationMetadataItem[] =
        [
          new ApplicationMetadataItem(extension2Id, recipe2),
          new ApplicationMetadataItem(extension2Id, freeValue2)
        ];

      const formatFileNames: readonly string[] =
        [
          base.imageFeeder.jpegUserCommentImageFileName,
          base.imageFeeder.pngWithDescriptionImageFileName,
          base.imageFeeder.webpWithMetadataImageFileName,
          base.imageFeeder.avifWithMetadataImageFileName,
          base.imageFeeder.heifFileName,
          base.imageFeeder.gifWithMetadataImageFileName
        ];

      const updatedListener = base.registerEventListener(EventEntity.Image, ImageEventAction.Updated, undefined, false);
      for (let formatIndex = 0; formatIndex < formatFileNames.length; formatIndex++)
      {
        const { repository: formatRepository, image } = await base.prepareRepositoryWithImage(formatFileNames[formatIndex], `format-${formatIndex}`, RepositoryMode.Enabled);
        const imageId = image.id;
        const imageFilePath = toFilePath(image.url);
        const repositoryDirectoryPath = toFilePath(formatRepository.url);
        const originalFeatures = await imageController.getAllFeatures(imageId);
        const originalRecipes = await imageController.getAllRecipes(imageId);
        const originalMetadata = await imageController.getMetadata(imageId);

        async function setAndExpect(extensionId: string, values: (GenerationRecipe | Json)[], expectedItems: ApplicationMetadataItem[], shouldEmitUpdatedEvent: boolean): Promise<void>
        {
          updatedListener.mockClear();
          await imageController.setApplicationMetadata(Base.allPolicyContext, imageId, extensionId, values);
          if (shouldEmitUpdatedEvent === true)
          {
            base.expectEvent(updatedListener, EventEntity.Image, ImageEventAction.Updated, { id: imageId });
          }
          else
          {
            expect(updatedListener).toHaveBeenCalledTimes(0);
          }
          expect(await imageController.getApplicationMetadata(imageId)).toEqual(new ApplicationMetadata(expectedItems));
          // Verifies that recipes and features are not synchronized.
          expect(await imageController.getAllFeatures(imageId)).toEqual(originalFeatures);
          expect(await imageController.getAllRecipes(imageId)).toEqual(originalRecipes);
        }

        expect(await imageController.getApplicationMetadata(imageId)).toEqual(new ApplicationMetadata([]));

        // We set multiple items (GenerationRecipe and free-form object) for extension1 and verify persisted metadata and file stats.
        await setAndExpect(extension1Id, [ recipe1, freeValue1 ], initialExtension1Items, true);
        expectPersistedApplicationMetadata(await imageController.getMetadata(imageId), image.format);
        expect((await imageController.get(imageId)).sizeInBytes).toEqual(fs.statSync(imageFilePath).size);
        expectNoTemporaryFiles(repositoryDirectoryPath);

        // We verify that setting identical items (even with different key order) is a no-op with no event.
        await setAndExpect(extension1Id, reorderedInitialValues, initialExtension1Items, false);

        // We overwrite extension1's items with a single free-form Unicode object.
        await setAndExpect(extension1Id, [ freeValueUpdated ], [ updatedExtension1Item ], true);

        // We add multiple items for extension2 without losing extension1's items.
        await setAndExpect(extension2Id, [ recipe2, freeValue2 ], [ updatedExtension1Item, ...extension2Items ], true);

        // We remove extension1's items via an empty array and verify that repeating the call is a no-op.
        await setAndExpect(extension1Id, [], extension2Items, true);
        await setAndExpect(extension1Id, [], extension2Items, false);

        // We remove extension2's remaining items via an empty array and verify full metadata restoration.
        await setAndExpect(extension2Id, [], [], true);
        expect(await readApplicationMetadata(imageFilePath, image.format)).toBeUndefined();
        expectRestoredMetadata(await imageController.getMetadata(imageId), originalMetadata);
        expectNoTemporaryFiles(repositoryDirectoryPath);
      }
    }
  }, base.xLargeTimeoutInMilliseconds);

  test("computeFormat", async () =>
  {
    {
      // We assess with invalid parameters
      {
        // We assess with a too-large image
        await expect(async () =>
        {
          await base.getImageController().computeFormat(Buffer.alloc(base.imageMaximumBinaryWeightInBytes + 1));
        }).rejects.toThrow(new ServiceError(`The provided image exceeds the maximum allowed binary weight of ${base.imageMaximumBinaryWeightInBytes} bytes`, BAD_REQUEST, base.badParameterCode));
      }
      {
        // We assess with an invalid image
        await expect(async () =>
        {
          await base.getImageController().computeFormat(Buffer.from("invalid image"));
        }).rejects.toThrow(new ServiceError("The provided file is not a supported image. Reason: 'Unable to parse the image metadata. Reason: 'Input buffer contains unsupported image format''", BAD_REQUEST, base.badParameterCode));
      }
    }
    // We assess with valid images
    for (const imageCase of imageCases)
    {
      const format = await base.getImageController().computeFormat(base.imageFeeder.readImage(imageCase.fileName));
      expect(format.value).toEqual(imageCase.format);
    }
  });

  test("convertInto", async () =>
  {
    {
      // We assess with invalid parameters
      {
        // We assess with a too-large image
        await expect(async () =>
        {
          await base.getImageController().convert(ImageFormat.PNG, undefined, Buffer.alloc(base.imageMaximumBinaryWeightInBytes + 1));
        }).rejects.toThrow(new ServiceError(`The provided image exceeds the maximum allowed binary weight of ${base.imageMaximumBinaryWeightInBytes} bytes`, BAD_REQUEST, base.badParameterCode));
      }
      {
        // We assess with an invalid image
        await expect(async () =>
        {
          await base.getImageController().convert(ImageFormat.PNG, undefined, Buffer.from("invalid image"));
        }).rejects.toThrow(new ServiceError("The provided file is not a supported image. Reason: 'Unable to parse the metadata for the image. Reason: 'Input buffer contains unsupported image format''", BAD_REQUEST, base.badParameterCode));
      }
      {
        // We assess with an invalid "quality" parameter
        for (const quality of [ 0, 101 ])
        {
          await expect(async () =>
          {
            // @ts-ignore
            await base.getImageController().convert(ImageFormat.PNG, quality, imageFeeder.getImageFilePath(imageFeeder.pngImageFileName));
          }).rejects.toThrow(new ServiceError(`The parameter 'quality' with value '${quality}' is invalid because it must be an integer between 1 and 100`, BAD_REQUEST, base.badParameterCode));
        }
      }
    }
    // We assess with valid images
    for (const imageCase of imageCases)
    {
      for (const format of ImageFormats)
      {
        const qualities: (NumericRange<1, 100> | undefined)[] = (format === ImageFormat.JPEG || format === ImageFormat.WEBP || format === ImageFormat.AVIF) ? [ 1, 50, 100 ] : [ undefined ];
        const lengths: number[] = [];
        for (const quality of qualities)
        {
          const streamableFile = await base.getImageController().convert(format, quality, imageFeeder.readImage(imageCase.fileName));
          const downloadedBuffer = await streamBuffer(streamableFile.getStream());
          expect(await computeFormat(downloadedBuffer)).toEqual(format === ImageFormat.HEIF ? ImageFormat.AVIF : format);
          if (lengths.length > 0)
          {
            // We check that the quality impacts the binary weight of the image
            expect(lengths[lengths.length - 1]).toBeLessThan(downloadedBuffer.length);
          }
          lengths.push(downloadedBuffer.length);
        }
      }
    }
  });

  function computeExpectedCaption(caption: string): string
  {
    return caption;
  }

  async function preparedRepositoryAndExtension(): Promise<{ image: Image; extensionId: string }>
  {
    paths.installedExtensionsDirectoryPath = base.prepareEmptyDirectory("extensions", base.getWorkingDirectoryPath());
    const { image } = await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName);
    return { image, extensionId: (await base.prepareExtension()).manifest.id };
  }

});

describe("Image with application", () =>
{

  const base = new Base(true);

  beforeAll(async () =>
  {
    await Base.beforeAll();
  });

  beforeEach(async () =>
  {
    await base.beforeEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterEach(async () =>
  {
    await base.afterEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterAll(async () =>
  {
    await Base.afterAll();
  });

  test("capabilities", async () =>
  {
    const { image } = await base.prepareRepositoryWithImage(base.imageFeeder.jpegWithJpegExtensionImageFileName);
    const imageId = image.id;
    // extension1 is configured with captions, eligible tags and embeddings
    const extension1 = await base.prepareExtension("extension1", [ ManifestEvent.ProcessStarted, ManifestEvent.ImageCreated, ManifestEvent.ImageUpdated, ManifestEvent.ImageComputeTags, ManifestEvent.ImageComputeFeatures, ManifestEvent.ImageComputeEmbeddings ], [], [ new ManifestImageFeaturesCapability(new ManifestCapabilityCaptionsDetails()), new ManifestImageTagsCapability(new ManifestCapabilityEligibleTagsDetails()), new ManifestEmbeddingsCapability(ManifestCapabilityId.ImageEmbeddings) ]);
    // extension2 is configured with tags
    const extension2 = await base.prepareExtension("extension2", [ ManifestEvent.ProcessStarted, ManifestEvent.ImageCreated, ManifestEvent.ImageUpdated, ManifestEvent.ImageComputeTags ], [], [ new ManifestCapability(ManifestCapabilityId.ImageTags) ]);

    const extension1DirectoryPath = path.join(paths.installedExtensionsDirectoryPath, extension1.manifest.id);
    const extension2DirectoryPath = path.join(paths.installedExtensionsDirectoryPath, extension2.manifest.id);
    const extension1FunctionFilePaths = [ `tag-${imageId}`, `feature-${imageId}`, `embeddings-${imageId}` ].map(fileName => path.join(extension1DirectoryPath, fileName));
    const extension1TagsFilePath = extension1FunctionFilePaths[0];
    const extension1FeaturesFilePath = extension1FunctionFilePaths[1];
    const extension1EmbeddingsFilePath = extension1FunctionFilePaths[2];
    const extension2FunctionFilePaths = [ `tag-${imageId}` ].map(fileName => path.join(extension2DirectoryPath, fileName));
    const extension1FeaturesEventFilePath = path.join(extension1DirectoryPath, "image.computeFeatures");
    const extension1TagsEventFilePath = path.join(extension1DirectoryPath, "image.computeTags");
    const extension1EmbeddingsEventFilePath = path.join(extension1DirectoryPath, "image.computeEmbeddings");
    const extension1FilePaths = [ extension1FeaturesEventFilePath, extension1TagsEventFilePath, extension1EmbeddingsEventFilePath ];
    const extension2FeaturesEventFilePath = path.join(extension2DirectoryPath, "image.computeFeatures");
    const extension2TagsEventFilePath = path.join(extension2DirectoryPath, "image.computeTags");
    const extension2FilePaths = [ extension2FeaturesEventFilePath, extension2TagsEventFilePath ];
    const functionFilePaths = extension1FunctionFilePaths.concat(extension2FunctionFilePaths);
    const allFilePaths = functionFilePaths.concat(extension1FilePaths).concat(extension2FilePaths);

    const deleteAllFilePaths = () =>
    {
      for (const filePath of allFilePaths)
      {
        if (fs.existsSync(filePath) === true)
        {
          fs.rmSync(filePath);
        }
      }
    };
    const waitForFilePaths = async (filePaths: string[]): Promise<void> =>
    {
      await base.waitUntil(async () =>
      {
        return filePaths.map(filePath => fs.existsSync(filePath) === true).filter(value => value === false).length === 0;
      });

    };
    const checkFilePaths = (filePaths: string[], shouldExist: boolean) =>
    {
      for (const filePath of filePaths)
      {
        expect(fs.existsSync(filePath)).toEqual(shouldExist);
      }
    };
    const checkAllFilePaths = () =>
    {
      checkFilePaths(functionFilePaths, true);
    };
    const readEventValue = (eventFilePath: string): Record<string, any> =>
    {
      return JSON.parse(fs.readFileSync(eventFilePath, { encoding: "utf8" }));
    };

    // With no captions, eligible tags nor embeddings configuration, features, tags and embeddings events are not emitted on synchronize, only plain tags are
    await base.getExtensionController().synchronize(extension1.manifest.id);
    await base.getExtensionController().synchronize(extension2.manifest.id);
    await waitForFilePaths(extension2FunctionFilePaths);
    checkFilePaths([ extension1TagsFilePath, extension1FeaturesFilePath, extension1EmbeddingsFilePath ], false);
    checkFilePaths([ extension1FeaturesEventFilePath, extension1TagsEventFilePath, extension1EmbeddingsEventFilePath ], false);

    const searchParameters: SearchParameters = {
      filter: {
        origin: {
          kind: SearchOriginKind.Images,
          ids: [ imageId ]
        }
      }
    };

    {
      // With captions, eligible tags nor embeddings configuration, no events are emitted for features, tags and embeddings
      await base.getImageController().runCapabilities(imageId, undefined, undefined);
      checkFilePaths([ extension1FeaturesEventFilePath, extension1TagsEventFilePath, extension1EmbeddingsEventFilePath ], false);
      deleteAllFilePaths();
    }

    const tagsPlaceholder = "{tags}";
    const aiModel1 =
      {
        technicalId: "gemma4",
        name: "Gemma 4 E2B",
        modalities: [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags, AiModelModality.ImageEmbeddings ],
        comment: "Multimodal model"
      };
    const aiModel2 =
      {
        technicalId: "qwen3",
        name: "Qwen 3 8B",
        modalities: [ AiModelModality.ImageCaptions, AiModelModality.ImageEligibleTags, AiModelModality.ImageEmbeddings ]
      };
    const captionsQuestion1 = "Describe this image in one sentence.";
    const captionsQuestion2 = "Indicate the tags which best apply to the image.";
    const eligibleTagsQuestion1 = `What are the tags which best apply to the image among the following list: ${tagsPlaceholder}.`;
    const eligibleTagsQuestion2 = `Pick the tags that best fit the image from this list: ${tagsPlaceholder}.`;
    const tags1 = [ "portrait", "landscape", "night" ];
    const tags2 = [ "sunset", "mountain" ];

    {
      // With configured caption and eligible tags instructions, the emitted arrays carry the resolved entries with the full model descriptors
      await base.getExtensionController().setAiModels(Base.allPolicyContext, extension1.manifest.id, [ aiModel1, aiModel2 ]);

      {
        // We verify that an eligible tags question without the placeholder is rejected
        const invalidQuestion = "Pick the tags that best fit the image.";
        await expect(async () =>
        {
          await base.getExtensionController().setEligibleTagsInstructions(Base.allPolicyContext, extension1.manifest.id, [
            {
              aiModelTechnicalId: aiModel1.technicalId,
              question: invalidQuestion,
              tags: tags1,
              isAuto: true,
              enabled: true
            }
          ]);
        }).rejects.toThrow(new ServiceError(`The parameter '[0].question' with value '${invalidQuestion}' is invalid because it does not contain the '${tagsPlaceholder}' string`, BAD_REQUEST, base.badParameterCode));
      }

      {
        // We verify that an instruction without the mandatory isAuto flag is rejected
        await expect(async () =>
        {
          await base.getExtensionController().setCaptionInstructions(Base.allPolicyContext, extension1.manifest.id, [
            // @ts-ignore
            { aiModelTechnicalId: aiModel1.technicalId, question: captionsQuestion1, enabled: true }
          ]);
        }).rejects.toThrow(new ServiceError("The item with index '0' is invalid: the property 'isAuto' is invalid, because isAuto should not be null or undefined", BAD_REQUEST, base.badParameterCode));
      }

      await base.getExtensionController().setCaptionInstructions(Base.allPolicyContext, extension1.manifest.id, [
        { aiModelTechnicalId: aiModel1.technicalId, question: captionsQuestion1, isAuto: true, enabled: true },
        { aiModelTechnicalId: aiModel2.technicalId, question: captionsQuestion2, isAuto: true, enabled: true }
      ]);
      await base.getExtensionController().setEligibleTagsInstructions(Base.allPolicyContext, extension1.manifest.id, [
        {
          aiModelTechnicalId: aiModel1.technicalId,
          question: eligibleTagsQuestion1,
          tags: tags1,
          isAuto: true,
          enabled: true
        },
        {
          aiModelTechnicalId: aiModel2.technicalId,
          question: eligibleTagsQuestion2,
          tags: tags2,
          isAuto: true,
          enabled: true
        }
      ]);
      await base.getExtensionController().setEmbeddingInstructions(Base.allPolicyContext, extension1.manifest.id, [
        {
          aiModelTechnicalId: aiModel1.technicalId,
          isAuto: true,
          enabled: true
        },
        {
          aiModelTechnicalId: aiModel2.technicalId,
          isAuto: true,
          enabled: true
        }
      ]);
      await base.getImageController().runCapabilities(imageId, undefined, undefined);
      expect(readEventValue(extension1FeaturesEventFilePath)).toEqual({
        id: imageId,
        captions: [
          { aiModel: aiModel1, question: captionsQuestion1 },
          { aiModel: aiModel2, question: captionsQuestion2 }
        ]
      });
      expect(readEventValue(extension1TagsEventFilePath)).toEqual({
        id: imageId,
        eligibleTags: [
          { aiModel: aiModel1, question: eligibleTagsQuestion1, tags: tags1 },
          { aiModel: aiModel2, question: eligibleTagsQuestion2, tags: tags2 }
        ]
      });
      expect(readEventValue(extension1EmbeddingsEventFilePath)).toEqual({
        id: imageId,
        embeddings: [
          { aiModel: aiModel1 },
          { aiModel: aiModel2 }
        ]
      });
      checkFilePaths([ extension2FeaturesEventFilePath ], false);
      expect(readEventValue(extension2TagsEventFilePath)).toEqual({ id: imageId });
      deleteAllFilePaths();
    }

    {
      // We synchronize all the enabled extensions through the single-image endpoint
      deleteAllFilePaths();
      await base.getImageController().runCapabilities(imageId, undefined, undefined);
      checkAllFilePaths();

      // We synchronize all the enabled extensions through the search endpoint
      deleteAllFilePaths();
      await base.getImageController().searchRunCapabilities(undefined, searchParameters, undefined);
      checkAllFilePaths();

      // We restrict the single-image synchronization to the extension1 only
      deleteAllFilePaths();
      await base.getImageController().runCapabilities(imageId, [ extension1.manifest.id ], undefined);
      checkFilePaths(extension1FunctionFilePaths, true);
      checkFilePaths(extension2FunctionFilePaths, false);

      // We restrict the search synchronization to the extension1 only
      deleteAllFilePaths();
      await base.getImageController().searchRunCapabilities([ extension2.manifest.id ], searchParameters, undefined);
      checkFilePaths(extension2FunctionFilePaths, true);
      checkFilePaths(extension1FunctionFilePaths, false);
      deleteAllFilePaths();
    }

    {
      // We remove the first model, so that the first entry now references an unknown AI model
      await base.getExtensionController().setAiModels(Base.allPolicyContext, extension1.manifest.id, [ aiModel2 ]);
      await base.getImageController().runCapabilities(imageId, undefined, undefined);
      expect(readEventValue(extension1FeaturesEventFilePath)).toEqual({
        id: imageId,
        captions: [ { aiModel: aiModel2, question: captionsQuestion2 } ]
      });
      expect(readEventValue(extension1TagsEventFilePath)).toEqual({
        id: imageId,
        eligibleTags: [ { aiModel: aiModel2, question: eligibleTagsQuestion2, tags: tags2 } ]
      });
      expect(readEventValue(extension1EmbeddingsEventFilePath)).toEqual({
        id: imageId,
        embeddings: [ { aiModel: aiModel2 } ]
      });
    }

    {
      // With one enabled and one disabled caption, eligible tags and embeddings instruction, only the enabled entry belongs to the emitted arrays
      await base.getExtensionController().setAiModels(Base.allPolicyContext, extension1.manifest.id, [ aiModel1, aiModel2 ]);
      await base.getExtensionController().setCaptionInstructions(Base.allPolicyContext, extension1.manifest.id, [
        { aiModelTechnicalId: aiModel1.technicalId, question: captionsQuestion1, isAuto: true, enabled: true },
        { aiModelTechnicalId: aiModel2.technicalId, question: captionsQuestion2, isAuto: true, enabled: false }
      ]);
      await base.getExtensionController().setEligibleTagsInstructions(Base.allPolicyContext, extension1.manifest.id, [
        {
          aiModelTechnicalId: aiModel1.technicalId,
          question: eligibleTagsQuestion1,
          tags: tags1,
          isAuto: true,
          enabled: false
        },
        {
          aiModelTechnicalId: aiModel2.technicalId,
          question: eligibleTagsQuestion2,
          tags: tags2,
          isAuto: true,
          enabled: true
        }
      ]);
      await base.getExtensionController().setEmbeddingInstructions(Base.allPolicyContext, extension1.manifest.id, [
        {
          aiModelTechnicalId: aiModel1.technicalId,
          isAuto: true,
          enabled: true
        },
        {
          aiModelTechnicalId: aiModel2.technicalId,
          isAuto: true,
          enabled: false
        }
      ]);
      await base.getImageController().runCapabilities(imageId, undefined, undefined);
      expect(readEventValue(extension1FeaturesEventFilePath)).toEqual({
        id: imageId,
        captions: [ { aiModel: aiModel1, question: captionsQuestion1 } ]
      });
      expect(readEventValue(extension1TagsEventFilePath)).toEqual({
        id: imageId,
        eligibleTags: [ { aiModel: aiModel2, question: eligibleTagsQuestion2, tags: tags2 } ]
      });
      expect(readEventValue(extension1EmbeddingsEventFilePath)).toEqual({
        id: imageId,
        embeddings: [ { aiModel: aiModel1 } ]
      });
      deleteAllFilePaths();
    }

    {
      // We only run the image tags capability on all extensions
      await base.getImageController().runCapabilities(imageId, undefined, [ ManifestCapabilityId.ImageTags ]);
      checkFilePaths([ extension1FeaturesEventFilePath, extension1EmbeddingsEventFilePath, extension2FeaturesEventFilePath ], false);
      checkFilePaths([ extension1TagsEventFilePath, extension2TagsEventFilePath ], true);
      deleteAllFilePaths();
    }

    {
      // The only run the images with the features capability on all extensions
      await base.getImageController().searchRunCapabilities(undefined, searchParameters, [ ManifestCapabilityId.ImageFeatures ]);
      checkFilePaths([ extension1FeaturesEventFilePath ], true);
      checkFilePaths([ extension1TagsEventFilePath, extension1EmbeddingsEventFilePath, extension2FeaturesEventFilePath, extension2TagsEventFilePath ], false);
      deleteAllFilePaths();
    }

    {
      // The only run the images with the tags capability on 1 extension
      await base.getImageController().searchRunCapabilities([ extension1.manifest.id ], searchParameters, [ ManifestCapabilityId.ImageTags ]);
      checkFilePaths([ extension1TagsEventFilePath ], true);
      checkFilePaths([ extension1FeaturesEventFilePath, extension1EmbeddingsEventFilePath, extension2FeaturesEventFilePath, extension2TagsEventFilePath ], false);
      deleteAllFilePaths();
    }

    {
      // We only run the image embeddings capability on all extensions
      await base.getImageController().runCapabilities(imageId, undefined, [ ManifestCapabilityId.ImageEmbeddings ]);
      checkFilePaths([ extension1EmbeddingsEventFilePath ], true);
      checkFilePaths([ extension1FeaturesEventFilePath, extension1TagsEventFilePath, extension2FeaturesEventFilePath, extension2TagsEventFilePath ], false);
      deleteAllFilePaths();
    }

    {
      // We verify that an empty identifier list behaves like an unrestricted synchronization
      await base.getImageController().runCapabilities(imageId, [], undefined);
      checkAllFilePaths();
      deleteAllFilePaths();
    }

    {
      // We verify that when the repository is disabled, "runCapabilities()" throws and "searchRunCapabilities()" skips the image
      await base.getRepositoryController().setMode(image.repositoryId, RepositoryMode.Disabled);
      await expect(async () =>
      {
        await base.getImageController().runCapabilities(imageId, undefined, undefined);
      }).rejects.toThrow(new ServiceError(`The repository with id '${image.repositoryId}' is disabled`, BAD_REQUEST, base.badParameterCode));
      await base.getImageController().searchRunCapabilities(undefined, searchParameters, undefined);
      checkFilePaths(allFilePaths, false);
      await base.getRepositoryController().setMode(image.repositoryId, RepositoryMode.Watching);
      await base.waitUntilRepositoryWatching(image.repositoryId);
      deleteAllFilePaths();
    }

    {
      // We verify that an unknown extension identifier is rejected by both endpoints
      const unknownExtensionId = "unknownExtension";
      await expect(async () =>
      {
        await base.getImageController().runCapabilities(imageId, [ unknownExtensionId ], undefined);
      }).rejects.toThrow(new ServiceError(`The parameter 'extensionIds' is invalid because the extension with id '${unknownExtensionId}' does not exist`, BAD_REQUEST, base.badParameterCode));
      await expect(async () =>
      {
        await base.getImageController().searchRunCapabilities([ unknownExtensionId ], searchParameters, undefined);
      }).rejects.toThrow(new ServiceError(`The parameter 'extensionIds' is invalid because the extension with id '${unknownExtensionId}' does not exist`, BAD_REQUEST, base.badParameterCode));
    }

    {
      // We verify that a paused extension identifier is rejected by both endpoints
      await base.getExtensionController().changeState(extension2.manifest.id, ExtensionState.Paused);
      await expect(async () =>
      {
        await base.getImageController().runCapabilities(imageId, [ extension2.manifest.id ], undefined);
      }).rejects.toThrow(new ServiceError(`The parameter 'extensionIds' is invalid because the extension with id '${extension2.manifest.id}' is not enabled`, BAD_REQUEST, base.badParameterCode));
      await expect(async () =>
      {
        await base.getImageController().searchRunCapabilities([ extension2.manifest.id ], searchParameters, undefined);
      }).rejects.toThrow(new ServiceError(`The parameter 'extensionIds' is invalid because the extension with id '${extension2.manifest.id}' is not enabled`, BAD_REQUEST, base.badParameterCode));
    }

    {
      // We assess with an empty array of capabilities
      await expect(async () =>
      {
        await base.getImageController().runCapabilities(imageId, undefined, []);
      }).rejects.toThrow(new ServiceError("The parameter 'capabilityIds' with value [] is invalid because it cannot be empty", BAD_REQUEST, base.badParameterCode));
      await expect(async () =>
      {
        await base.getImageController().searchRunCapabilities(undefined, searchParameters, []);
      }).rejects.toThrow(new ServiceError("The parameter 'capabilityIds' with value [] is invalid because it cannot be empty", BAD_REQUEST, base.badParameterCode));
    }

    {
      // We verify automatic triggering of capabilities on image creation and update
      await base.getExtensionController().setAiModels(Base.allPolicyContext, extension1.manifest.id, [ aiModel1, aiModel2 ]);

      {
        // When an image is created and instructions are configured, features, tags, and embeddings are automatically triggered
        await base.getExtensionController().setCaptionInstructions(Base.allPolicyContext, extension1.manifest.id, [ {
          aiModelTechnicalId: aiModel1.technicalId,
          question: captionsQuestion1,
          isAuto: true,
          enabled: true
        } ]);
        await base.getExtensionController().setEligibleTagsInstructions(Base.allPolicyContext, extension1.manifest.id, [
          {
            aiModelTechnicalId: aiModel2.technicalId,
            question: eligibleTagsQuestion2,
            tags: tags2,
            isAuto: true,
            enabled: true
          }
        ]);
        await base.getExtensionController().setEmbeddingInstructions(Base.allPolicyContext, extension1.manifest.id, [
          {
            aiModelTechnicalId: aiModel1.technicalId,
            isAuto: true,
            enabled: true
          }
        ]);
        // We simulate the creation event of the already existing image
        base.getNotifierService().emit(EventEntity.Image, ImageEventAction.Created, undefined, { id: imageId });

        await waitForFilePaths([ extension1FeaturesEventFilePath, extension1TagsEventFilePath, extension1EmbeddingsFilePath ]);

        expect(readEventValue(extension1FeaturesEventFilePath)).toEqual({
          id: imageId,
          captions: [ { aiModel: aiModel1, question: captionsQuestion1 } ]
        });
        expect(readEventValue(extension1TagsEventFilePath)).toEqual({
          id: imageId,
          eligibleTags: [ { aiModel: aiModel2, question: eligibleTagsQuestion2, tags: tags2 } ]
        });
        expect(readEventValue(extension1EmbeddingsEventFilePath)).toEqual({
          id: imageId,
          embeddings: [ { aiModel: aiModel1 } ]
        });

        checkFilePaths([ extension1EmbeddingsFilePath ], true);
        deleteAllFilePaths();
      }

      {
        // When an image is created and instructions are configured with non-auto mode, features, tags and embeddings are not emitted automatically
        await base.getExtensionController().setCaptionInstructions(Base.allPolicyContext, extension1.manifest.id, [ {
          aiModelTechnicalId: aiModel1.technicalId,
          question: captionsQuestion1,
          isAuto: false,
          enabled: true
        } ]);
        await base.getExtensionController().setEligibleTagsInstructions(Base.allPolicyContext, extension1.manifest.id, [
          {
            aiModelTechnicalId: aiModel2.technicalId,
            question: eligibleTagsQuestion2,
            tags: tags2,
            isAuto: false,
            enabled: true
          }
        ]);
        await base.getExtensionController().setEmbeddingInstructions(Base.allPolicyContext, extension1.manifest.id, [
          {
            aiModelTechnicalId: aiModel1.technicalId,
            isAuto: false,
            enabled: true
          }
        ]);

        base.getNotifierService().emit(EventEntity.Image, ImageEventAction.Created, undefined, { id: imageId });

        checkFilePaths([ extension1FeaturesEventFilePath ], false);
        checkFilePaths([ extension1TagsEventFilePath ], false);
        checkFilePaths([ extension1EmbeddingsFilePath ], false);
        checkFilePaths([ extension1EmbeddingsEventFilePath ], false);
        deleteAllFilePaths();

        // But manual runCapabilities still executes them because it ignores the auto mode and only checks whether an instruction is enabled
        await base.getImageController().runCapabilities(imageId, undefined, undefined);
        expect(readEventValue(extension1FeaturesEventFilePath)).toEqual({
          id: imageId,
          captions: [ { aiModel: aiModel1, question: captionsQuestion1 } ]
        });
        expect(readEventValue(extension1TagsEventFilePath)).toEqual({
          id: imageId,
          eligibleTags: [ { aiModel: aiModel2, question: eligibleTagsQuestion2, tags: tags2 } ]
        });
        expect(readEventValue(extension1EmbeddingsEventFilePath)).toEqual({
          id: imageId,
          embeddings: [ { aiModel: aiModel1 } ]
        });
        deleteAllFilePaths();
      }

      {
        // When an image is updated and instructions are configured with auto mode, features, tags and embeddings are emitted
        await base.getExtensionController().setCaptionInstructions(Base.allPolicyContext, extension1.manifest.id, [ {
          aiModelTechnicalId: aiModel1.technicalId,
          question: captionsQuestion1,
          isAuto: true,
          enabled: true
        } ]);
        await base.getExtensionController().setEligibleTagsInstructions(Base.allPolicyContext, extension1.manifest.id, [
          {
            aiModelTechnicalId: aiModel2.technicalId,
            question: eligibleTagsQuestion2,
            tags: tags2,
            isAuto: true,
            enabled: true
          }
        ]);
        await base.getExtensionController().setEmbeddingInstructions(Base.allPolicyContext, extension1.manifest.id, [
          {
            aiModelTechnicalId: aiModel1.technicalId,
            isAuto: true,
            enabled: true
          }
        ]);

        // We simulate the update event of the already existing image
        base.getNotifierService().emit(EventEntity.Image, ImageEventAction.Updated, undefined, { id: imageId });
        await waitForFilePaths([ extension1FeaturesEventFilePath, extension1TagsEventFilePath, extension1EmbeddingsFilePath ]);

        checkFilePaths([ extension1FeaturesEventFilePath ], true);
        checkFilePaths([ extension1TagsEventFilePath ], true);
        checkFilePaths([ extension1EmbeddingsFilePath ], true);
        deleteAllFilePaths();
      }

      {
        // When an image is updated and instructions are empty, features, tags and embeddings are not emitted
        await base.getExtensionController().setCaptionInstructions(Base.allPolicyContext, extension1.manifest.id, []);
        await base.getExtensionController().setEligibleTagsInstructions(Base.allPolicyContext, extension1.manifest.id, []);
        await base.getExtensionController().setEmbeddingInstructions(Base.allPolicyContext, extension1.manifest.id, []);

        // We simulate the update event of the already existing image
        base.getNotifierService().emit(EventEntity.Image, ImageEventAction.Updated, undefined, { id: imageId });

        checkFilePaths([ extension1FeaturesEventFilePath ], false);
        checkFilePaths([ extension1TagsEventFilePath ], false);
        checkFilePaths([ extension1EmbeddingsFilePath ], false);
        checkFilePaths([ extension1EmbeddingsEventFilePath ], false);
        deleteAllFilePaths();
      }
    }
  });

  test.each(imageCases)("mediaUrl with image '$fileName'", async ({ format, fileName, width, height }: ImageCase) =>
  {
    const { image } = await base.prepareRepositoryWithImage(fileName);
    const sizes = [ undefined, 100, 200 ];
    for (const requestedFormat of [ undefined, ...ImageFormats ])
    {
      for (const requestedWidth of sizes)
      {
        for (const requestedHeight of sizes)
        {
          for (const requestedResizeRender of [ undefined, ImageResizeRender.Inbox, ImageResizeRender.Outbox ])
          {
            const mediaUrl = await base.getImageController().mediaUrl(image.id, {
              format: requestedFormat,
              width: requestedWidth,
              height: requestedHeight,
              resizeRender: requestedResizeRender
            });
            expect(mediaUrl.id).toEqual(image.id);
            const url = mediaUrl.url;
            if (requestedFormat !== undefined)
            {
              expect(url).toContain(`f=${requestedFormat}`);
            }
            if (requestedWidth !== undefined)
            {
              expect(url).toContain(`w=${requestedWidth}`);
            }
            if (requestedHeight !== undefined)
            {
              expect(url).toContain(`h=${requestedHeight}`);
            }
            if (requestedResizeRender !== undefined)
            {
              expect(url).toContain(`r=${requestedResizeRender}`);
            }
            const response = await fetch(url);
            expect(response.status).toEqual(OK);
            const arrayBuffer = await response.arrayBuffer();
            const miscellaneousMetadata = await readMetadata(Buffer.from(arrayBuffer));
            expect(((requestedFormat === ImageFormat.HEIF || (requestedFormat === undefined && format == ImageFormat.HEIF)) && miscellaneousMetadata.format === ImageFormat.AVIF) ? ImageFormat.HEIF : miscellaneousMetadata.format).toEqual(requestedFormat ?? format);
            if (requestedWidth === undefined && requestedHeight === undefined)
            {
              expect(miscellaneousMetadata.width).toEqual(width);
              expect(miscellaneousMetadata.height).toEqual(height);
            }
            else
            {
              if (requestedHeight === undefined)
              {
                expect(miscellaneousMetadata.width).toEqual(requestedWidth ?? width);
              }
              else if (requestedWidth === undefined)
              {
                expect(miscellaneousMetadata.height).toEqual(requestedHeight ?? height);
              }
              else
              {
                const originalRatio = width / height;
                const requestedRatio = requestedWidth / requestedHeight;
                const isOriginalRatioGreater = originalRatio >= requestedRatio;
                const condition = (requestedResizeRender === undefined || requestedResizeRender === ImageResizeRender.Inbox) ? isOriginalRatioGreater : !isOriginalRatioGreater;
                expect(miscellaneousMetadata.width).toEqual(condition === true ? requestedWidth : Math.round(requestedHeight * originalRatio));
                expect(miscellaneousMetadata.height).toEqual(condition === true ? Math.round(requestedWidth / originalRatio) : requestedHeight);
              }
            }
          }
        }
      }
    }
  });

});
