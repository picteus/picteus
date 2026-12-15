import { Buffer } from "node:buffer";

import {
  type ApplicationMetadata,
  type GenerationRecipe,
  type Image,
  ImageApi,
  type ImageEmbedding,
  type ImageFeature,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageFormat,
  type ImageMetadata,
  ImageResizeRender
} from "../picteus-ws-client";
import {
  type CaptionFeatureInput,
  type DownloadedImageBase64,
  type DownloadImageOptions
} from "../generated/sdkModels";
import { type UiContainer } from "../generated/viewKit";


const IMAGE_FORMAT_TO_MIME_TYPE: Readonly<Record<ImageFormat, string>> =
  {
    [ImageFormat.Png]: "image/png",
    [ImageFormat.Jpeg]: "image/jpeg",
    [ImageFormat.Webp]: "image/webp",
    [ImageFormat.Gif]: "image/gif",
    [ImageFormat.Avif]: "image/avif",
    [ImageFormat.Heif]: "image/heif"
  };

export interface RecipeFeatureOptions
{

  readonly uiContainer?: UiContainer;

  readonly extraFeatures?: ImageFeature[];

}

export class ImagesApiHelper
{

  private readonly extensionId: string;

  private readonly imageApi: ImageApi;

  constructor(extensionId: string, imageApi: ImageApi)
  {
    this.extensionId = extensionId;
    this.imageApi = imageApi;
  }

  async get(imageId: string): Promise<Image>
  {
    return await this.imageApi.imageGet({ id: imageId });
  }

  async downloadBytes(imageId: string, options?: DownloadImageOptions): Promise<Buffer>
  {
    const blob = await this.downloadBlob(imageId, options);
    return Buffer.from(await blob.arrayBuffer());
  }

  async downloadBase64(imageId: string, options?: DownloadImageOptions): Promise<DownloadedImageBase64>
  {
    const blob = await this.downloadBlob(imageId, options);
    const buffer = Buffer.from(await blob.arrayBuffer());
    const mimeType = this.resolveMimeType(options?.format, blob.type);
    return {
      base64: buffer.toString("base64"),
      mimeType
    };
  }

  async getTags(imageId: string): Promise<string[]>
  {
    return await this.imageApi.imageGetTags({
      id: imageId,
      extensionId: this.extensionId
    });
  }

  async setTags(imageId: string, tags: string[]): Promise<void>
  {
    const uniqueTags = Array.from(new Set(tags));
    await this.imageApi.imageSetTags({
      id: imageId,
      extensionId: this.extensionId,
      requestBody: uniqueTags
    });
  }

  async ensureTags(imageId: string, tags: string[]): Promise<void>
  {
    const uniqueTags = Array.from(new Set(tags));
    if (uniqueTags.length === 0)
    {
      return;
    }
    await this.imageApi.imageEnsureTags({
      id: imageId,
      extensionId: this.extensionId,
      requestBody: uniqueTags
    });
  }

  async setSelfTag(imageId: string, isEnabled: boolean): Promise<void>
  {
    await this.setTags(imageId, isEnabled === true ? [ this.extensionId ] : []);
  }

  async getFeatures(imageId: string): Promise<ImageFeature[]>
  {
    return await this.imageApi.imageGetFeatures({
      id: imageId,
      extensionId: this.extensionId
    });
  }

  async setFeatures(imageId: string, features: ImageFeature[]): Promise<void>
  {
    await this.imageApi.imageSetFeatures({
      id: imageId,
      extensionId: this.extensionId,
      imageFeature: features
    });
  }

  async ensureFeatures(imageId: string, features: ImageFeature[]): Promise<void>
  {
    if (features.length === 0)
    {
      return;
    }
    await this.imageApi.imageEnsureFeatures({
      id: imageId,
      extensionId: this.extensionId,
      imageFeature: features
    });
  }

  async setCaptions(imageId: string, captions: CaptionFeatureInput[]): Promise<void>
  {
    const features = this.buildCaptionFeatures(captions);
    await this.setFeatures(imageId, features);
  }

  async ensureCaptions(imageId: string, captions: CaptionFeatureInput[]): Promise<void>
  {
    const features = this.buildCaptionFeatures(captions);
    await this.ensureFeatures(imageId, features);
  }

  async ensureRecipe(imageId: string, recipe: GenerationRecipe, options?: RecipeFeatureOptions): Promise<void>
  {
    const features = this.buildRecipeFeatures(recipe, options);
    await this.ensureFeatures(imageId, features);
  }

  async setRecipe(imageId: string, recipe: GenerationRecipe, options?: RecipeFeatureOptions): Promise<void>
  {
    const features = this.buildRecipeFeatures(recipe, options);
    await this.setFeatures(imageId, features);
  }

  async ensureEmbeddings(imageId: string, embeddings: ImageEmbedding[]): Promise<void>
  {
    if (embeddings.length === 0)
    {
      return;
    }
    await this.imageApi.imageEnsureEmbeddings({
      id: imageId,
      extensionId: this.extensionId,
      imageEmbedding: embeddings
    });
  }

  async getMetadata(imageId: string): Promise<ImageMetadata>
  {
    return await this.imageApi.imageGetMetadata({ id: imageId });
  }

  async getMetadataJson(imageId: string): Promise<Record<string, unknown> | undefined>
  {
    const metadata = await this.getMetadata(imageId);
    if (metadata.all === undefined)
    {
      return undefined;
    }
    return JSON.parse(metadata.all) as Record<string, unknown>;
  }

  async getApplicationMetadata(imageId: string): Promise<ApplicationMetadata>
  {
    return await this.imageApi.imageGetApplicationMetadata({ id: imageId });
  }

  public async downloadBlob(imageId: string, options?: DownloadImageOptions): Promise<Blob>
  {
    const width = options?.width ?? options?.edge;
    const height = options?.height ?? options?.edge;
    const resizeRender = options?.resizeRender ?? (options?.edge !== undefined ? ImageResizeRender.Outbox : undefined);
    const stripMetadata = options?.stripMetadata ?? (options?.edge !== undefined ? true : undefined);
    return await this.imageApi.imageDownload({
      id: imageId,
      format: options?.format,
      width,
      height,
      resizeRender,
      stripMetadata
    });
  }

  private resolveMimeType(format: ImageFormat | undefined, blobType: string): string
  {
    if (format !== undefined && IMAGE_FORMAT_TO_MIME_TYPE[format] !== undefined)
    {
      return IMAGE_FORMAT_TO_MIME_TYPE[format];
    }
    if (blobType.length > 0)
    {
      return blobType;
    }
    return "application/octet-stream";
  }

  private buildCaptionFeatures(captions: CaptionFeatureInput[]): ImageFeature[]
  {
    return captions
      .filter(caption => caption.value.length > 0)
      .map(caption =>
      {
        return {
          type: ImageFeatureType.Caption,
          format: ImageFeatureFormat.String,
          name: caption.modelTechnicalId,
          value: caption.value
        };
      });
  }

  private buildRecipeFeatures(recipe: GenerationRecipe, options?: RecipeFeatureOptions): ImageFeature[]
  {
    const features: ImageFeature[] =
      [
        {
          type: ImageFeatureType.Recipe,
          format: ImageFeatureFormat.Json,
          value: JSON.stringify(recipe)
        }
      ];
    if (options?.uiContainer !== undefined)
    {
      const serializedUiContainer = options.uiContainer.toString !== Object.prototype.toString
        ? options.uiContainer.toString()
        : JSON.stringify(options.uiContainer);
      features.push({
        type: ImageFeatureType.Recipe,
        format: ImageFeatureFormat.Ui,
        value: serializedUiContainer
      });
    }
    if (options?.extraFeatures !== undefined && options.extraFeatures.length > 0)
    {
      features.push(...options.extraFeatures);
    }
    return features;
  }

}
