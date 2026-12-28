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
import { GENERATION_PARAMETER_ROLES_SET, GenerationParameterRole } from "../generated/generationParameterRoles";
import { type DownloadImageOptions, type ImageGenerationRequest } from "../generated/sdkModels";
import {
  boolean,
  createUiContainer,
  dimensions,
  numberUnbounded,
  string,
  StringRepresentation,
  surface,
  SurfaceVariant,
  table,
  tableColumn,
  TableColumnAlign,
  tableRow,
  type TableRow,
  TextIntensity,
  type UiContainer,
  type UiElement
} from "../generated/viewKit";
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

export interface RecipeUiExtraField
{

  readonly label: string;

  readonly element: UiElement;

}

export interface BuildGenerationRecipeUiOptions
{

  readonly excludedParameterKeys?: readonly string[];

  readonly parameterOverrides?: Readonly<Record<string, UiElement | undefined>>;

  readonly extraFields?: readonly RecipeUiExtraField[];

  readonly outputFormat?: string;

  readonly shouldIncludeOutputCount?: boolean;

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

  private static readonly dimensionsPattern = /^([1-9]\d*)x([1-9]\d*)$/;

  private static readonly labelColumnOptions =
    {
      modifiers:
        {
          intensity: TextIntensity.low
        }
    };

  private static readonly recipeTableOptions =
    {
      isStriped: true,
      columns:
        [
          tableColumn(),
          tableColumn({ align: TableColumnAlign.right })
        ]
    };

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

    const shouldUseInstructions = shouldUseInstructionsPrompt === true || extraInstructions !== undefined || request.prompt === undefined;

    let prompt: GenerationRecipePrompt;
    if (shouldUseInstructions === true)
    {
      const instructions: Record<string, unknown> =
        {
          ...(request.prompt !== undefined ? { prompt: request.prompt } : {}),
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

  buildRecipeUi(request: ImageGenerationRequest, options?: BuildGenerationRecipeUiOptions): UiContainer
  {
    const elements: UiElement[] = [];

    if (request.prompt !== undefined)
    {
      elements.push(
        surface(
          [
            string(request.prompt, {
              representation: StringRepresentation.multiline,
              modifiers: { copyable: true },
              role: GenerationParameterRole.Prompt
            })
          ],
          { title: "Prompt", variant: SurfaceVariant.plain }
        )
      );
    }

    const rows: TableRow[] = [];
    const excludedKeys = new Set<string>(options?.excludedParameterKeys ?? []);
    const parameterOverrides = options?.parameterOverrides;
    const schemaProperties = GenerationApiHelper.getParameterSchemaProperties(request);
    const orderedKeys = GenerationApiHelper.computeOrderedParameterKeys(schemaProperties, request.parameters);
    let hasOutputFormatRow = false;

    for (const key of orderedKeys)
    {
      if (excludedKeys.has(key) === true)
      {
        continue;
      }

      const propertySchema = schemaProperties?.[key];
      const label = GenerationApiHelper.resolveParameterLabel(key, propertySchema);
      const semanticRole = GenerationApiHelper.extractParameterRole(propertySchema);

      if (parameterOverrides !== undefined && Object.prototype.hasOwnProperty.call(parameterOverrides, key) === true)
      {
        const overrideElement = parameterOverrides[key];
        if (overrideElement !== undefined)
        {
          rows.push(GenerationApiHelper.createRecipeUiRow(label, overrideElement));
          if (semanticRole === GenerationParameterRole.OutputFormat)
          {
            hasOutputFormatRow = true;
          }
        }
        continue;
      }

      const value = request.parameters[key];
      const element = GenerationApiHelper.buildParameterUiElement(value, semanticRole);
      if (element !== undefined)
      {
        rows.push(GenerationApiHelper.createRecipeUiRow(label, element));
        if (semanticRole === GenerationParameterRole.OutputFormat)
        {
          hasOutputFormatRow = true;
        }
      }
    }

    const resolvedOutputFormat = options?.outputFormat ?? request.outputFormat;
    if (hasOutputFormatRow === false && resolvedOutputFormat !== undefined && resolvedOutputFormat.trim().length > 0)
    {
      rows.push(
        GenerationApiHelper.createRecipeUiRow(
          "Output format",
          string(resolvedOutputFormat.toUpperCase(), { role: GenerationParameterRole.OutputFormat })
        )
      );
    }

    if (options?.shouldIncludeOutputCount === true && request.outputCount > 1)
    {
      rows.push(GenerationApiHelper.createRecipeUiRow("Output count", numberUnbounded(request.outputCount)));
    }

    for (const extraField of options?.extraFields ?? [])
    {
      rows.push(GenerationApiHelper.createRecipeUiRow(extraField.label, extraField.element));
    }

    if (rows.length > 0)
    {
      elements.push(
        surface(
          [ table(rows, GenerationApiHelper.recipeTableOptions) ],
          { title: "Parameters", variant: SurfaceVariant.outlined }
        )
      );
    }

    return createUiContainer({ elements });
  }

  private static createRecipeUiRow(label: string, valueElement: UiElement): TableRow
  {
    return tableRow([ string(label, GenerationApiHelper.labelColumnOptions), valueElement ]);
  }

  private static getParameterSchemaProperties(request: ImageGenerationRequest): Readonly<Record<string, Record<string, unknown>>> | undefined
  {
    const parametersSchema = request.aiModel.specifications?.imageGeneration?.parameters;
    if (parametersSchema === undefined || parametersSchema === null || typeof parametersSchema !== "object")
    {
      return undefined;
    }
    const rawProperties = (parametersSchema as Record<string, unknown>)["properties"];
    if (rawProperties === undefined || rawProperties === null || typeof rawProperties !== "object" || Array.isArray(rawProperties) === true)
    {
      return undefined;
    }
    return rawProperties as Readonly<Record<string, Record<string, unknown>>>;
  }

  private static computeOrderedParameterKeys(
    schemaProperties: Readonly<Record<string, Record<string, unknown>>> | undefined,
    parameters: Readonly<Record<string, unknown>>
  ): string[]
  {
    const orderedKeys: string[] = [];
    const seenKeys = new Set<string>();
    if (schemaProperties !== undefined)
    {
      for (const key of Object.keys(schemaProperties))
      {
        seenKeys.add(key);
        orderedKeys.push(key);
      }
    }
    for (const key of Object.keys(parameters))
    {
      if (seenKeys.has(key) === false)
      {
        orderedKeys.push(key);
      }
    }
    return orderedKeys;
  }

  private static resolveParameterLabel(key: string, propertySchema?: Readonly<Record<string, unknown>>): string
  {
    const title = propertySchema?.["title"];
    if (typeof title === "string" && title.trim().length > 0)
    {
      return title.trim();
    }
    const spaced = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
    return spaced.length > 0 ? `${spaced[0].toUpperCase()}${spaced.slice(1)}` : key;
  }

  private static extractParameterRole(propertySchema?: Readonly<Record<string, unknown>>): GenerationParameterRole | undefined
  {
    const rawSemantics = propertySchema?.["semantics"];
    if (rawSemantics === undefined || rawSemantics === null || typeof rawSemantics !== "object")
    {
      return undefined;
    }
    const rawRole = (rawSemantics as Record<string, unknown>)["role"];
    if (typeof rawRole === "string" && GENERATION_PARAMETER_ROLES_SET.has(rawRole) === true)
    {
      return rawRole as GenerationParameterRole;
    }
    return undefined;
  }

  private static buildParameterUiElement(value: unknown, role?: GenerationParameterRole): UiElement | undefined
  {
    if (typeof value === "string")
    {
      const trimmedValue = value.trim();
      if (trimmedValue.length === 0)
      {
        return undefined;
      }
      if (role === GenerationParameterRole.NegativePrompt)
      {
        return string(value, {
          representation: StringRepresentation.multiline,
          modifiers: { copyable: true },
          role
        });
      }
      if (role === GenerationParameterRole.Dimensions)
      {
        const match = GenerationApiHelper.dimensionsPattern.exec(trimmedValue);
        if (match !== null)
        {
          return dimensions(Number.parseInt(match[1], 10), Number.parseInt(match[2], 10), { role });
        }
      }
      if (role === GenerationParameterRole.OutputFormat)
      {
        return string(trimmedValue.toUpperCase(), { role });
      }
      return string(value, role === undefined ? undefined : { role });
    }

    if (typeof value === "number" && Number.isFinite(value) === true)
    {
      if (role === GenerationParameterRole.Width || role === GenerationParameterRole.Height)
      {
        return numberUnbounded(value, { unit: "px", role });
      }
      if (role === GenerationParameterRole.Seed)
      {
        return numberUnbounded(value, { modifiers: { copyable: true }, role });
      }
      return numberUnbounded(value, role === undefined ? undefined : { role });
    }

    if (typeof value === "boolean")
    {
      return boolean(value, role === undefined ? undefined : { role });
    }

    return undefined;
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
