import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";

import {
  type AiModel,
  AiModelModality,
  GenerationError,
  GenerationErrorCode,
  PicteusError
} from "@picteus/extension-sdk";

import {
  type ApplyStyleTransferToImage200Response,
  type ChangeCameraRequest,
  Configuration,
  type CreateImageFromTextFlux200Response,
  type CreativeRequest,
  type FaithfulRequest,
  type FlexibleRequest,
  type GetStyleTransferTaskStatus200Response,
  IdeogramImageEditApi,
  ImageChangeCameraApi,
  ImageExpandApi,
  type ImageExpandIdeogramRequest,
  type ImageExpandRequest,
  type ImageExpandSeedreamV45Request,
  ImageRelightApi,
  ImageStyleTransferApi,
  ImageUpscalerApi,
  type ImageUpscaleRequestContent,
  type InlineObject4,
  MysticApi,
  type MysticRequest,
  ReimagineFluxApi,
  type ReimagineFluxRequest,
  type RelightRequest,
  RemoveBackgroundApi,
  type RequestContent,
  type RequestContent2,
  type RequestContent3,
  type RequestContent9,
  ResponseError,
  SkinEnhancerApi,
  type StyleTransferRequestContent,
  type TaskDetail,
  TextToImageApi,
  UploadContentType,
  UploadsApi,
  UpscalerPrecisionApi
} from "./generated";


export const MAGNIFIC_PROVIDER_NAME = "Magnific";
export const MAGNIFIC_API_NAME = `${MAGNIFIC_PROVIDER_NAME} API`;
const MAGNIFIC_VIA_API_SUFFIX = `via the ${MAGNIFIC_API_NAME}.`;
const RAW_STATUS_COMPLETED = "COMPLETED";
const RAW_STATUS_FAILED = "FAILED";

export enum MagnificModelTechnicalId
{
  Upscaler = "magnific-upscaler",
  UpscalerPrecision = "magnific-upscaler-precision",
  UpscalerPrecisionV2 = "magnific-upscaler-precision-v2",
  FluxProExpander = "flux-pro-expander",
  IdeogramExpander = "ideogram-expander",
  SeedreamV45Expander = "seedream-v4-5-expander",
  IdeogramImageEdit = "ideogram-image-edit",
  RemoveBackground = "magnific-remove-background",
  ImageRelight = "magnific-image-relight",
  ImageStyleTransfer = "magnific-image-style-transfer",
  ImageChangeCamera = "magnific-image-change-camera",
  SkinEnhancer = "magnific-skin-enhancer",
  ReimagineFlux = "magnific-reimagine-flux",
  Mystic = "magnific-mystic",
  MagnificOne = "magnific-one",
  Flux2Pro = "flux-2-pro",
  Flux2Flex = "flux-2-flex",
  Flux2Klein = "flux-2-klein",
  Flux2Turbo = "flux-2-turbo",
  FluxKontextPro = "flux-kontext-pro",
  FluxKontextMax = "flux-kontext-max",
  FluxProV11 = "flux-pro-v1-1",
  FluxDev = "flux-dev",
  Hyperflux = "hyperflux",
  SeedreamV4 = "seedream-v4",
  SeedreamV4Edit = "seedream-v4-edit",
  SeedreamV45 = "seedream-v4-5",
  SeedreamV45Edit = "seedream-v4-5-edit",
  SeedreamV5Lite = "seedream-v5-lite",
  SeedreamV5LiteEdit = "seedream-v5-lite-edit",
  SeedreamV5Pro = "seedream-v5-pro",
  SeedreamV5ProEdit = "seedream-v5-pro-edit",
  NanoBananaPro = "nano-banana-pro",
  NanoBananaProFlash = "nano-banana-pro-flash",
  NanoBanana21 = "nano-banana-2-1",
  Gemini25FlashImagePreview = "gemini-2-5-flash-image-preview",
  GptImage2 = "gpt-image-2",
  GptImage2Edit = "gpt-image-2-edit",
  GptImage25 = "gpt-image-2-5",
  GptImage25Edit = "gpt-image-2-5-edit",
  Ideogram4 = "ideogram-4",
  Ideogram45 = "ideogram-4-5",
  RecraftV4 = "recraft-v4",
  RecraftV41 = "recraft-v4-1",
  RecraftV4Pro = "recraft-v4-pro",
  QwenImage3 = "qwen-image-3",
  QwenImage3Pro = "qwen-image-3-pro",
  Runway = "runway",
  ZImage = "z-image",
  ClassicFast = "classic-fast"
}

export enum MagnificSkinEnhancerMode
{
  Creative = "creative",
  Faithful = "faithful",
  Flexible = "flexible"
}

export type MagnificAiModel = Omit<AiModel, "specifications">;

export enum MagnificTaskStatusValue
{
  Pending = "pending",
  Completed = "completed",
  Failed = "failed"
}

export interface MagnificTaskStatus
{

  readonly taskId: string;

  readonly status: MagnificTaskStatusValue;

  readonly rawStatus: string;

  readonly generatedUrls: string[];

  readonly generatedImages?: readonly Buffer[];

}

export interface MagnificUploadedImage
{

  readonly fileId: string;

  readonly assetUrl: string;

  readonly contentType: UploadContentType;

}

export type MagnificRawTaskResponse =
  | GetStyleTransferTaskStatus200Response
  | InlineObject4
  | CreateImageFromTextFlux200Response
  | ApplyStyleTransferToImage200Response
  | TaskDetail;

export interface MagnificClientDependencies
{

  readonly fetchFunction?: typeof fetch;

}

export class MagnificError extends Error
{

  constructor(readonly code: GenerationErrorCode, message: string, cause?: unknown)
  {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "MagnificError";
  }

}

export class MagnificClient
{

  private static readonly availableModels: readonly MagnificAiModel[] =
    [
      {
        technicalId: MagnificModelTechnicalId.Upscaler,
        name: `${MAGNIFIC_PROVIDER_NAME} Upscaler`,
        comment: "Creative AI image upscaler supporting 2x to 16x scaling with engine and style controls.",
        modalities: [ AiModelModality.ImageUpscaling ]
      },
      {
        technicalId: MagnificModelTechnicalId.UpscalerPrecision,
        name: `${MAGNIFIC_PROVIDER_NAME} Upscaler Precision`,
        comment: "Faithful AI upscaler that preserves original details with sharpen, smart grain, and ultra detail controls.",
        modalities: [ AiModelModality.ImageUpscaling ]
      },
      {
        technicalId: MagnificModelTechnicalId.UpscalerPrecisionV2,
        name: `${MAGNIFIC_PROVIDER_NAME} Upscaler Precision V2`,
        comment: "Second-generation precision upscaler adding flavor presets and configurable scale factors.",
        modalities: [ AiModelModality.ImageUpscaling ]
      },
      {
        technicalId: MagnificModelTechnicalId.FluxProExpander,
        name: "Flux Pro Expander",
        comment: `Outpaints an image on any side using Flux Pro ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageOutpainting ]
      },
      {
        technicalId: MagnificModelTechnicalId.IdeogramExpander,
        name: "Ideogram Expander",
        comment: `Outpaints an image on any side using Ideogram ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageOutpainting ]
      },
      {
        technicalId: MagnificModelTechnicalId.SeedreamV45Expander,
        name: "Seedream v4.5 Expander",
        comment: `Outpaints an image on any side using Seedream v4.5 ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageOutpainting ]
      },
      {
        technicalId: MagnificModelTechnicalId.IdeogramImageEdit,
        name: "Ideogram Image Edit",
        comment: "Mask-based image inpainting with optional style and character reference images.",
        modalities: [ AiModelModality.ImageInpainting ]
      },
      {
        technicalId: MagnificModelTechnicalId.RemoveBackground,
        name: `${MAGNIFIC_PROVIDER_NAME} Remove Background`,
        comment: "Removes the background from an image and returns a high-resolution cutout.",
        modalities: [ AiModelModality.ImageBackgroundRemoval ]
      },
      {
        technicalId: MagnificModelTechnicalId.ImageRelight,
        name: `${MAGNIFIC_PROVIDER_NAME} Relight`,
        comment: "Relights an image using a text prompt, reference image, or lightmap with lighting style controls.",
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.ImageStyleTransfer,
        name: `${MAGNIFIC_PROVIDER_NAME} Style Transfer`,
        comment: "Transfers visual style from a reference image onto a source image with strength and engine controls.",
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.ImageChangeCamera,
        name: `${MAGNIFIC_PROVIDER_NAME} Change Camera`,
        comment: "Adjusts horizontal rotation, vertical tilt, and zoom of the camera around the subject.",
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.SkinEnhancer,
        name: `${MAGNIFIC_PROVIDER_NAME} Skin Enhancer`,
        comment: "Enhances portrait skin texture and detail in creative, faithful, or flexible modes.",
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.ReimagineFlux,
        name: `${MAGNIFIC_PROVIDER_NAME} Reimagine Flux`,
        comment: "Reimagines a source image with subtle, vivid, or wild creative variations.",
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.Mystic,
        name: `${MAGNIFIC_PROVIDER_NAME} Mystic`,
        comment: "High-resolution text-to-image generator with optional structure and style reference images.",
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.MagnificOne,
        name: `${MAGNIFIC_PROVIDER_NAME} One`,
        comment: "Art-directed image generation supporting quality renders, draft contact sheets, and optional style references.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.Flux2Pro,
        name: "Flux 2 Pro",
        comment: `High-fidelity Flux 2 text-to-image and multi-reference image editing ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.Flux2Flex,
        name: "Flux 2 Flex",
        comment: "Configurable Flux 2 model with guidance, step, and multi-reference controls.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.Flux2Klein,
        name: "Flux 2 Klein",
        comment: "Compact Flux 2 model supporting aspect ratio, resolution, and up to four reference images.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.Flux2Turbo,
        name: "Flux 2 Turbo",
        comment: "Fast Flux 2 text-to-image generation with custom width and height controls.",
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.FluxKontextPro,
        name: "Flux Kontext Pro",
        comment: "Context-aware Flux image generation and editing with optional reference image input.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.FluxKontextMax,
        name: "Flux Kontext Max",
        comment: "Maximum-quality context-aware Flux image editing supporting up to four input images.",
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.FluxProV11,
        name: "Flux Pro v1.1",
        comment: `Flux Pro v1.1 text-to-image generation ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.FluxDev,
        name: "Flux Dev",
        comment: `Flux Dev text-to-image generation ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.Hyperflux,
        name: "Hyperflux",
        comment: `Fast Hyperflux text-to-image generation ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.SeedreamV4,
        name: "Seedream v4",
        comment: `Seedream v4 text-to-image generation ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.SeedreamV4Edit,
        name: "Seedream v4 Edit",
        comment: `Reference-guided image editing with Seedream v4 ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.SeedreamV45,
        name: "Seedream v4.5",
        comment: `Seedream v4.5 text-to-image generation ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.SeedreamV45Edit,
        name: "Seedream v4.5 Edit",
        comment: `Reference-guided image editing with Seedream v4.5 ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.SeedreamV5Lite,
        name: "Seedream v5 Lite",
        comment: `Fast Seedream v5 Lite text-to-image generation ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.SeedreamV5LiteEdit,
        name: "Seedream v5 Lite Edit",
        comment: `Reference-guided image editing with Seedream v5 Lite ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.SeedreamV5Pro,
        name: "Seedream v5 Pro",
        comment: "High-resolution Seedream v5 Pro text-to-image generation with thinking-level control.",
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.SeedreamV5ProEdit,
        name: "Seedream v5 Pro Edit",
        comment: "High-resolution reference-guided image editing with Seedream v5 Pro.",
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.NanoBananaPro,
        name: "Nano Banana Pro",
        comment: "Nano Banana Pro image generation and editing with optional reference images.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.NanoBananaProFlash,
        name: "Nano Banana Pro Flash",
        comment: "Fast Nano Banana Pro Flash image generation and editing with optional web search grounding.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.NanoBanana21,
        name: "Nano Banana 2.1",
        comment: "Nano Banana 2.1 image generation and editing with thinking-level and web search controls.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.Gemini25FlashImagePreview,
        name: "Gemini 2.5 Flash Image Preview",
        comment: `Gemini 2.5 Flash image generation and editing preview ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.GptImage2,
        name: "GPT Image 2",
        comment: `GPT Image 2 text-to-image generation ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.GptImage2Edit,
        name: "GPT Image 2 Edit",
        comment: `Reference-guided image editing with GPT Image 2 ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.GptImage25,
        name: "GPT Image 2.5",
        comment: "GPT Image 2.5 text-to-image generation with variant, quality, and transparency controls.",
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.GptImage25Edit,
        name: "GPT Image 2.5 Edit",
        comment: `Reference-guided image editing with GPT Image 2.5 ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.Ideogram4,
        name: "Ideogram 4",
        comment: "Ideogram 4 text-to-image generation with rendering speed and magic prompt controls.",
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.Ideogram45,
        name: "Ideogram 4.5",
        comment: "Ideogram 4.5 text-to-image generation and editing with optional reference images.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.RecraftV4,
        name: "Recraft v4",
        comment: `Recraft v4 text-to-image generation ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.RecraftV41,
        name: "Recraft v4.1",
        comment: "Recraft v4.1 text-to-image generation with tier and variant controls.",
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.RecraftV4Pro,
        name: "Recraft v4 Pro",
        comment: `High-quality Recraft v4 Pro text-to-image generation ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.QwenImage3,
        name: "Qwen Image 3",
        comment: "Qwen Image 3 text-to-image generation and reference-guided editing.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.QwenImage3Pro,
        name: "Qwen Image 3 Pro",
        comment: "High-resolution Qwen Image 3 Pro text-to-image generation and editing.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: MagnificModelTechnicalId.Runway,
        name: "Runway Text to Image",
        comment: `Runway text-to-image generation ${MAGNIFIC_VIA_API_SUFFIX}`,
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.ZImage,
        name: "Z-Image",
        comment: "Z-Image text-to-image generation with configurable inference steps.",
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: MagnificModelTechnicalId.ClassicFast,
        name: `${MAGNIFIC_PROVIDER_NAME} Classic Fast`,
        comment: "Fast synchronous text-to-image generation returning up to four images directly.",
        modalities: [ AiModelModality.ImageGeneration ]
      }
    ];

  private readonly upscalerApi: ImageUpscalerApi;

  private readonly upscalerPrecisionApi: UpscalerPrecisionApi;

  private readonly expandApi: ImageExpandApi;

  private readonly ideogramImageEditApi: IdeogramImageEditApi;

  private readonly removeBackgroundApi: RemoveBackgroundApi;

  private readonly relightApi: ImageRelightApi;

  private readonly styleTransferApi: ImageStyleTransferApi;

  private readonly changeCameraApi: ImageChangeCameraApi;

  private readonly skinEnhancerApi: SkinEnhancerApi;

  private readonly reimagineFluxApi: ReimagineFluxApi;

  private readonly mysticApi: MysticApi;

  private readonly textToImageApi: TextToImageApi;

  private readonly uploadsApi: UploadsApi;

  private readonly fetchFunction: typeof fetch;

  constructor(apiKey: string, dependencies?: MagnificClientDependencies)
  {
    this.fetchFunction = dependencies?.fetchFunction ?? fetch;
    const configuration = new Configuration({ apiKey, fetchApi: this.fetchFunction });
    this.upscalerApi = new ImageUpscalerApi(configuration);
    this.upscalerPrecisionApi = new UpscalerPrecisionApi(configuration);
    this.expandApi = new ImageExpandApi(configuration);
    this.ideogramImageEditApi = new IdeogramImageEditApi(configuration);
    this.removeBackgroundApi = new RemoveBackgroundApi(configuration);
    this.relightApi = new ImageRelightApi(configuration);
    this.styleTransferApi = new ImageStyleTransferApi(configuration);
    this.changeCameraApi = new ImageChangeCameraApi(configuration);
    this.skinEnhancerApi = new SkinEnhancerApi(configuration);
    this.reimagineFluxApi = new ReimagineFluxApi(configuration);
    this.mysticApi = new MysticApi(configuration);
    this.textToImageApi = new TextToImageApi(configuration);
    this.uploadsApi = new UploadsApi(configuration);
  }

  public getAvailableModels(): MagnificAiModel[]
  {
    return MagnificClient.availableModels.map(model => ({ ...model, modalities: [ ...model.modalities ] }));
  }

  public async uploadImage(bytes: Buffer): Promise<MagnificUploadedImage>
  {
    const contentType = this.detectImageContentType(bytes);
    const uploadResponse = await this.executeApiCall(
      () => this.uploadsApi.createUploadUrls({ uploadRequestBody: { files: [ { contentType } ] } })
    );
    const uploadedFile = uploadResponse.files[0];
    if (uploadedFile === undefined)
    {
      throw new MagnificError(GenerationErrorCode.ProviderError, `${MAGNIFIC_PROVIDER_NAME} upload endpoint returned no pre-signed upload URL.`);
    }

    const putResponse = await this.fetchFunction(uploadedFile.uploadUrl, {
      method: "PUT",
      headers: uploadedFile.headers,
      body: new Uint8Array(bytes)
    });
    if (putResponse.ok === false)
    {
      throw new MagnificError(GenerationErrorCode.ProviderError, `Failed to upload image to ${MAGNIFIC_PROVIDER_NAME} storage (HTTP ${putResponse.status}).`);
    }

    return {
      fileId: uploadedFile.fileId,
      assetUrl: uploadedFile.assetUrl,
      contentType
    };
  }

  public async submitUpscale(request: ImageUpscaleRequestContent): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.upscalerApi.v1AiImageUpscalerPost({ imageUpscaleRequestContent: request }));
  }

  public async pollUpscale(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.upscalerApi.v1AiImageUpscalerTaskIdGet({ taskId }));
  }

  public async submitUpscalerPrecision(request: RequestContent2): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.upscalerPrecisionApi.postAiImageUpscalerPrecision({ requestContent2: request }));
  }

  public async pollUpscalerPrecision(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.upscalerPrecisionApi.getAiImageUpscalerPrecisionTask({ taskId }));
  }

  public async submitUpscalerPrecisionV2(request: RequestContent3): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.upscalerPrecisionApi.postAiImageUpscalerPrecisionV2({ requestContent3: request }));
  }

  public async pollUpscalerPrecisionV2(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.upscalerPrecisionApi.getAiImageUpscalerPrecisionV2Task({ taskId }));
  }

  public async submitExpand(request: ImageExpandRequest): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.expandApi.v1AiImageExpandFluxProPost({ imageExpandRequest: request }));
  }

  public async pollExpand(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.expandApi.v1AiImageExpandFluxProTaskIdGet({ taskId }));
  }

  public async submitExpandIdeogram(request: ImageExpandIdeogramRequest): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.expandApi.v1AiImageExpandIdeogramPost({ imageExpandIdeogramRequest: request }));
  }

  public async pollExpandIdeogram(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.expandApi.v1AiImageExpandIdeogramTaskIdGet({ taskId }));
  }

  public async submitExpandSeedreamV45(request: ImageExpandSeedreamV45Request): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.expandApi.v1AiImageExpandSeedreamV45Post({ imageExpandSeedreamV45Request: request }));
  }

  public async pollExpandSeedreamV45(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.expandApi.v1AiImageExpandSeedreamV45TaskIdGet({ taskId }));
  }

  public async submitIdeogramImageEdit(request: RequestContent9): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.ideogramImageEditApi.createIdeogramImageEdit({ requestContent9: request }));
  }

  public async pollIdeogramImageEdit(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.ideogramImageEditApi.getIdeogramImageEditTaskStatus({ taskId }));
  }

  public async submitRemoveBackground(imageUrl: string): Promise<MagnificTaskStatus>
  {
    const response = await this.executeApiCall(() => this.removeBackgroundApi.removeImageBackground({ imageUrl }));
    const outputUrl = response.highResolution ?? response.url ?? response.preview;
    return {
      taskId: randomUUID(),
      status: MagnificTaskStatusValue.Completed,
      rawStatus: RAW_STATUS_COMPLETED,
      generatedUrls: outputUrl === undefined ? [] : [ outputUrl ]
    };
  }

  public async submitRelight(request: RelightRequest): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.relightApi.v1AiImageRelightPost({ relightRequest: request }));
  }

  public async pollRelight(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.relightApi.v1AiImageRelightTaskIdGet({ taskId }));
  }

  public async submitStyleTransfer(request: StyleTransferRequestContent): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.styleTransferApi.applyStyleTransferToImage({ styleTransferRequestContent: request }));
  }

  public async pollStyleTransfer(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.styleTransferApi.getStyleTransferTaskStatus({ taskId }));
  }

  public async submitChangeCamera(request: ChangeCameraRequest): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.changeCameraApi.createChangeCameraTask({ changeCameraRequest: request }));
  }

  public async pollChangeCamera(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.changeCameraApi.getChangeCameraTask({ taskId }));
  }

  public async submitSkinEnhancer(
    mode: MagnificSkinEnhancerMode,
    request: CreativeRequest | FaithfulRequest | FlexibleRequest
  ): Promise<MagnificTaskStatus>
  {
    if (mode === MagnificSkinEnhancerMode.Faithful)
    {
      return await this.executeTaskCall(
        () => this.skinEnhancerApi.v1AiSkinEnhancerFaithfulPost({ faithfulRequest: request as FaithfulRequest })
      );
    }
    if (mode === MagnificSkinEnhancerMode.Flexible)
    {
      return await this.executeTaskCall(
        () => this.skinEnhancerApi.v1AiSkinEnhancerFlexiblePost({ flexibleRequest: request as FlexibleRequest })
      );
    }
    return await this.executeTaskCall(
      () => this.skinEnhancerApi.v1AiSkinEnhancerCreativePost({ creativeRequest: request as CreativeRequest })
    );
  }

  public async pollSkinEnhancer(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.skinEnhancerApi.v1AiSkinEnhancerTaskIdGet({ taskId }));
  }

  public async submitReimagineFlux(request: ReimagineFluxRequest): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.reimagineFluxApi.v1AiBetaTextToImageReimagineFluxPost({ reimagineFluxRequest: request }));
  }

  public async submitMystic(request: MysticRequest): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.mysticApi.createImageMystic({ mysticRequest: request }));
  }

  public async pollMystic(taskId: string): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => this.mysticApi.getMysticTaskStatus({ taskId }));
  }

  public async executeTextToImageTask(
    operation: (api: TextToImageApi) => Promise<MagnificRawTaskResponse>
  ): Promise<MagnificTaskStatus>
  {
    return await this.executeTaskCall(() => operation(this.textToImageApi));
  }

  public async submitClassicFast(request: RequestContent): Promise<MagnificTaskStatus>
  {
    const response = await this.executeApiCall(() => this.textToImageApi.createImageFromTextClassic({ requestContent: request }));
    const generatedImages = response.data
      .filter(image => typeof image.base64 === "string" && image.base64.length > 0)
      .map(image => Buffer.from(image.base64, "base64"));
    return {
      taskId: randomUUID(),
      status: MagnificTaskStatusValue.Completed,
      rawStatus: RAW_STATUS_COMPLETED,
      generatedUrls: [],
      generatedImages
    };
  }

  public async downloadOutputImage(url: string): Promise<Buffer>
  {
    const response = await this.fetchFunction(url);
    if (response.ok === false)
    {
      throw new MagnificError(GenerationErrorCode.ProviderError, `Failed to download generated image (HTTP ${response.status})`);
    }
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  private async executeTaskCall(operation: () => Promise<MagnificRawTaskResponse>): Promise<MagnificTaskStatus>
  {
    const response = await this.executeApiCall(operation);
    return this.toTaskStatus(response);
  }

  private async executeApiCall<ResponseType>(operation: () => Promise<ResponseType>): Promise<ResponseType>
  {
    try
    {
      return await operation();
    }
    catch (error: unknown)
    {
      if (error instanceof GenerationError)
      {
        throw error;
      }
      throw await this.classifyError(error);
    }
  }

  private detectImageContentType(bytes: Buffer): UploadContentType
  {
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    {
      return UploadContentType.ImageJpeg;
    }
    if (
      bytes.length >= 12
      && bytes[0] === 0x52
      && bytes[1] === 0x49
      && bytes[2] === 0x46
      && bytes[3] === 0x46
      && bytes[8] === 0x57
      && bytes[9] === 0x45
      && bytes[10] === 0x42
      && bytes[11] === 0x50
    )
    {
      return UploadContentType.ImageWebp;
    }
    return UploadContentType.ImagePng;
  }

  private toTaskStatus(response: MagnificRawTaskResponse): MagnificTaskStatus
  {
    let taskId: string;
    let rawStatus: string;
    let generatedUrls: string[];

    if ("data" in response)
    {
      taskId = response.data.taskId;
      rawStatus = response.data.status;
      generatedUrls = "generated" in response.data ? (response.data.generated ?? []) : [];
    }
    else if ("taskStatus" in response)
    {
      taskId = response.taskId;
      rawStatus = response.taskStatus;
      generatedUrls = response.generated ?? [];
    }
    else
    {
      taskId = response.taskId;
      rawStatus = response.status;
      generatedUrls = response.generated ?? [];
    }

    let status: MagnificTaskStatusValue;
    if (rawStatus === RAW_STATUS_COMPLETED)
    {
      status = MagnificTaskStatusValue.Completed;
    }
    else if (rawStatus === RAW_STATUS_FAILED)
    {
      status = MagnificTaskStatusValue.Failed;
    }
    else
    {
      status = MagnificTaskStatusValue.Pending;
    }

    return {
      taskId,
      status,
      rawStatus,
      generatedUrls
    };
  }

  private async classifyError(error: unknown): Promise<MagnificError>
  {
    if (error instanceof MagnificError)
    {
      return error;
    }

    let status: number | undefined;
    let message = PicteusError.extractMessage(error);
    if (error instanceof ResponseError)
    {
      status = error.response.status;
      try
      {
        const bodyText = await error.response.text();
        if (bodyText.trim().length > 0)
        {
          message = bodyText.trim();
        }
      }
      catch
      {
        // We fall back to the default error message when the response body cannot be read.
      }
    }

    if (status === 401 || status === 403)
    {
      return new MagnificError(GenerationErrorCode.Authentication, message, error);
    }
    if (status === 402 || status === 429)
    {
      return new MagnificError(GenerationErrorCode.Quota, message, error);
    }
    if (status === 400 || status === 422)
    {
      return new MagnificError(GenerationErrorCode.InvalidParameters, message, error);
    }
    if (status === 408 || status === 504)
    {
      return new MagnificError(GenerationErrorCode.Timeout, message, error);
    }
    return new MagnificError(GenerationErrorCode.ProviderError, message, error);
  }

}
