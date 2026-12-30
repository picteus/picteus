import { Expose, Type } from "class-transformer";
import {
  ArrayMinSize,
  Equals,
  IsArray,
  IsDefined,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  NotEquals,
  ValidateNested
} from "class-validator";
import { ApiProperty, ApiSchema, SchemaObject } from "@nestjs/swagger";

import {
  aiModelTechnicalIdSchema,
  AssetKind,
  extensionIdPattern,
  extensionIdSchema,
  type ExtensionIdType,
  FieldLengths,
  generateItemsResultClass,
  generationJobIdSchema,
  type GenerationJobIdType,
  ImageFormat,
  type Json,
  repositoryIdSchema,
  type RepositoryIdType,
  SearchRange,
  shortTechnicalIdPattern,
  shortTechnicalSchema,
  technicalVeryLongRelaxedPattern,
  uniqueIdPattern,
  WithCount,
  WithRange,
  WithSortingDirection
} from "./common.dtos";
import { AiModelModality, GenerationExecutionMode } from "./extension.dtos";


/**
 * Lifecycle states of a persisted generation job.
 */
export enum GenerationJobStatus
{
  Queued = "queued",
  Running = "running",
  Polling = "polling",
  Cancelling = "cancelling",
  Completed = "completed",
  Failed = "failed",
  Cancelled = "cancelled"
}

/**
 * Normalized failure categories reported on generation jobs.
 */
export enum GenerationErrorCode
{
  InvalidParameters = "invalidParameters",
  Authentication = "authentication",
  Quota = "quota",
  SafetyFilter = "safetyFilter",
  ProviderError = "providerError",
  Timeout = "timeout",
  ExtensionDisconnected = "extensionDisconnected",
  Cancelled = "cancelled",
  Internal = "internal"
}

/**
 * Discriminator values for extension job status reports.
 */
export enum GenerationJobReportKind
{
  Progress = "progress",
  Completed = "completed",
  Failed = "failed"
}

export { generationJobIdSchema };

export const generationAssetIdSchema: SchemaObject =
  {
    description: "Identifier of a media asset referenced by a generation job",
    type: "string",
    pattern: uniqueIdPattern,
    minLength: FieldLengths.l36,
    maxLength: FieldLengths.l36,
    example: "fb6af249-1061-48a0-9e47-026d7428d709"
  };

export const generationOutputFormatSchema: SchemaObject =
  {
    description: "Requested output media format (validated against the modality specification, such as ImageFormat for image modalities)",
    type: "string",
    minLength: 1,
    maxLength: FieldLengths.l32,
    example: ImageFormat.PNG
  };

export const providerJobIdSchema: SchemaObject =
  {
    description: "A remote provider task identifier or opaque polling handle",
    type: "string",
    minLength: 1,
    maxLength: FieldLengths.l512,
    example: "pred_01j8x2abc"
  };

export const providerStateSchema: SchemaObject =
  {
    description: "Opaque extension-owned polling context persisted verbatim across polls and restarts (max 16 KB serialized)",
    type: "object",
    additionalProperties: true
  };

export const generationParametersSchema: SchemaObject =
  {
    description: "Model-specific generation parameters validated by ajvWrapper against the modality's parameters schema",
    type: "object",
    additionalProperties: true,
    example: { aspectRatio: "16:9", seed: 42 }
  };

@ApiSchema({ description: "Typed reference to a media asset consumed or produced by a generation job" })
export class GenerationAssetReference
{

  constructor(kind: AssetKind, id: string)
  {
    this.kind = kind;
    this.id = id;
  }

  @ApiProperty(
    {
      description: "Media category of the referenced asset",
      enum: AssetKind,
      enumName: "AssetKind",
      required: true,
      example: AssetKind.Image
    }
  )
  @IsEnum(AssetKind)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly kind: AssetKind;

  @ApiProperty(
    {
      ...generationAssetIdSchema,
      type: "string",
      required: true
    }
  )
  @IsString()
  @Matches(uniqueIdPattern)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly id: string;

}

@ApiSchema({ description: "Input media assets assigned to a declared model input slot" })
export class GenerationJobInputSlot
{

  constructor(slotId: string, assets: GenerationAssetReference[])
  {
    this.slotId = slotId;
    this.assets = assets;
  }

  @ApiProperty(
    {
      ...shortTechnicalSchema,
      description: "Identifier matching a declared AiModelGenerationInputSlot.id",
      type: "string",
      required: true,
      example: "source"
    }
  )
  @IsString()
  @Matches(shortTechnicalIdPattern)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly slotId: string;

  @ApiProperty(
    {
      description: "Ordered list of typed media asset references assigned to this slot",
      type: GenerationAssetReference,
      isArray: true,
      minItems: 1,
      required: true
    }
  )
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GenerationAssetReference)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly assets: GenerationAssetReference[];

}

@ApiSchema({ description: "Structured progress snapshot of an active generation job" })
export class GenerationJobProgress
{

  constructor(percentage?: number, message?: string)
  {
    this.percentage = percentage;
    this.message = message;
  }

  @ApiProperty(
    {
      description: "Completion percentage reported by the extension or provider",
      type: "integer",
      format: "int32",
      minimum: 0,
      maximum: 100,
      required: false,
      example: 45
    }
  )
  @IsInt()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly percentage?: number;

  @ApiProperty(
    {
      description: "Human-readable current execution stage message",
      type: String,
      minLength: 1,
      maxLength: 256,
      required: false,
      example: "Upscaling image (step 12/20)"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(256)
  @IsOptional()
  @Expose()
  readonly message?: string;

}

@ApiSchema({ description: "Structured terminal error details of a failed or cancelled generation job" })
export class GenerationJobError
{

  constructor(code: GenerationErrorCode, message: string)
  {
    this.code = code;
    this.message = message;
  }

  @ApiProperty(
    {
      description: "Normalized generation error category",
      enum: GenerationErrorCode,
      enumName: "GenerationErrorCode",
      required: true,
      example: GenerationErrorCode.ProviderError
    }
  )
  @IsEnum(GenerationErrorCode)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly code: GenerationErrorCode;

  @ApiProperty(
    {
      description: "Human-readable diagnostic message describing why the job failed",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l4k,
      required: true,
      example: "Provider rejected the prompt due to safety policy"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l4k)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly message: string;

}

@ApiSchema({ description: "Optional provider-reported execution, token, credit, and cost telemetry" })
export class GenerationJobUsage
{

  constructor(durationMilliseconds?: number, cost?: number, currency?: string, credits?: number, inputTokens?: number, outputTokens?: number, details?: Json)
  {
    this.durationMilliseconds = durationMilliseconds;
    this.cost = cost;
    this.currency = currency;
    this.credits = credits;
    this.inputTokens = inputTokens;
    this.outputTokens = outputTokens;
    this.details = details;
  }

  @ApiProperty(
    {
      description: "Provider-reported execution duration in milliseconds",
      type: "integer",
      format: "int64",
      minimum: 0,
      required: false,
      example: 6420
    }
  )
  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly durationMilliseconds?: number;

  @ApiProperty(
    {
      description: "Monetary cost reported by the provider",
      type: "number",
      minimum: 0,
      required: false,
      example: 0.04
    }
  )
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly cost?: number;

  @ApiProperty(
    {
      description: "ISO 4217 currency code for cost",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l8,
      required: false,
      example: "USD"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l8)
  @IsOptional()
  @Expose()
  readonly currency?: string;

  @ApiProperty(
    {
      description: "Provider billing credits consumed by this job",
      type: "number",
      minimum: 0,
      required: false,
      example: 4
    }
  )
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly credits?: number;

  @ApiProperty(
    {
      description: "Input token count billed by the provider",
      type: "integer",
      format: "int32",
      minimum: 0,
      required: false,
      example: 120
    }
  )
  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly inputTokens?: number;

  @ApiProperty(
    {
      description: "Output token count billed by the provider",
      type: "integer",
      format: "int32",
      minimum: 0,
      required: false,
      example: 1290
    }
  )
  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly outputTokens?: number;

  @ApiProperty(
    {
      description: "Additional opaque provider usage metrics",
      type: Object,
      additionalProperties: true,
      required: false
    }
  )
  @IsObject()
  @IsOptional()
  @Expose()
  readonly details?: Json;

}

@ApiSchema({ description: "Request payload to enqueue a new AI generation job" })
export class CreateGenerationJob
{

  constructor(extensionId: ExtensionIdType, aiModelTechnicalId: string, modality: AiModelModality, prompt?: string, outputFormat?: string, outputCount?: number, inputSlots?: GenerationJobInputSlot[], targetRepositoryId?: RepositoryIdType, parameters?: Json)
  {
    this.extensionId = extensionId;
    this.aiModelTechnicalId = aiModelTechnicalId;
    this.modality = modality;
    this.prompt = prompt;
    this.outputFormat = outputFormat;
    this.outputCount = outputCount;
    this.inputSlots = inputSlots;
    this.targetRepositoryId = targetRepositoryId;
    this.parameters = parameters;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "Identifier of the extension providing the target AI model",
      type: "string",
      required: true
    }
  )
  @IsString()
  @Matches(extensionIdPattern)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly extensionId: ExtensionIdType;

  @ApiProperty(
    {
      ...aiModelTechnicalIdSchema,
      description: "Technical identifier of the declared AI model within the extension",
      type: "string",
      required: true
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @Matches(technicalVeryLongRelaxedPattern)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly aiModelTechnicalId: string;

  @ApiProperty(
    {
      description: "Generation modality to invoke on the selected AI model",
      enum: AiModelModality,
      enumName: "AiModelModality",
      required: true,
      example: AiModelModality.ImageGeneration
    }
  )
  @IsEnum(AiModelModality)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly modality: AiModelModality;

  @ApiProperty(
    {
      description: "Optional textual prompt (validated against the modality specification)",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l128k,
      required: false,
      example: "Editorial portrait of a watchmaker in natural window light"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l128k)
  @IsOptional()
  @Expose()
  readonly prompt?: string;

  @ApiProperty(
    {
      ...generationOutputFormatSchema,
      type: "string",
      required: false
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l32)
  @IsOptional()
  @Expose()
  readonly outputFormat?: string;

  @ApiProperty(
    {
      description: "Number of output assets to generate in this batch",
      type: "integer",
      format: "int32",
      minimum: 1,
      maximum: 128,
      default: 1,
      required: false,
      example: 1
    }
  )
  @IsInt()
  @Min(1)
  @Max(128)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly outputCount?: number;

  @ApiProperty(
    {
      description: "Typed input media assets assigned to declared model input slots",
      type: GenerationJobInputSlot,
      isArray: true,
      required: false
    }
  )
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GenerationJobInputSlot)
  @IsOptional()
  @Expose()
  readonly inputSlots?: GenerationJobInputSlot[];

  @ApiProperty(
    {
      ...repositoryIdSchema,
      description: "Optional target repository identifier where output assets should be stored",
      type: "string",
      required: false
    }
  )
  @IsString()
  @Matches(uniqueIdPattern)
  @IsOptional()
  @Expose()
  readonly targetRepositoryId?: RepositoryIdType;

  @ApiProperty(
    {
      ...generationParametersSchema,
      type: Object,
      required: false
    }
  )
  @IsObject()
  @IsOptional()
  @Expose()
  readonly parameters?: Json;

}

@ApiSchema({ description: "A generation job" })
export class GenerationJob
{

  constructor(
    id: GenerationJobIdType,
    extensionId: ExtensionIdType,
    aiModelTechnicalId: string,
    aiModelName: string,
    modality: AiModelModality,
    executionMode: GenerationExecutionMode,
    status: GenerationJobStatus,
    outputCount: number,
    inputSlots: GenerationJobInputSlot[],
    outputAssets: GenerationAssetReference[],
    creationDate: number,
    updateDate: number,
    progress?: GenerationJobProgress,
    prompt?: string,
    outputFormat?: string,
    targetRepositoryId?: RepositoryIdType,
    parameters?: Json,
    providerJobId?: string,
    usage?: GenerationJobUsage,
    error?: GenerationJobError,
    startDate?: number,
    completionDate?: number
  )
  {
    this.id = id;
    this.extensionId = extensionId;
    this.aiModelTechnicalId = aiModelTechnicalId;
    this.aiModelName = aiModelName;
    this.modality = modality;
    this.executionMode = executionMode;
    this.status = status;
    this.progress = progress;
    this.prompt = prompt;
    this.outputFormat = outputFormat;
    this.outputCount = outputCount;
    this.inputSlots = inputSlots;
    this.targetRepositoryId = targetRepositoryId;
    this.parameters = parameters;
    this.providerJobId = providerJobId;
    this.outputAssets = outputAssets;
    this.usage = usage;
    this.error = error;
    this.creationDate = creationDate;
    this.updateDate = updateDate;
    this.startDate = startDate;
    this.completionDate = completionDate;
  }

  @ApiProperty(
    {
      ...generationJobIdSchema,
      type: "string",
      required: true
    }
  )
  @Expose()
  readonly id: GenerationJobIdType;

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "Identifier of the extension executing the job",
      type: "string",
      required: true
    }
  )
  @Expose()
  readonly extensionId: ExtensionIdType;

  @ApiProperty(
    {
      ...aiModelTechnicalIdSchema,
      description: "Technical identifier of the selected AI model",
      type: "string",
      required: true
    }
  )
  @Expose()
  readonly aiModelTechnicalId: string;

  @ApiProperty(
    {
      description: "Human-readable AI model name snapshotted at job creation",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l128,
      required: true,
      example: "Gemini 3 Pro Image"
    }
  )
  @Expose()
  readonly aiModelName: string;

  @ApiProperty(
    {
      description: "Requested generation modality",
      enum: AiModelModality,
      enumName: "AiModelModality",
      required: true
    }
  )
  @Expose()
  readonly modality: AiModelModality;

  @ApiProperty(
    {
      description: "Execution model snapshotted from the declared AI model",
      enum: GenerationExecutionMode,
      enumName: "GenerationExecutionMode",
      required: true
    }
  )
  @Expose()
  readonly executionMode: GenerationExecutionMode;

  @ApiProperty(
    {
      description: "Current lifecycle state of the generation job",
      enum: GenerationJobStatus,
      enumName: "GenerationJobStatus",
      required: true
    }
  )
  @Expose()
  readonly status: GenerationJobStatus;

  @ApiProperty(
    {
      description: "Latest progress percentage and stage message reported while active",
      type: GenerationJobProgress,
      required: false
    }
  )
  @Type(() => GenerationJobProgress)
  @Expose()
  readonly progress?: GenerationJobProgress;

  @ApiProperty(
    {
      description: "Textual prompt submitted with the job, if any",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l128k,
      required: false
    }
  )
  @Expose()
  readonly prompt?: string;

  @ApiProperty(
    {
      ...generationOutputFormatSchema,
      type: "string",
      required: false
    }
  )
  @Expose()
  readonly outputFormat?: string;

  @ApiProperty(
    {
      description: "Number of output assets requested in this batch",
      type: "integer",
      format: "int32",
      minimum: 1,
      maximum: 128,
      required: true,
      example: 1
    }
  )
  @Expose()
  readonly outputCount: number;

  @ApiProperty(
    {
      description: "Typed input media assets assigned to model input slots",
      type: GenerationJobInputSlot,
      isArray: true,
      required: true
    }
  )
  @Type(() => GenerationJobInputSlot)
  @Expose()
  readonly inputSlots: GenerationJobInputSlot[];

  @ApiProperty(
    {
      ...repositoryIdSchema,
      description: "Target repository identifier, if specified",
      type: "string",
      required: false
    }
  )
  @Expose()
  readonly targetRepositoryId?: RepositoryIdType;

  @ApiProperty(
    {
      ...generationParametersSchema,
      type: Object,
      required: false
    }
  )
  @Expose()
  readonly parameters?: Json;

  @ApiProperty(
    {
      ...providerJobIdSchema,
      description: "Remote provider job identifier (populated for asynchronous jobs)",
      type: "string",
      required: false
    }
  )
  @Expose()
  readonly providerJobId?: string;

  @ApiProperty(
    {
      description: "Typed references to output media assets stored by the extension upon completion",
      type: GenerationAssetReference,
      isArray: true,
      required: true
    }
  )
  @Type(() => GenerationAssetReference)
  @Expose()
  readonly outputAssets: GenerationAssetReference[];

  @ApiProperty(
    {
      description: "Optional provider-reported usage and cost telemetry",
      type: GenerationJobUsage,
      required: false
    }
  )
  @Type(() => GenerationJobUsage)
  @Expose()
  readonly usage?: GenerationJobUsage;

  @ApiProperty(
    {
      description: "Structured error details when the job failed or was cancelled with a reason",
      type: GenerationJobError,
      required: false
    }
  )
  @Type(() => GenerationJobError)
  @Expose()
  readonly error?: GenerationJobError;

  @ApiProperty(
    {
      description: "The generation job creation date",
      type: "integer",
      format: "int64",
      required: true,
      example: 1761384334302
    }
  )
  @Expose()
  readonly creationDate: number;

  @ApiProperty(
    {
      description: "The generation job last update date",
      type: "integer",
      format: "int64",
      required: true,
      example: 1761384338900
    }
  )
  @Expose()
  readonly updateDate: number;

  @ApiProperty(
    {
      description: "The generation job start date",
      type: "integer",
      format: "int64",
      required: false
    }
  )
  @Expose()
  readonly startDate?: number;

  @ApiProperty(
    {
      description: "The generation job completion date",
      type: "integer",
      format: "int64",
      required: false
    }
  )
  @Expose()
  readonly completionDate?: number;

}

@ApiSchema({ description: "Paginated list of generation jobs" })
export class GenerationJobSearchResult extends generateItemsResultClass(GenerationJob)
{
}

export enum GenerationJobSortingProperty
{
  CreationDate = "creationDate",
  Model = "model",
  Duration = "duration",
  Status = "status"
}

@ApiSchema({ description: "Sorting specification for searching generation jobs" })
export class GenerationJobSorting extends WithSortingDirection
{

  constructor(property: GenerationJobSortingProperty, isAscending?: boolean)
  {
    super(isAscending);
    this.property = property;
  }

  @ApiProperty(
    {
      description: "The property by which generation jobs should be sorted",
      enum: GenerationJobSortingProperty,
      enumName: "GenerationJobSortingProperty",
      required: true,
      default: GenerationJobSortingProperty.CreationDate,
      example: GenerationJobSortingProperty.CreationDate
    }
  )
  @IsEnum(GenerationJobSortingProperty)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly property: GenerationJobSortingProperty;

}

@ApiSchema({ description: "Filtering criteria for searching or counting generation jobs" })
export class GenerationJobFilter
{

  constructor(
    statuses?: GenerationJobStatus[],
    extensionIds?: ExtensionIdType[],
    aiModelTechnicalIds?: string[],
    modalities?: AiModelModality[],
    inputAssetId?: string,
    outputAssetId?: string,
    outputAssetKind?: AssetKind,
    search?: string
  )
  {
    this.statuses = statuses;
    this.extensionIds = extensionIds;
    this.aiModelTechnicalIds = aiModelTechnicalIds;
    this.modalities = modalities;
    this.inputAssetId = inputAssetId;
    this.outputAssetId = outputAssetId;
    this.outputAssetKind = outputAssetKind;
    this.search = search;
  }

  @ApiProperty(
    {
      description: "The lifecycle statuses to include",
      enum: GenerationJobStatus,
      enumName: "GenerationJobStatus",
      isArray: true,
      required: false
    }
  )
  @IsArray()
  @IsEnum(GenerationJobStatus, { each: true })
  @IsOptional()
  @Expose()
  readonly statuses?: GenerationJobStatus[];

  @ApiProperty(
    {
      description: "The extension identifiers to include",
      type: [ String ],
      items: extensionIdSchema,
      required: false
    }
  )
  @IsArray()
  @IsString({ each: true })
  @Matches(new RegExp(extensionIdPattern), { each: true })
  @IsOptional()
  @Expose()
  readonly extensionIds?: ExtensionIdType[];

  @ApiProperty(
    {
      description: "The AI model technical identifiers to include",
      type: [ String ],
      items: aiModelTechnicalIdSchema,
      required: false
    }
  )
  @IsArray()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(FieldLengths.l128, { each: true })
  @IsOptional()
  @Expose()
  readonly aiModelTechnicalIds?: string[];

  @ApiProperty(
    {
      description: "The generation modalities to include",
      enum: AiModelModality,
      enumName: "AiModelModality",
      isArray: true,
      required: false
    }
  )
  @IsArray()
  @IsEnum(AiModelModality, { each: true })
  @IsOptional()
  @Expose()
  readonly modalities?: AiModelModality[];

  @ApiProperty(
    {
      ...generationAssetIdSchema,
      description: "The input asset identifier filter",
      type: "string",
      required: false
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @IsOptional()
  @Expose()
  readonly inputAssetId?: string;

  @ApiProperty(
    {
      ...generationAssetIdSchema,
      description: "The stored output asset identifier filter",
      type: "string",
      required: false
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @IsOptional()
  @Expose()
  readonly outputAssetId?: string;

  @ApiProperty(
    {
      description: "The stored output asset media kind filter",
      enum: AssetKind,
      enumName: "AssetKind",
      required: false
    }
  )
  @IsEnum(AssetKind)
  @IsOptional()
  @Expose()
  readonly outputAssetKind?: AssetKind;

  @ApiProperty(
    {
      description: "Optional free-text search matching the prompt, AI model name, AI model technical identifier, or extension identifier",
      type: String,
      maxLength: FieldLengths.l512,
      required: false
    }
  )
  @IsString()
  @MaxLength(FieldLengths.l512)
  @IsOptional()
  @Expose()
  readonly search?: string;

}

@ApiSchema({ description: "Filtering, sorting, and range parameters when searching generation jobs" })
export class GenerationJobSearchParameters extends WithRange
{

  constructor(filter?: GenerationJobFilter, sorting?: GenerationJobSorting, range?: SearchRange)
  {
    super(range);
    this.filter = filter;
    this.sorting = sorting;
  }

  @ApiProperty(
    {
      description: "The filter applied to narrow down matching generation jobs",
      type: GenerationJobFilter,
      required: false
    }
  )
  @ValidateNested()
  @Type(() => GenerationJobFilter)
  @IsOptional()
  @Expose()
  readonly filter?: GenerationJobFilter;

  @ApiProperty(
    {
      description: "The sorting applied to the returned generation jobs",
      type: GenerationJobSorting,
      required: false
    }
  )
  @ValidateNested()
  @Type(() => GenerationJobSorting)
  @IsOptional()
  @Expose()
  readonly sorting?: GenerationJobSorting;

}

@ApiSchema({ description: "Filtering parameters when counting generation jobs per facet value" })
export class GenerationJobCountsParameters
{

  constructor(filter?: GenerationJobFilter)
  {
    this.filter = filter;
  }

  @ApiProperty(
    {
      description: "The filter applied when computing disjunctive facet counts",
      type: GenerationJobFilter,
      required: false
    }
  )
  @ValidateNested()
  @Type(() => GenerationJobFilter)
  @IsOptional()
  @Expose()
  readonly filter?: GenerationJobFilter;

}

@ApiSchema({ description: "Generation job count for a single lifecycle status" })
export class GenerationJobStatusCount extends WithCount
{

  constructor(status: GenerationJobStatus, count: number)
  {
    super(count);
    this.status = status;
  }

  @ApiProperty(
    {
      description: "The lifecycle status",
      enum: GenerationJobStatus,
      enumName: "GenerationJobStatus",
      required: true
    }
  )
  @IsEnum(GenerationJobStatus)
  @IsDefined()
  @Expose()
  readonly status: GenerationJobStatus;

}

@ApiSchema({ description: "Generation job count for a single extension" })
export class GenerationJobExtensionCount extends WithCount
{

  constructor(extensionId: ExtensionIdType, count: number)
  {
    super(count);
    this.extensionId = extensionId;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The extension identifier",
      type: String,
      required: true
    }
  )
  @IsString()
  @IsDefined()
  @Expose()
  readonly extensionId: ExtensionIdType;

}

@ApiSchema({ description: "Generation job count for a single AI model" })
export class GenerationJobAiModelCount extends WithCount
{

  constructor(extensionId: ExtensionIdType, aiModelTechnicalId: string, aiModelName: string, count: number)
  {
    super(count);
    this.extensionId = extensionId;
    this.aiModelTechnicalId = aiModelTechnicalId;
    this.aiModelName = aiModelName;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The owning extension identifier",
      type: String,
      required: true
    }
  )
  @IsString()
  @IsDefined()
  @Expose()
  readonly extensionId: ExtensionIdType;

  @ApiProperty(
    {
      ...aiModelTechnicalIdSchema,
      description: "The AI model technical identifier",
      type: String,
      required: true
    }
  )
  @IsString()
  @IsDefined()
  @Expose()
  readonly aiModelTechnicalId: string;

  @ApiProperty(
    {
      description: "The AI model display name",
      type: String,
      required: true
    }
  )
  @IsString()
  @IsDefined()
  @Expose()
  readonly aiModelName: string;

}

@ApiSchema({ description: "Generation job count for a single modality" })
export class GenerationJobModalityCount extends WithCount
{

  constructor(modality: AiModelModality, count: number)
  {
    super(count);
    this.modality = modality;
  }

  @ApiProperty(
    {
      description: "The generation modality",
      enum: AiModelModality,
      enumName: "AiModelModality",
      required: true
    }
  )
  @IsEnum(AiModelModality)
  @IsDefined()
  @Expose()
  readonly modality: AiModelModality;

}

@ApiSchema({ description: "Disjunctive facet counts for generation jobs" })
export class GenerationJobCountsResult
{

  constructor(
    statuses: GenerationJobStatusCount[],
    extensions: GenerationJobExtensionCount[],
    aiModels: GenerationJobAiModelCount[],
    modalities: GenerationJobModalityCount[]
  )
  {
    this.statuses = statuses;
    this.extensions = extensions;
    this.aiModels = aiModels;
    this.modalities = modalities;
  }

  @ApiProperty(
    {
      description: "Matching job counts grouped by lifecycle status (excluding the status filter)",
      type: [ GenerationJobStatusCount ],
      required: true
    }
  )
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GenerationJobStatusCount)
  @IsDefined()
  @Expose()
  readonly statuses: GenerationJobStatusCount[];

  @ApiProperty(
    {
      description: "Matching job counts grouped by extension identifier (excluding the extension filter)",
      type: [ GenerationJobExtensionCount ],
      required: true
    }
  )
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GenerationJobExtensionCount)
  @IsDefined()
  @Expose()
  readonly extensions: GenerationJobExtensionCount[];

  @ApiProperty(
    {
      description: "Matching job counts grouped by AI model (excluding the AI model filter)",
      type: [ GenerationJobAiModelCount ],
      required: true
    }
  )
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GenerationJobAiModelCount)
  @IsDefined()
  @Expose()
  readonly aiModels: GenerationJobAiModelCount[];

  @ApiProperty(
    {
      description: "Matching job counts grouped by modality (excluding the modality filter)",
      type: [ GenerationJobModalityCount ],
      required: true
    }
  )
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GenerationJobModalityCount)
  @IsDefined()
  @Expose()
  readonly modalities: GenerationJobModalityCount[];

}

@ApiSchema({ description: "Submission handshake payload transitioning an asynchronous generation job to polling" })
export class GenerationJobSubmit
{

  constructor(providerJobId: string, providerState?: Json, pollIntervalMilliseconds?: number, progress?: GenerationJobProgress)
  {
    this.providerJobId = providerJobId;
    this.providerState = providerState;
    this.pollIntervalMilliseconds = pollIntervalMilliseconds;
    this.progress = progress;
  }

  @ApiProperty(
    {
      ...providerJobIdSchema,
      type: "string",
      required: true
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l512)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly providerJobId: string;

  @ApiProperty(
    {
      ...providerStateSchema,
      type: Object,
      required: false
    }
  )
  @IsObject()
  @IsOptional()
  @Expose()
  readonly providerState?: Json;

  @ApiProperty(
    {
      description: "Initial delay before dispatching the first poll in milliseconds",
      type: "integer",
      format: "int32",
      minimum: 500,
      maximum: 60_000,
      default: 2_000,
      required: false,
      example: 2000
    }
  )
  @IsInt()
  @Min(500)
  @Max(60_000)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly pollIntervalMilliseconds?: number;

  @ApiProperty(
    {
      description: "Optional initial progress snapshot displayed while polling begins",
      type: GenerationJobProgress,
      required: false
    }
  )
  @Type(() => GenerationJobProgress)
  @ValidateNested()
  @IsOptional()
  @Expose()
  readonly progress?: GenerationJobProgress;

}

@ApiSchema({ description: "Base report envelope submitted by an extension for a generation job" })
export class GenerationJobBaseReport
{

  constructor(kind: GenerationJobReportKind)
  {
    this.kind = kind;
  }

  @ApiProperty(
    {
      description: "Report discriminator",
      enum: GenerationJobReportKind,
      enumName: "GenerationJobReportKind",
      required: true,
      example: GenerationJobReportKind.Progress
    }
  )
  @IsEnum(GenerationJobReportKind)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly kind: GenerationJobReportKind;

}

@ApiSchema({ description: "Intermediate progress report submitted by an extension" })
export class GenerationJobProgressReport extends GenerationJobBaseReport
{

  constructor(progress?: GenerationJobProgress, providerState?: Json, pollIntervalMilliseconds?: number)
  {
    super(GenerationJobReportKind.Progress);
    this.kind = GenerationJobReportKind.Progress;
    this.progress = progress;
    this.providerState = providerState;
    this.pollIntervalMilliseconds = pollIntervalMilliseconds;
  }

  @ApiProperty(
    {
      description: "Report discriminator",
      enum: GenerationJobReportKind,
      enumName: "GenerationJobReportKind",
      required: true,
      example: GenerationJobReportKind.Progress
    }
  )
  @Equals(GenerationJobReportKind.Progress)
  @Expose()
  override readonly kind: GenerationJobReportKind.Progress;

  @ApiProperty(
    {
      description: "Updated completion percentage and stage message",
      type: GenerationJobProgress,
      required: false
    }
  )
  @Type(() => GenerationJobProgress)
  @ValidateNested()
  @IsOptional()
  @Expose()
  readonly progress?: GenerationJobProgress;

  @ApiProperty(
    {
      ...providerStateSchema,
      description: "Updated opaque extension-owned polling context (max 16 KB serialized)",
      type: Object,
      required: false
    }
  )
  @IsObject()
  @IsOptional()
  @Expose()
  readonly providerState?: Json;

  @ApiProperty(
    {
      description: "Updated polling interval hint in milliseconds",
      type: "integer",
      format: "int32",
      minimum: 500,
      maximum: 60_000,
      required: false,
      example: 2000
    }
  )
  @IsInt()
  @Min(500)
  @Max(60_000)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly pollIntervalMilliseconds?: number;

}

@ApiSchema({ description: "Completion report submitted by an extension with stored output media asset references" })
export class GenerationJobCompletedReport extends GenerationJobBaseReport
{

  constructor(outputAssets: GenerationAssetReference[], usage?: GenerationJobUsage)
  {
    super(GenerationJobReportKind.Completed);
    this.kind = GenerationJobReportKind.Completed;
    this.outputAssets = outputAssets;
    this.usage = usage;
  }

  @ApiProperty(
    {
      description: "Report discriminator",
      enum: GenerationJobReportKind,
      enumName: "GenerationJobReportKind",
      required: true,
      example: GenerationJobReportKind.Completed
    }
  )
  @Equals(GenerationJobReportKind.Completed)
  @Expose()
  override readonly kind: GenerationJobReportKind.Completed;

  @ApiProperty(
    {
      description: "Typed references to stored output media assets produced by the job",
      type: GenerationAssetReference,
      isArray: true,
      minItems: 1,
      required: true
    }
  )
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GenerationAssetReference)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly outputAssets: GenerationAssetReference[];

  @ApiProperty(
    {
      description: "Optional provider usage and cost metrics",
      type: GenerationJobUsage,
      required: false
    }
  )
  @Type(() => GenerationJobUsage)
  @ValidateNested()
  @IsOptional()
  @Expose()
  readonly usage?: GenerationJobUsage;

}

@ApiSchema({ description: "Failure report submitted by an extension" })
export class GenerationJobFailedReport extends GenerationJobBaseReport
{

  constructor(error: GenerationJobError)
  {
    super(GenerationJobReportKind.Failed);
    this.kind = GenerationJobReportKind.Failed;
    this.error = error;
  }

  @ApiProperty(
    {
      description: "Report discriminator",
      enum: GenerationJobReportKind,
      enumName: "GenerationJobReportKind",
      required: true,
      example: GenerationJobReportKind.Failed
    }
  )
  @Equals(GenerationJobReportKind.Failed)
  @Expose()
  override readonly kind: GenerationJobReportKind.Failed;

  @ApiProperty(
    {
      description: "Structured error details explaining why the job failed",
      type: GenerationJobError,
      required: true
    }
  )
  @Type(() => GenerationJobError)
  @ValidateNested()
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly error: GenerationJobError;

}

export type GenerationJobReport =
  GenerationJobProgressReport
  | GenerationJobCompletedReport
  | GenerationJobFailedReport;
