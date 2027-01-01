import { Buffer } from "node:buffer";

import { type AiModel, AiModelModality, GenerationErrorCode, PicteusError } from "@picteus/extension-sdk";

import type { components, paths } from "./generated/bflOpenApi.js";


export const BFL_PROVIDER_NAME = "Black Forest Labs";
export const BFL_API_NAME = `${BFL_PROVIDER_NAME} API`;
export const BFL_CREDIT_USD_RATE = 0.01;

const SUBMIT_TIMEOUT_MILLISECONDS = 60_000;
const POLL_AND_DOWNLOAD_TIMEOUT_MILLISECONDS = 30_000;
const TRUSTED_BFL_HOST_SUFFIXES: readonly string[] = [ ".bfl.ai", ".bfl.ml" ];
const TRUSTED_BFL_EXACT_HOSTS: readonly string[] = [ "bfl.ai", "bfl.ml" ];

const MODERATED_STATUSES: ReadonlySet<string> = new Set([ "Content Moderated", "Request Moderated" ]);
const FAILED_STATUSES: ReadonlySet<string> = new Set([ "Task not found", "No Card Generated", "Error", "Failed" ]);
const READY_STATUS = "Ready";

export enum BflEndpointRegion
{
  GLOBAL = "global",
  EU = "eu",
  US = "us"
}

const REGION_BASE_URLS: Readonly<Record<BflEndpointRegion, string>> =
  {
    [BflEndpointRegion.GLOBAL]: "https://api.bfl.ai",
    [BflEndpointRegion.EU]: "https://api.eu.bfl.ai",
    [BflEndpointRegion.US]: "https://api.us.bfl.ai"
  };

export enum BflModelTechnicalId
{
  FLUX_3_1_IMAGE = "flux-3.1-image",
  FLUX_3_IMAGE = "flux-3-image",
  FLUX_3_IMAGE_KLEIN = "flux-3-image-klein",
  FLUX_2_MAX = "flux-2-max",
  FLUX_2_PRO = "flux-2-pro",
  FLUX_2_FLEX = "flux-2-flex",
  FLUX_2_KLEIN_9B = "flux-2-klein-9b",
  FLUX_2_KLEIN_4B = "flux-2-klein-4b",
  FLUX_KONTEXT_MAX = "flux-kontext-max",
  FLUX_KONTEXT_PRO = "flux-kontext-pro",
  FLUX_PRO_1_1_ULTRA = "flux-pro-1.1-ultra",
  FLUX_PRO_1_1 = "flux-pro-1.1",
  FLUX_DEV = "flux-dev",
  FLUX_PRO_1_0_FILL = "flux-pro-1.0-fill",
  FLUX_PRO_1_0_EXPAND = "flux-pro-1.0-expand",
  FLUX_TOOLS_OUTPAINTING_V1 = "flux-tools-outpainting-v1",
  FLUX_TOOLS_ERASE_V1 = "flux-tools-erase-v1",
  FLUX_TOOLS_DEBLUR_V1 = "flux-tools-deblur-v1",
  FLUX_TOOLS_VTO_V2 = "flux-tools-vto-v2"
}

export type BflAiModel = Omit<AiModel, "specifications">;

export type BflPostEndpointPath =
  | "/v1/flux-3.1-image"
  | "/v1/flux-3-image"
  | "/v1/flux-3-image-klein"
  | "/v1/flux-2-max"
  | "/v1/flux-2-pro"
  | "/v1/flux-2-flex"
  | "/v1/flux-2-klein-9b"
  | "/v1/flux-2-klein-4b"
  | "/v1/flux-kontext-max"
  | "/v1/flux-kontext-pro"
  | "/v1/flux-pro-1.1-ultra"
  | "/v1/flux-pro-1.1"
  | "/v1/flux-dev"
  | "/v1/flux-pro-1.0-fill"
  | "/v1/flux-pro-1.0-expand"
  | "/v1/flux-tools/outpainting-v1"
  | "/v1/flux-tools/erase-v1"
  | "/v1/flux-tools/deblur-v1"
  | "/v1/flux-tools/vto-v2";

export type BflPostRequestBody<EndpointPath extends BflPostEndpointPath> =
  paths[EndpointPath]["post"]["requestBody"]["content"]["application/json"];

type BflAsyncResponse = components["schemas"]["AsyncResponse"];
type BflCreditsResponse = components["schemas"]["CreditsResponse"];
type BflResultResponse = components["schemas"]["ResultResponse"] & { readonly cost?: number | null };

export enum BflTaskStatusValue
{
  PENDING = "pending",
  COMPLETED = "completed",
  FAILED = "failed"
}

export interface BflSubmitResult
{

  readonly taskId: string;

  readonly pollingUrl: string;

  readonly costCredits?: number;

  readonly inputMegapixels?: number;

  readonly outputMegapixels?: number;

}

export interface BflTaskStatus
{

  readonly taskId: string;

  readonly status: BflTaskStatusValue;

  readonly rawStatus: string;

  readonly progressPercentage?: number;

  readonly sampleUrl?: string;

  readonly upsampledPrompt?: string;

  readonly costCredits?: number;

  readonly failureCode?: GenerationErrorCode;

  readonly failureMessage?: string;

}

export interface BflClientDependencies
{

  readonly fetchFunction?: typeof fetch;

  readonly submitTimeoutMilliseconds?: number;

  readonly pollTimeoutMilliseconds?: number;

}

export class BflError extends Error
{

  constructor(readonly code: GenerationErrorCode, message: string, cause?: unknown)
  {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "BflError";
  }

}

export function resolveBflEndpointRegion(rawValue: unknown): BflEndpointRegion
{
  if (rawValue === BflEndpointRegion.EU || rawValue === BflEndpointRegion.US || rawValue === BflEndpointRegion.GLOBAL)
  {
    return rawValue;
  }
  return BflEndpointRegion.GLOBAL;
}

export class BflClient
{

  private static readonly availableModels: readonly BflAiModel[] =
    [
      {
        technicalId: BflModelTechnicalId.FLUX_3_1_IMAGE,
        name: "FLUX 3.1 Image",
        comment: "Flagship FLUX 3.1 image generation, multi-reference editing, and optional masked local editing up to 16MP.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing, AiModelModality.ImageInpainting ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_3_IMAGE,
        name: "FLUX 3 Image",
        comment: "FLUX 3 image generation and multi-reference editing with optional web grounding and resolution tiers up to 4k.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_3_IMAGE_KLEIN,
        name: "FLUX 3 Image Klein",
        comment: "Fast distilled FLUX 3 model supporting text-to-image and multi-reference editing with seed and step controls.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_2_MAX,
        name: "FLUX.2 [max]",
        comment: "Highest-quality FLUX.2 image generation and multi-reference editing supporting up to 8 reference images.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_2_PRO,
        name: "FLUX.2 [pro]",
        comment: "Production-grade FLUX.2 image generation and multi-reference editing supporting up to 8 reference images.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_2_FLEX,
        name: "FLUX.2 [flex]",
        comment: "Configurable FLUX.2 model exposing inference steps and guidance scale for fine-grained typography and detail.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_2_KLEIN_9B,
        name: "FLUX.2 [klein] 9B",
        comment: "Fast 9B distilled FLUX.2 model supporting text-to-image and up to 4 reference images.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_2_KLEIN_4B,
        name: "FLUX.2 [klein] 4B",
        comment: "Lightweight 4B distilled FLUX.2 model for rapid image generation and up to 4 reference images.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_KONTEXT_MAX,
        name: "FLUX.1 Kontext [max]",
        comment: "Maximum-fidelity in-context image editing and creation with up to 4 reference images.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_KONTEXT_PRO,
        name: "FLUX.1 Kontext [pro]",
        comment: "Fast in-context image editing and creation with aspect ratio control and up to 4 reference images.",
        modalities: [ AiModelModality.ImageGeneration, AiModelModality.ImageEditing ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_PRO_1_1_ULTRA,
        name: "FLUX 1.1 [pro] Ultra",
        comment: "High-resolution FLUX 1.1 Pro generation with aspect ratio presets, raw mode, and optional image prompt remixing.",
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_PRO_1_1,
        name: "FLUX 1.1 [pro]",
        comment: "FLUX 1.1 Pro text-to-image generation with custom dimensions and optional Redux image prompt.",
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_DEV,
        name: "FLUX.1 [dev]",
        comment: "FLUX.1 Dev image generation exposing steps and guidance scale controls.",
        modalities: [ AiModelModality.ImageGeneration ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_PRO_1_0_FILL,
        name: "FLUX.1 Fill [pro]",
        comment: "Mask-based image inpainting with configurable steps and guidance strength.",
        modalities: [ AiModelModality.ImageInpainting ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_PRO_1_0_EXPAND,
        name: "FLUX.1 Expand [pro]",
        comment: "Directional image outpainting by adding pixels to the top, bottom, left, or right sides.",
        modalities: [ AiModelModality.ImageOutpainting ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_TOOLS_OUTPAINTING_V1,
        name: "FLUX Tools Outpainting",
        comment: "Canvas-based FLUX.2 image outpainting to target output width and height with optional placement offsets.",
        modalities: [ AiModelModality.ImageOutpainting ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_TOOLS_ERASE_V1,
        name: "FLUX Tools Erase",
        comment: "Mask-based object removal using FLUX.2 with configurable mask dilation.",
        modalities: [ AiModelModality.ImageInpainting ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_TOOLS_DEBLUR_V1,
        name: "FLUX Tools Deblur",
        comment: "Removes motion or focus blur from a source image using FLUX.2.",
        modalities: [ AiModelModality.ImageEditing ]
      },
      {
        technicalId: BflModelTechnicalId.FLUX_TOOLS_VTO_V2,
        name: "FLUX Tools Virtual Try-On v2",
        comment: "Dresses a person image with a garment image using FLUX.2 virtual try-on.",
        modalities: [ AiModelModality.ImageEditing ]
      }
    ];

  private readonly baseUrl: string;

  private readonly fetchFunction: typeof fetch;

  private readonly submitTimeoutMilliseconds: number;

  private readonly pollTimeoutMilliseconds: number;

  constructor(
    private readonly apiKey: string,
    region: BflEndpointRegion = BflEndpointRegion.GLOBAL,
    dependencies: BflClientDependencies = {}
  )
  {
    this.baseUrl = REGION_BASE_URLS[region];
    this.fetchFunction = dependencies.fetchFunction ?? ((input, requestInit) => globalThis.fetch(input, requestInit));
    this.submitTimeoutMilliseconds = dependencies.submitTimeoutMilliseconds ?? SUBMIT_TIMEOUT_MILLISECONDS;
    this.pollTimeoutMilliseconds = dependencies.pollTimeoutMilliseconds ?? POLL_AND_DOWNLOAD_TIMEOUT_MILLISECONDS;
  }

  public getBaseUrl(): string
  {
    return this.baseUrl;
  }

  public getAvailableModels(): readonly BflAiModel[]
  {
    return BflClient.availableModels;
  }

  public async getCredits(): Promise<number>
  {
    const response = await this.performJsonRequest<BflCreditsResponse>(
      `${this.baseUrl}/v1/credits`,
      {
        method: "GET",
        headers: this.createAuthHeaders(),
        signal: AbortSignal.timeout(this.pollTimeoutMilliseconds)
      }
    );
    const credits = this.readFiniteNumber(response.credits);
    if (credits === undefined)
    {
      throw new BflError(GenerationErrorCode.ProviderError, `${BFL_API_NAME} returned an invalid credits response.`);
    }
    return credits;
  }

  public async submit<EndpointPath extends BflPostEndpointPath>(
    endpointPath: EndpointPath,
    body: BflPostRequestBody<EndpointPath>
  ): Promise<BflSubmitResult>
  {
    const response = await this.performJsonRequest<BflAsyncResponse>(
      `${this.baseUrl}${endpointPath}`,
      {
        method: "POST",
        headers:
          {
            ...this.createAuthHeaders(),
            "Content-Type": "application/json"
          },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.submitTimeoutMilliseconds)
      }
    );

    if (typeof response.id !== "string" || response.id.length === 0 || typeof response.polling_url !== "string" || response.polling_url.length === 0)
    {
      throw new BflError(GenerationErrorCode.ProviderError, `${BFL_API_NAME} returned an incomplete submission response.`);
    }
    this.assertTrustedPollingUrl(response.polling_url);

    return {
      taskId: response.id,
      pollingUrl: response.polling_url,
      costCredits: this.readFiniteNumber(response.cost),
      inputMegapixels: this.readFiniteNumber(response.input_mp),
      outputMegapixels: this.readFiniteNumber(response.output_mp)
    };
  }

  public async poll(pollingUrl: string): Promise<BflTaskStatus>
  {
    this.assertTrustedPollingUrl(pollingUrl);
    const response = await this.performJsonRequest<BflResultResponse>(
      pollingUrl,
      {
        method: "GET",
        headers: this.createAuthHeaders(),
        signal: AbortSignal.timeout(this.pollTimeoutMilliseconds)
      }
    );

    const rawStatus = typeof response.status === "string" ? response.status : "Unknown";
    const taskId = typeof response.id === "string" ? response.id : "";
    const costCredits = this.readFiniteNumber(response.cost);
    const progressPercentage = this.normalizeProgress(response.progress);

    if (rawStatus === READY_STATUS)
    {
      const resultRecord = this.asRecord(response.result);
      const sampleUrl = this.extractSampleUrl(resultRecord);
      const upsampledPrompt = typeof resultRecord?.["upsampled_prompt"] === "string"
        ? resultRecord["upsampled_prompt"]
        : undefined;

      if (sampleUrl === undefined)
      {
        return {
          taskId,
          status: BflTaskStatusValue.FAILED,
          rawStatus,
          costCredits,
          failureCode: GenerationErrorCode.ProviderError,
          failureMessage: `${BFL_API_NAME} reported Ready without a delivery image URL.`
        };
      }

      return {
        taskId,
        status: BflTaskStatusValue.COMPLETED,
        rawStatus,
        sampleUrl,
        upsampledPrompt,
        costCredits
      };
    }

    if (MODERATED_STATUSES.has(rawStatus) === true)
    {
      return {
        taskId,
        status: BflTaskStatusValue.FAILED,
        rawStatus,
        costCredits,
        failureCode: GenerationErrorCode.SafetyFilter,
        failureMessage: this.extractFailureMessage(response, `${BFL_API_NAME} moderated the request (${rawStatus}).`)
      };
    }

    if (FAILED_STATUSES.has(rawStatus) === true)
    {
      return {
        taskId,
        status: BflTaskStatusValue.FAILED,
        rawStatus,
        costCredits,
        failureCode: GenerationErrorCode.ProviderError,
        failureMessage: this.extractFailureMessage(response, `${BFL_API_NAME} task failed (${rawStatus}).`)
      };
    }

    return {
      taskId,
      status: BflTaskStatusValue.PENDING,
      rawStatus,
      progressPercentage,
      costCredits
    };
  }

  public async downloadOutputImage(sampleUrl: string): Promise<Buffer>
  {
    this.assertHttpsUrl(sampleUrl, "delivery image");
    let response: Response;
    try
    {
      // We intentionally omit the x-key header when fetching signed cloud-storage delivery URLs.
      response = await this.fetchFunction(
        sampleUrl,
        {
          method: "GET",
          signal: AbortSignal.timeout(this.pollTimeoutMilliseconds)
        }
      );
    }
    catch (error: unknown)
    {
      throw this.classifyTransportError(error);
    }

    if (response.ok === false)
    {
      throw await this.classifyHttpError(response);
    }
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  private createAuthHeaders(): Record<string, string>
  {
    return {
      Accept: "application/json",
      "x-key": this.apiKey
    };
  }

  private async performJsonRequest<ResponseType>(url: string, requestInit: RequestInit): Promise<ResponseType>
  {
    let response: Response;
    try
    {
      response = await this.fetchFunction(url, requestInit);
    }
    catch (error: unknown)
    {
      throw this.classifyTransportError(error);
    }

    if (response.ok === false)
    {
      throw await this.classifyHttpError(response);
    }

    try
    {
      return await response.json() as ResponseType;
    }
    catch (error: unknown)
    {
      throw new BflError(GenerationErrorCode.ProviderError, `${BFL_API_NAME} returned an unreadable JSON payload.`, error);
    }
  }

  private assertTrustedPollingUrl(pollingUrl: string): void
  {
    const parsedUrl = this.assertHttpsUrl(pollingUrl, "polling");
    const hostname = parsedUrl.hostname.toLowerCase();
    const configuredHost = new URL(this.baseUrl).hostname.toLowerCase();
    const isTrustedHost = hostname === configuredHost
      || TRUSTED_BFL_EXACT_HOSTS.includes(hostname)
      || TRUSTED_BFL_HOST_SUFFIXES.some(suffix => hostname.endsWith(suffix));

    if (isTrustedHost === false)
    {
      throw new BflError(
        GenerationErrorCode.ProviderError,
        `Refusing to send credentials to untrusted polling host '${hostname}'.`
      );
    }
  }

  private assertHttpsUrl(rawUrl: string, label: string): URL
  {
    let parsedUrl: URL;
    try
    {
      parsedUrl = new URL(rawUrl);
    }
    catch (error: unknown)
    {
      throw new BflError(GenerationErrorCode.ProviderError, `Invalid ${label} URL '${rawUrl}'.`, error);
    }

    if (parsedUrl.protocol !== "https:")
    {
      throw new BflError(GenerationErrorCode.ProviderError, `Unsupported protocol '${parsedUrl.protocol}' in ${label} URL.`);
    }
    return parsedUrl;
  }

  private readFiniteNumber(value: unknown): number | undefined
  {
    return typeof value === "number" && Number.isFinite(value) === true ? value : undefined;
  }

  private normalizeProgress(rawProgress: unknown): number | undefined
  {
    const progress = this.readFiniteNumber(rawProgress);
    if (progress === undefined)
    {
      return undefined;
    }
    const scaledPercentage = progress <= 1 ? Math.round(progress * 100) : Math.round(progress);
    return Math.min(100, Math.max(0, scaledPercentage));
  }

  private extractSampleUrl(resultRecord: Record<string, unknown> | undefined): string | undefined
  {
    if (resultRecord === undefined)
    {
      return undefined;
    }
    const directSample = resultRecord["sample"];
    if (typeof directSample === "string" && directSample.length > 0)
    {
      return directSample;
    }
    const samples = resultRecord["samples"];
    if (Array.isArray(samples) === true && samples.length > 0 && typeof samples[0] === "string" && samples[0].length > 0)
    {
      return samples[0];
    }
    return undefined;
  }

  private extractFailureMessage(response: BflResultResponse, fallbackMessage: string): string
  {
    const detailsRecord = this.asRecord(response.details);
    if (detailsRecord !== undefined)
    {
      const moderationReasons = detailsRecord["Moderation Reasons"];
      if (Array.isArray(moderationReasons) === true && moderationReasons.length > 0)
      {
        return `${fallbackMessage} Reasons: ${moderationReasons.map(reason => String(reason)).join(", ")}`;
      }
      const detailMessage = detailsRecord["error"] ?? detailsRecord["message"];
      if (typeof detailMessage === "string" && detailMessage.trim().length > 0)
      {
        return detailMessage.trim();
      }
    }
    return fallbackMessage;
  }

  private asRecord(value: unknown): Record<string, unknown> | undefined
  {
    if (typeof value === "object" && value !== null && Array.isArray(value) === false)
    {
      return value as Record<string, unknown>;
    }
    return undefined;
  }

  private classifyTransportError(error: unknown): BflError
  {
    if (error instanceof BflError)
    {
      return error;
    }
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError"))
    {
      return new BflError(GenerationErrorCode.Timeout, `${BFL_API_NAME} request timed out.`, error);
    }
    return new BflError(GenerationErrorCode.ProviderError, PicteusError.extractMessage(error), error);
  }

  private async classifyHttpError(response: Response): Promise<BflError>
  {
    const status = response.status;
    let message = `${BFL_API_NAME} returned HTTP ${status}${response.statusText.length > 0 ? ` ${response.statusText}` : ""}.`;

    try
    {
      const bodyText = (await response.text()).trim();
      if (bodyText.length > 0)
      {
        message = this.formatHttpErrorBody(bodyText);
      }
    }
    catch
    {
      // We keep the fallback HTTP status message when the error body cannot be read.
    }

    if (status === 401 || status === 403)
    {
      return new BflError(GenerationErrorCode.Authentication, message);
    }
    if (status === 402 || status === 429)
    {
      return new BflError(GenerationErrorCode.Quota, message);
    }
    if (status === 400 || status === 422)
    {
      return new BflError(GenerationErrorCode.InvalidParameters, message);
    }
    if (status === 408 || status === 504)
    {
      return new BflError(GenerationErrorCode.Timeout, message);
    }
    return new BflError(GenerationErrorCode.ProviderError, message);
  }

  private formatHttpErrorBody(bodyText: string): string
  {
    try
    {
      const parsed: unknown = JSON.parse(bodyText);
      const record = this.asRecord(parsed);
      if (record === undefined)
      {
        return bodyText;
      }
      const detail = record["detail"];
      if (typeof detail === "string" && detail.trim().length > 0)
      {
        return detail.trim();
      }
      if (Array.isArray(detail) === true && detail.length > 0)
      {
        const formattedItems = detail
          .map(item =>
          {
            const itemRecord = this.asRecord(item);
            if (itemRecord === undefined)
            {
              return String(item);
            }
            const location = Array.isArray(itemRecord["loc"]) ? itemRecord["loc"].join(".") : undefined;
            const itemMessage = typeof itemRecord["msg"] === "string" ? itemRecord["msg"] : JSON.stringify(itemRecord);
            return location === undefined ? itemMessage : `${location}: ${itemMessage}`;
          })
          .join("; ");
        if (formattedItems.length > 0)
        {
          return formattedItems;
        }
      }
      const message = record["message"] ?? record["error"];
      if (typeof message === "string" && message.trim().length > 0)
      {
        return message.trim();
      }
    }
    catch
    {
      // We return the raw plain-text body when it is not JSON.
    }
    return bodyText;
  }

}
