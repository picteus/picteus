import { Expose, Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsEnum,
  IsInt,
  IsJSON,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  NotEquals,
  ValidateNested
} from "class-validator";
import { Type as NestType } from "@nestjs/common";
import { ApiExtraModels, ApiProperty, ApiSchema, getSchemaPath } from "@nestjs/swagger";

import { TypeBasedValidation } from "./validators.dtos";
import { forceInteger, jsonTransform } from "./transformers.dtos";
import {
  aiModelTechnicalIdSchema,
  alphaNumericPlusPattern,
  type CollectionIdType,
  computeRegexPattern,
  Dates,
  extensionIdPattern,
  extensionIdSchema,
  type ExtensionIdType,
  FieldLengths,
  fileUrlPattern,
  generateItemsResultClass,
  GenerationInputSlot,
  generationJobIdSchema,
  type GenerationJobIdType,
  ImageFeatureFormat,
  ImageFeatureType,
  type ImageFeatureValue,
  ImageFormat,
  imageIdSchema,
  type ImageIdType,
  type ImageTag,
  integerIdSchema,
  type Json,
  namePattern,
  repositoryIdSchema,
  type RepositoryIdType,
  SearchRange,
  technicalShortRelaxedPattern,
  technicalShortRelaxedSchema,
  technicalVeryLongRelaxedPattern,
  technicalVeryLongRelaxedSchema,
  toMimeType,
  uniqueIdPattern,
  uriPathPattern,
  urlPattern,
  WithRange
} from "./common.dtos";
import { SearchCriteria, SearchFilter, SearchRepositoriesOrigin } from "./search.dtos";


/**
 * The image dimensions.
 */
@ApiSchema({ description: "The dimensions of an image" })
export class ImageDimensions
{

  constructor(width: number, height: number)
  {
    this.width = width;
    this.height = height;
  }

  @ApiProperty(
    {
      description: "The image width in pixels",
      type: "integer",
      format: "int32",
      minimum: 1,
      required: true
    }
  )
  @IsInt()
  @Type(() => Number)
  @Expose()
  readonly width: number;

  @ApiProperty(
    {
      description: "The image height in pixels",
      type: "integer",
      format: "int32",
      minimum: 1,
      required: true
    }
  )
  @IsInt()
  @Type(() => Number)
  @Expose()
  readonly height: number;

}

/**
 * The image metadata.
 */
@ApiSchema({ description: "The image metadata" })
export class ImageMetadata
{

  constructor(all?: string, exif?: string, icc?: string, iptc?: string, xmp?: string, tiffTagPhotoshop?: string, others?: string)
  {
    this.all = all;
    this.exif = exif;
    this.icc = icc;
    this.iptc = iptc;
    this.xmp = xmp;
    this.tiffTagPhotoshop = tiffTagPhotoshop;
    this.others = others;
  }

  @ApiProperty(
    {
      description: "All the image metadata, which is a JSON stringified string",
      type: String,
      required: false
    }
  )
  @IsString()
  @IsJSON()
  @IsOptional()
  @Expose()
  readonly all?: string;

  @ApiProperty(
    {
      description: "The image EXIF metadata, which is a JSON stringified string",
      type: String,
      required: false
    }
  )
  @IsString()
  @IsJSON()
  @IsOptional()
  @Expose()
  readonly exif?: string;

  @ApiProperty(
    {
      description: "The image ICC metadata, which is a JSON stringified string",
      type: String,
      required: false
    }
  )
  @IsString()
  @IsJSON()
  @IsOptional()
  @Expose()
  readonly icc?: string;

  @ApiProperty(
    {
      description: "The image IPTC metadata, which is a JSON stringified string",
      type: String,
      required: false
    }
  )
  @IsString()
  @IsJSON()
  @IsOptional()
  @Expose()
  readonly iptc?: string;

  @ApiProperty(
    {
      description: "The image XMP metadata, which is a JSON stringified string",
      type: String,
      required: false
    }
  )
  @IsString()
  @IsJSON()
  @IsOptional()
  @Expose()
  readonly xmp?: string;

  @ApiProperty(
    {
      description: "The image Adobe Photoshop (TIFFTAG_PHOTOSHOP) metadata, which is a JSON stringified string",
      type: String,
      required: false
    }
  )
  @IsString()
  @IsJSON()
  @IsOptional()
  @Expose()
  readonly tiffTagPhotoshop?: string;

  @ApiProperty(
    {
      description: "All the others image metadata, which is a JSON stringified string",
      type: String,
      required: false
    }
  )
  @IsString()
  @IsJSON()
  @IsOptional()
  @Expose()
  readonly others?: string;

}

/**
 * All prompt kinds.
 */
export enum PromptKind
{
  Textual = "textual",
  Instructions = "instructions"
}

@ApiSchema({ description: "The basis prompt of an AI-based generated image" })
export class BasisPrompt
{

  constructor(kind: PromptKind)
  {
    this.kind = kind;
  }

  @ApiProperty(
    {
      description: "The kind of prompt",
      enum: PromptKind,
      enumName: "PromptKind",
      required: true,
      example: PromptKind.Instructions
    }
  )
  @IsEnum(PromptKind)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly kind: PromptKind;

}

@ApiSchema({ description: "The textual prompt of an AI-based generated image" })
export class TextualPrompt extends BasisPrompt
{

  constructor(text: string)
  {
    super(PromptKind.Textual);
    this.text = text;
  }

  @ApiProperty(
    {
      description: "The textual prompt",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l128k,
      required: true,
      example: "A white sign with a black background"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l128k)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly text: string;

}

@ApiSchema({ description: "The instructions of an AI-based generated image" })
export class InstructionsPrompt extends BasisPrompt
{

  constructor(value: Json)
  {
    super(PromptKind.Instructions);
    this.value = value;
  }

  @ApiProperty(
    {
      description: "The instructions-based prompt",
      type: Object,
      additionalProperties: true,
      required: true
    }
  )
  @IsObject()
  @Transform(jsonTransform)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly value: Json;

}

const modalAndSoftwarePatternToken = computeRegexPattern(`${alphaNumericPlusPattern}()\[\\]`, undefined, false);
const modelAndSoftwareTagPattern = `^((${modalAndSoftwarePatternToken})/)?(${modalAndSoftwarePatternToken})(:(${modalAndSoftwarePatternToken}))?$`;

export const generationRecipeSchemaVersion = 2;

@ApiExtraModels(TextualPrompt, InstructionsPrompt)
@ApiSchema({ description: "The image generation recipe" })
export class GenerationRecipe
{

  constructor(schemaVersion: number, modelTags: string[], prompt: TextualPrompt | InstructionsPrompt, id?: string | undefined, url?: string | undefined, software?: string | undefined, inputAssets?: string[] | undefined, aspectRatio?: number | undefined)
  {
    this.schemaVersion = schemaVersion;
    this.modelTags = modelTags;
    this.id = id;
    this.url = url;
    this.software = software;
    this.inputAssets = inputAssets;
    this.aspectRatio = aspectRatio;
    this.prompt = prompt;
  }

  @ApiProperty(
    {
      description: "The version of the schema the hereby recipe complies to",
      type: "integer",
      format: "int32",
      minimum: 1,
      maximum: generationRecipeSchemaVersion,
      required: true,
      example: 1
    }
  )
  @IsInt()
  @IsDefined()
  @Min(1)
  @Max(generationRecipeSchemaVersion)
  @Expose()
  readonly schemaVersion: number;

  @ApiProperty(
    {
      description: "The identifier of the recipe instance",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l64,
      required: false,
      example: "820hh5e0w5rmc0ctgw38b1t4pr"
    }
  )
  @IsString()
  @IsOptional()
  @MinLength(1)
  @MaxLength(FieldLengths.l64)
  @Expose()
  readonly id?: string;

  @ApiProperty(
    {
      description: "The URL of the recipe instance",
      type: String,
      format: "uri",
      pattern: uriPathPattern,
      minLength: 1,
      maxLength: FieldLengths.l4k,
      required: false,
      example: "https://api.replicate.com/v1/predictions/820hh5e0w5rmc0ctgw38b1t4pr"
    }
  )
  @IsString()
  @Matches(uriPathPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l4k)
  @IsOptional()
  @Expose()
  readonly url?: string;


  @ApiProperty(
    {
      description: "The recipe inception date",
      type: "integer",
      format: "int64",
      required: false,
      example: 1789714128124
    }
  )
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly inceptionDate?: number;

  @ApiProperty(
    {
      description: "The author of the recipe",
      type: String,
      pattern: namePattern,
      minLength: 1,
      maxLength: FieldLengths.l128,
      required: false,
      example: "John Doe"
    }
  )
  @IsString()
  @Matches(namePattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @IsOptional()
  @Expose()
  readonly author?: string;

  @ApiProperty(
    {
      description: "The tags of the model generators",
      type: String,
      isArray: true,
      pattern: modelAndSoftwareTagPattern,
      minLength: 1,
      maxLength: FieldLengths.l4k,
      required: true,
      example: "google/gemini-2.5-flash-image:2.5"
    }
  )
  @IsString({ each: true })
  @IsArray()
  @Matches(modelAndSoftwareTagPattern, undefined, { each: true })
  @IsDefined()
  @IsDefined({ each: true })
  @NotEquals(null)
  @MinLength(1, { each: true })
  @MaxLength(FieldLengths.l4k, { each: true })
  @Expose()
  readonly modelTags: string[];

  @ApiProperty(
    {
      description: "The software that ran the generation",
      type: String,
      pattern: modelAndSoftwareTagPattern,
      minLength: 1,
      maxLength: FieldLengths.l128,
      required: false,
      example: "comfyui"
    }
  )
  @IsString()
  @Matches(modelAndSoftwareTagPattern)
  @IsOptional()
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @Expose()
  readonly software?: string;

  @ApiProperty(
    {
      description: "The identifiers or URLs of the input assets",
      type: String,
      isArray: true,
      minLength: 1,
      maxLength: FieldLengths.l4k,
      required: false,
      example: [ imageIdSchema.example ]
    }
  )
  @IsString({ each: true })
  @IsArray()
  @MinLength(1, { each: true })
  @MaxLength(FieldLengths.l4k, { each: true })
  @IsOptional()
  @Expose()
  readonly inputAssets?: string[];

  @ApiProperty(
    {
      description: "The required image aspect ratio, i.e. the result of its width by its height",
      type: "number",
      format: "double",
      minimum: 0,
      exclusiveMinimum: true,
      required: false,
      example: 1.7777
    }
  )
  @IsNumber()
  @IsPositive()
  @IsOptional()
  @Expose()
  readonly aspectRatio?: number;

  @ApiProperty(
    {
      description: "The prompt which enabled to generate the image",
      oneOf:
        [
          {
            description: "In case of a prompt-based generated image",
            $ref: getSchemaPath(TextualPrompt)
          },
          {
            description: "In case of a instructions-based generated image",
            $ref: getSchemaPath(InstructionsPrompt)
          }
        ],
      discriminator:
        {
          propertyName: "kind",
          mapping:
            {
              [PromptKind.Textual]: getSchemaPath(TextualPrompt),
              [PromptKind.Instructions]: getSchemaPath(InstructionsPrompt)
            }
        },
      required: true
    }
  )
  @Type(() => BasisPrompt,
    {
      discriminator:
        {
          property: "kind",
          subTypes:
            [
              { value: TextualPrompt, name: PromptKind.Textual },
              { value: InstructionsPrompt, name: PromptKind.Instructions }
            ]
        },
      keepDiscriminatorProperty: true
    })
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly prompt: TextualPrompt | InstructionsPrompt;

}

@ApiSchema({ description: "The free form of the application metadata of an image" })
export class ApplicationMetadataItemFreeValue extends Map<string, any>
{

}

@ApiSchema({ description: "Image generation provenance stored alongside an extension's application metadata" })
export class ApplicationMetadataGeneration
{

  constructor(aiModelTechnicalId: string, inputSlots?: GenerationInputSlot[])
  {
    this.aiModelTechnicalId = aiModelTechnicalId;
    this.inputSlots = inputSlots;
  }

  @ApiProperty(
    {
      ...aiModelTechnicalIdSchema,
      description: "The technical identifier of the AI model that generated the image",
      type: String,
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
      description: "Input media assets assigned to each AI model input slot when generating the image",
      type: GenerationInputSlot,
      isArray: true,
      required: false
    }
  )
  @IsArray()
  @ValidateNested({ each: true })
  @IsOptional()
  @Type(() => GenerationInputSlot)
  @Expose()
  readonly inputSlots?: GenerationInputSlot[];

}

@ApiExtraModels(GenerationRecipe)
@ApiSchema({ description: "The application metadata item specific to an extension" })
export class ApplicationMetadataItem
{

  constructor(extensionId: ExtensionIdType, value: GenerationRecipe | Json, generation?: ApplicationMetadataGeneration)
  {
    this.extensionId = extensionId;
    this.value = value;
    this.generation = generation;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The identifier of the extension",
      type: String,
      required: true
    }
  )
  @Matches(extensionIdPattern)
  @IsDefined()
  @NotEquals(null)
  @IsString()
  @Expose()
  readonly extensionId: ExtensionIdType;

  @ApiProperty(
    {
      description: "Optional Picteus image generation provenance enabling remixing even without a local generation job",
      type: ApplicationMetadataGeneration,
      required: false
    }
  )
  @ValidateNested()
  @IsOptional()
  @Type(() => ApplicationMetadataGeneration)
  @Expose()
  readonly generation?: ApplicationMetadataGeneration;

  @ApiProperty(
    {
      description: "The application metadata item associated with an extension",
      oneOf:
        [
          {
            description: "The image recipe",
            $ref: getSchemaPath(GenerationRecipe)
          },
          {
            description: "The image free metadata value",
            type: "object",
            additionalProperties: true
          }
        ],
      required: true
    }
  )
  @ValidateNested()
  @Type((type) =>
  {
    const candidateValue = type?.object?.value;
    if (candidateValue !== undefined && candidateValue !== null && typeof candidateValue === "object" && "modelTags" in candidateValue)
    {
      return GenerationRecipe;
    }
    else
    {
      return ApplicationMetadataItemFreeValue;
    }
  })
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly value: GenerationRecipe | Json;

}

@ApiSchema({ description: "The application metadata" })
export class ApplicationMetadata
{

  constructor(items: ApplicationMetadataItem[])
  {
    this.items = items;
  }

  @ApiProperty(
    {
      description: "The application metadata items",
      type: ApplicationMetadataItem,
      isArray: true,
      required: true
    }
  )
  @Type(() => ApplicationMetadataItem)
  @IsArray()
  @ValidateNested({ each: true })
  @Expose()
  readonly items: ApplicationMetadataItem[];

}

/**
 * An image feature.
 */
@ApiExtraModels(GenerationRecipe)
@ApiSchema({ description: "An image feature" })
export class ImageFeature
{

  constructor(type: ImageFeatureType, format: ImageFeatureFormat, name: string | undefined, value: ImageFeatureValue)
  {
    this.type = type;
    this.format = format;
    this.name = name;
    this.value = value;
  }

  @ApiProperty(
    {
      description: "The image feature type",
      required: true,
      enum: ImageFeatureType,
      enumName: "ImageFeatureType",
      enumSchema:
        {
          description: "All the possible types for an image feature.",
          default: ImageFeatureType.OTHER
        }
    }
  )
  @IsEnum(ImageFeatureType)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly type: ImageFeatureType;

  @ApiProperty(
    {
      description: "The image feature format",
      enum: ImageFeatureFormat,
      enumName: "ImageFeatureFormat",
      enumSchema: {
        description: "All the possible formats for an image feature.",
        default: ImageFeatureFormat.STRING
      },
      required: true
    }
  )
  @IsEnum(ImageFeatureFormat)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly format: ImageFeatureFormat;

  @ApiProperty(
    {
      ...technicalVeryLongRelaxedSchema,
      description: "The image feature name",
      type: String,
      required: false,
      example: "field"
    }
  )
  @IsString()
  @Matches(technicalVeryLongRelaxedPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @IsOptional()
  @Expose()
  readonly name?: string;

  @ApiProperty(
    {
      description: "The image feature value",
      oneOf:
        [
          { type: "string", minLength: 1, maxLength: FieldLengths.l512k },
          { type: "integer", format: "int64" },
          { type: "number", format: "double" },
          { type: "boolean" }
        ],
      required: true,
      example: "Three women in a flower arrangement"
    }
  )
  @TypeBasedValidation({
    "string": [ MinLength(1), MaxLength(FieldLengths.l512k) ],
    "number": [],
    "boolean": []
  })
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly value: ImageFeatureValue;

}

/**
 * The definition of the "null" value of a feature value.
 */
export const ImageFeatureNullValue = "";

/**
 * The different ways an image should be resized.
 */
export enum ImageResizeRender
{
  Inbox = "inbox",
  Outbox = "outbox"
}

/**
 * An image feature for an extension.
 */
@ApiExtraModels(ImageFeature)
@ApiSchema({ description: "An image feature, along with its extension identifier" })
export class ExtensionImageFeature extends ImageFeature
{

  constructor(id: ExtensionIdType, type: ImageFeatureType, format: ImageFeatureFormat, name: string | undefined, value: ImageFeatureValue)
  {
    super(type, format, name, value);
    this.id = id;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The extension identifier",
      type: String,
      required: true
    }
  )
  @Matches(extensionIdPattern)
  @Expose()
  readonly id: ExtensionIdType;

}

@ApiSchema({ description: "A feature name set on an image for a given extension" })
export class ExtensionImageFeatureName
{

  constructor(id: ExtensionIdType, type: ImageFeatureType, format: ImageFeatureFormat, name: string)
  {
    this.id = id;
    this.type = type;
    this.format = format;
    this.name = name;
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
  @Matches(extensionIdPattern)
  @Expose()
  readonly id: ExtensionIdType;

  @ApiProperty(
    {
      description: "The image feature type",
      required: true,
      enum: ImageFeatureType,
      enumName: "ImageFeatureType"
    }
  )
  @IsEnum(ImageFeatureType)
  @Expose()
  readonly type: ImageFeatureType;

  @ApiProperty(
    {
      description: "The image feature format",
      enum: ImageFeatureFormat,
      enumName: "ImageFeatureFormat",
      required: true
    }
  )
  @IsEnum(ImageFeatureFormat)
  @Expose()
  readonly format: ImageFeatureFormat;

  @ApiProperty(
    {
      ...technicalVeryLongRelaxedSchema,
      description: "The image feature name",
      type: String,
      required: true,
      example: "field"
    }
  )
  @IsString()
  @Matches(technicalVeryLongRelaxedPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @Expose()
  readonly name: string;

}

@ApiSchema({ description: "A tag set on an image for a given extension" })
export class ExtensionImageTag
{

  // The maximum number of tags an image can have for a single extension
  static readonly PER_EXTENSION_TAGS_MAXIMUM = 256;

  // The maximum number of features an image can have for a single extension
  static readonly PER_EXTENSION_FEATURES_MAXIMUM = 32;

  constructor(id: ExtensionIdType, value: string)
  {
    this.id = id;
    this.value = value;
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
  @Matches(extensionIdPattern)
  @Expose()
  readonly id: ExtensionIdType;

  @ApiProperty(
    {
      ...technicalShortRelaxedSchema,
      description: "The image tag value",
      type: String,
      required: true
    }
  )
  @IsString()
  @Matches(technicalShortRelaxedPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l64)
  @Expose()
  readonly value: ImageTag;

}

/**
 * The value of an image embedding.
 */
export type ImageEmbeddingValue = number;

@ApiSchema({ description: "A vectorial representation of an image, i.e. an image embedding vector, plus an identifier for that representation" })
export class ImageEmbedding
{

  // The maximum number of embeddings an image can have for a single extension
  static readonly PER_EXTENSION_EMBEDDINGS_MAXIMUM = 16;

  // The value for the "VGG-16 / VGG-19" models, https://en.wikipedia.org/wiki/VGGNet, which is known to be the second largest commonly used image embeddings dimension, after the "ViT-22B" with a dimension of 6144, https://arxiv.org/abs/2302.05442
  static readonly DIMENSION_MAXIMUM = 4_096;

  constructor(id: string, values: ImageEmbeddingValue[])
  {
    this.id = id;
    this.values = values;
  }

  @ApiProperty(
    {
      ...technicalVeryLongRelaxedSchema,
      description: "The image embedding identifier",
      type: String,
      required: true
    }
  )
  @IsString()
  @Matches(technicalVeryLongRelaxedPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @Transform(({ obj, value }) => value ?? obj?.name)
  @Expose()
  readonly id: string;

  @ApiProperty(
    {
      description: "The image embeddings vector",
      type: "number",
      format: "double",
      isArray: true,
      minItems: 1,
      maxItems: ImageEmbedding.DIMENSION_MAXIMUM,
      required: true
    }
  )
  @IsNumber({}, { each: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ImageEmbedding.DIMENSION_MAXIMUM)
  @Expose()
  readonly values: ImageEmbeddingValue[];

}

@ApiSchema({ description: "The image embeddings vectors computed by an extension" })
export class ExtensionImageEmbeddings
{

  constructor(id: ExtensionIdType, embeddings: ImageEmbedding[])
  {
    this.id = id;
    this.embeddings = embeddings;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The extension identifier",
      type: String,
      required: true
    }
  )
  @Matches(extensionIdPattern)
  @Expose()
  readonly id: ExtensionIdType;

  @ApiProperty(
    {
      description: "The image embeddings for the extension",
      type: ImageEmbedding,
      isArray: true,
      required: true
    }
  )
  @ValidateNested({ each: true })
  @Type(() => ImageEmbedding)
  @IsArray()
  @Expose()
  readonly embeddings: ImageEmbedding[];

}

@ApiSchema({ description: "An extension identifier, plus an embedding name" })
export class ExtensionIdImageEmbeddingName
{

  constructor(extensionId: ExtensionIdType, name: string)
  {
    this.extensionId = extensionId;
    this.name = name;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The extension identifier",
      type: String,
      required: true
    }
  )
  @Matches(extensionIdPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l32)
  @Expose()
  readonly extensionId: ExtensionIdType;

  @ApiProperty(
    {
      ...technicalVeryLongRelaxedSchema,
      description: "The embedding name",
      type: String,
      required: true
    }
  )
  @IsString()
  @Matches(technicalVeryLongRelaxedPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @Expose()
  readonly name: string;

}

@ApiSchema({ description: "Basic information about an image, i.e. a summary information about an image" })
export class ImageSummary extends Dates
{

  constructor(id: ImageIdType, repositoryId: RepositoryIdType, parentId: ImageIdType | undefined, name: string, format: ImageFormat, uri: string, url: string, sourceUrl: string | undefined, creationDate: number, modificationDate: number, sizeInBytes: number, dimensions: ImageDimensions, fileDates: Dates)
  {
    super(creationDate, modificationDate);
    this.id = id;
    this.repositoryId = repositoryId;
    this.parentId = parentId;
    this.name = name;
    this.format = format;
    this.uri = uri;
    this.url = url;
    this.sourceUrl = sourceUrl;
    this.sizeInBytes = sizeInBytes;
    this.dimensions = dimensions;
    this.fileDates = fileDates;
  }

  @ApiProperty(
    {
      ...imageIdSchema,
      description: "The unique identifier of the image",
      type: String,
      required: true
    }
  )
  @Expose()
  readonly id: ImageIdType;

  @ApiProperty(
    {
      description: "The unique identifier of the repository it belongs to",
      type: String,
      pattern: uniqueIdPattern,
      minLength: FieldLengths.l36,
      maxLength: FieldLengths.l36,
      required: true,
      example: repositoryIdSchema.example
    }
  )
  @Expose()
  readonly repositoryId: RepositoryIdType;

  @ApiProperty(
    {
      description: "The unique identifier of the image parent",
      type: String,
      pattern: uniqueIdPattern,
      minLength: FieldLengths.l36,
      maxLength: FieldLengths.l36,
      required: false
    }
  )
  @Expose()
  readonly parentId?: ImageIdType;

  @ApiProperty(
    {
      description: "The image name",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l512,
      required: true,
      example: "fileName.png"
    }
  )
  @Expose()
  readonly name: string;

  @ApiProperty(
    {
      description: "The image format",
      enum: ImageFormat,
      enumName: "ImageFormat",
      required: true,
      example: ImageFormat.PNG
    }
  )
  @Expose()
  readonly format: ImageFormat = ImageFormat.PNG;

  @ApiProperty(
    {
      description: "The image MIME type",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l32,
      required: true,
      example: "image/jpeg"
    }
  )
  @Expose()
  mimeType(): string
  {
    return toMimeType(this.format);
  }

  @ApiProperty(
    {
      description: "The image URI",
      type: String,
      pattern: fileUrlPattern,
      minLength: 8,
      maxLength: FieldLengths.l4k,
      required: true,
      example: "file:///Users/me/image//path/fileName.png"
    }
  )
  @Expose()
  readonly uri: string;

  @ApiProperty(
    {
      description: "The image URL",
      type: String,
      pattern: fileUrlPattern,
      minLength: 8,
      maxLength: FieldLengths.l4k,
      required: true,
      example: "file:///Users/me/image//path/fileName.png"
    }
  )
  @Expose()
  readonly url: string;

  @ApiProperty(
    {
      description: "The image source URL",
      type: String,
      format: "uri",
      pattern: urlPattern,
      minLength: 8,
      maxLength: FieldLengths.l4k,
      required: false,
      example: "https://static1.smartbear.co/swagger/media/assets/images/swagger_logo.svg"
    }
  )
  @Expose()
  readonly sourceUrl?: string;

  @ApiProperty(
    {
      description: "The image size in bytes",
      type: "integer",
      format: "int64",
      minimum: 0,
      exclusiveMinimum: true,
      required: true
    }
  )
  @IsInt()
  @Type(() => Number)
  @Expose()
  readonly sizeInBytes: number;

  @ApiProperty(
    {
      description: "The image dimensions",
      type: ImageDimensions,
      required: true
    }
  )
  @Expose()
  readonly dimensions: ImageDimensions;

  @ApiProperty(
    {
      description: "The image file dates",
      type: Dates,
      required: true
    }
  )
  @Expose()
  readonly fileDates: Dates;

}

@ApiSchema({ description: "The result of an image ids search" })
export class SearchImageIdResult extends generateItemsResultClass(String)
{

  constructor(items: ImageIdType[], totalCount: number)
  {
    super(items, totalCount);
  }

}

@ApiSchema({ description: "The result of an image summaries search" })
export class SearchImageSummaryResult extends generateItemsResultClass(ImageSummary)
{

  constructor(items: ImageSummary[], totalCount: number)
  {
    super(items, totalCount);
  }

}

@ApiSchema({ description: "The medial URL of an image" })
export class ImageMediaUrl
{

  constructor(id: ImageIdType, url: string)
  {
    this.id = id;
    this.url = url;
  }

  @ApiProperty(
    {
      ...repositoryIdSchema,
      description: "The unique identifier of the repository",
      type: String,
      required: true
    }
  )
  @IsString()
  @Matches(uniqueIdPattern)
  @MinLength(FieldLengths.l36)
  @MaxLength(FieldLengths.l36)
  @Expose()
  readonly id: ImageIdType;

  @ApiProperty(
    {
      description: "The URL of the image that may be used to display it",
      type: String,
      pattern: urlPattern,
      required: true,
      example: "https://localhost:3001/resize/?u=file%3A%2F%2F%2FUsers%2Fuser%2Fimage.jpg&w=320"
    }
  )
  @IsString()
  @Matches(urlPattern)
  @Expose()
  readonly url: string;

}

@ApiSchema({ description: "The vectorial distance with a reference image, or given an embedding" })
export class ImageDistance
{

  constructor(distance: number, image: ImageSummary)
  {
    this.distance = distance;
    this.image = image;
  }

  @ApiProperty(
    {
      description: "The distance of the image to the embeddings",
      type: "number",
      format: "double",
      minimum: 0,
      required: true
    }
  )
  @IsNumber()
  @Type(() => Number)
  @Expose()
  readonly distance: number;

  @ApiProperty(
    {
      description: "The image summary",
      type: ImageSummary,
      required: true
    }
  )
  @Type(() => ImageSummary)
  @Expose()
  readonly image: ImageSummary;

}

export type ImageDistances = ImageDistance[];

@ApiSchema({ description: "Comprehensive information about an image, i.e. all the information about an image" })
export class Image extends ImageSummary
{

  static readonly IMAGE_MAXIMUM_BINARY_WEIGHT_IN_BYTES = 32 * 1_024 * 1_024;

  static readonly ATTACHMENT_MAXIMUM_BINARY_WEIGHT_IN_BYTES = 1_024 * 1_024;

  constructor(id: ImageIdType, repositoryId: RepositoryIdType, parentId: ImageIdType | undefined, name: string, format: ImageFormat, uri: string, url: string, sourceUrl: string | undefined, creationDate: number, modificationDate: number, sizeInBytes: number, dimensions: ImageDimensions, fileDates: Dates, metadata: ImageMetadata, features: ExtensionImageFeature[], tags: ExtensionImageTag[])
  {
    super(id, repositoryId, parentId, name, format, uri, url, sourceUrl, creationDate, modificationDate, sizeInBytes, dimensions, fileDates);
    this.metadata = metadata;
    this.features = features;
    this.tags = tags;
  }

  @ApiProperty(
    {
      description: "The image metadata",
      type: ImageMetadata,
      required: true
    }
  )
  @Expose()
  readonly metadata: ImageMetadata;

  @ApiProperty(
    {
      description: "The image features",
      type: ExtensionImageFeature,
      isArray: true,
      required: true
    }
  )
  @Expose()
  readonly features: ExtensionImageFeature[];

  @ApiProperty(
    {
      description: "The image tags",
      type: ExtensionImageTag,
      isArray: true,
      required: true
    }
  )
  @Expose()
  readonly tags: ExtensionImageTag[];

}

@ApiSchema({ description: "The result of an images search" })
export class SearchImageResult extends generateItemsResultClass(Image)
{

  constructor(items: Image[], totalCount: number)
  {
    super(items, totalCount);
  }

}

@ApiSchema({ description: "The computed format of an image" })
export class ComputedImageFormat
{

  constructor(value: ImageFormat)
  {
    this.value = value;
  }

  @ApiProperty(
    {
      description: "The value",
      enum: ImageFormat,
      enumName: "ImageFormat",
      required: true
    }
  )
  @IsDefined()
  @IsEnum(ImageFormat)
  @Expose()
  value: ImageFormat;

}

@ApiSchema({ description: "Filtering and range parameters when searching for images" })
export class SearchParameters extends WithRange
{

  static withSearchCriteria(criteria?: SearchCriteria): SearchParameters
  {
    return SearchParameters.withRepositoryIdAndSearchCriteria(undefined, criteria);
  }

  static withRepositoryIdAndSearchCriteria(id?: RepositoryIdType, criteria?: SearchCriteria): SearchParameters
  {
    return new SearchParameters(new SearchFilter(criteria || {}, id === undefined ? undefined : new SearchRepositoriesOrigin([ id ])), undefined);
  }

  constructor(filter?: SearchFilter, collectionId?: CollectionIdType, range?: SearchRange)
  {
    super(range);
    this.filter = filter;
    this.collectionId = collectionId;
  }

  @ApiProperty(
    {
      description: "The filter which will be used to narrow down the returned items",
      type: SearchFilter,
      required: false
    }
  )
  @ValidateNested()
  @Type(() => SearchFilter)
  @IsOptional()
  @Expose()
  readonly filter?: SearchFilter;

  @ApiProperty(
    {
      ...integerIdSchema,
      description: "The collection identifier to filter with to narrow down the returned items",
      type: "integer",
      required: false
    }
  )
  @Transform(forceInteger)
  @IsInt()
  @IsOptional()
  @Expose()
  readonly collectionId?: CollectionIdType;

}

export function generateImageAttributeClass<T, A>(type: NestType<T>, isArray: boolean): NestType<{
  id: ImageIdType,
  attribute: A
}>
{
  @ApiSchema({ description: "A list of items resulting from a search" })
  class ImageAttribute
  {

    constructor(id: ImageIdType, attribute: A)
    {
      this.id = id;
      this.attribute = attribute;
    }

    @ApiProperty(
      {
        ...imageIdSchema,
        description: "The unique identifier of the image",
        type: String,
        required: true
      }
    )
    @Expose()
    readonly id: ImageIdType;

    @ApiProperty(
      {
        description: "The attribute attached to the image",
        type,
        isArray,
        required: true
      }
    )
    @Expose()
    readonly attribute: A;

  }

  return ImageAttribute;
}

@ApiSchema({ description: "Per image extension image features" })
export class ExtensionImageFeaturesAttribute extends generateImageAttributeClass<ExtensionImageFeature, ExtensionImageFeature[]>(ExtensionImageFeature, true)
{

  constructor(id: ImageIdType, attribute: ExtensionImageFeature[])
  {
    super(id, attribute);
  }

}

@ApiSchema({ description: "The result of an image features search" })
export class SearchFeaturesResult extends generateItemsResultClass(ExtensionImageFeaturesAttribute)
{

  constructor(items: ExtensionImageFeaturesAttribute[], totalCount: number)
  {
    super(items, totalCount);
  }

}

@ApiSchema({ description: "Per image extension image tags" })
export class ExtensionImageTagsAttribute extends generateImageAttributeClass<ExtensionImageTag, ExtensionImageTag[]>(ExtensionImageTag, true)
{

  constructor(id: ImageIdType, attribute: ExtensionImageTag[])
  {
    super(id, attribute);
  }

}

@ApiSchema({ description: "The result of an image tags search" })
export class SearchTagsResult extends generateItemsResultClass(ExtensionImageTagsAttribute)
{

  constructor(items: ExtensionImageTagsAttribute[], totalCount: number)
  {
    super(items, totalCount);
  }

}

@ApiSchema({ description: "The result of an image media URLs search" })
export class SearchMediaUrlResult extends generateItemsResultClass(ImageMediaUrl)
{

  constructor(items: ImageMediaUrl[], totalCount: number)
  {
    super(items, totalCount);
  }

}

@ApiSchema({ description: "References to an image from other images and generation jobs" })
export class ImageReferences
{

  constructor(childImageIds: ImageIdType[], recipeReferencingImageIds: ImageIdType[], generationJobIds: GenerationJobIdType[])
  {
    this.childImageIds = childImageIds;
    this.recipeReferencingImageIds = recipeReferencingImageIds;
    this.generationJobIds = generationJobIds;
  }

  @ApiProperty(
    {
      description: "Identifiers of images whose parent equals this image",
      isArray: true,
      items: imageIdSchema,
      required: true
    }
  )
  @IsArray()
  @IsString({ each: true })
  @Expose()
  readonly childImageIds: ImageIdType[];

  @ApiProperty(
    {
      description: "Identifiers of images referencing this image in their recipe",
      isArray: true,
      items: imageIdSchema,
      required: true
    }
  )
  @IsArray()
  @IsString({ each: true })
  @Expose()
  readonly recipeReferencingImageIds: ImageIdType[];

  @ApiProperty(
    {
      description: "Identifiers of generation jobs referencing this image in their input slots or output assets",
      isArray: true,
      items: generationJobIdSchema,
      required: true
    }
  )
  @IsArray()
  @IsString({ each: true })
  @Expose()
  readonly generationJobIds: GenerationJobIdType[];

}
