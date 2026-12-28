import { Expose, Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsIn,
  IsInt,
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
import { ApiExtraModels, ApiProperty, ApiPropertyOptional, ApiSchema, getSchemaPath } from "@nestjs/swagger";

import { GenerationParameterRole } from "../generated/generationParameterRoles";
import { jsonTransform } from "./transformers.dtos";
import {
  aiModelTechnicalIdSchema,
  AssetKind,
  extensionIdPattern,
  extensionIdSchema,
  type ExtensionIdType,
  FieldLengths,
  formParametersSchema,
  ImageFormat,
  type ImageTag,
  type Json,
  namePattern,
  semverPattern,
  shortTechnicalIdPattern,
  shortTechnicalSchema,
  technicalLongRelaxedPattern,
  technicalLongRelaxedSchema,
  technicalShortRelaxedPattern,
  technicalShortRelaxedSchema,
  technicalVeryLongRelaxedPattern,
  uriPathPattern,
  uriPathSchema
} from "./common.dtos";
import { SearchParameters } from "./image.dtos";


/**
 * All the possible manifest events.
 */
export enum ManifestEvent
{
  ProcessStarted = "process.started",
  ProcessRunCommand = "process.runCommand",
  ExtensionSettings = "extension.settings",
  ImageCreated = "image.created",
  ImageUpdated = "image.updated",
  ImageTagsUpdated = "image.tags.updated",
  ImageFeaturesUpdated = "image.features.updated",
  ImageEmbeddingsUpdated = "image.embeddings.updated",
  ImageDeleted = "image.deleted",
  ImageComputeFeatures = "image.computeFeatures",
  ImageComputeEmbeddings = "image.computeEmbeddings",
  ImageComputeTags = "image.computeTags",
  ImageRunCommand = "image.runCommand",
  ImageGenerate = "image.generate",
  TextComputeEmbeddings = "text.computeEmbeddings"
}

@ApiSchema({ description: "The specifications of an extension's command" })
export class ManifestExtensionCommandSpecification
{

  constructor(locale: string, label: string, name?: string, description?: string)
  {
    this.locale = locale;
    this.label = label;
    this.name = name;
    this.description = description;
  }

  @ApiProperty(
    {
      description: "The locale the specification applies on",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l8,
      required: true,
      default: "en",
      example: "fr"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l8)
  @Expose()
  readonly locale: string;

  @ApiProperty(
    {
      description: "The command label displayed on buttons",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l32,
      required: true,
      example: "Resize"
    }
  )
  @IsString()
  @MinLength(1)
  @IsDefined()
  @NotEquals(null)
  @MaxLength(FieldLengths.l32)
  @Expose()
  readonly label: string;

  @ApiProperty(
    {
      description: "The command name displayed on dialog boxes",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l128,
      required: false,
      example: "Resize an image"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @IsOptional()
  @Expose()
  readonly name?: string;

  @ApiProperty(
    {
      description: "The command description",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l1k,
      required: false,
      example: "Resizes an image given a format asked to the user."
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l1k)
  @IsOptional()
  @Expose()
  readonly description?: string;

}

/**
 * The entities an extension command may apply to.
 */
export enum CommandEntity
{
  /**
   * Applicable globally at the level of the process.
   */
  Process = "Process",
  // Repository = "Repository",
  /**
   * Applicable on multiple images.
   */
  Images = "Images",
  /**
   * Applicable on a single image.
   */
  Image = "Image"
}

@ApiSchema({ description: "The information on what entity an extension command applies on" })
export class ManifestExtensionCommandOn
{

  constructor(entity: CommandEntity, withTags: ImageTag[])
  {
    this.entity = entity;
    this.withTags = withTags;
  }

  @ApiProperty(
    {
      description: "The entity the command applies to",
      enum: CommandEntity,
      enumName: "CommandEntity",
      required: true
    }
  )
  @IsEnum(CommandEntity)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly entity: CommandEntity;

  @ApiProperty(
    {
      description: "The tags the entity should be attached to for the command to apply",
      type: String,
      isArray: true,
      minLength: 1,
      maxLength: FieldLengths.l64,
      required: false
    }
  )
  @IsArray()
  @IsString({ each: true })
  @ValidateNested({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(FieldLengths.l64, { each: true })
  @IsOptional()
  @Expose()
  readonly withTags?: ImageTag[];

}

@ApiSchema({ description: "The User Interface (UI) specifications of an extension command" })
export class ManifestExtensionCommandUi
{

  constructor(iconUri: string)
  {
    this.iconUri = iconUri;
  }

  @ApiProperty(
    {
      ...uriPathSchema,
      description: "The URI of the command icon",
      type: String,
      required: true,
      example: "/assets/icon.svg"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l4k)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly iconUri: string;

}

@ApiSchema({ description: "The definition of an extension's command" })
export class ManifestExtensionCommand
{

  constructor(id: string, on: ManifestExtensionCommandOn, parameters: Json, specifications: ManifestExtensionCommandSpecification[], ui?: ManifestExtensionCommandUi)
  {
    this.id = id;
    this.on = on;
    this.parameters = parameters;
    this.specifications = specifications;
    this.ui = ui;
  }

  @ApiProperty(
    {
      ...shortTechnicalSchema,
      description: "The identifier of the command",
      type: String,
      required: true,
      example: "convert"
    }
  )
  @Matches(shortTechnicalIdPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l32)
  @IsDefined()
  @NotEquals(null)
  @IsString()
  @Expose()
  readonly id: string;

  @ApiProperty(
    {
      description: "The kind of entity and the conditions the command applies to",
      type: ManifestExtensionCommandOn,
      required: true
    }
  )
  @Type(() => ManifestExtensionCommandOn)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly on: ManifestExtensionCommandOn;

  @ApiProperty(
    {
      ...formParametersSchema,
      description: "The definition of the parameters the command requires",
      type: Object,
      required: false
    }
  )
  @IsObject()
  @Transform(jsonTransform)
  @IsOptional()
  @Expose()
  readonly parameters?: Json;

  @ApiProperty(
    {
      description: "The specifications for the command",
      type: ManifestExtensionCommandSpecification,
      isArray: true,
      minItems: 1,
      required: true
    }
  )
  @Type(() => ManifestExtensionCommandSpecification)
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly specifications: ManifestExtensionCommandSpecification[];

  @ApiProperty(
    {
      description: "The UI specifications of the command",
      type: ManifestExtensionCommandUi,
      required: false
    }
  )
  @Type(() => ManifestExtensionCommandUi)
  @ValidateNested()
  @IsOptional()
  @Expose()
  readonly ui?: ManifestExtensionCommandUi;

}

/**
 * The identifiers of all the capabilities.
 */
export enum ManifestCapabilityId
{
  ImageFeatures = "image.features",
  ImageEmbeddings = "image.embeddings",
  ImageTags = "image.tags",
  ImageGeneration = "image.generation",
  TextEmbeddings = "text.embeddings"
}

@ApiSchema({ description: "The expression of an extension's capability" })
export class ManifestCapability
{

  constructor(id: ManifestCapabilityId)
  {
    this.id = id;
  }

  @ApiProperty(
    {
      description: "The identifier of the extension capability",
      enum: ManifestCapabilityId,
      enumName: "ManifestCapabilityId",
      required: true,
      example: ManifestCapabilityId.ImageEmbeddings
    }
  )
  @IsEnum(ManifestCapabilityId)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly id: ManifestCapabilityId;

  isCaptions(): boolean
  {
    if (this.id !== ManifestCapabilityId.ImageFeatures)
    {
      return false;
    }
    const captionsDetails = (this as ManifestImageFeaturesCapability).details;
    return captionsDetails !== undefined && captionsDetails.caption !== false;
  }

  isEligibleTags(): boolean
  {
    if (this.id !== ManifestCapabilityId.ImageTags)
    {
      return false;
    }
    const eligibleTagsDetails = (this as ManifestImageTagsCapability).details;
    return eligibleTagsDetails !== undefined && eligibleTagsDetails.eligibleTags !== false;
  }

  isImageEmbeddings(): boolean
  {
    return this.id === ManifestCapabilityId.ImageEmbeddings;
  }

}

@ApiSchema({ description: "A marker to indicate the capability to compute captions" })
export class ManifestCapabilityCaptionsDetails
{

  constructor(caption: boolean = true)
  {
    this.caption = caption;
  }

  @ApiProperty(
    {
      description: "Whether caption computation is supported",
      type: Boolean,
      required: false,
      example: true
    }
  )
  @IsBoolean()
  @IsOptional()
  @Expose()
  readonly caption?: boolean;

}

@ApiSchema({ description: "A marker to indicate the capability to compute eligible tags" })
export class ManifestCapabilityEligibleTagsDetails
{

  constructor(eligibleTags: boolean = true)
  {
    this.eligibleTags = eligibleTags;
  }

  @ApiProperty(
    {
      description: "Whether eligible tags computation is supported",
      type: Boolean,
      required: false,
      example: true
    }
  )
  @IsBoolean()
  @IsOptional()
  @Expose()
  readonly eligibleTags?: boolean;

}

@ApiSchema({ description: "A capability to compute features, optionally captions" })
export class ManifestImageFeaturesCapability extends ManifestCapability
{

  constructor(details?: ManifestCapabilityCaptionsDetails)
  {
    super(ManifestCapabilityId.ImageFeatures);
    this.id = ManifestCapabilityId.ImageFeatures;
    this.details = details;
  }

  @ApiProperty(
    {
      description: "The identifier of the extension capability",
      enum: [ ManifestCapabilityId.ImageFeatures ],
      required: true,
      example: ManifestCapabilityId.ImageFeatures
    }
  )
  @Equals(ManifestCapabilityId.ImageFeatures)
  @Expose()
  override readonly id: ManifestCapabilityId.ImageFeatures;

  @ApiProperty(
    {
      description: "Present to mark this image.features capability as computing captions",
      type: ManifestCapabilityCaptionsDetails,
      required: false
    }
  )
  @Type(() => ManifestCapabilityCaptionsDetails)
  @ValidateNested()
  @IsObject()
  @IsOptional()
  @Expose()
  readonly details?: ManifestCapabilityCaptionsDetails;

}

@ApiSchema({ description: "A capability to compute tags, optionally eligible tags" })
export class ManifestImageTagsCapability extends ManifestCapability
{

  constructor(details?: ManifestCapabilityEligibleTagsDetails)
  {
    super(ManifestCapabilityId.ImageTags);
    this.id = ManifestCapabilityId.ImageTags;
    this.details = details;
  }

  @ApiProperty(
    {
      description: "The identifier of the extension capability",
      enum: [ ManifestCapabilityId.ImageTags ],
      required: true,
      example: ManifestCapabilityId.ImageTags
    }
  )
  @Equals(ManifestCapabilityId.ImageTags)
  @Expose()
  override readonly id: ManifestCapabilityId.ImageTags;

  @ApiProperty(
    {
      description: "Present to mark this image.tags capability as computing eligible tags",
      type: ManifestCapabilityEligibleTagsDetails,
      required: false
    }
  )
  @Type(() => ManifestCapabilityEligibleTagsDetails)
  @ValidateNested()
  @IsObject()
  @IsOptional()
  @Expose()
  readonly details?: ManifestCapabilityEligibleTagsDetails;

}

@ApiSchema({ description: "A capability to compute image or text embeddings" })
export class ManifestEmbeddingsCapability extends ManifestCapability
{

  constructor(id: ManifestCapabilityId.ImageEmbeddings | ManifestCapabilityId.TextEmbeddings = ManifestCapabilityId.ImageEmbeddings)
  {
    super(id);
    this.id = id;
  }

  @ApiProperty(
    {
      description: "The identifier of the extension capability",
      enum: [ ManifestCapabilityId.ImageEmbeddings, ManifestCapabilityId.TextEmbeddings ],
      required: true,
      example: ManifestCapabilityId.ImageEmbeddings
    }
  )
  @IsIn([ ManifestCapabilityId.ImageEmbeddings, ManifestCapabilityId.TextEmbeddings ])
  @Expose()
  override readonly id: ManifestCapabilityId.ImageEmbeddings | ManifestCapabilityId.TextEmbeddings;

}

@ApiSchema({ description: "A capability to generate or transform images using AI models" })
export class ManifestImageGenerationCapability extends ManifestCapability
{

  constructor()
  {
    super(ManifestCapabilityId.ImageGeneration);
    this.id = ManifestCapabilityId.ImageGeneration;
  }

  @ApiProperty(
    {
      description: "The identifier of the extension capability",
      enum: ManifestCapabilityId,
      enumName: "ManifestCapabilityId",
      required: true,
      example: ManifestCapabilityId.ImageGeneration
    }
  )
  @Equals(ManifestCapabilityId.ImageGeneration)
  @Expose()
  override readonly id: ManifestCapabilityId.ImageGeneration;

}

@ApiSchema({ description: "The definition on how events should be throttled" })
export class ManifestThrottlingPolicy
{

  constructor(events: ManifestEvent[], durationInMilliseconds?: number, maximumCount?: number)
  {
    this.events = events;
    this.durationInMilliseconds = durationInMilliseconds;
    this.maximumCount = maximumCount;
  }

  @ApiProperty(
    {
      description: "The events which are involved in the throttling",
      enum: ManifestEvent,
      enumName: "ManifestEvent",
      isArray: true,
      minItems: 1,
      required: true
    }
  )
  @IsEnum(ManifestEvent, { each: true })
  @ArrayMinSize(1)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly events: ManifestEvent[];

  @ApiProperty(
    {
      description: "The duration in milliseconds during which a maximal number of events can be handled",
      type: "integer",
      format: "int32",
      minimum: 0,
      maximum: 60_000,
      exclusiveMinimum: true,
      required: false,
      example: 1_000
    }
  )
  @IsInt()
  @IsPositive()
  @Max(60_000)
  @IsOptional()
  @Expose()
  readonly durationInMilliseconds?: number;

  @ApiProperty(
    {
      description: "The maximal number of events that be handled during the duration",
      type: "integer",
      format: "int32",
      minimum: 0,
      maximum: 1_024,
      exclusiveMinimum: true,
      required: false,
      example: 10
    }
  )
  @IsInt()
  @IsPositive()
  @Max(1_024)
  @IsOptional()
  @Expose()
  readonly maximumCount?: number;

}

@ApiSchema({ description: "The specifications regarding the execution of an extension" })
export class ManifestExecution
{

  constructor(executable: string, theArguments: string[])
  {
    this.executable = executable;
    this.arguments = theArguments;
  }

  @ApiProperty(
    {
      description: "The executable to run",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l512,
      example: "python",
      required: true
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l512)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly executable: string;

  @ApiProperty(
    {
      description: "The arguments to provide to the executable",
      type: String,
      isArray: true,
      minLength: 1,
      maxLength: FieldLengths.l512,
      maxItems: 64,
      required: true
    }
  )
  @IsString({ each: true })
  @IsArray()
  @MinLength(1, { each: true })
  @MaxLength(FieldLengths.l512, { each: true })
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly arguments: string [];

}

@ApiSchema({ description: "The full specifications of an extension, including the events it handles, its capabilities, its execution and its commands" })
@ApiExtraModels(ManifestImageFeaturesCapability, ManifestImageTagsCapability, ManifestEmbeddingsCapability, ManifestImageGenerationCapability)
export class ManifestInstructions
{

  constructor(events: ManifestEvent[], capabilities: (ManifestImageFeaturesCapability | ManifestImageTagsCapability | ManifestEmbeddingsCapability | ManifestImageGenerationCapability | ManifestCapability)[], execution: ManifestExecution, commands: ManifestExtensionCommand[])
  {
    this.events = events;
    this.capabilities = capabilities;
    this.execution = execution;
    this.commands = commands;
  }

  @ApiProperty(
    {
      description: "The events which will trigger the instructions",
      enum: ManifestEvent,
      enumName: "ManifestEvent",
      isArray: true,
      minItems: 1,
      required: true
    }
  )
  @IsEnum(ManifestEvent, { each: true })
  @ArrayMinSize(1)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly events: ManifestEvent[];

  @ApiProperty(
    {
      description: "The capabilities attached to the instructions",
      type: ManifestCapability,
      isArray: true,
      oneOf:
        [
          { $ref: getSchemaPath(ManifestImageFeaturesCapability) },
          { $ref: getSchemaPath(ManifestImageTagsCapability) },
          { $ref: getSchemaPath(ManifestEmbeddingsCapability) },
          { $ref: getSchemaPath(ManifestImageGenerationCapability) }
        ],
      discriminator:
        {
          propertyName: "id",
          mapping:
            {
              [ManifestCapabilityId.ImageFeatures]: getSchemaPath(ManifestImageFeaturesCapability),
              [ManifestCapabilityId.ImageTags]: getSchemaPath(ManifestImageTagsCapability),
              [ManifestCapabilityId.ImageEmbeddings]: getSchemaPath(ManifestEmbeddingsCapability),
              [ManifestCapabilityId.TextEmbeddings]: getSchemaPath(ManifestEmbeddingsCapability),
              [ManifestCapabilityId.ImageGeneration]: getSchemaPath(ManifestImageGenerationCapability)
            }
        },
      required: false
    }
  )
  @Type(() => ManifestCapability,
    {
      discriminator:
        {
          property: "id",
          subTypes:
            [
              { value: ManifestImageFeaturesCapability, name: ManifestCapabilityId.ImageFeatures },
              { value: ManifestImageTagsCapability, name: ManifestCapabilityId.ImageTags },
              { value: ManifestEmbeddingsCapability, name: ManifestCapabilityId.ImageEmbeddings },
              { value: ManifestEmbeddingsCapability, name: ManifestCapabilityId.TextEmbeddings },
              { value: ManifestImageGenerationCapability, name: ManifestCapabilityId.ImageGeneration }
            ]
        },
      keepDiscriminatorProperty: true
    })
  @IsArray()
  @ValidateNested({ each: true })
  @IsOptional()
  @Expose()
  readonly capabilities?: (ManifestImageFeaturesCapability | ManifestImageTagsCapability | ManifestEmbeddingsCapability | ManifestImageGenerationCapability | ManifestCapability)[];

  @ApiProperty(
    {
      description: "The throttling policies for some events",
      type: ManifestThrottlingPolicy,
      isArray: true,
      required: false
    }
  )
  @Type(() => ManifestThrottlingPolicy)
  @IsArray()
  @ValidateNested({ each: true })
  @IsOptional()
  @Expose()
  readonly throttlingPolicies?: ManifestThrottlingPolicy [];

  @ApiProperty(
    {
      description: "The execution to run when one of the event of the instructions occurs",
      type: ManifestExecution,
      required: true
    }
  )
  @Type(() => ManifestExecution)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly execution: ManifestExecution;

  @ApiProperty(
    {
      description: "The possible commands of the event",
      type: ManifestExtensionCommand,
      isArray: true,
      required: false
    }
  )
  @Type(() => ManifestExtensionCommand)
  @IsArray()
  @ValidateNested({ each: true })
  @IsOptional()
  @Expose()
  readonly commands?: ManifestExtensionCommand [];

}

/**
 * The extension runtime environments.
 */
export enum ManifestRuntimeEnvironment
{
  Python = "python",
  Node = "node"
}

@ApiSchema({ description: "The expression of an extension's runtime environment" })
export class ManifestRuntime
{

  constructor(environment: ManifestRuntimeEnvironment)
  {
    this.environment = environment;
  }

  @ApiProperty(
    {
      description: "The unique identifier of the runtime environment",
      enum: ManifestRuntimeEnvironment,
      enumName: "ManifestRuntimeEnvironment",
      required: true,
      example: ManifestRuntimeEnvironment.Python
    }
  )
  @IsEnum(ManifestRuntimeEnvironment)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly environment: ManifestRuntimeEnvironment;

}

/**
 * All the User Interface anchor types.
 */
export enum UserInterfaceAnchor
{
  Sidebar = "sidebar",
  Window = "window",
  ImageDetail = "imageDetail"
}

@ApiSchema({ description: "The basis integration of a UI fragment" })
export class UserInterfaceBasisIntegration
{

  protected constructor(anchor: UserInterfaceAnchor)
  {
    this.anchor = anchor;
  }

  @ApiProperty(
    {
      description: "The location where an UI fragment is anchored",
      enum: UserInterfaceAnchor,
      enumName: "UserInterfaceAnchor",
      required: true,
      example: UserInterfaceAnchor.Sidebar
    }
  )
  @IsEnum(UserInterfaceAnchor)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly anchor: UserInterfaceAnchor;

}

@ApiSchema({ description: "Specifies how a sidebar UI element integrates" })
export class UserInterfaceSidebarIntegration extends UserInterfaceBasisIntegration
{

  constructor(isExternal: boolean)
  {
    super(UserInterfaceAnchor.Sidebar);
    this.isExternal = isExternal;
  }

  @ApiProperty(
    {
      description: "Whether the element should be displayed via an external window or through an internal frame",
      type: Boolean,
      required: true,
      example: false
    }
  )
  @IsBoolean()
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly isExternal: boolean;

}

@ApiSchema({ description: "Specifies how a window UI element integrates" })
export class UserInterfaceWindowIntegration extends UserInterfaceBasisIntegration
{

  constructor()
  {
    super(UserInterfaceAnchor.Window);
  }

}

@ApiExtraModels(UserInterfaceSidebarIntegration, UserInterfaceWindowIntegration)
@ApiSchema({ description: "The definition of an extension's User Interface (UI) fragment" })
export class ManifestInterfaceElement
{

  constructor(id: string, integration: UserInterfaceSidebarIntegration | UserInterfaceWindowIntegration, url: string)
  {
    this.id = id;
    this.integration = integration;
    this.url = url;
  }

  @ApiProperty(
    {
      ...shortTechnicalSchema,
      description: "The identifier of the UI fragment",
      type: String,
      required: true,
      example: "main"
    }
  )
  @Matches(shortTechnicalIdPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l32)
  @IsDefined()
  @NotEquals(null)
  @IsString()
  @Expose()
  readonly id: string;

  @ApiProperty(
    {
      description: "The way it is integrated within the application overall UI",
      oneOf:
        [
          {
            description: "In case of a sidebar UI fragment",
            $ref: getSchemaPath(UserInterfaceSidebarIntegration)
          },
          {
            description: "In case of a window UI fragment",
            $ref: getSchemaPath(UserInterfaceWindowIntegration)
          }
        ],
      discriminator:
        {
          propertyName: "anchor",
          mapping:
            {
              [UserInterfaceAnchor.Sidebar]: getSchemaPath(UserInterfaceSidebarIntegration),
              [UserInterfaceAnchor.Window]: getSchemaPath(UserInterfaceWindowIntegration)
            }
        },
      required: true
    }
  )
  @Type(() => UserInterfaceBasisIntegration,
    {
      discriminator:
        {
          property: "anchor",
          subTypes:
            [
              { value: UserInterfaceSidebarIntegration, name: UserInterfaceAnchor.Sidebar },
              { value: UserInterfaceWindowIntegration, name: UserInterfaceAnchor.Window }
            ]
        },
      keepDiscriminatorProperty: true
    })
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly integration: UserInterfaceSidebarIntegration | UserInterfaceWindowIntegration;

  @ApiProperty(
    {
      ...uriPathSchema,
      description: "The URL of the content",
      type: String,
      required: true
    }
  )
  @IsString()
  @Matches(uriPathPattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l4k)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly url: string;

}

@ApiSchema({ description: "The definition of all extension's User Interface (UI) fragments" })
export class ManifestUserInterface
{

  constructor(elements: ManifestInterfaceElement[])
  {
    this.elements = elements;
  }

  @ApiProperty(
    {
      description: "The various elements of the UI",
      type: ManifestInterfaceElement,
      isArray: true,
      minItems: 1,
      required: true
    }
  )
  @Type(() => ManifestInterfaceElement)
  @IsArray()
  @ArrayMinSize(1)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly elements: ManifestInterfaceElement[];

}

/**
 * All the categories an extension belongs to.
 */
export enum ExtensionCategory
{
  // noinspection JSUnusedGlobalSymbols
  Capture = "capture",
  Generation = "generation",
  Enrichment = "enrichment",
  Integration = "integration",
  Utility = "utility",
  Other = "other"
}

@ApiSchema({ description: "The basis information about an extension" })
class ExtensionBasis
{

  constructor(id: string, version: string, name: string, description: string, categories: ExtensionCategory[], author: string)
  {
    this.id = id;
    this.version = version;
    this.name = name;
    this.description = description;
    this.categories = categories;
    this.author = author;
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
  readonly id: ExtensionIdType;

  @ApiProperty(
    {
      description: "The version of the extension, which should follow the semver convention",
      type: String,
      pattern: semverPattern,
      minLength: 5,
      maxLength: FieldLengths.l32,
      required: true,
      example: "1.0.0"
    }
  )
  @Matches(semverPattern)
  @MinLength(5)
  @MaxLength(FieldLengths.l32)
  @IsDefined()
  @NotEquals(null)
  @IsString()
  @Expose()
  readonly version: string;

  @ApiProperty(
    {
      description: "The name of the extension",
      type: String,
      pattern: namePattern,
      minLength: 1,
      maxLength: FieldLengths.l128,
      required: true,
      example: "My extension"
    }
  )
  @Matches(namePattern)
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @IsDefined()
  @NotEquals(null)
  @IsString()
  @Expose()
  readonly name: string;

  @ApiProperty(
    {
      description: "The description of the extension's purpose",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l1k,
      required: true,
      example: "Computes the embeddings of images."
    }
  )
  @MinLength(1)
  @MaxLength(FieldLengths.l1k)
  @IsDefined()
  @NotEquals(null)
  @IsString()
  @Expose()
  readonly description: string;

  @ApiProperty(
    {
      description: "The categories the extension belongs to",
      enum: ExtensionCategory,
      enumName: "ExtensionCategory",
      isArray: true,
      minItems: 1,
      required: true
    }
  )
  @IsEnum(ExtensionCategory, { each: true })
  @ArrayMinSize(1)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly categories: ExtensionCategory[];

  @ApiProperty(
    {
      description: "The author of the extension",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l128,
      required: true,
      example: "John Doe"
    }
  )
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @IsDefined()
  @NotEquals(null)
  @IsString()
  @Expose()
  readonly author: string;

}

@ApiSchema({ description: "The manifest of an extension" })
export class Manifest extends ExtensionBasis
{

  static hasAiModelCapabilities(manifest: Manifest, capabilityId?: ManifestCapabilityId): boolean
  {
    for (const instructions of manifest.instructions)
    {
      if (instructions.capabilities !== undefined)
      {
        for (const capability of instructions.capabilities)
        {
          if (capabilityId !== undefined && capability.id !== capabilityId)
          {
            continue;
          }
          if (capability.isCaptions() === true || capability.isEligibleTags() === true || capability.id === ManifestCapabilityId.ImageEmbeddings || capability.id === ManifestCapabilityId.TextEmbeddings || capability.id === ManifestCapabilityId.ImageGeneration)
          {
            return true;
          }
        }
      }
    }
    return false;
  }

  constructor(id: string, version: string, name: string, description: string, categories: ExtensionCategory[], author: string, runtimes: ManifestRuntime[], instructions: ManifestInstructions[], settings: Object, ui?: ManifestUserInterface)
  {
    super(id, version, name, description, categories, author);
    this.runtimes = runtimes;
    this.instructions = instructions;
    this.settings = settings;
    this.ui = ui;
  }

  @ApiProperty(
    {
      description: "The required runtime environments",
      type: ManifestRuntime,
      isArray: true,
      required: true
    }
  )
  @Type(() => ManifestRuntime)
  @IsArray()
  @ValidateNested({ each: true })
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly runtimes: ManifestRuntime[];

  @ApiProperty(
    {
      description: "The instructions regarding the way the extension handle events",
      type: ManifestInstructions,
      isArray: true,
      minItems: 1,
      required: true
    }
  )
  @Type(() => ManifestInstructions)
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly instructions: ManifestInstructions[];

  @ApiProperty(
    {
      ...formParametersSchema,
      description: "The extension settings definition",
      type: Object,
      required: true,
      example: {
        type: "object",
        properties: { key: { type: "string", title: "Key", description: "A key." } },
        required: [ "key" ]
      }
    }
  )
  @Transform(jsonTransform)
  @IsObject()
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly settings: Object;

  @ApiProperty(
    {
      description: "The UI definition of the extensions",
      type: ManifestUserInterface,
      required: false
    }
  )
  @Type(() => ManifestUserInterface)
  @IsOptional()
  @Expose()
  readonly ui?: ManifestUserInterface;

}

@ApiSchema({ description: "The options for generating an extension" })
export class ExtensionGenerationOptions extends ExtensionBasis
{

  constructor(id: string, version: string, name: string, description: string, categories: ExtensionCategory[], author: string, environment: ManifestRuntimeEnvironment, sdkVersion: string | undefined)
  {
    super(id, version, name, description, categories, author);
    this.environment = environment;
    this.sdkVersion = sdkVersion;
  }

  @ApiProperty(
    {
      description: "The runtime the extension relies on",
      enum: ManifestRuntimeEnvironment,
      enumName: "ManifestRuntimeEnvironment",
      required: true,
      example: ManifestRuntimeEnvironment.Python
    }
  )
  @IsEnum(ManifestRuntimeEnvironment)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly environment: ManifestRuntimeEnvironment;

  @ApiProperty(
    {
      description: "The version of the SDK extension will rely on",
      type: String,
      pattern: semverPattern,
      minLength: 5,
      maxLength: FieldLengths.l32,
      required: false,
      example: "1.0.0"
    }
  )
  @Matches(semverPattern)
  @MinLength(5)
  @MaxLength(FieldLengths.l32)
  @IsOptional()
  @IsString()
  @Expose()
  readonly sdkVersion?: string;

}

/**
 * All possible extension states.
 */
export enum ExtensionState
{
  Enabled = "enabled",
  Paused = "paused"
}

/**
 * All possible extension activities states.
 */
export enum ExtensionActivityState
{
  Started = "started",
  Stopped = "stopped"
}

@ApiSchema({ description: "The activity of an extension" })
export class ExtensionActivity
{

  constructor(id: string, state: ExtensionActivityState, process: ExtensionActivityState, connection: ExtensionActivityState, isInError: boolean)
  {
    this.id = id;
    this.state = state;
    this.process = process;
    this.connection = connection;
    this.isInError = isInError;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The identifier of the extension",
      type: String,
      required: true
    }
  )
  @IsString()
  @Expose()
  readonly id: ExtensionIdType;

  @ApiProperty(
    {
      description: "The state of the extension",
      enum: ExtensionActivityState,
      enumName: "ExtensionActivityState",
      required: true,
      example: ExtensionActivityState.Started
    }
  )
  @IsEnum(ExtensionActivityState)
  @Expose()
  readonly state: ExtensionActivityState;

  @ApiProperty(
    {
      description: "The state of the extension process",
      enum: ExtensionActivityState,
      enumName: "ExtensionActivityState",
      required: true,
      example: ExtensionActivityState.Started
    }
  )
  @IsEnum(ExtensionActivityState)
  @Expose()
  readonly process: ExtensionActivityState;

  @ApiProperty(
    {
      description: "The state of the extension connection",
      enum: ExtensionActivityState,
      enumName: "ExtensionActivityState",
      required: true,
      example: ExtensionActivityState.Stopped
    }
  )
  @IsEnum(ExtensionActivityState)
  @Expose()
  readonly connection: ExtensionActivityState;

  @ApiProperty(
    {
      description: "Whether the extension is in error",
      type: Boolean,
      required: true
    }
  )
  @IsBoolean()
  @Expose()
  readonly isInError: boolean;

}

/**
 * A list of extension activities.
 */
export type ExtensionActivities = ExtensionActivity[];

@ApiSchema({ description: "The full definition of an extension" })
export class Extension
{

  static readonly ARCHIVE_MAXIMUM_BINARY_WEIGHT_IN_BYTES = 8 * 1_024 * 1_024;

  static readonly CHROME_EXTENSION_MAXIMUM_BINARY_WEIGHT_IN_BYTES = 64 * 1_024 * 1_024;

  constructor(manifest: Manifest, state: ExtensionState)
  {
    this.manifest = manifest;
    this.state = state;
  }

  @ApiProperty(
    {
      description: "The extension manifest",
      type: Manifest,
      required: true
    }
  )
  @Type(() => Manifest)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly manifest: Manifest;

  @ApiProperty(
    {
      description: "The state of the extension",
      enum: ExtensionState,
      enumName: "ExtensionState",
      required: true,
      example: ExtensionState.Enabled
    }
  )
  @IsEnum(ExtensionState)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly state: ExtensionState;

}

@ApiSchema({ description: "The instructions of an extension" })
export class ExtensionManual
{

  constructor(instructions: string)
  {
    this.instructions = instructions;
  }

  @ApiProperty(
    {
      description: "The instructions",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l128k,
      required: true,
      example: "To use the extension, you need to install…"
    }
  )
  @MinLength(1)
  @MaxLength(FieldLengths.l128k)
  @IsDefined()
  @NotEquals(null)
  @IsString()
  @Expose()
  readonly instructions: string;

}

@ApiSchema({ description: "The manual and instructions of an extension" })
export class ExtensionAndManual extends Extension
{

  constructor(manifest: Manifest, state: ExtensionState, manual?: ExtensionManual)
  {
    super(manifest, state);
    this.manual = manual;
  }

  @ApiProperty(
    {
      description: "The extension manual",
      type: ExtensionManual,
      required: false
    }
  )
  @Type(() => ExtensionManual)
  @IsOptional()
  @Expose()
  readonly manual?: ExtensionManual;

}

@ApiSchema({ description: "The settings of an extension" })
export class ExtensionSettings
{

  constructor(value: Json)
  {
    this.value = value;
  }

  @ApiProperty(
    {
      description: "The extension settings",
      type: Object,
      additionalProperties: true,
      required: true
    }
  )
  @Transform(jsonTransform)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly value: Json;

}

@ApiSchema({ description: "Runtime information" })
export class Information
{

  constructor(content: string)
  {
    this.content = content;
  }

  @ApiProperty(
    {
      description: "The Markdown content",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l4k,
      required: true,
      example: "# Runtime status\n\nConnected to `http://localhost:11434` (GPU acceleration enabled)."
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l4k)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly content: string;

}

@ApiSchema({ description: "Runtime information stored for an extension" })
export class ExtensionInformation extends Information
{

  constructor(extensionId: ExtensionIdType, content: string, date: number)
  {
    super(content);
    this.extensionId = extensionId;
    this.date = date;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The identifier of the extension",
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
      description: "The date of the last information update",
      type: "integer",
      format: "int64",
      required: true,
      example: 1761384334302
    }
  )
  @IsInt()
  @Type(() => Number)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly date: number;

}

/**
 * All possible severities for an extension diagnostic.
 */
export enum DiagnosticSeverity
{
  Warning = "warning",
  Error = "error"
}

/**
 * All possible functional concerns qualifying an extension diagnostic.
 */
export enum DiagnosticConcern
{
  Configuration = "configuration",
  Prerequisite = "prerequisite",
  Connectivity = "connectivity",
  Authentication = "authentication",
  Quota = "quota",
  Performance = "performance",
  Compatibility = "compatibility",
  Runtime = "runtime",
  Other = "other"
}

/**
 * Indicates which reporting mechanism produced an extension diagnostic.
 */
export enum DiagnosticOrigin
{
  Report = "report",
  Execution = "execution"
}

@ApiSchema({ description: "A warning or error diagnostic submitted by an extension" })
export class Diagnostic
{

  constructor(severity: DiagnosticSeverity, concern: DiagnosticConcern, title: string, explanation?: string, action?: string)
  {
    this.severity = severity;
    this.concern = concern;
    this.title = title;
    this.explanation = explanation;
    this.action = action;
  }

  @ApiProperty(
    {
      description: "The diagnostic severity",
      enum: DiagnosticSeverity,
      enumName: "DiagnosticSeverity",
      required: true,
      example: DiagnosticSeverity.Warning
    }
  )
  @IsEnum(DiagnosticSeverity)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly severity: DiagnosticSeverity;

  @ApiProperty(
    {
      description: "The functional concern qualified by the diagnostic",
      enum: DiagnosticConcern,
      enumName: "DiagnosticConcern",
      required: true,
      example: DiagnosticConcern.Connectivity
    }
  )
  @IsEnum(DiagnosticConcern)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly concern: DiagnosticConcern;

  @ApiProperty(
    {
      description: "A concise user-facing headline summarizing the diagnostic",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l128,
      required: true,
      example: "Unable to reach the Ollama server"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly title: string;

  @ApiProperty(
    {
      description: "Detailed explanation, such as upstream error text or troubleshooting context",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l4k,
      required: false,
      example: "The HTTP request to http://localhost:11434 failed with ECONNREFUSED."
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l4k)
  @IsOptional()
  @Expose()
  readonly explanation?: string;

  @ApiProperty(
    {
      description: "Short indication of the action the user should take to resolve the diagnostic",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l1k,
      required: false,
      example: "Start the Ollama server"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l1k)
  @IsOptional()
  @Expose()
  readonly action?: string;

}

@ApiSchema({ description: "A keyed warning or error diagnostic submitted by an extension during execution" })
export class KeyedDiagnostic extends Diagnostic
{

  constructor(severity: DiagnosticSeverity, concern: DiagnosticConcern, title: string, key: string, explanation?: string, action?: string)
  {
    super(severity, concern, title, explanation, action);
    this.key = key;
  }

  @ApiProperty(
    {
      ...technicalLongRelaxedSchema,
      description: "A stable key unique among execution diagnostics of the extension, used for idempotent overwrites and targeted deletion",
      type: "string",
      required: true,
      example: "ollama-unreachable"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l64)
  @Matches(technicalLongRelaxedPattern)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly key: string;

}

@ApiSchema({ description: "A diagnostic reported by an extension, enriched with owner, origin, and timestamps" })
@ApiExtraModels(Diagnostic, KeyedDiagnostic)
export class ExtensionDiagnostic extends Diagnostic
{

  // The maximum number of report-origin diagnostics an extension can report
  static readonly PER_EXTENSION_REPORT_DIAGNOSTICS_MAXIMUM = 8;

  // The maximum number of execution-origin diagnostics an extension can report
  static readonly PER_EXTENSION_EXECUTION_DIAGNOSTICS_MAXIMUM = 32;

  constructor(
    extensionId: ExtensionIdType,
    origin: DiagnosticOrigin,
    severity: DiagnosticSeverity,
    concern: DiagnosticConcern,
    title: string,
    creationDate: number,
    updateDate: number,
    key?: string,
    explanation?: string,
    action?: string
  )
  {
    super(severity, concern, title, explanation, action);
    this.extensionId = extensionId;
    this.origin = origin;
    this.key = key;
    this.creationDate = creationDate;
    this.updateDate = updateDate;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The identifier of the extension which reported the diagnostic",
      type: "string",
      required: true
    }
  )
  @IsString()
  @Matches(extensionIdPattern)
  @IsDefined()
  @Expose()
  readonly extensionId: ExtensionIdType;

  @ApiProperty(
    {
      description: "The reporting mechanism which produced the diagnostic",
      enum: DiagnosticOrigin,
      enumName: "DiagnosticOrigin",
      required: true,
      example: DiagnosticOrigin.Report
    }
  )
  @IsEnum(DiagnosticOrigin)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly origin: DiagnosticOrigin;

  @ApiProperty(
    {
      ...technicalLongRelaxedSchema,
      description: "The stable key of an execution-origin diagnostic",
      type: "string",
      required: false,
      example: "ollama-unreachable"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l64)
  @Matches(technicalLongRelaxedPattern)
  @IsOptional()
  @Expose()
  readonly key?: string;

  @ApiProperty(
    {
      description: "The date the diagnostic was updated",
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
      description: "The date the diagnostic was last updated",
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
  readonly updateDate: number;

}

@ApiSchema({ description: "Runtime report submitted by an extension, combining optional information and report-origin diagnostics" })
@ApiExtraModels(Information, Diagnostic)
export class Report
{

  constructor(diagnostics: Diagnostic[], information?: Information)
  {
    this.diagnostics = diagnostics;
    this.information = information;
  }

  @ApiProperty(
    {
      description: "The information to display on the extension detail screen",
      type: Information,
      required: false
    }
  )
  @ValidateNested()
  @Type(() => Information)
  @IsOptional()
  @Expose()
  readonly information?: Information;

  @ApiProperty(
    {
      description: "The report-origin diagnostics currently reported by the extension",
      type: Diagnostic,
      isArray: true,
      minItems: 0,
      maxItems: ExtensionDiagnostic.PER_EXTENSION_REPORT_DIAGNOSTICS_MAXIMUM,
      required: true
    }
  )
  @IsArray()
  @ArrayMaxSize(ExtensionDiagnostic.PER_EXTENSION_REPORT_DIAGNOSTICS_MAXIMUM)
  @ValidateNested({ each: true })
  @Type(() => Diagnostic)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly diagnostics: Diagnostic[];

}

@ApiSchema({ description: "Runtime report stored for an extension" })
@ApiExtraModels(ExtensionInformation, ExtensionDiagnostic)
export class ExtensionReport
{

  constructor(extensionId: ExtensionIdType, diagnostics: ExtensionDiagnostic[], date: number, information?: ExtensionInformation)
  {
    this.extensionId = extensionId;
    this.diagnostics = diagnostics;
    this.date = date;
    this.information = information;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The identifier of the extension",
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
      description: "The runtime information stored for the extension",
      type: ExtensionInformation,
      required: false
    }
  )
  @ValidateNested()
  @Type(() => ExtensionInformation)
  @IsOptional()
  @Expose()
  readonly information?: ExtensionInformation;

  @ApiProperty(
    {
      description: "All diagnostics currently stored for the extension",
      type: ExtensionDiagnostic,
      isArray: true,
      required: true
    }
  )
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExtensionDiagnostic)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly diagnostics: ExtensionDiagnostic[];

  @ApiProperty(
    {
      description: "The date of the last report update",
      type: "integer",
      format: "int64",
      required: true,
      example: 1761384334302
    }
  )
  @IsInt()
  @Type(() => Number)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly date: number;

}

/**
 * All the task modalities an AI model can support.
 */
export enum AiModelModality
{
  ImageCaptions = "image.captions",
  ImageEligibleTags = "image.eligibleTags",
  ImageEmbeddings = "image.embeddings",
  TextEmbeddings = "text.embeddings",
  ImageGeneration = "image.generation",
  ImageEditing = "image.editing",
  ImageInpainting = "image.inpainting",
  ImageOutpainting = "image.outpainting",
  ImageUpscaling = "image.upscaling",
  ImageBackgroundRemoval = "image.backgroundRemoval"
}

/**
 * Execution models supported by generative AI models.
 */
export enum GenerationExecutionMode
{
  Synchronous = "synchronous",
  Asynchronous = "asynchronous"
}

/**
 * Semantic roles for typed input media slots declared by generative AI models.
 */
export enum GenerationInputSlotRole
{
  Source = "source",
  Reference = "reference",
  Mask = "mask",
  Style = "style",
  Character = "character",
  Control = "control",
  Lighting = "lighting",
  Background = "background",
  Other = "other"
}

@ApiSchema({ description: "Prompt configuration for a generative AI model" })
export class AiModelGenerationPromptSpecification
{

  constructor(required: boolean, maximumLength?: number)
  {
    this.required = required;
    this.maximumLength = maximumLength;
  }

  @ApiProperty(
    {
      description: "Whether a textual prompt is required to invoke this model",
      type: Boolean,
      required: true,
      example: true
    }
  )
  @IsBoolean()
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly required: boolean;

  @ApiProperty(
    {
      description: "Maximum prompt character length accepted by the model",
      type: "integer",
      format: "int32",
      minimum: 1,
      required: false,
      example: 4000
    }
  )
  @IsInt()
  @Min(1)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly maximumLength?: number;

}

@ApiSchema({ description: "Output configuration for an image generation AI model" })
export class AiModelImageGenerationOutputSpecification
{

  constructor(formats?: ImageFormat[], maximumCount?: number)
  {
    this.formats = formats;
    this.maximumCount = maximumCount;
  }

  @ApiProperty(
    {
      description: "Output image formats supported by the model",
      enum: ImageFormat,
      enumName: "ImageFormat",
      isArray: true,
      required: false,
      example: [ ImageFormat.PNG, ImageFormat.JPEG ]
    }
  )
  @IsArray()
  @IsEnum(ImageFormat, { each: true })
  @IsOptional()
  @Expose()
  readonly formats?: ImageFormat[];

  @ApiProperty(
    {
      description: "Maximum number of output images produced in a single job",
      type: "integer",
      format: "int32",
      minimum: 1,
      maximum: 128,
      required: false,
      example: 4
    }
  )
  @IsInt()
  @Min(1)
  @Max(128)
  @Type(() => Number)
  @IsOptional()
  @Expose()
  readonly maximumCount?: number;

}

class BasisAiModelGenerationInputAsset
{

  constructor(kind: AssetKind)
  {
    this.kind = kind;
  }

  @ApiProperty(
    {
      description: "Media kind accepted by the input slot",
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

}

@ApiSchema({ description: "Image asset constraints for a generative AI model input slot" })
export class AiModelGenerationImageInputAsset extends BasisAiModelGenerationInputAsset
{

  constructor(formats?: ImageFormat[])
  {
    super(AssetKind.Image);
    this.formats = formats;
  }

  @ApiProperty(
    {
      description: "Accepted image formats for this input slot",
      enum: ImageFormat,
      enumName: "ImageFormat",
      isArray: true,
      minItems: 1,
      required: false,
      example: [ ImageFormat.PNG ]
    }
  )
  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(ImageFormat, { each: true })
  @IsOptional()
  @Expose()
  readonly formats?: ImageFormat[];

}

@ApiExtraModels(AiModelGenerationImageInputAsset)
@ApiSchema({ description: "A typed input media slot declared by a generative AI model" })
export class AiModelGenerationInputSlot
{

  constructor(id: string, label: string, role: GenerationInputSlotRole, minimumCount: number, maximumCount: number, acceptedAssets?: AiModelGenerationImageInputAsset[], description?: string)
  {
    this.id = id;
    this.label = label;
    this.role = role;
    this.minimumCount = minimumCount;
    this.maximumCount = maximumCount;
    this.acceptedAssets = acceptedAssets;
    this.description = description;
  }

  @ApiProperty(
    {
      ...shortTechnicalSchema,
      description: "Unique slot identifier within the model",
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
  readonly id: string;

  @ApiProperty(
    {
      description: "Human-readable slot label",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l64,
      required: true,
      example: "Source image"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l64)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly label: string;

  @ApiProperty(
    {
      description: "Semantic role of the input slot",
      enum: GenerationInputSlotRole,
      enumName: "GenerationInputSlotRole",
      required: true,
      example: GenerationInputSlotRole.Source
    }
  )
  @IsEnum(GenerationInputSlotRole)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly role: GenerationInputSlotRole;

  @ApiProperty(
    {
      description: "Media kinds and format constraints accepted by this slot",
      type: "array",
      items:
        {
          oneOf:
            [
              { $ref: getSchemaPath(AiModelGenerationImageInputAsset) }
            ],
          discriminator:
            {
              propertyName: "kind",
              mapping:
                {
                  [AssetKind.Image]: getSchemaPath(AiModelGenerationImageInputAsset)
                }
            }
        },
      required: false
    }
  )
  @Type(() => BasisAiModelGenerationInputAsset,
    {
      discriminator:
        {
          property: "kind",
          subTypes:
            [
              { value: AiModelGenerationImageInputAsset, name: AssetKind.Image }
            ]
        },
      keepDiscriminatorProperty: true
    })
  @IsArray()
  @ValidateNested({ each: true })
  @IsOptional()
  @Expose()
  readonly acceptedAssets?: AiModelGenerationImageInputAsset[];

  @ApiProperty(
    {
      description: "Minimum number of input assets required for this slot",
      type: "integer",
      format: "int32",
      minimum: 0,
      maximum: 128,
      required: true,
      example: 1
    }
  )
  @IsInt()
  @Min(0)
  @Max(128)
  @Type(() => Number)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly minimumCount: number;

  @ApiProperty(
    {
      description: "Maximum number of input assets accepted for this slot",
      type: "integer",
      format: "int32",
      minimum: 1,
      maximum: 128,
      required: true,
      example: 1
    }
  )
  @IsInt()
  @Min(1)
  @Max(128)
  @Type(() => Number)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly maximumCount: number;

  @ApiProperty(
    {
      description: "Helper text explaining how the model uses this slot",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l512,
      required: false
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l512)
  @IsOptional()
  @Expose()
  readonly description?: string;

}

@ApiSchema({ description: "Semantic role metadata of an AI model generation parameter" })
export class GenerationParameterSemantics
{

  constructor(role: GenerationParameterRole)
  {
    this.role = role;
  }

  @ApiProperty(
    {
      description: "Canonical semantic role of this generation parameter",
      enum: GenerationParameterRole,
      enumName: "GenerationParameterRole",
      required: true
    }
  )
  @IsEnum(GenerationParameterRole)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly role: GenerationParameterRole;

}

@ApiExtraModels(GenerationParameterSemantics)
@ApiSchema({ description: "Image generation specification and parameter schema for an AI model" })
export class AiModelImageGenerationSpecification
{

  constructor(executionMode: GenerationExecutionMode, supportsCancel?: boolean, prompt?: AiModelGenerationPromptSpecification, inputSlots?: AiModelGenerationInputSlot[], output?: AiModelImageGenerationOutputSpecification, parameters?: Json)
  {
    this.executionMode = executionMode;
    this.supportsCancel = supportsCancel;
    this.prompt = prompt;
    this.inputSlots = inputSlots;
    this.output = output;
    this.parameters = parameters;
  }

  @ApiProperty(
    {
      description: "Execution model used by the extension for this model",
      enum: GenerationExecutionMode,
      enumName: "GenerationExecutionMode",
      required: true,
      example: GenerationExecutionMode.Synchronous
    }
  )
  @IsEnum(GenerationExecutionMode)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly executionMode: GenerationExecutionMode;

  @ApiProperty(
    {
      description: "Whether the extension supports cooperative or remote cancellation for in-flight jobs",
      type: Boolean,
      required: false,
      example: true
    }
  )
  @IsBoolean()
  @IsOptional()
  @Expose()
  readonly supportsCancel?: boolean;

  @ApiProperty(
    {
      description: "Prompt configuration",
      type: AiModelGenerationPromptSpecification,
      required: false
    }
  )
  @Type(() => AiModelGenerationPromptSpecification)
  @ValidateNested()
  @IsOptional()
  @Expose()
  readonly prompt?: AiModelGenerationPromptSpecification;

  @ApiProperty(
    {
      description: "Declared typed input media slots",
      type: AiModelGenerationInputSlot,
      isArray: true,
      minItems: 1,
      required: false
    }
  )
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AiModelGenerationInputSlot)
  @IsOptional()
  @Expose()
  readonly inputSlots?: AiModelGenerationInputSlot[];

  @ApiProperty(
    {
      description: "Output format and batch-size constraints",
      type: AiModelImageGenerationOutputSpecification,
      required: false
    }
  )
  @Type(() => AiModelImageGenerationOutputSpecification)
  @ValidateNested()
  @IsOptional()
  @Expose()
  readonly output?: AiModelImageGenerationOutputSpecification;

  @ApiPropertyOptional(
    {
      ...formParametersSchema,
      description: "Model-specific generation parameter schema following the shared form-parameters JSON Schema contract; each input property may declare an optional \"semantics\" object with a canonical \"role\".",
      type: "object",
      properties:
        {
          properties:
            {
              type: "object",
              description: "Map of input parameter names to their Draft-07 JSON Schema definitions",
              additionalProperties:
                {
                  type: "object",
                  additionalProperties: true,
                  properties:
                    {
                      semantics: { $ref: getSchemaPath(GenerationParameterSemantics) }
                    }
                }
            }
        }
    }
  )
  @IsObject()
  @Transform(jsonTransform)
  @IsOptional()
  @Expose()
  readonly parameters?: Json;

}

@ApiSchema({ description: "Modality-specific technical specifications declared for an AI model" })
export class AiModelSpecifications
{

  constructor(imageGeneration?: AiModelImageGenerationSpecification)
  {
    this.imageGeneration = imageGeneration;
  }

  @ApiProperty(
    {
      description: "Image generation specification",
      type: AiModelImageGenerationSpecification,
      required: false
    }
  )
  @Type(() => AiModelImageGenerationSpecification)
  @ValidateNested()
  @IsOptional()
  @Expose()
  readonly imageGeneration?: AiModelImageGenerationSpecification;

}

@ApiSchema({ description: "An AI model declared by an extension" })
export class AiModel
{

  constructor(technicalId: string, name: string, comment: string | undefined, modalities: AiModelModality[], specifications?: AiModelSpecifications)
  {
    this.technicalId = technicalId;
    this.name = name;
    this.comment = comment;
    this.modalities = modalities;
    this.specifications = specifications;
  }

  @ApiProperty(
    {
      ...aiModelTechnicalIdSchema,
      description: "The model technical identifier, unique within the extension",
      type: "string",
      required: true,
      example: "ggml-org/gemma-4-E2B-it-GGUF:Q8_0"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l128)
  @Matches(technicalVeryLongRelaxedPattern)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly technicalId: string;

  @ApiProperty(
    {
      description: "The model display name",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l256,
      required: true,
      example: "Gemma 4 E2B"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l256)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly name: string;

  @ApiProperty(
    {
      description: "The model comment",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l1k,
      required: false,
      example: "Vision model used for captioning"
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
      description: "The task modalities the AI model is compatible with",
      enum: AiModelModality,
      enumName: "AiModelModality",
      isArray: true,
      minItems: 1,
      required: true,
      example: [ AiModelModality.ImageEmbeddings, AiModelModality.TextEmbeddings ]
    }
  )
  @IsArray()
  @IsEnum(AiModelModality, { each: true })
  @ArrayMinSize(1)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly modalities: AiModelModality[];

  @ApiProperty(
    {
      description: "Modality-specific technical specifications for the AI model",
      type: AiModelSpecifications,
      required: false
    }
  )
  @Type(() => AiModelSpecifications)
  @ValidateNested()
  @IsOptional()
  @Expose()
  readonly specifications?: AiModelSpecifications;

}

@ApiSchema({ description: "An AI model declared by an extension, with its owner and declaration date" })
@ApiExtraModels(AiModel)
export class ExtensionAiModel extends AiModel
{

  // The maximum number of AI models an extension can declare
  static readonly PER_EXTENSION_AI_MODEL_MAXIMUM = 256;

  constructor(extensionId: ExtensionIdType, technicalId: string, name: string, comment: string | undefined, modalities: AiModelModality[], creationDate: number, specifications?: AiModelSpecifications)
  {
    super(technicalId, name, comment, modalities, specifications);
    this.extensionId = extensionId;
    this.creationDate = creationDate;
  }

  @ApiProperty(
    {
      ...extensionIdSchema,
      description: "The identifier of the extension which declared the model",
      type: "string",
      required: true
    }
  )
  @IsString()
  @Matches(extensionIdPattern)
  @IsDefined()
  @Expose()
  readonly extensionId: ExtensionIdType;

  @ApiProperty(
    {
      description: "The date of the declaration",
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

}

@ApiSchema({ description: "A basis instruction for computing with an AI model" })
export class BasisInstruction
{

  constructor(aiModelTechnicalId: string, isAuto: boolean, enabled: boolean)
  {
    this.aiModelTechnicalId = aiModelTechnicalId;
    this.isAuto = isAuto;
    this.enabled = enabled;
  }

  @ApiProperty(
    {
      ...aiModelTechnicalIdSchema,
      description: "The technical identifier of the AI model to use",
      type: "string",
      required: true,
      example: "ggml-org/gemma-4-E2B-it-GGUF:Q8_0"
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
      description: "Whether the instruction should run automatically on image indexing",
      type: Boolean,
      required: true,
      example: true
    }
  )
  @IsBoolean()
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly isAuto: boolean;

  @ApiProperty(
    {
      description: "Whether this instruction is active",
      type: Boolean,
      required: true,
      example: true
    }
  )
  @IsBoolean()
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly enabled: boolean;

}

@ApiSchema({ description: "An instruction based on a natural language question submitted to an AI model" })
export class QuestionInstruction extends BasisInstruction
{

  constructor(aiModelTechnicalId: string, question: string, isAuto: boolean, enabled: boolean)
  {
    super(aiModelTechnicalId, isAuto, enabled);
    this.question = question;
  }

  @ApiProperty(
    {
      description: "The question submitted to the AI model to produce the caption or the eligible tags",
      type: String,
      minLength: 1,
      maxLength: FieldLengths.l1k,
      required: true,
      example: "Describe this image in one sentence"
    }
  )
  @IsString()
  @MinLength(1)
  @MaxLength(FieldLengths.l1k)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly question: string;

}

@ApiSchema({ description: "An instruction for computing captions with an AI model" })
export class CaptionInstruction extends QuestionInstruction
{

  // The maximum number of captions an extension can declare
  static readonly PER_EXTENSION_CAPTIONS_MAXIMUM = 256;

  constructor(aiModelTechnicalId: string, question: string, enabled: boolean, isAuto: boolean)
  {
    super(aiModelTechnicalId, question, isAuto, enabled);
  }

}

@ApiSchema({ description: "An instruction for computing eligible tags with an AI model" })
export class EligibleTagsInstruction extends QuestionInstruction
{

  // The maximum number of eligible tags an extension can declare
  static readonly PER_EXTENSION_ELIGIBLE_TAGS_MAXIMUM = 256;

  // The maximum number of eligible tags
  static readonly PER_EXTENSION_TAGS_MAXIMUM = 1_024;

  constructor(aiModelTechnicalId: string, question: string, enabled: boolean, isAuto: boolean, tags: ImageTag[])
  {
    super(aiModelTechnicalId, question, isAuto, enabled);
    this.tags = tags;
  }

  @ApiProperty(
    {
      ...technicalShortRelaxedSchema,
      description: "The candidate tags the AI model picks from",
      type: [ String ],
      minItems: 1,
      maxItems: EligibleTagsInstruction.PER_EXTENSION_TAGS_MAXIMUM,
      required: true,
      example: [ "portrait", "landscape", "night" ]
    }
  )
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(FieldLengths.l64, { each: true })
  @Matches(technicalShortRelaxedPattern, undefined, { each: true })
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly tags: ImageTag[];

}

@ApiSchema({ description: "An instruction for computing embeddings with an AI model" })
export class EmbeddingInstruction extends BasisInstruction
{

  // The maximum number of embedding instructions an extension can declare
  static readonly PER_EXTENSION_EMBEDDING_INSTRUCTIONS_MAXIMUM = 256;

  constructor(aiModelTechnicalId: string, enabled: boolean, isAuto: boolean)
  {
    super(aiModelTechnicalId, isAuto, enabled);
  }

}

@ApiSchema({ description: "The supporting extensions of a capability" })
export class ConfigurationCapability
{

  constructor(capability: ManifestCapability, extensionIds: ExtensionIdType[])
  {
    this.capability = capability;
    this.extensionIds = extensionIds;
  }

  @ApiProperty(
    {
      description: "The capability",
      type: ManifestCapability,
      required: true
    }
  )
  @Type(() => ManifestCapability)
  @Expose()
  readonly capability: ManifestCapability;

  @ApiProperty(
    {
      description: "The extensions which support the capability",
      type: String,
      isArray: true,
      required: true,
      pattern: extensionIdPattern
    }
  )
  @IsString({ each: true })
  @IsArray()
  @Expose()
  readonly extensionIds: ExtensionIdType[];

}

@ApiSchema({ description: "The definition of an extension command" })
export class ConfigurationExtensionCommand
{

  constructor(extensionId: ExtensionIdType, command: ManifestExtensionCommand)
  {
    this.extensionId = extensionId;
    this.command = command;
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
      description: "A command of the extension",
      type: ManifestExtensionCommand,
      required: true
    }
  )
  @Type(() => ManifestExtensionCommand)
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly command: ManifestExtensionCommand;

}

@ApiSchema({ description: "The extensions' configuration in respect of their capabilities and commands" })
export class ExtensionsConfiguration
{

  constructor(capabilities: ConfigurationCapability[], commands: ConfigurationExtensionCommand[])
  {
    this.capabilities = capabilities;
    this.commands = commands;
  }

  @ApiProperty(
    {
      description: "The capabilities",
      type: ConfigurationCapability,
      isArray: true,
      required: true
    }
  )
  @Type(() => ConfigurationCapability)
  @IsArray()
  @ValidateNested({ each: true })
  @Expose()
  readonly capabilities: ConfigurationCapability[];

  @ApiProperty(
    {
      description: "The commands",
      type: ConfigurationExtensionCommand,
      isArray: true,
      required: true
    }
  )
  @Type(() => ConfigurationExtensionCommand)
  @IsArray()
  @ValidateNested({ each: true })
  @Expose()
  readonly commands: ConfigurationExtensionCommand[];

}

@ApiSchema({ description: "A pair of command parameters and search parameters" })
export class RunCommandParameters
{

  constructor(command: object, search: SearchParameters)
  {
    this.command = command;
    this.search = search;
  }

  @ApiProperty(
    {
      description: "The command parameters",
      type: Object,
      additionalProperties: true,
      required: false
    }
  )
  @IsObject()
  @Expose()
  readonly command?: object;

  @ApiProperty(
    {
      description: "The search parameters",
      type: SearchParameters,
      required: true
    }
  )
  @Type(() => SearchParameters)
  @ValidateNested()
  @IsDefined()
  @NotEquals(null)
  @Expose()
  readonly search: SearchParameters;

}
