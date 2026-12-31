import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsInt,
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
import { Expose, Transform, Type } from "class-transformer";
import { Type as NestType } from "@nestjs/common";
import { ApiProperty, ApiSchema, SchemaObject } from "@nestjs/swagger";

import { forceBoolean } from "./transformers.dtos";


export const alphaNumericPlusPattern = "a-z0-9A-Z-_.";

export const additionalAuthorizedCharacters = ":;|/";

export const alphaNumericPlusAdditionalAuthorizedCharactersPattern = alphaNumericPlusPattern + additionalAuthorizedCharacters;

export const alphaNumericPlusAdditionalAuthorizedCharactersPlusSpacePattern = alphaNumericPlusAdditionalAuthorizedCharactersPattern + " ";

export const computeRegexPattern = (pattern: string, maximumLength?: number, withStartAndEnd: boolean = true): string =>
{
  return `${withStartAndEnd === false ? "" : "^"}[${pattern}]{1,${maximumLength === undefined ? "" : maximumLength}}${withStartAndEnd === false ? "" : "$"}`;
};

const computeIdPattern = (maximumLength: number): string =>
{
  return computeRegexPattern(alphaNumericPlusPattern, maximumLength);
};

export enum FieldLengths
{
  l8 = 8,
  l32 = 32,
  l36 = 36,
  l64 = 64,
  l128 = 128,
  l256 = 256,
  l512 = 512,
  l1k = 1_024,
  l4k = 4 * 1_024,
  l128k = 128 * 1_024,
  l512k = 512 * 1_024
}

export type Json = Record<string, any>;

// Taken from https://github.com/microsoft/TypeScript/issues/43505
export type NumericRange<
  start extends number,
  end extends number,
  array extends unknown[] = [],
  access extends number = never,
> = array["length"] extends end
  ? access | start | end
  : NumericRange<start, end, [ ...array, 1 ], array[start] extends undefined ? access : access | array["length"]>;

export const fileWithProtocol = "file://";

export function toFilePath(fileUrl: string): string
{
  return fileUrl.startsWith(fileWithProtocol) === true ? fileUrl.substring(fileWithProtocol.length) : fileUrl;
}

export const attachmentUriPrefix = "attachment://";

const alphaNumericPattern = "0-9a-f";

export const uniqueIdPattern = `[${alphaNumericPattern}]{8}-[${alphaNumericPattern}]{4}-[${alphaNumericPattern}]{4}-[${alphaNumericPattern}]{4}-[${alphaNumericPattern}]{12}`;

export const namePattern = computeRegexPattern(alphaNumericPlusAdditionalAuthorizedCharactersPlusSpacePattern, FieldLengths.l128);

export const shortTechnicalIdPattern = computeIdPattern(FieldLengths.l32);

export const extensionIdPattern = shortTechnicalIdPattern;

export const technicalShortRelaxedPattern = computeRegexPattern(alphaNumericPlusAdditionalAuthorizedCharactersPattern, FieldLengths.l32);

export const technicalLongRelaxedPattern = computeRegexPattern(alphaNumericPlusAdditionalAuthorizedCharactersPattern, FieldLengths.l64);

export const technicalVeryLongRelaxedPattern = computeRegexPattern(alphaNumericPlusAdditionalAuthorizedCharactersPattern, FieldLengths.l128);

const noProtocolUriPathPattern = "[-a-zA-Z0-9+&@#/%?=~_|!:,.;]*[-a-zA-Z0-9+&@#/%=~_|]";

export const uriPathPattern = `^(https?://|/?)${noProtocolUriPathPattern}+$`;

export const urlPattern = `^(https?)://${noProtocolUriPathPattern}$`;

export const fileUrlPattern = `${fileWithProtocol}.*`;

export const semverPattern = "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-((?:0|[1-9]\\d*|\\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\\.(?:0|[1-9]\\d*|\\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\\+([0-9a-zA-Z-]+(?:\\.[0-9a-zA-Z-]+)*))?$";

export const urlSchema: SchemaObject =
  {
    description: "A URL",
    type: "string",
    format: "uri",
    pattern: urlPattern,
    minLength: 8,
    maxLength: FieldLengths.l4k,
    example: "https://static1.smartbear.co/swagger/media/assets/images/swagger_logo.svg"
  };

export const uriPathSchema: SchemaObject =
  {
    description: "A URI",
    type: "string",
    pattern: uriPathPattern,
    minLength: 1,
    maxLength: FieldLengths.l4k,
    example: "/assets/path/file.ext"
  };

export const imageIdSchema: SchemaObject =
  {
    description: "An image identifier",
    type: "string",
    pattern: uniqueIdPattern,
    minLength: FieldLengths.l36,
    maxLength: FieldLengths.l36,
    example: "fb6af249-1061-48a0-9e47-026d7428d709"
  };

export const generationJobIdSchema: SchemaObject =
  {
    description: "A generation job identifier",
    type: "string",
    pattern: uniqueIdPattern,
    minLength: FieldLengths.l36,
    maxLength: FieldLengths.l36,
    example: "b3a6c1d2-4e5f-6789-abcd-ef0123456789"
  };

export const repositoryIdSchema: SchemaObject =
  {
    description: "A repository identifier",
    type: "string",
    pattern: uniqueIdPattern,
    minLength: FieldLengths.l36,
    maxLength: FieldLengths.l36,
    example: "9aa0820f-6405-4b54-a01a-a6b56489a77f"
  };

export const extensionIdSchema: SchemaObject =
  {
    description: "An extension identifier",
    type: "string",
    pattern: extensionIdPattern,
    minLength: 1,
    maxLength: FieldLengths.l32,
    example: "extension-id"
  };

export const fileUrlSchema: SchemaObject =
  {
    description: "A file resource URL",
    type: "string",
    format: "uri",
    pattern: fileUrlPattern,
    minLength: 8,
    maxLength: FieldLengths.l4k,
    example: "file:///Users/me/image/path/fileName.png"
  };

export const shortTechnicalSchema: SchemaObject =
  {
    description: "A technical identifier",
    type: "string",
    pattern: shortTechnicalIdPattern,
    minLength: 1,
    maxLength: FieldLengths.l32,
    example: "technical-id"
  };

export const technicalShortRelaxedSchema: SchemaObject =
  {
    description: "A relaxed short technical identifier",
    type: "string",
    pattern: technicalShortRelaxedPattern,
    minLength: 1,
    maxLength: FieldLengths.l32,
    example: "a:relaxed/id"
  };

export const technicalLongRelaxedSchema: SchemaObject =
  {
    description: "A relaxed long technical identifier",
    type: "string",
    pattern: technicalLongRelaxedPattern,
    minLength: 1,
    maxLength: FieldLengths.l64,
    example: "a:relaxed/id"
  };

export const technicalVeryLongRelaxedSchema: SchemaObject =
  {
    description: "A relaxed very long technical identifier",
    type: "string",
    pattern: technicalVeryLongRelaxedPattern,
    minLength: 1,
    maxLength: FieldLengths.l128,
    example: "a:relaxed/very/long/id"
  };

export const aiModelTechnicalIdSchema: SchemaObject =
  {
    ...technicalVeryLongRelaxedSchema,
    description: "The technical identifier of an AI model",
    type: "string",
    example: "gemini-3-pro-image-preview"
  };

export const assetIdSchema: SchemaObject =
  {
    description: "Identifier of a media asset",
    type: "string",
    pattern: uniqueIdPattern,
    minLength: FieldLengths.l36,
    maxLength: FieldLengths.l36,
    example: "fb6af249-1061-48a0-9e47-026d7428d709"
  };

export const formParametersSchema: SchemaObject =
  {
    description: "A JSON Schema (Draft-07) with optional \"ui\" extensions describing form parameters",
    type: "object",
    additionalProperties: true
  };

export const technicalSchema: SchemaObject =
  {
    description: "A technical identifier",
    type: "string",
    pattern: computeIdPattern(FieldLengths.l64),
    minLength: 1,
    maxLength: FieldLengths.l64,
    example: "technical-id"
  };

export const integerIdSchema: SchemaObject =
  {
    description: "An integer identifier",
    type: "integer",
    format: "int32",
    minimum: 0,
    example: 123
  };

export const attachmentUriSchema: SchemaObject =
  {
    description: "An attachment URI",
    type: "string",
    format: "uri",
    pattern: `^(${attachmentUriPrefix}${noProtocolUriPathPattern}`,
    minLength: 8,
    maxLength: FieldLengths.l4k,
    example: `${attachmentUriPrefix}1`
  };

export const applicationXGzipMimeType = "application/x-gzip";

/**
 * All the image supported types.
 */
// TODO: add the "bmp" format
export enum ImageFormat
{
  PNG = "PNG",
  JPEG = "JPEG",
  WEBP = "WEBP",
  GIF = "GIF",
  AVIF = "AVIF",
  HEIF = "HEIF"
}

/**
 * Media asset categories.
 */
export enum AssetKind
{
  Image = "image"
}

/**
 * All feature formats.
 */
export enum ImageFeatureFormat
{
  STRING = "string",
  INTEGER = "integer",
  FLOAT = "float",
  BOOLEAN = "boolean",
  JSON = "json",
  YAML = "yaml",
  XML = "xml",
  MARKDOWN = "markdown",
  HTML = "html",
  BINARY = "binary",
  UI = "ui"
}

/**
 * All feature types.
 */
export enum ImageFeatureType
{
  CAPTION = "caption",
  DESCRIPTION = "description",
  COMMENT = "comment",
  ANNOTATION = "annotation",
  METADATA = "metadata",
  RECIPE = "recipe",
  IDENTITY = "identity",
  PHYSICS = "physics",
  OTHER = "other"
}

/**
 * Dates about an entity.
 */
@ApiSchema({ description: "A pair of creation and modification dates" })
export class Dates
{

  constructor(creationDate: number, modificationDate: number)
  {
    this.creationDate = creationDate;
    this.modificationDate = modificationDate;
  }

  @ApiProperty(
    {
      description: "The entity creation date",
      type: "integer",
      format: "int64",
      required: true,
      example: 1725989551416
    }
  )
  @IsInt()
  @Type(() => Number)
  @Expose()
  readonly creationDate: number;

  @ApiProperty(
    {
      description: "The entity last modification date",
      type: "integer",
      format: "int64",
      required: true,
      example: 1760890442560
    }
  )
  @IsInt()
  @Type(() => Number)
  @Expose()
  readonly modificationDate: number;

}

@ApiSchema({ description: "An entity which has an identifier, a creation date, a name and a comment property" })
export class WithIdCreationDateNameComment
{

  constructor(id: IntegerIdType, creationDate: number, name: string, comment?: string)
  {
    this.id = id;
    this.creationDate = creationDate;
    this.name = name;
    this.comment = comment;
  }

  @ApiProperty(
    {
      ...integerIdSchema,
      description: "The entity identifier",
      type: "integer",
      required: true
    }
  )
  @IsInt()
  @IsDefined()
  @Expose()
  readonly id: IntegerIdType;

  @ApiProperty(
    {
      description: "The entity creation date",
      type: "integer",
      format: "int64",
      required: true,
      example: 1761384334302
    }
  )
  @IsInt()
  @Type(() => Number)
  @IsDefined()
  @Expose()
  readonly creationDate: number;

  @ApiProperty(
    {
      description: "The entity name",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l128,
      required: true,
      example: "My entity name"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly name: string;

  @ApiProperty(
    {
      description: "The entity comment",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l1k,
      required: false,
      example: "My comment on the entity"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l1k)
  @IsOptional()
  @Expose()
  readonly comment?: string;

}

@ApiSchema({ description: "Typed reference to a media asset" })
export class AssetReference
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
      ...assetIdSchema,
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

@ApiSchema({ description: "Input media assets assigned to an AI model input slot" })
export class GenerationInputSlot
{

  constructor(slotId: string, assets: AssetReference[])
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
      type: AssetReference,
      isArray: true,
      minItems: 1,
      required: true
    }
  )
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @IsDefined()
  @NotEquals(null)
  @Type(() => AssetReference)
  @Expose()
  readonly assets: AssetReference[];

}

@ApiSchema({ description: "An entity carrying a non-negative item count" })
export abstract class WithCount
{

  constructor(count: number)
  {
    this.count = count;
  }

  @ApiProperty(
    {
      description: "The number of matching items",
      type: "integer",
      format: "int64",
      minimum: 0,
      required: true,
      example: 12
    }
  )
  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsDefined()
  @Expose()
  readonly count: number;

}

@ApiSchema({ description: "A range of items to return when searching, i.e. how to restrict the number of entities following a search" })
export class SearchRange
{

  static readonly defaultTake = 20;

  static readonly minimumTake = 1;

  static readonly minimumSkip = 0;

  static readonly maximumTake = 1_000;

  constructor(take?: number, skip?: number)
  {
    this.take = take;
    this.skip = skip;
  }

  @ApiProperty(
    {
      description: "The number of items to return",
      type: "integer",
      format: "int64",
      minimum: SearchRange.minimumTake,
      maximum: SearchRange.maximumTake,
      required: false,
      default: SearchRange.defaultTake,
      example: SearchRange.defaultTake
    }
  )
  @IsInt()
  @Type(() => Number)
  @Min(SearchRange.minimumTake)
  @Max(SearchRange.maximumTake)
  @IsOptional()
  @Expose()
  readonly take?: number;

  @ApiProperty(
    {
      description: "The number of items to skip",
      type: "integer",
      format: "int64",
      minimum: SearchRange.minimumSkip,
      required: false,
      default: SearchRange.minimumSkip,
      example: SearchRange.minimumSkip
    }
  )
  @IsInt()
  @Type(() => Number)
  @Min(SearchRange.minimumSkip)
  @IsOptional()
  @Expose()
  readonly skip?: number;

}

@ApiSchema({ description: "Search parameters carrying an optional paging range" })
export abstract class WithRange
{

  constructor(range?: SearchRange)
  {
    this.range = range;
  }

  @ApiProperty(
    {
      description: "The range of items to consider following the search",
      type: SearchRange,
      required: false
    }
  )
  @ValidateNested()
  @Type(() => SearchRange)
  @IsOptional()
  @Expose()
  readonly range?: SearchRange;

}

@ApiSchema({ description: "Sorting specification carrying an optional ascending direction flag" })
export abstract class WithSortingDirection
{

  constructor(isAscending?: boolean)
  {
    this.isAscending = isAscending;
  }

  @ApiProperty(
    {
      description: "Whether the returned entities should be sorted in ascending or descending order in respect of the property",
      type: Boolean,
      required: false
    }
  )
  @Transform(forceBoolean)
  @IsBoolean()
  @IsOptional()
  @Expose()
  readonly isAscending?: boolean;

}

export function generateItemsResultClass<T>(type: NestType<T>): NestType<{ items: T[], totalCount: number }>
{
  @ApiSchema({ description: "A list of items resulting from a search" })
  class ItemsResult
  {

    constructor(items: T[], totalCount: number)
    {
      this.items = items;
      this.totalCount = totalCount;
    }

    @ApiProperty(
      {
        description: "The items corresponding to the search filter and to the range",
        type,
        isArray: true,
        required: true
      }
    )
    @Expose()
    readonly items: T[];

    @ApiProperty(
      {
        description: "The total number of items",
        type: "integer",
        format: "int64",
        minimum: 0,
        required: true
      }
    )
    @Expose()
    readonly totalCount: number;

  }

  return ItemsResult;
}

export const ImageFormats: ImageFormat[] = Object.keys(ImageFormat) as ImageFormat [];

export function toFileExtension(format: ImageFormat): string
{
  switch (format)
  {
    default:
      return format.toLowerCase();
    case ImageFormat.JPEG:
      return "jpg";
  }
}

export function fromMimeType(mimeType: string): ImageFormat | undefined
{
  const searchString = "image/";
  if (mimeType.startsWith(searchString) === false)
  {
    throw new Error(`Unhandled image MIME type '${mimeType}'`);
  }
  const string = mimeType.substring(searchString.length);
  switch (string)
  {
    default:
      return undefined;
    case "png":
      return ImageFormat.PNG;
    case "jpeg":
      return ImageFormat.JPEG;
    case "gif":
      return ImageFormat.GIF;
    case "webp":
      return ImageFormat.WEBP;
    case "avif":
      return ImageFormat.AVIF;
    case "heif":
      return ImageFormat.HEIF;
  }
}

export function toMimeType(format: ImageFormat): string
{
  let mimeTypeSuffix: string;
  switch (format)
  {
    default:
      throw new Error(`Unhandled image with format '${format}'`);
    case ImageFormat.PNG:
      mimeTypeSuffix = "png";
      break;
    case ImageFormat.JPEG:
      mimeTypeSuffix = "jpeg";
      break;
    case ImageFormat.WEBP:
      mimeTypeSuffix = "webp";
      break;
    case ImageFormat.GIF:
      mimeTypeSuffix = "gif";
      break;
    case ImageFormat.AVIF:
      mimeTypeSuffix = "avif";
      break;
    case ImageFormat.HEIF:
      mimeTypeSuffix = "heif";
      break;
  }
  return `image/${mimeTypeSuffix}`;
}

export const computeImageFormatsExtensions = (imageFormats: ImageFormat[]): string[] =>
{
  return imageFormats.map((imageFormat) =>
  {
    const extension = toFileExtension(imageFormat);
    if (imageFormat === ImageFormat.JPEG)
    {
      return [ extension, "jpeg" ];
    }
    else if (imageFormat === ImageFormat.HEIF)
    {
      return [ extension, "heic" ];
    }
    else
    {
      return [ extension ];
    }
  }).flat(1);
};

export type ImageIdType = string;

export type RepositoryIdType = string;

export type CollectionIdType = IntegerIdType;

export type ExtensionIdType = string;

export type GenerationJobIdType = string;

export type IntegerIdType = number;

export type ImageFeatureValue = string | number | boolean;

export type ImageTag = string;

export type ApiSecretIdType = IntegerIdType;
