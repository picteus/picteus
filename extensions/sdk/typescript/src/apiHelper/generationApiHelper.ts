import { Buffer } from "node:buffer";
import * as Timers from "node:timers";

import {
  AssetKind,
  GenerationErrorCode,
  GenerationInputSlotRole,
  type GenerationRecipe,
  type GenerationRecipePrompt,
  GenerationRecipeVersion,
  PromptKind,
  Software
} from "../picteus-ws-client";
import { type DownloadImageOptions, type ImageGenerationRequest } from "../generated/sdkModels";
import { GenerationError } from "../errors";
import { ImagesApiHelper } from "./imagesApiHelper";
import { RepositoriesApiHelper } from "./repositoriesApiHelper";


export interface DownloadedSlotImage
{

  readonly imageId: string;

  readonly bytes: Buffer;

}

export interface ResolveTargetRepositoryOptions
{

  readonly shouldPreferSourceRepository?: boolean;

  readonly fallbackRepositoryId?: string;

}

export interface BuildGenerationRecipeOptions extends Readonly<Omit<GenerationRecipe, "schemaVersion" | "software" | "inputAssets" | "prompt">>
{

  readonly shouldUseInstructionsPrompt?: boolean;

  readonly extraInstructions?: Record<string, unknown>;

}

export interface PollUntilOptions
{

  readonly intervalMilliseconds?: number;

  readonly maximumIntervalMilliseconds?: number;

  readonly timeoutMilliseconds?: number;

  readonly signal?: AbortSignal;

}

export interface PollCheckResult<T>
{

  readonly isDone: boolean;

  readonly value?: T;

}

export class GenerationApiHelper
{

  private static readonly defaultPollIntervalMilliseconds = 1_000;

  private static readonly defaultMaximumPollIntervalMilliseconds = 5_000;

  private static readonly defaultPollTimeoutMilliseconds = 300_000;

  private static readonly pollBackoffFactor = 1.5;

  private static readonly pollingCancelledMessage = "Polling was cancelled";

  constructor(private readonly imagesHelper: ImagesApiHelper, private readonly repositoriesHelper: RepositoriesApiHelper)
  {
  }

  static async pollUntil<T>(
    check: () => Promise<PollCheckResult<T>>,
    {
      intervalMilliseconds = GenerationApiHelper.defaultPollIntervalMilliseconds,
      maximumIntervalMilliseconds = GenerationApiHelper.defaultMaximumPollIntervalMilliseconds,
      timeoutMilliseconds = GenerationApiHelper.defaultPollTimeoutMilliseconds,
      signal
    }: PollUntilOptions = {}
  ): Promise<T>
  {
    const initialIntervalMilliseconds = Math.max(1, intervalMilliseconds);
    const effectiveMaximumIntervalMilliseconds = Math.max(initialIntervalMilliseconds, maximumIntervalMilliseconds);
    const effectiveTimeoutMilliseconds = Math.max(1, timeoutMilliseconds);
    const deadlineTimestamp = Date.now() + effectiveTimeoutMilliseconds;
    let currentIntervalMilliseconds = initialIntervalMilliseconds;

    while (true)
    {
      if (signal?.aborted === true)
      {
        throw new GenerationError(GenerationErrorCode.Cancelled, GenerationApiHelper.pollingCancelledMessage);
      }

      const checkResult = await check();
      if (checkResult.isDone === true)
      {
        return checkResult.value as T;
      }

      const remainingMilliseconds = deadlineTimestamp - Date.now();
      if (remainingMilliseconds <= 0)
      {
        throw new GenerationError(GenerationErrorCode.Timeout, `Polling timed out after ${effectiveTimeoutMilliseconds} ms`);
      }

      const sleepMilliseconds = Math.min(currentIntervalMilliseconds, remainingMilliseconds);
      await GenerationApiHelper.sleepWithSignal(sleepMilliseconds, signal);
      currentIntervalMilliseconds = Math.min(Math.round(currentIntervalMilliseconds * GenerationApiHelper.pollBackoffFactor), effectiveMaximumIntervalMilliseconds);
    }
  }

  getSlotImageIds(request: ImageGenerationRequest, role: GenerationInputSlotRole): string[]
  {
    const matchingSlotIds = this.getSlotIdsForRole(request, role);
    if (matchingSlotIds.size === 0)
    {
      return [];
    }

    const imageIds: string[] = [];
    for (const slot of request.inputSlots)
    {
      if (matchingSlotIds.has(slot.slotId) === true)
      {
        for (const asset of slot.assets)
        {
          if (asset.kind === AssetKind.Image)
          {
            imageIds.push(asset.id);
          }
        }
      }
    }
    return imageIds;
  }

  getPrimarySourceImageId(request: ImageGenerationRequest): string | undefined
  {
    const sourceImageIds = this.getSlotImageIds(request, GenerationInputSlotRole.Source);
    if (sourceImageIds.length > 0)
    {
      return sourceImageIds[0];
    }

    const maskSlotIds = this.getSlotIdsForRole(request, GenerationInputSlotRole.Mask);

    for (const slot of request.inputSlots)
    {
      if (maskSlotIds.has(slot.slotId) === true)
      {
        continue;
      }
      const firstImageAsset = slot.assets.find(asset => asset.kind === AssetKind.Image);
      if (firstImageAsset !== undefined)
      {
        return firstImageAsset.id;
      }
    }
    return undefined;
  }

  async resolveTargetRepositoryId(request: ImageGenerationRequest, options?: ResolveTargetRepositoryOptions): Promise<string>
  {
    if (request.targetRepositoryId !== undefined)
    {
      return request.targetRepositoryId;
    }

    if (options?.shouldPreferSourceRepository === true)
    {
      const primarySourceImageId = this.getPrimarySourceImageId(request);
      if (primarySourceImageId !== undefined)
      {
        const sourceLocation = await this.repositoriesHelper.resolveSourceImageLocation(primarySourceImageId);
        return sourceLocation.repositoryId;
      }
    }

    if (options?.fallbackRepositoryId !== undefined)
    {
      return options.fallbackRepositoryId;
    }

    const extensionRepository = await this.repositoriesHelper.ensureExtensionRepository();
    return extensionRepository.id;
  }

  async downloadSlotImages(request: ImageGenerationRequest, role: GenerationInputSlotRole, options?: DownloadImageOptions): Promise<DownloadedSlotImage[]>
  {
    const imageIds = this.getSlotImageIds(request, role);
    const downloadedImages: DownloadedSlotImage[] = [];
    for (const imageId of imageIds)
    {
      const bytes = await this.imagesHelper.downloadBytes(imageId, options);
      downloadedImages.push({ imageId, bytes });
    }
    return downloadedImages;
  }

  buildRecipe(request: ImageGenerationRequest, options: BuildGenerationRecipeOptions): GenerationRecipe
  {
    const { shouldUseInstructionsPrompt, extraInstructions, ...recipeFields } = options;
    const inputAssetIds: string[] = [];
    const seenAssetIds = new Set<string>();
    for (const slot of request.inputSlots)
    {
      for (const asset of slot.assets)
      {
        if (seenAssetIds.has(asset.id) === false)
        {
          seenAssetIds.add(asset.id);
          inputAssetIds.push(asset.id);
        }
      }
    }

    const shouldUseInstructions = shouldUseInstructionsPrompt === true || extraInstructions !== undefined || request.prompt === undefined || request.prompt.length === 0;

    let prompt: GenerationRecipePrompt;
    if (shouldUseInstructions === true)
    {
      const instructions: Record<string, unknown> =
        {
          ...(request.prompt !== undefined && request.prompt.length > 0 ? { prompt: request.prompt } : {}),
          ...request.parameters,
          ...(extraInstructions ?? {})
        };
      prompt =
        {
          kind: PromptKind.Instructions,
          value: instructions
        };
    }
    else
    {
      prompt =
        {
          kind: PromptKind.Textual,
          text: request.prompt!
        };
    }

    return {
      ...recipeFields,
      schemaVersion: GenerationRecipeVersion.NUMBER_2,
      software: Software.Picteus,
      id: recipeFields.id ?? request.jobId,
      inceptionDate: recipeFields.inceptionDate ?? Date.now(),
      ...(inputAssetIds.length > 0 ? { inputAssets: inputAssetIds } : {}),
      prompt
    };
  }

  private getSlotIdsForRole(request: ImageGenerationRequest, role: GenerationInputSlotRole): Set<string>
  {
    const declaredSlots = request.aiModel.specifications?.imageGeneration?.inputSlots ?? [];
    return new Set<string>(declaredSlots.filter(declaredSlot => declaredSlot.role === role).map(declaredSlot => declaredSlot.id));
  }

  private static async sleepWithSignal(milliseconds: number, signal?: AbortSignal): Promise<void>
  {
    if (signal?.aborted === true)
    {
      throw new GenerationError(GenerationErrorCode.Cancelled, GenerationApiHelper.pollingCancelledMessage);
    }

    await new Promise<void>((resolve, reject) =>
    {
      const onAbort = (): void =>
      {
        Timers.clearTimeout(timer);
        reject(new GenerationError(GenerationErrorCode.Cancelled, GenerationApiHelper.pollingCancelledMessage));
      };
      const timer = Timers.setTimeout(() =>
      {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, milliseconds);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

}
