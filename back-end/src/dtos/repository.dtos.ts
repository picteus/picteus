import { Expose } from "class-transformer";
import { IsBoolean, IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { ApiProperty, ApiSchema } from "@nestjs/swagger";

import {
  Dates,
  extensionIdPattern,
  extensionIdSchema,
  type ExtensionIdType,
  FieldLengths,
  fileUrlPattern,
  namePattern,
  repositoryIdSchema,
  type RepositoryIdType,
  toFilePath,
  uniqueIdPattern
} from "./common.dtos";


/**
 * All image repository location types.
 */
export enum RepositoryLocationType
{
  File = "file"
}

/**
 * The definition of a repository type and its back-end location.
 */
@ApiSchema({ description: "The definition of a repository type and its back-end location" })
export class RepositoryLocation
{

  constructor(type: RepositoryLocationType, url: string)
  {
    this.type = type;
    this.url = url;
  }

  @ApiProperty(
    {
      description: "The type of the repository",
      enum: RepositoryLocationType,
      enumName: "RepositoryLocationType",
      required: true,
      default: RepositoryLocationType.File,
      example: RepositoryLocationType.File
    }
  )
  @IsEnum(RepositoryLocationType)
  @Expose()
  readonly type: RepositoryLocationType;

  @ApiProperty(
    {
      description: "The URL of the repository",
      type: String,
      format: "uri",
      pattern: fileUrlPattern,
      minLength: 8,
      maxLength: FieldLengths.l4k,
      required: true
    }
  )
  @IsString()
  @Matches(fileUrlPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l4k)
  @Expose()
  readonly url: string;

  toFilePath(): string
  {
    return toFilePath(this.url);
  }

}

/**
 * All the repository operating modes.
 */
export enum RepositoryMode
{
  Disabled = "disabled",
  Enabled = "enabled",
  Watching = "watching"
}

/**
 * All the repository states.
 */
export enum RepositoryState
{
  Unindexed = "unindexed",
  Indexing = "indexing",
  Ready = "ready"
}

/**
 * All strategies for handling file name collisions in a repository.
 */
export enum FileNameCollisionStrategy
{
  Fail = "fail",
  Rename = "rename"
}

/**
 * A repository of images.
 */
@ApiSchema({ description: "A warehouse of images located in the same unit" })
export class Repository extends Dates
{

  constructor(creationDate: number, modificationDate: number, id: RepositoryIdType, extensionId: ExtensionIdType | undefined, type: RepositoryLocationType, url: string, name: string, comment: string | undefined, mode: RepositoryMode, available: boolean, state: RepositoryState)
  {
    super(creationDate, modificationDate);
    this.id = id;
    this.extensionId = extensionId;
    this.type = type;
    this.url = url;
    this.name = name;
    this.comment = comment;
    this.mode = mode;
    this.available = available;
    this.state = state;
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
  readonly id: RepositoryIdType;

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The identifier of the extension the repository is attached to",
      type: String,
      required: false,
      example: "midjourney"
    }
  )
  @IsString()
  @Matches(extensionIdPattern)
  @IsOptional()
  @Expose()
  readonly extensionId?: ExtensionIdType;

  @ApiProperty(
    {
      description: "The type of the repository back-end location",
      enum: RepositoryLocationType,
      enumName: "RepositoryLocationType",
      enumSchema: { description: "The possible types of repositories" },
      required: true,
      default: RepositoryLocationType.File,
      example: RepositoryLocationType.File
    }
  )
  @IsEnum(RepositoryLocationType)
  @Expose()
  readonly type: RepositoryLocationType;

  @ApiProperty(
    {
      description: "The URL of the repository back-end location",
      type: String,
      format: "uri",
      pattern: fileUrlPattern,
      minLength: 1,
      maxLength: FieldLengths.l4k,
      required: true,
      example: "file:///Users/me/folder/path"
    }
  )
  @IsString()
  @Matches(fileUrlPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l4k)
  @Expose()
  readonly url: string;

  @ApiProperty(
    {
      description: "The name of the repository",
      type: String,
      pattern: namePattern,
      minLength: 1,
      maxLength: FieldLengths.l128,
      required: true,
      example: "myRepository"
    }
  )
  @IsString()
  @Matches(namePattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @Expose()
  readonly name: string;

  @ApiProperty(
    {
      description: "The comment about the repository",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l1k,
      required: false,
      example: "A very interesting series of photos."
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l1k)
  @IsOptional()
  @Expose()
  readonly comment?: string;

  @ApiProperty(
    {
      description: "The operating mode of the repository",
      enum: RepositoryMode,
      enumName: "RepositoryMode",
      required: true,
      example: RepositoryMode.Enabled
    }
  )
  @IsEnum(RepositoryMode)
  @Expose()
  readonly mode: RepositoryMode;

  @ApiProperty(
    {
      description: "Indicates whether the repository back-end storage is available",
      type: Boolean,
      required: true,
      example: true
    }
  )
  @IsBoolean()
  @Expose()
  readonly available: boolean;

  @ApiProperty(
    {
      description: "The state of the repository",
      enum: RepositoryState,
      enumName: "RepositoryState",
      required: true,
      example: RepositoryState.Ready
    }
  )
  @IsEnum(RepositoryState)
  @Expose()
  readonly state: RepositoryState;

  getLocation()
  {
    return new RepositoryLocation(this.type, this.url);
  }

}

/**
 * A list of image repositories.
 */
export type RepositoryList = Repository[];

/**
 * All possible repository activity kinds.
 */
export enum RepositoryActivityKind
{
  None = "none",
  Synchronizing = "synchronizing",
  Watching = "watching"
}

/**
 * The activity of a repository.
 */
@ApiSchema({ description: "The activity of a repository" })
export class RepositoryActivity
{

  constructor(id: RepositoryIdType, kind: RepositoryActivityKind)
  {
    this.id = id;
    this.kind = kind;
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
  readonly id: RepositoryIdType;

  @ApiProperty(
    {
      description: "The kind of activity of the repository",
      enum: RepositoryActivityKind,
      enumName: "RepositoryActivityKind",
      required: true,
      default: RepositoryActivityKind.None,
      example: RepositoryActivityKind.None
    }
  )
  @IsEnum(RepositoryActivityKind)
  @Expose()
  readonly kind: RepositoryActivityKind;

}

/**
 * A list of repository activities.
 */
export type RepositoryActivities = RepositoryActivity[];
