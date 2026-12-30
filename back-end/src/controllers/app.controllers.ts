import HttpCodes from "http-codes";
import { headers, types } from "http-constants";
import { IsOptional } from "class-validator";
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Ip,
  Param,
  ParseArrayPipe,
  ParseBoolPipe,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  StreamableFile
} from "@nestjs/common";
import {
  ApiBody,
  ApiConsumes,
  ApiExcludeEndpoint,
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiProperty,
  ApiQuery,
  ApiResponse,
  ApiResponseOptions,
  ApiSecurity,
  ApiTags,
  getSchemaPath
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";

import { logger } from "../logger";
import {
  ApiScope,
  CheckPolicies,
  noSecurity,
  type PolicyContext,
  Public,
  RequestPolicyContext,
  withAllPolicies,
  withOneOfPolicies
} from "../app.guards";
import {
  AiModel,
  AiModelModality,
  aiModelTechnicalIdSchema,
  alphaNumericPlusPattern,
  ApiSecret,
  type ApiSecretIdType,
  ApiSecretSummary,
  ApiSecretType,
  ApplicationConfiguration,
  ApplicationMetadata,
  ApplicationSettings,
  applicationXGzipMimeType,
  AssetKind,
  attachmentUriSchema,
  CaptionInstruction,
  Collection,
  type CollectionIdType,
  CommandEntity,
  ComputedImageFormat,
  CreateGenerationJob,
  DiagnosticConcern,
  EligibleTagsInstruction,
  EmbeddingInstruction,
  Extension,
  ExtensionActivities,
  ExtensionActivity,
  ExtensionAiModel,
  ExtensionAndManual,
  ExtensionCategory,
  ExtensionDiagnostic,
  ExtensionGenerationOptions,
  ExtensionIdImageEmbeddingName,
  extensionIdSchema,
  type ExtensionIdType,
  ExtensionImageEmbeddings,
  ExtensionImageFeature,
  ExtensionImageFeatureName,
  ExtensionImageTag,
  ExtensionReport,
  ExtensionsConfiguration,
  ExtensionSettings,
  ExtensionState,
  FieldLengths,
  fileUrlSchema,
  generationAssetIdSchema,
  GenerationJob,
  GenerationJobCompletedReport,
  GenerationJobFailedReport,
  generationJobIdSchema,
  type GenerationJobIdType,
  GenerationJobProgressReport,
  type GenerationJobReport,
  GenerationJobReportKind,
  GenerationJobSearchResult,
  GenerationJobStatus,
  GenerationJobSubmit,
  GenerationRecipe,
  Image,
  ImageDistance,
  ImageDistances,
  ImageEmbedding,
  ImageFeature,
  ImageFormat,
  imageIdSchema,
  type ImageIdType,
  ImageMediaUrl,
  ImageMetadata,
  ImageReferences,
  ImageResizeRender,
  ImageTag,
  integerIdSchema,
  Json,
  KeyedDiagnostic,
  ManifestCapabilityId,
  MarketplaceExtension,
  MarketplaceExtensionDetails,
  NumericRange,
  Report,
  Repository,
  RepositoryActivities,
  RepositoryActivity,
  repositoryIdSchema,
  type RepositoryIdType,
  RepositoryList,
  RepositoryLocationType,
  RepositoryMode,
  RunCommandParameters,
  SearchFeaturesResult,
  SearchFilter,
  SearchImageIdResult,
  SearchImageResult,
  SearchImageSummaryResult,
  SearchMediaUrlResult,
  SearchParameters,
  SearchTagsResult,
  technicalLongRelaxedSchema,
  technicalSchema
} from "../dtos/app.dtos";
import {
  AdministrationService,
  ApiSecretService,
  CollectionService,
  ExtensionAiModelService,
  ExtensionReportService,
  ExtensionService,
  ExtensionSettingsService,
  GenerationService,
  ImageAttachmentService,
  ImageService,
  MarketplaceService,
  MiscellaneousService,
  RepositoryService,
  SettingsService
} from "../services/app.service";
import {
  ArrayValidationPipe,
  DeepObjectPipeTransform,
  DiscriminatedUnionValidationPipe,
  exceptionFactory,
  validationPipeFactory
} from "./app.pipes";
import {
  applicationGzipMimeType,
  binarySchemaWithMaxLength,
  computeControllerPath,
  DeepObjectApiQuery,
  imageContent,
  imageSupportedMimeTypes
} from "./tech.controllers";


const { CREATED, NO_CONTENT, OK } = HttpCodes;

export { validationPipeFactory };


const noContentApiResponseOptions: ApiResponseOptions =
  {
    status: NO_CONTENT,
    description: "No content"
  };


function checkExtensionOwnership(policyContext: PolicyContext, id: string)
{
  if (policyContext.extensionId !== undefined && policyContext.extensionId !== id)
  {
    throw new ForbiddenException("Mismatching API secret and extension identifiers");
  }
}

const miscellaneousResourceName: string = "miscellaneous";

/**
 * Gather all the web services which cannot be declared in other resources.
 */
@ApiTags(miscellaneousResourceName)
@Controller(computeControllerPath(miscellaneousResourceName))
export class MiscellaneousController
{

  constructor(private readonly service: MiscellaneousService)
  {
    logger.debug("Instantiating a MiscellaneousController");
  }

  @Get("ping")
  @Public()
  @ApiSecurity(noSecurity)
  @ApiOperation(
    {
      summary: "Pings the service",
      description: "Enables to check that the service is accessible."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The response, which should be 'pong'",
      type: String
    }
  )
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  ping(@Req() request: Request, @Ip() ipAddress: string): string
  {
    return this.service.ping(request, ipAddress);
  }

  @Get("test")
  @ApiExcludeEndpoint()
  @ApiOperation(
    {
      summary: "Runs a test",
      description: "This endpoint is for experimentation only."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The response",
      type: String
    }
  )
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  async test(): Promise<string>
  {
    return await this.service.test();
  }

  @Get("configuration")
  @ApiOperation(
    {
      summary: "Gets the application configuration",
      description: "Returns all the application configuration details."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The configuration",
      type: ApplicationConfiguration
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ConfigurationRead ]))
  async getConfiguration(): Promise<ApplicationConfiguration>
  {
    return this.service.getConfiguration();
  }

}

const administrationResourceName: string = "administration";

/**
 * Administers the application.
 */
@ApiTags(administrationResourceName)
@Controller(computeControllerPath(administrationResourceName))
@CheckPolicies(withOneOfPolicies([ ApiScope.Administration ]))
@ApiConsumes(types.json)
@ApiProduces(types.json)
export class AdministrationController
{

  constructor(private readonly administrationService: AdministrationService)
  {
    logger.debug("Instantiating an AdministrationController");
  }

  @Put("migrateDatabase")
  @ApiOperation(
    {
      summary: "Migrates the database",
      description: "Runs the migration scripts on the database."
    }
  )
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  async migrateDatabase(): Promise<void>
  {
    return await this.administrationService.migrateDatabase();
  }

}

const settingsResourceName: string = "settings";

/**
 * Manages the application settings.
 */
@ApiTags(settingsResourceName)
@Controller(computeControllerPath(settingsResourceName))
@ApiConsumes(types.json)
@ApiProduces(types.json)
export class SettingsController
{

  constructor(private readonly settingsService: SettingsService)
  {
    logger.debug("Instantiating a SettingsController");
  }

  @Get("get")
  @ApiOperation(
    {
      summary: "Gets all the settings",
      description: "Returns all the application settings."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The settings",
      type: ApplicationSettings
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.SettingsRead ]))
  async get(): Promise<ApplicationSettings>
  {
    return await this.settingsService.get();
  }

  @Put("set")
  @ApiOperation(
    {
      summary: "Sets all the settings",
      description: "This enables to tune the application settings."
    }
  )
  @ApiBody({ description: "The settings", type: ApplicationSettings, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The settings",
      type: ApplicationSettings
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.SettingsWrite ]))
  async set(@Body() settings: ApplicationSettings): Promise<ApplicationSettings>
  {
    return await this.settingsService.set(settings);
  }

}

const apiSecretResourceName: string = "apiSecret";

/**
 * Manages the API secrets.
 */
@ApiTags(apiSecretResourceName)
@Controller(computeControllerPath(apiSecretResourceName))
@ApiConsumes(types.json)
@ApiProduces(types.json)
export class ApiSecretController
{

  constructor(private readonly apiSecretService: ApiSecretService)
  {
    logger.debug("Instantiating an ApiSecretController");
  }

  @Get("list")
  @ApiOperation(
    {
      summary: "Lists all API secrets",
      description: "Returns all available API secrets without their values."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The list of all API secrets",
      type: ApiSecretSummary,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ApiSecretList ]))
  async list(): Promise<ApiSecretSummary[]>
  {
    return await this.apiSecretService.list();
  }

  @Post("create")
  @ApiOperation(
    {
      summary: "Creates an API secret",
      description: "Declares a new API secret with the provided metadata."
    }
  )
  @ApiQuery({
    name: "name",
    description: "The API secret name",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l128,
    required: true,
    example: "My key"
  })
  @ApiQuery({
    name: "type",
    description: "The API secret type",
    enum: ApiSecretType,
    enumName: "ApiSecretType",
    required: true,
    example: ApiSecretType.Key
  })
  @ApiQuery({
    name: "expirationDate",
    description: "The expiration date",
    type: "integer",
    format: "int64",
    minimum: 0,
    required: false,
    example: 1760890442560
  })
  @ApiQuery({
    name: "comment",
    description: "A comment about the API secret",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l1k,
    required: false,
    example: "For the xxx application"
  })
  @ApiQuery({
    name: "scope",
    description: "The API secret scope",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l64,
    required: false,
    example: "image:read,repository:read"
  })
  @ApiResponse(
    {
      status: CREATED,
      description: "The created API secret with its scope and value",
      type: ApiSecret
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ApiSecretWrite ]))
  async create(@Query("type") type: string, @Query("name") name: string, @Query("expirationDate") expirationDate?: number, @Query("comment") comment?: string, @Query("scope") scope?: string): Promise<ApiSecret>
  {
    return await this.apiSecretService.create(type, name, expirationDate, comment, scope);
  }

  @Get(":id/get")
  @ApiOperation(
    {
      summary: "Gets an API secret",
      description: "Returns the details about an API secret."
    }
  )
  @ApiParam({
    name: "id",
    description: "The API secret identifier",
    schema: integerIdSchema,
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The API secret",
      type: ApiSecret
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ApiSecretRead ]))
  async get(@Param("id") id: ApiSecretIdType): Promise<ApiSecret>
  {
    return await this.apiSecretService.get(id);
  }

  @Delete(":id/delete")
  @ApiOperation(
    {
      summary: "Deletes an API secret",
      description: "Once deleted, it cannot be used anymore."
    }
  )
  @ApiParam({
    name: "id",
    description: "The API secret identifier",
    schema: integerIdSchema,
    required: true
  })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ApiSecretWrite ]))
  async delete(@Param("id") id: ApiSecretIdType): Promise<void>
  {
    return await this.apiSecretService.delete(id);
  }

}

const extensionResourceName: string = "extension";

/**
 * Manages the application extensions.
 */
@ApiTags(extensionResourceName)
@Controller(computeControllerPath(extensionResourceName))
@CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionWrite, ApiScope.ExtensionRead ]))
@ApiConsumes(types.json)
@ApiProduces(types.json)
export class ExtensionController
{

  constructor(private readonly extensionService: ExtensionService, private readonly extensionSettingsService: ExtensionSettingsService, private readonly extensionAiModelService: ExtensionAiModelService, private readonly extensionReportService: ExtensionReportService)
  {
    logger.debug("Instantiating an ExtensionController");
  }

  @Get("getConfiguration")
  @ApiOperation(
    {
      summary: "Provides the extensions configuration",
      description: "Returns the details in terms of all installed extensions capabilities, i.e. what they can offer, and the command they offer."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The extensions configuration",
      type: ExtensionsConfiguration
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionRead ]))
  async getConfiguration(): Promise<ExtensionsConfiguration>
  {
    return await this.extensionService.getConfiguration();
  }

  @Get("list")
  @ApiOperation(
    {
      summary: "Lists extensions",
      description: "Returns all installed extensions matching the search criteria."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The extensions matching the search criteria",
      type: Extension,
      isArray: true
    }
  )
  @ApiQuery({
    name: "search",
    description: "A case-insensitive search applied to the extension identifier, name, description, and author",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l128,
    required: false
  })
  @ApiQuery({
    name: "category",
    description: "The categories the extension should belong to",
    schema: {
      type: "array",
      minItems: 1,
      maxItems: Object.keys(ExtensionCategory).length,
      items: {
        $ref: getSchemaPath("ExtensionCategory")
      }
    },
    required: false
  })
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionRead ]))
  async list(
    @Query("search") search?: string,
    @Query("category", new ParseArrayPipe({
      items: String,
      optional: true
    })) categories?: ExtensionCategory | ExtensionCategory[]
  ): Promise<Extension[]>
  {
    return await this.extensionService.list(search, categories === undefined ? undefined : Array.isArray(categories) ? categories : [ categories ]);
  }

  @Get("activities")
  @ApiOperation(
    {
      summary: "Indicates the extension activities",
      description: "Returns all the installed and active extensions activities."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The list of all installed and active extensions activities",
      type: ExtensionActivity,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionRead ]))
  async activities(): Promise<ExtensionActivities>
  {
    return await this.extensionService.activities();
  }

  @Get(":id/get")
  @ApiOperation(
    {
      summary: "Gets an extension",
      description: "Returns the details about an extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The extension details and its manual",
      type: ExtensionAndManual
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionRead ]))
  async get(@Param("id") id: ExtensionIdType): Promise<ExtensionAndManual>
  {
    return await this.extensionService.get(id);
  }

  @Post("install")
  @ApiOperation(
    {
      summary: "Installs an extension",
      description: "Analyzes the extension and installs it."
    }
  )
  @ApiConsumes(types.zip, applicationGzipMimeType, applicationXGzipMimeType)
  @ApiQuery({
    name: "state",
    description: "Whether the extension should be started",
    enum: ExtensionState,
    enumName: "ExtensionState",
    required: true
  })
  @ApiQuery({
    name: "asUnpacked",
    description: "Whether the extension should be installed in the unpacked directory",
    type: Boolean,
    required: true
  })
  @ApiBody({
    description: "The extension archive",
    schema: binarySchemaWithMaxLength(Extension.ARCHIVE_MAXIMUM_BINARY_WEIGHT_IN_BYTES),
    required: true
  })
  @ApiResponse(
    {
      status: CREATED,
      description: "The extension",
      type: Extension
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionWrite ]))
  async install(@Query("state") state: ExtensionState, @Query("asUnpacked") asUnpacked: boolean, @Body() archive: Buffer): Promise<Extension>
  {
    return await this.extensionService.installOrUpdate(undefined, archive, state, asUnpacked, true);
  }

  @Put(":id/update")
  @ApiOperation(
    {
      summary: "Updates an extension",
      description: "Analyzes the extension and updates it."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiQuery({
    name: "state",
    description: "The state to apply to the extension after updating",
    enum: ExtensionState,
    enumName: "ExtensionState",
    required: false
  })
  @ApiConsumes(types.zip, applicationGzipMimeType, applicationXGzipMimeType)
  @ApiBody({
    description: "The extension archive",
    schema: binarySchemaWithMaxLength(Extension.ARCHIVE_MAXIMUM_BINARY_WEIGHT_IN_BYTES),
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The updated extension",
      type: Extension
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionWrite ]))
  async update(@Param("id") id: ExtensionIdType, @Query("state") state: ExtensionState | undefined, @Body() archive: Buffer): Promise<Extension>
  {
    return await this.extensionService.installOrUpdate(id, archive, state, false, true);
  }

  @Delete(":id/uninstall")
  @ApiOperation(
    {
      summary: "Uninstalls an extension",
      description: "Stops the extension and uninstalls it."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionWrite ]))
  async uninstall(@Param("id") id: ExtensionIdType): Promise<void>
  {
    return await this.extensionService.uninstall(id, true);
  }

  @Put(":id/compile")
  @ApiOperation({
    summary: "Compiles an extension",
    description: "Compiles an unpacked extension."
  })
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionWrite ]))
  async compile(@Param("id") id: ExtensionIdType): Promise<void>
  {
    return await this.extensionService.compile(id, true);
  }

  @Put(":id/changeState")
  @ApiOperation(
    {
      summary: "Changes the state of an extension",
      description: "Depending on the state, the extension will be stopped or started."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiQuery({
    name: "state",
    description: "The new state to apply",
    enum: ExtensionState,
    enumName: "ExtensionState",
    required: true
  })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionManage ]))
  async changeState(@Param("id") id: ExtensionIdType, @Query("state") state: ExtensionState): Promise<void>
  {
    return await this.extensionService.changeState(id, state);
  }

  @Get(":id/getSettings")
  @ApiOperation(
    {
      summary: "Gets an extension settings",
      description: "Returns the settings of an extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The extension settings",
      type: ExtensionSettings
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionSettingsRead ]))
  async getSettings(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType): Promise<ExtensionSettings>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionSettingsService.getSettings(id);
  }

  @Put(":id/setSettings")
  @ApiOperation(
    {
      summary: "Sets an extension settings",
      description: "Defines the settings of an extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiBody({
    description: "The extension settings",
    type: ExtensionSettings,
    // schema: { $ref: getSchemaPath(ExtensionSettings) },
    // encoding:{"dummy": {contentType: "application/json"}},
    required: true
  })
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionSettingsWrite ]))
  async setSettings(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Body() settings: ExtensionSettings): Promise<void>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionSettingsService.setSettings(id, settings);
  }

  @Put(":id/resetSettings")
  @ApiOperation(
    {
      summary: "Resets the settings of an extension",
      description: "Reverts the settings of an extension to its default value."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The extension settings",
      type: ExtensionSettings
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionSettingsWrite ]))
  async resetSettings(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType): Promise<ExtensionSettings>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionSettingsService.resetSettings(id);
  }

  @Get("listAiModels")
  @ApiOperation(
    {
      summary: "Lists the AI models declared by all extensions",
      description: "Returns the AI models declared by all installed extensions."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The extension AI models",
      type: ExtensionAiModel,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionAiModelsRead ]))
  async listAiModels(): Promise<ExtensionAiModel[]>
  {
    return await this.extensionAiModelService.listAiModels();
  }

  @Put(":id/setAiModels")
  @ApiOperation(
    {
      summary: "Sets the AI models declared for an extension",
      description: "Overwrites the AI models previously declared for an extension and returns them. An empty array clears them."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiBody({
    description: "The AI models declared for the extension",
    schema:
      {
        type: "array",
        items: { $ref: getSchemaPath(AiModel) },
        minItems: 0,
        maxItems: ExtensionAiModel.PER_EXTENSION_AI_MODEL_MAXIMUM
      },
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The extension AI models stored after the overwrite",
      type: ExtensionAiModel,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionAiModelsWrite ]))
  async setAiModels(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Body(new ParseArrayPipe({
    items: AiModel, exceptionFactory
  })) models: AiModel[]): Promise<ExtensionAiModel[]>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionAiModelService.setAiModels(id, models);
  }

  @Put(":id/declareAiModels")
  @ApiOperation(
    {
      summary: "Requests an extension to declare its AI models",
      description: "Sends a declaration request to an extension so it can discover and register its available AI models, and returns the declared AI models."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The declared extension AI models",
      type: ExtensionAiModel,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionManage ]))
  async declareAiModels(@Param("id") id: ExtensionIdType): Promise<ExtensionAiModel[]>
  {
    return await this.extensionAiModelService.declareAiModels(id);
  }

  @Get("listReports")
  @ApiOperation(
    {
      summary: "Lists the runtime reports reported by all extensions",
      description: "Returns the runtime reports reported by all enabled extensions."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The runtime reports reported by extensions",
      type: ExtensionReport,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionReportRead ]))
  async listReports(): Promise<ExtensionReport[]>
  {
    return await this.extensionReportService.listReports();
  }

  @Put(":id/setReport")
  @ApiOperation(
    {
      summary: "Sets the runtime report for an extension",
      description: "Overwrites the runtime information and report-origin diagnostics for an extension, leaving execution-origin diagnostics untouched."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiBody(
    {
      description: "The extension runtime report",
      type: Report,
      required: true
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The updated runtime report for the extension",
      type: ExtensionReport
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionReportWrite ]))
  async setReport(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Body() report: Report): Promise<ExtensionReport>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionReportService.setReport(id, report);
  }

  @Put(":id/addDiagnostics")
  @ApiExtraModels(KeyedDiagnostic)
  @ApiOperation(
    {
      summary: "Adds execution diagnostics for an extension",
      description: "Adds execution-origin diagnostics for an extension, updating existing entries with a matching key in place, and returns all execution diagnostics for the extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiBody(
    {
      description: "The execution diagnostics to add for the extension",
      schema:
        {
          type: "array",
          items: { $ref: getSchemaPath(KeyedDiagnostic) },
          minItems: 1,
          maxItems: ExtensionDiagnostic.PER_EXTENSION_EXECUTION_DIAGNOSTICS_MAXIMUM
        },
      required: true
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The updated execution diagnostics stored for the extension",
      type: ExtensionDiagnostic,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionReportWrite ]))
  async addDiagnostics(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Body(new ParseArrayPipe({
    items: KeyedDiagnostic, exceptionFactory
  })) diagnostics: KeyedDiagnostic[]): Promise<ExtensionDiagnostic[]>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionReportService.addDiagnostics(id, diagnostics);
  }

  @Delete(":id/deleteDiagnostics")
  @ApiOperation(
    {
      summary: "Deletes execution diagnostics for an extension",
      description: "Removes execution-origin diagnostics previously added by an extension, optionally filtered by key and/or concern."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiQuery(
    {
      name: "key",
      description: "The diagnostic key to remove",
      schema: technicalLongRelaxedSchema,
      required: false
    }
  )
  @ApiQuery(
    {
      name: "concern",
      description: "The diagnostic concern to remove",
      enum: DiagnosticConcern,
      enumName: "DiagnosticConcern",
      required: false
    }
  )
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionReportWrite ]))
  async deleteDiagnostics(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Query("key") key?: string, @Query("concern") concern?: DiagnosticConcern): Promise<void>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionReportService.deleteDiagnostics(id, key, concern);
  }

  @Put(":id/assess")
  @ApiOperation(
    {
      summary: "Requests an extension to reassess its health and report",
      description: "Sends an assessment request to an extension so it can re-evaluate its runtime status and publish a fresh report, and returns the updated report."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The updated runtime report for the extension",
      type: ExtensionReport
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionManage ]))
  async assess(@Param("id") id: ExtensionIdType): Promise<ExtensionReport>
  {
    return await this.extensionReportService.assess(id);
  }

  @Get(":id/getCaptionInstructions")
  @ApiOperation(
    {
      summary: "Gets the caption instructions for an extension",
      description: "Returns the caption instructions declared for an extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The caption instructions for the extension",
      type: CaptionInstruction,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionSettingsRead ]))
  async getCaptionInstructions(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType): Promise<CaptionInstruction[]>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionAiModelService.getCaptionInstructions(id);
  }

  @Put(":id/setCaptionInstructions")
  @ApiOperation(
    {
      summary: "Sets the caption instructions for an extension",
      description: "Overwrites the caption instructions declared for an extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiBody({
    description: "The caption instructions for the extension",
    schema:
      {
        type: "array",
        items: { $ref: getSchemaPath(CaptionInstruction) },
        minItems: 0,
        maxItems: CaptionInstruction.PER_EXTENSION_CAPTIONS_MAXIMUM
      },
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The caption instructions for the extension",
      type: CaptionInstruction,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionSettingsWrite ]))
  async setCaptionInstructions(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Body(new ParseArrayPipe({
    items: CaptionInstruction, exceptionFactory
  })) captionInstructions: CaptionInstruction[]): Promise<CaptionInstruction[]>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionAiModelService.setCaptionInstructions(id, captionInstructions);
  }

  @Get(":id/getEligibleTagsInstructions")
  @ApiOperation(
    {
      summary: "Gets the eligible tags instructions for an extension",
      description: "Returns the eligible tags instructions declared for an extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The eligible tags instructions for the extension",
      type: EligibleTagsInstruction,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionSettingsRead ]))
  async getEligibleTagsInstructions(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType): Promise<EligibleTagsInstruction[]>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionAiModelService.getEligibleTagsInstructions(id);
  }

  @Put(":id/setEligibleTagsInstructions")
  @ApiOperation(
    {
      summary: "Sets the eligible tags instructions for an extension",
      description: "Overwrites the eligible tags instructions declared for an extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiBody({
    description: "The eligible tags instructions for the extension",
    schema:
      {
        type: "array",
        items: { $ref: getSchemaPath(EligibleTagsInstruction) },
        minItems: 0,
        maxItems: EligibleTagsInstruction.PER_EXTENSION_ELIGIBLE_TAGS_MAXIMUM
      },
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The eligible tags instructions for the extension",
      type: EligibleTagsInstruction,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionSettingsWrite ]))
  async setEligibleTagsInstructions(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Body(new ParseArrayPipe({
    items: EligibleTagsInstruction, exceptionFactory
  })) eligibleTagsInstructions: EligibleTagsInstruction[]): Promise<EligibleTagsInstruction[]>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionAiModelService.setEligibleTagsInstructions(id, eligibleTagsInstructions);
  }

  @Get(":id/getEmbeddingInstructions")
  @ApiOperation(
    {
      summary: "Gets the embedding instructions for an extension",
      description: "Returns the embedding instructions declared for an extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The embedding instructions for the extension",
      type: EmbeddingInstruction,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionSettingsRead ]))
  async getEmbeddingInstructions(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType): Promise<EmbeddingInstruction[]>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionAiModelService.getEmbeddingInstructions(id);
  }

  @Put(":id/setEmbeddingInstructions")
  @ApiOperation(
    {
      summary: "Sets the embedding instructions for an extension",
      description: "Overwrites the embedding instructions declared for an extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiBody({
    description: "The embedding instructions for the extension",
    schema:
      {
        type: "array",
        items: { $ref: getSchemaPath(EmbeddingInstruction) },
        minItems: 0,
        maxItems: EmbeddingInstruction.PER_EXTENSION_EMBEDDING_INSTRUCTIONS_MAXIMUM
      },
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The embedding instructions for the extension",
      type: EmbeddingInstruction,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionSettingsWrite ]))
  async setEmbeddingInstructions(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Body(new ParseArrayPipe({
    items: EmbeddingInstruction, exceptionFactory
  })) embeddingInstructions: EmbeddingInstruction[]): Promise<EmbeddingInstruction[]>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionAiModelService.setEmbeddingInstructions(id, embeddingInstructions);
  }

  @Put(":id/synchronize")
  @ApiOperation(
    {
      summary: "Synchronizes the images via an extension",
      description: "Iterates over all images available in the repositories and asks the extension to operate its work if the image is not indexed by it."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionManage ]))
  async synchronize(@Param("id") id: ExtensionIdType): Promise<void>
  {
    return await this.extensionService.synchronize(id);
  }

  @Put(":id/runProcessCommand")
  @ApiOperation(
    {
      summary: "Runs a command exposed by an extension, on the process",
      description: "Runs the command defined for the process, by triggering the relevant event to the extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiQuery({ name: "commandId", description: "The identifier of the command", type: String, required: true })
  @ApiBody(
    {
      description: "The command parameters",
      schema: {
        type: "object",
        additionalProperties: true
      },
      required: false
    }
  )
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionRun ]))
  async runProcessCommand(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Query("commandId") commandId: string, @Body() parameters: Record<string, any> | undefined): Promise<void>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionService.runCommand(CommandEntity.Process, id, commandId, parameters, undefined);
  }

  @Put(":id/runImageCommand")
  @ApiOperation(
    {
      summary: "Runs a command exposed by an extension, on images",
      description: "Runs the command specified for images, by triggering the relevant event to the extension to images matching search parameters."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiQuery({ name: "commandId", description: "The identifier of the command", type: String, required: true })
  @ApiBody({
    description: "The parameters containing the instructions for running the command",
    type: RunCommandParameters,
    required: true
  })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionRun ]))
  async runImageCommand(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Query("commandId") commandId: string, @Body() parameters: RunCommandParameters): Promise<void>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionService.runCommand(CommandEntity.Images, id, commandId, parameters.command, parameters.search);
  }

  @Put(":id/installChromeExtension")
  @ApiOperation(
    {
      summary: "Installs a Chrome extension",
      description: "It will only work provided the server is hosted by an Electron application."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiQuery({
    name: "chromeExtensionName",
    description: "The name of the Chrome extension, which should match with the content of its manifest file provided in the payload",
    minLength: 1,
    required: true
  })
  @ApiConsumes(types.zip, applicationGzipMimeType, applicationXGzipMimeType)
  @ApiBody({
    description: "The Chrome extension compressed tarball or zip archive",
    schema: binarySchemaWithMaxLength(Extension.CHROME_EXTENSION_MAXIMUM_BINARY_WEIGHT_IN_BYTES),
    required: true
  })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionChromeExtensionInstall ]))
  async installChromeExtension(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ExtensionIdType, @Query("chromeExtensionName") chromeExtensionName: string, @Body() archive: Buffer): Promise<void>
  {
    checkExtensionOwnership(policyContext, id);
    return await this.extensionService.installChromeExtension(id, chromeExtensionName, archive);
  }

  @Put("generate")
  @ApiOperation({
    summary: "Generates an extension",
    description: "Scaffolds an extension respecting a set of specifications."
  })
  @ApiQuery({
    name: "withPublicSdk",
    description: "Should the extension be dependent on the public extension SDK or the internal private one",
    required: true
  })
  @ApiProduces(types.zip)
  @Header(headers.response.CONTENT_TYPE, types.zip)
  @ApiResponse({
    status: OK,
    description: "A zip file of the generated extension",
    content: { [types.zip]: { schema: binarySchemaWithMaxLength(Extension.ARCHIVE_MAXIMUM_BINARY_WEIGHT_IN_BYTES) } }
  })
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionRead ]))
  async generate(@Query("withPublicSdk") withPublicSdk: boolean, @Body() options: ExtensionGenerationOptions): Promise<StreamableFile>
  {
    return await this.extensionService.generate(options, withPublicSdk);
  }

  @Put("build")
  @ApiOperation({
    summary: "Builds an extension",
    description: "Compiles and packages an extension from its source code."
  })
  @ApiConsumes(types.zip)
  @ApiBody({
    description: "The extension archive",
    schema: binarySchemaWithMaxLength(Extension.ARCHIVE_MAXIMUM_BINARY_WEIGHT_IN_BYTES),
    required: true
  })
  @ApiProduces(types.zip, applicationXGzipMimeType)
  @Header(headers.response.CONTENT_TYPE, types.zip)
  @ApiResponse({
    status: OK,
    description: "A zip file of the built extension",
    content: {
      [types.zip]: { schema: binarySchemaWithMaxLength(Extension.ARCHIVE_MAXIMUM_BINARY_WEIGHT_IN_BYTES) },
      [applicationXGzipMimeType]: { schema: binarySchemaWithMaxLength(Extension.ARCHIVE_MAXIMUM_BINARY_WEIGHT_IN_BYTES) }
    }
  })
  @CheckPolicies(withOneOfPolicies([ ApiScope.ExtensionRead ]))
  async build(@Body() archive: Buffer): Promise<StreamableFile>
  {
    return await this.extensionService.build(archive);
  }

}

const marketplaceResourceName: string = "marketplace";

/**
 * Manages the marketplace.
 */
@ApiTags(marketplaceResourceName)
@Controller(computeControllerPath(marketplaceResourceName))
@CheckPolicies(withOneOfPolicies([ ApiScope.MarketplaceWrite, ApiScope.MarketplaceRead ]))
@ApiConsumes(types.json)
@ApiProduces(types.json)
export class MarketplaceController
{

  constructor(private readonly marketplaceService: MarketplaceService)
  {
    logger.debug("Instantiating a MarketplaceController");
  }

  @Get("list")
  @ApiOperation(
    {
      summary: "Lists extensions",
      description: "Returns the extensions matching the search criteria."
    }
  )
  @ApiQuery({
    name: "search",
    description: "A case-insensitive search applied to the extension identifier, name, description, and author",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l128,
    required: false
  })
  @ApiQuery({
    name: "category",
    description: "The categories the extension should belong to",
    schema: {
      type: "array",
      minItems: 1,
      maxItems: Object.keys(ExtensionCategory).length,
      items: {
        $ref: getSchemaPath("ExtensionCategory")
      }
    },
    required: false
  })
  @ApiResponse(
    {
      status: OK,
      description: "The extensions matching the search criteria",
      type: MarketplaceExtension,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.MarketplaceRead ]))
  async list(@Query("search") search?: string, @Query("category", new ParseArrayPipe({
      items: String,
      optional: true
    })) categories?: ExtensionCategory | ExtensionCategory[]
  ): Promise<MarketplaceExtension[]>
  {
    return await this.marketplaceService.list(search, categories === undefined ? undefined : Array.isArray(categories) ? categories : [ categories ]);
  }

  @Get(":id/get")
  @ApiOperation(
    {
      summary: "Gets a marketplace extension",
      description: "Returns the manifest, icon and manual of an extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The extension manifest, icon and manual",
      type: MarketplaceExtensionDetails
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.MarketplaceRead ]))
  async get(@Param("id") id: ExtensionIdType): Promise<MarketplaceExtensionDetails>
  {
    return await this.marketplaceService.get(id);
  }

  @Post(":id/install")
  @ApiOperation(
    {
      summary: "Installs an extension",
      description: "Installs an extension and optionally starts it."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiQuery({
    name: "state",
    description: "Whether the extension should be started",
    enum: ExtensionState,
    enumName: "ExtensionState",
    required: true
  })
  @ApiResponse(
    {
      status: CREATED,
      description: "The installed extension",
      type: Extension
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.MarketplaceWrite ]))
  async install(@Param("id") id: ExtensionIdType, @Query("state") state: ExtensionState): Promise<Extension>
  {
    return await this.marketplaceService.install(id, state);
  }

  @Put(":id/update")
  @ApiOperation(
    {
      summary: "Updates an extension",
      description: "Updates an already installed extension."
    }
  )
  @ApiParam({ name: "id", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiQuery({
    name: "state",
    description: "The state to apply to the extension after updating",
    enum: ExtensionState,
    enumName: "ExtensionState",
    required: false
  })
  @ApiResponse(
    {
      status: OK,
      description: "The updated extension",
      type: Extension
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.MarketplaceWrite ]))
  async update(@Param("id") id: ExtensionIdType, @Query("state") state: ExtensionState | undefined): Promise<Extension>
  {
    return await this.marketplaceService.update(id, state);
  }

}


const repositoryResourceName: string = "repository";

/**
 * Manages the image repositories.
 */
@ApiTags(repositoryResourceName)
@Controller(computeControllerPath(repositoryResourceName))
@ApiConsumes(types.json)
@ApiProduces(types.json)
export class RepositoryController
{

  constructor(private readonly repositoryService: RepositoryService, private readonly imageService: ImageService)
  {
    logger.debug("Instantiating a RepositoryController");
  }

  @Get("list")
  @ApiOperation(
    {
      summary: "Lists repositories",
      description: "Lists all the declared repositories."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The list of all registered repositories",
      type: Repository,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryRead ]))
  async list(): Promise<RepositoryList>
  {
    return await this.repositoryService.list();
  }

  @Get(":id/get")
  @ApiOperation(
    {
      summary: "Gets a repository",
      description: "Returns a single repository."
    }
  )
  @ApiParam({ name: "id", description: "The repository identifier", schema: repositoryIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The repository",
      type: Repository
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryRead ]))
  async get(@Param("id") id: RepositoryIdType): Promise<Repository>
  {
    return await this.repositoryService.get(id);
  }

  @Post("create")
  @ApiOperation(
    {
      summary: "Creates a repository",
      description: "Declares a new repository."
    }
  )
  @ApiQuery({ name: "type", description: "The repository type", enum: RepositoryLocationType, required: true })
  @ApiQuery({
    name: "url",
    description: "The repository URL",
    schema: fileUrlSchema,
    required: true,
    example: "file:///Users/me/image/directory"
  })
  @ApiQuery({
    name: "name",
    description: "The repository name",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l128,
    required: true
  })
  @ApiQuery({
    name: "comment",
    description: "The repository comment",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l1k,
    required: false
  })
  @ApiQuery({
    name: "mode",
    description: "The operating mode of the repository",
    enum: RepositoryMode,
    enumName: "RepositoryMode",
    required: true
  })
  @ApiResponse(
    {
      status: CREATED,
      description: "The created repository",
      type: Repository
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryWrite ]))
  async create(@Query("type") type: RepositoryLocationType, @Query("url") url: string, @Query("name") name: string, @Query("comment") comment: string | undefined, @Query("mode") mode: RepositoryMode): Promise<Repository>
  {
    return await this.repositoryService.create(type, url, name, comment, mode, undefined);
  }

  @Put(":id/update")
  @ApiOperation(
    {
      summary: "Updates a repository",
      description: "Updates the name and comment of a repository."
    }
  )
  @ApiParam({ name: "id", description: "The repository identifier", schema: repositoryIdSchema, required: true })
  @ApiQuery({
    name: "name",
    description: "The repository name",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l128,
    required: false
  })
  @ApiQuery({
    name: "comment",
    description: "The repository comment",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l1k,
    required: false
  })
  @ApiResponse(
    {
      status: OK,
      description: "The updated repository",
      type: Repository
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryManage ]))
  async update(@Param("id") id: RepositoryIdType, @Query("name") name?: string, @Query("comment") comment?: string): Promise<Repository>
  {
    return await this.repositoryService.update(id, name, comment);
  }

  @Put("ensure")
  @ApiOperation(
    {
      summary: "Ensures a repository attached to an extension exists",
      description: "Ensures that a repository with type 'file' attached to the provided extension exists, and if not, creates it."
    }
  )
  @ApiQuery({
    name: "extensionId",
    description: "The identifier of the extension the repository is attached to",
    schema: extensionIdSchema,
    required: true
  })
  @ApiQuery({
    name: "name",
    description: "The repository name",
    type: String, minLength: 1,
    maxLength: FieldLengths.l128,
    required: true
  })
  @ApiQuery({
    name: "comment",
    description: "The repository comment",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l1k,
    required: false
  })
  @ApiResponse(
    {
      status: OK,
      description: "The already existing or newly created repository",
      type: Repository
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryEnsure ]))
  async ensure(@RequestPolicyContext() policyContext: PolicyContext, @Query("extensionId") extensionId: ExtensionIdType, @Query("name") name: string, @Query("comment") comment?: string): Promise<Repository>
  {
    checkExtensionOwnership(policyContext, extensionId);
    return await this.repositoryService.ensure(extensionId, name, comment);
  }

  @Put("startOrStop")
  @ApiOperation(
    {
      summary: "Starts or stop the repositories",
      description: "Starts all the repositories, resumes synchronization if necessary and starts watching them, or stops them."
    }
  )
  @ApiQuery({
    name: "isStart",
    description: "Whether the repositories should be started or stopped",
    type: Boolean
  })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryManage ]))
  async startOrStop(@Query("isStart", ParseBoolPipe) isStart: boolean): Promise<void>
  {
    return await this.repositoryService.startOrStopAll(isStart);
  }

  @Put(":id/synchronize")
  @ApiOperation(
    {
      summary: "Synchronizes a repository",
      description: "Synchronizes a repository against its back-end."
    }
  )
  @ApiParam({ name: "id", description: "The repository identifier", schema: repositoryIdSchema, required: true })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryManage ]))
  async synchronize(@Param("id") id: RepositoryIdType): Promise<void>
  {
    return await this.repositoryService.synchronize(id);
  }

  @Put(":id/setMode")
  @ApiOperation(
    {
      summary: "Sets the operating mode of a repository",
      description: "Changes the operating mode of a repository."
    }
  )
  @ApiParam({ name: "id", description: "The repository identifier", schema: repositoryIdSchema, required: true })
  @ApiQuery({
    name: "mode",
    description: "The operating mode to apply to the repository",
    enum: RepositoryMode,
    enumName: "RepositoryMode",
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The updated repository",
      type: Repository
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryManage ]))
  async setMode(@Param("id") id: RepositoryIdType, @Query("mode") mode: RepositoryMode): Promise<Repository>
  {
    return await this.repositoryService.setMode(id, mode);
  }

  @Delete(":id/delete")
  @ApiOperation(
    {
      summary: "Deletes a repository",
      description: "Deletes a repository along with all the images attached to it."
    }
  )
  @ApiParam({ name: "id", description: "The repository identifier", schema: repositoryIdSchema, required: true })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryWrite ]))
  async delete(@Param("id") id: RepositoryIdType): Promise<void>
  {
    const repository = await this.repositoryService.get(id);
    return await this.repositoryService.delete(repository);
  }

  @Get("activities")
  @ApiOperation(
    {
      summary: "Indicates the repositories activities",
      description: "Returns all the declared repositories activities."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The list of all registered repositories activities",
      type: RepositoryActivity,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryRead ]))
  async activities(): Promise<RepositoryActivities>
  {
    return await this.repositoryService.activities();
  }

  @Get("featureNames")
  @ApiOperation(
    {
      summary: "Gets all the feature names",
      description: "Returns the feature names of all images extensions."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The feature names for all extensions",
      type: ExtensionImageFeatureName,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryRead ]))
  async getFeatureNames(): Promise<ExtensionImageFeatureName []>
  {
    return await this.repositoryService.getFeatureNames();
  }

  @Get("tags")
  @ApiOperation(
    {
      summary: "Gets all the tags",
      description: "Returns the tags of all images extensions."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The tags for all extensions",
      type: ExtensionImageTag,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryRead ]))
  async getTags(): Promise<ExtensionImageTag []>
  {
    return await this.repositoryService.getTags();
  }

  @Get("embeddingsNames")
  @ApiOperation(
    {
      summary: "Gets all the embeddings identifiers and names",
      description: "Returns all the existing pairs of extension identifier and embedding name, restricted to the extensions with the 'image.embeddings' capability."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The existing pairs",
      type: ExtensionIdImageEmbeddingName,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryRead ]))
  async getEmbeddingsNames(): Promise<ExtensionIdImageEmbeddingName []>
  {
    return await this.repositoryService.getEmbeddingsNames();
  }

  @Get("getImageByUrl")
  @ApiOperation(
    {
      summary: "Gets an image from its URL",
      description: "Returns the details about an image."
    }
  )
  @ApiQuery({
    name: "url", description: "The image URL",
    schema: fileUrlSchema,
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The image details",
      type: Image
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryRead ]))
  async getImageByUrl(@Query("url") url: string): Promise<Image>
  {
    return await this.imageService.getImageByUrl(url);
  }

  @Put(":id/renameImage")
  @ApiOperation(
    {
      summary: "Renames an image",
      description: "Renames the file of an image in a repository."
    }
  )
  @ApiParam({ name: "id", description: "The repository identifier", schema: imageIdSchema, required: true })
  @ApiQuery({ name: "imageId", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({
    name: "nameWithoutExtension",
    description: "The new file name without the file extension",
    type: String,
    pattern: "^[^<>:,?\"*|/\\]+$",
    required: true,
    example: "nameWithoutExtension"
  })
  @ApiQuery({
    name: "relativeDirectoryPath",
    description: "The relative directory path within the repository that will host the image",
    type: String,
    pattern: "^[^<>:,?\"*|]+$",
    required: false,
    example: "relative/path"
  })
  @ApiResponse(
    {
      status: OK,
      description: "The image details",
      type: Image
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryWrite ]))
  async renameImage(@Param("id") id: RepositoryIdType, @Query("imageId") imageId: ImageIdType, @Query("nameWithoutExtension") nameWithoutExtension: string, @Query("relativeDirectoryPath") relativeDirectoryPath: string | undefined): Promise<Image>
  {
    return await this.repositoryService.renameImage(id, imageId, nameWithoutExtension, relativeDirectoryPath);
  }

  @Post(":id/storeImage")
  @ApiOperation(
    {
      summary: "Creates an image in the repository",
      description: "Declares an image in the repository and returns it."
    }
  )
  @ApiParam({ name: "id", description: "The repository identifier", schema: repositoryIdSchema, required: true })
  @ApiQuery({
    name: "nameWithoutExtension",
    description: "The image file name, without its extension",
    type: String,
    pattern: "^[^<>:,?\"*|/\\]+$",
    required: false,
    example: "nameWithoutExtension"
  })
  @ApiQuery({
    name: "relativeDirectoryPath",
    description: "The relative directory path within the repository that will host the image",
    type: String,
    pattern: "^[^<>:,?\"*|]+$",
    required: false,
    example: "relative/path"
  })
  @ApiExtraModels(ApplicationMetadata)
  @ApiQuery({
    name: "applicationMetadata",
    description: "The JSON string representing the application metadata",
    type: String,
    required: false
    // TODO: figure out why the JSON cannot be used properly by the generated OpenAPI client library along with the StringifiedJsonPipeTransform
    // explode: true,
    // style: "deepObject",
    // content: { [types.json]: { schema: { $ref: getSchemaPath(ApplicationMetadata) } } }
  })
  @ApiQuery({
    name: "parentId",
    description: "The identifier of the image parent image",
    schema: imageIdSchema,
    required: false
  })
  @ApiQuery({
    name: "sourceUrl",
    description: "The URL of the image source",
    schema: {
      type: "string",
      format: "uri",
      minLength: 8,
      maxLength: FieldLengths.l4k,
      example: "https://i.pinimg.com/736x/ff/6e/fc/ff6efca1dbea44c34bc18614a3cc5320.jpg"
    },
    required: false
  })
  @ApiQuery({
    name: "inceptionDate",
    description: "The moment when the image was incepted",
    type: "integer",
    format: "int64",
    minimum: 0,
    required: false,
    example: 17825836341234
  })
  @ApiConsumes(...imageSupportedMimeTypes)
  @ApiBody({
    description: "The image file",
    schema: binarySchemaWithMaxLength(Image.IMAGE_MAXIMUM_BINARY_WEIGHT_IN_BYTES),
    required: true
  })
  @ApiResponse(
    {
      status: CREATED,
      description: "The image details",
      type: Image
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.RepositoryStoreImage ]))
  @Throttle({ default: { ttl: 1_000, limit: 10 } })
  async storeImage(@Param("id") id: RepositoryIdType, @Query("nameWithoutExtension") nameWithoutExtension: string | undefined, @Query("relativeDirectoryPath") relativeDirectoryPath: string | undefined, @Query("applicationMetadata"/*, StringifiedJsonPipeTransform<ApplicationMetadata>*/) applicationMetadata: /*ApplicationMetadata*/string | undefined, @Query("parentId") parentId: ImageIdType | undefined, @Query("sourceUrl") sourceUrl: string | undefined, @Query("inceptionDate", new ParseIntPipe({ optional: true })) inceptionDate: number | undefined, @Body() buffer: Buffer): Promise<Image>
  {
    return await this.repositoryService.storeImage(id, buffer, nameWithoutExtension, relativeDirectoryPath, applicationMetadata, parentId, sourceUrl, inceptionDate);
  }

}

const collectionResourceName: string = "collection";

/**
 * Manages the collections.
 */
@ApiTags(collectionResourceName)
@Controller(computeControllerPath(collectionResourceName))
@ApiConsumes(types.json)
@ApiProduces(types.json)
export class CollectionController
{

  constructor(private readonly collectionService: CollectionService)
  {
    logger.debug("Instantiating a CollectionController");
  }

  @Get("list")
  @ApiOperation(
    {
      summary: "Lists all collections",
      description: "Returns all the collections."
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The list of all collections",
      type: Collection,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.CollectionRead ]))
  async list(): Promise<Collection[]>
  {
    return this.collectionService.list();
  }

  @Post("create")
  @ApiOperation(
    {
      summary: "Creates a collection",
      description: "Declares a new collection."
    }
  )
  @ApiQuery({
    name: "name",
    description: "The collection name",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l128,
    required: true,
    example: "My filter"
  })
  @ApiQuery({
    name: "comment",
    description: "A comment about the collection",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l1k,
    required: false,
    example: "All images generated by Midjourney"
  })
  @ApiBody({
    description: "The filter",
    type: SearchFilter,
    required: true
  })
  @ApiResponse(
    {
      status: CREATED,
      description: "The created collection",
      type: Collection
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.CollectionWrite ]))
  async create(@Query("name") name: string, @Query("comment") comment: string | undefined, @Body() filter: SearchFilter): Promise<Collection>
  {
    return this.collectionService.create(name, comment, filter);
  }

  @Get(":id/get")
  @ApiOperation(
    {
      summary: "Gets a collection",
      description: "Returns the details about a collection."
    }
  )
  @ApiParam({
    name: "id",
    description: "The collection identifier",
    schema: integerIdSchema,
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The collection",
      type: Collection
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.CollectionRead ]))
  async get(@Param("id") id: CollectionIdType): Promise<Collection>
  {
    return this.collectionService.get(id);
  }

  @Put(":id/update")
  @ApiOperation(
    {
      summary: "Updates a collection",
      description: "Enables to modify its name, comment and parameters."
    }
  )
  @ApiParam({
    name: "id",
    description: "The collection identifier",
    schema: integerIdSchema,
    required: true
  })
  @ApiQuery({
    name: "name",
    description: "The collection name",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l128,
    required: false,
    example: "My filter"
  })
  @ApiQuery({
    name: "comment",
    description: "A comment about the collection",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l1k,
    required: false,
    example: "All images generated by Midjourney"
  })
  @ApiBody({
    description: "The filter",
    type: SearchFilter,
    required: false
  })
  @ApiResponse(
    {
      status: OK,
      description: "The updated collection",
      type: Collection
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.CollectionWrite ]))
  async update(@Param("id") id: CollectionIdType, @Query("name") name?: string, @Query("comment") comment?: string, @Body() filter?: SearchFilter): Promise<Collection>
  {
    return this.collectionService.update(id, name, comment, filter);
  }

  @Delete(":id/delete")
  @ApiOperation(
    {
      summary: "Deletes collection",
      description: "Once deleted, it cannot be used anymore."
    }
  )
  @ApiParam({
    name: "id",
    description: "The collection identifier",
    schema: integerIdSchema,
    required: true
  })
  @ApiProduces(types.txt)
  @Header(headers.response.CONTENT_TYPE, types.txt)
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.CollectionWrite ]))
  async delete(@Param("id") id: CollectionIdType): Promise<void>
  {
    return this.collectionService.delete(id);
  }

}

const imageResourceName: string = "image";

class ImageMediaUrlQuery
{

  @ApiProperty(
    {
      name: "format",
      description: "The image format",
      enum: ImageFormat,
      enumName: "ImageFormat",
      required: false
    }
  )
  @IsOptional()
  readonly format?: ImageFormat;

  @ApiProperty(
    {
      name: "width",
      description: "The image maximum width ; if not defined, the original width is used",
      type: "integer",
      format: "int32",
      required: false
    }
  )
  @IsOptional()
  readonly width?: number;

  @ApiProperty({
    name: "height",
    description: "The image maximum height ; if not defined, the original height is used",
    type: "integer",
    format: "int32",
    required: false
  })
  @IsOptional()
  readonly height?: number;

  @ApiProperty({
    name: "resizeRender",
    description: "The way the image should be resized",
    enum: ImageResizeRender,
    enumName: "ImageResizeRender",
    required: false
  })
  @IsOptional()
  readonly resizeRender?: ImageResizeRender;

}

/**
 * Manages the images.
 */
@ApiTags(imageResourceName)
@Controller(computeControllerPath(imageResourceName))
@ApiConsumes(types.json)
@ApiProduces(types.json)
export class ImageController
{

  constructor(private readonly imageService: ImageService)
  {
    logger.debug("Instantiating an ImageController");
  }

  @Post("search/ids")
  @ApiOperation(
    {
      summary: "Retrieves image ids",
      description: "Retrieves image ids following search parameters."
    }
  )
  @HttpCode(OK)
  @ApiResponse(
    {
      status: OK,
      description: "The image ids matching the parameters and the extension identifiers",
      type: SearchImageIdResult
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async searchIds(@Body() parameters: SearchParameters): Promise<SearchImageIdResult>
  {
    return await this.imageService.searchForImageIds(parameters);
  }

  @Post("search/summaries")
  @ApiOperation(
    {
      summary: "Retrieves image summaries",
      description: "Retrieves image summaries following search parameters."
    }
  )
  @ApiBody({ description: "The search parameters", type: SearchParameters, required: true })
  @HttpCode(OK)
  @ApiResponse(
    {
      status: OK,
      description: "The image summaries matching the parameters and the extension identifiers",
      type: SearchImageSummaryResult
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async searchSummaries(@Body() parameters: SearchParameters): Promise<SearchImageSummaryResult>
  {
    return await this.imageService.searchForImageSummaries(parameters);
  }

  @Post("search/images")
  @ApiOperation(
    {
      summary: "Retrieves image details",
      description: "Retrieves image details following search parameters."
    }
  )
  @ApiBody({ description: "The search parameters", type: SearchParameters, required: true })
  @HttpCode(OK)
  @ApiResponse(
    {
      status: OK,
      description: "The image details matching the parameters and the extension identifiers",
      type: SearchImageResult
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async searchImages(@Body() parameters: SearchParameters): Promise<SearchImageResult>
  {
    return await this.imageService.searchForImages(parameters);
  }

  @Post("search/features")
  @ApiOperation(
    {
      summary: "Retrieves image features",
      description: "Retrieves image features following search parameters."
    }
  )
  @ApiQuery({
    name: "extensionIds",
    description: "The extension identifiers the features must belong to",
    schema: { items: extensionIdSchema, type: "array" },
    required: false
  })
  @ApiBody({ description: "The search parameters", type: SearchParameters, required: true })
  @HttpCode(OK)
  @ApiResponse(
    {
      status: OK,
      description: "The image features matching the parameters and the extension identifiers",
      type: SearchFeaturesResult
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async searchFeatures(@Query("extensionIds", new ArrayValidationPipe<ExtensionIdType>()) extensionIds: ExtensionIdType[] | undefined, @Body() parameters: SearchParameters): Promise<SearchFeaturesResult>
  {
    return await this.imageService.searchForImageFeatures(parameters, extensionIds);
  }

  @Post("search/tags")
  @ApiOperation(
    {
      summary: "Retrieves image tags",
      description: "Retrieves image tags following search parameters."
    }
  )
  @ApiQuery({
    name: "extensionIds",
    description: "The extension identifiers the tags must belong to",
    schema: { items: extensionIdSchema, type: "array" },
    required: false
  })
  @ApiBody({ description: "The search parameters", type: SearchParameters, required: true })
  @HttpCode(OK)
  @ApiResponse(
    {
      status: OK,
      description: "The image tags matching the parameters and the extension identifiers",
      type: SearchTagsResult
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async searchTags(@Query("extensionIds", new ArrayValidationPipe<ExtensionIdType>()) extensionIds: ExtensionIdType[] | undefined, @Body() parameters: SearchParameters): Promise<SearchTagsResult>
  {
    return await this.imageService.searchForImageTags(parameters, extensionIds);
  }

  @Post("search/mediaUrls")
  @ApiOperation(
    {
      summary: "Retrieves image media URLs",
      description: "Retrieves image media URLs following search parameters."
    }
  )
  @DeepObjectApiQuery(ImageMediaUrlQuery, false)
  @ApiBody({ description: "The search parameters", type: SearchParameters, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image media URLs matching the parameters",
      type: SearchMediaUrlResult
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async searchMediaUrl(@Body() parameters: SearchParameters, @Query(DeepObjectPipeTransform<ImageMediaUrlQuery>) query?: ImageMediaUrlQuery): Promise<SearchMediaUrlResult>
  {
    return await this.imageService.searchForMediaUrls(parameters, {
      format: query?.format,
      width: query?.width,
      height: query?.height,
      resizeRender: query?.resizeRender
    });
  }

  @Put("search/runCapabilities")
  @ApiOperation(
    {
      summary: "Run capabilities on images",
      description: "Runs all extensions capabilities against the images following search parameters."
    }
  )
  @ApiQuery({
    name: "extensionIds",
    description: "The extension identifiers the capabilities should be limited to",
    schema: { items: extensionIdSchema, type: "array" },
    required: false
  })
  @ApiQuery({
    name: "capabilityIds",
    description: "The capabilities to run",
    schema: { type: "array", items: { type: "string", enum: Object.values(ManifestCapabilityId) } },
    required: false
  })
  @ApiBody({ description: "The search parameters", type: SearchParameters, required: true })
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withAllPolicies([ ApiScope.ImageTagWrite, ApiScope.ImageFeatureWrite, ApiScope.ImageEmbeddingWrite ]))
  async searchRunCapabilities(@Query("extensionIds", new ArrayValidationPipe<ExtensionIdType>()) extensionIds: ExtensionIdType[] | undefined, @Body() parameters: SearchParameters, @Query("capabilityIds", new ArrayValidationPipe<ManifestCapabilityId>()) capabilityIds: ManifestCapabilityId[] | undefined): Promise<void>
  {
    return await this.imageService.searchForRunningCapabilities(parameters, extensionIds, capabilityIds);
  }

  @Get(":id/get")
  @ApiOperation(
    {
      summary: "Gets an image",
      description: "Returns the details about an image."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image details",
      type: Image
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async get(@Param("id") id: ImageIdType): Promise<Image>
  {
    return await this.imageService.get(id);
  }

  @Put(":id/runCapabilities")
  @ApiOperation(
    {
      summary: "Runs capabilities on an image",
      description: "Runs all extensions capabilities against the image."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({
    name: "extensionIds",
    description: "The extension identifiers the capabilities should be limited to",
    schema: { items: extensionIdSchema, type: "array" },
    required: false
  })
  @ApiQuery({
    name: "capabilityIds",
    description: "The capabilities to run",
    schema: { type: "array", items: { type: "string", enum: Object.values(ManifestCapabilityId) } },
    required: false
  })
  @ApiResponse(
    {
      status: OK,
      description: "The image details",
      type: Image
    }
  )
  @CheckPolicies(withAllPolicies([ ApiScope.ImageTagWrite, ApiScope.ImageFeatureWrite, ApiScope.ImageEmbeddingWrite ]))
  async runCapabilities(@Param("id") id: ImageIdType, @Query("extensionIds", new ArrayValidationPipe<ExtensionIdType>()) extensionIds: ExtensionIdType[] | undefined, @Query("capabilityIds", new ArrayValidationPipe<ManifestCapabilityId>()) capabilityIds: ManifestCapabilityId[] | undefined): Promise<Image>
  {
    return await this.imageService.runCapability(id, extensionIds, capabilityIds);
  }

  @Put(":id/modify")
  @ApiOperation(
    {
      summary: "Modifies an image",
      description: "Updates the content of an image via a file."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiConsumes(...imageSupportedMimeTypes)
  @ApiBody({
    description: "The image file",
    schema: binarySchemaWithMaxLength(Image.IMAGE_MAXIMUM_BINARY_WEIGHT_IN_BYTES),
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The image details",
      type: Image
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageBitmapWrite ]))
  async modify(@Param("id") id: ImageIdType, @Body() buffer: Buffer): Promise<Image>
  {
    return await this.imageService.modify(id, buffer);
  }

  @Delete(":id/delete")
  @ApiOperation(
    {
      summary: "Deletes an image",
      description: "Deletes the image from the back-end and from the databases."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({
    name: "shouldDeleteFile",
    description: "Indicates whether the image back-end file should be also deleted",
    type: Boolean,
    required: false
  })
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageDelete ]))
  async delete(@Param("id") id: ImageIdType, @Query("shouldDeleteFile", new ParseBoolPipe({ optional: true })) shouldDeleteFile?: boolean): Promise<void>
  {
    await this.imageService.delete(id, shouldDeleteFile ?? false);
  }

  @Get(":id/download")
  @ApiOperation(
    {
      summary: "Downloads an image",
      description: "Returns the binary form of an image."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({
    name: "format",
    description: "The image format",
    enum: ImageFormat,
    enumName: "ImageFormat",
    required: false
  })
  @ApiQuery({
    name: "width",
    description: "The image maximum width ; if not defined, the original width is used",
    type: "integer",
    format: "int32",
    required: false
  })
  @ApiQuery({
    name: "height",
    description: "The image maximum height ; if not defined, the original height is used",
    type: "integer",
    format: "int32",
    required: false
  })
  @ApiQuery({
    name: "resizeRender",
    description: "The way the image should be resized",
    enum: ImageResizeRender,
    enumName: "ImageResizeRender",
    required: false
  })
  @ApiQuery({
    name: "stripMetadata",
    description: "Whether the image metadata should be stripped",
    type: Boolean,
    required: false
  })
  @ApiResponse(
    {
      status: OK,
      description: "The image file",
      content: imageContent
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  @ApiProduces(...imageSupportedMimeTypes)
  async download(@Param("id") id: ImageIdType, @Query("format") format?: ImageFormat, @Query("width", new ParseIntPipe({ optional: true })) width?: number, @Query("height", new ParseIntPipe({ optional: true })) height?: number, @Query("resizeRender") resizeRender?: ImageResizeRender, @Query("stripMetadata", new ParseBoolPipe({ optional: true })) stripMetadata?: boolean): Promise<StreamableFile>
  {
    return await this.imageService.download(id, format, width, height, resizeRender, stripMetadata);
  }

  @Get(":id/mediaUrl")
  @ApiOperation(
    {
      summary: "Gets an URL of the image",
      description: "Returns the URL of the image, given some given dimensions and format, which may used to display it."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @DeepObjectApiQuery(ImageMediaUrlQuery, false)
  @ApiResponse(
    {
      status: OK,
      description: "The image media URL",
      type: ImageMediaUrl
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async mediaUrl(@Param("id") id: ImageIdType, @Query(DeepObjectPipeTransform<ImageMediaUrlQuery>) query?: ImageMediaUrlQuery): Promise<ImageMediaUrl>
  {
    return await this.imageService.mediaUrl(id, {
      format: query?.format,
      width: query?.width,
      height: query?.height,
      resizeRender: query?.resizeRender
    });
  }

  @Get(":id/metadata")
  @ApiOperation(
    {
      summary: "Gets the metadata of an image",
      description: "Returns all the metadata of an image available in its representation file."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image metadata",
      type: ImageMetadata
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getMetadata(@Param("id") id: ImageIdType): Promise<ImageMetadata>
  {
    return await this.imageService.getMetadata(id);
  }

  @Get(":id/getApplicationMetadata")
  @ApiOperation(
    {
      summary: "Gets the application metadata of an image",
      description: "Returns the application metadata embedded in an image file for all extensions."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image application metadata",
      type: ApplicationMetadata
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getApplicationMetadata(@Param("id") id: ImageIdType): Promise<ApplicationMetadata>
  {
    return await this.imageService.getApplicationMetadata(id);
  }

  @Put(":id/setApplicationMetadata")
  @ApiOperation(
    {
      summary: "Sets the application metadata of an image for an extension",
      description: "Sets or overwrites all application metadata items embedded in an image file for a given extension."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiExtraModels(GenerationRecipe)
  @ApiBody({
    description: "The application metadata item values associated with the extension",
    schema:
      {
        type: "array",
        items:
          {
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
              ]
          },
        minItems: 0
      },
    required: true
  })
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageApplicationMetadataWrite ]))
  async setApplicationMetadata(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType, @Body(new ParseArrayPipe({ exceptionFactory })) values: (GenerationRecipe | Json)[]): Promise<void>
  {
    checkExtensionOwnership(policyContext, extensionId);
    return await this.imageService.setApplicationMetadata(id, extensionId, values);
  }

  @Get(":id/getFeatures")
  @ApiOperation(
    {
      summary: "Gets all the features of an image for an extension",
      description: "Returns the features of an image given an extension."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({ name: "extensionId", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image features for the extension",
      type: ImageFeature,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getFeatures(@Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType): Promise<ImageFeature[]>
  {
    return await this.imageService.getFeatures(id, extensionId);
  }

  @Get(":id/getAllFeatures")
  @ApiOperation(
    {
      summary: "Gets all the features of an image",
      description: "Returns the features of an image for all extensions."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image features for all extensions",
      type: ExtensionImageFeature,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getAllFeatures(@Param("id") id: ImageIdType): Promise<ExtensionImageFeature []>
  {
    return await this.imageService.getAllFeatures(id);
  }

  @Put(":id/setFeatures")
  @ApiOperation(
    {
      summary: "Sets the features of an image",
      description: "Stores the provided features of an image for a given extension."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiBody({
    description: "The image features",
    schema:
      {
        type: "array",
        items: { $ref: getSchemaPath(ImageFeature) },
        minItems: 0,
        maxItems: ExtensionImageTag.PER_EXTENSION_FEATURES_MAXIMUM
      },
    required: true
  })
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageFeatureWrite ]))
  // The usage of the "ParseArrayPipe" object is necessary for enabling the validation and discussed at https://stackoverflow.com/a/73468385/808618
  async setFeatures(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType, @Body(new ParseArrayPipe({
    items: ImageFeature, exceptionFactory
  })) features: ImageFeature[]): Promise<void>
  {
    checkExtensionOwnership(policyContext, extensionId);
    return await this.imageService.setFeatures(id, extensionId, features, false);
  }

  @Put(":id/ensureFeatures")
  @ApiOperation(
    {
      summary: "Ensures that features are set on an image",
      description: "Ensures that the provided features are set on an image for a given extension, potentially overwriting existing ones with the same type, format and name."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiBody({
    description: "The image features",
    schema:
      {
        type: "array",
        items: { $ref: getSchemaPath(ImageFeature) },
        minItems: 1,
        maxItems: ExtensionImageTag.PER_EXTENSION_FEATURES_MAXIMUM
      },
    required: true
  })
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageFeatureWrite ]))
  async ensureFeatures(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType, @Body(new ParseArrayPipe({
    items: ImageFeature, exceptionFactory
  })) features: ImageFeature[]): Promise<void>
  {
    checkExtensionOwnership(policyContext, extensionId);
    return await this.imageService.setFeatures(id, extensionId, features, true);
  }


  @Get(":id/getTags")
  @ApiOperation(
    {
      summary: "Gets the tags of an image for an extension",
      description: "Returns the tags of an image given an extension."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({ name: "extensionId", description: "The extension identifier", schema: extensionIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image tags for the extension",
      type: String,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getTags(@Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType): Promise<ImageTag[]>
  {
    return await this.imageService.getTags(id, extensionId);
  }

  @Get(":id/getAllTags")
  @ApiOperation(
    {
      summary: "Gets all the tags of an image",
      description: "Returns the tags of an image for all extensions."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image tags for all extensions",
      type: ExtensionImageTag,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getAllTags(@Param("id") id: ImageIdType): Promise<ExtensionImageTag []>
  {
    return await this.imageService.getAllTags(id);
  }

  @Put(":id/setTags")
  @ApiOperation(
    {
      summary: "Sets the tags of an image",
      description: "Sets the tags of an image for a given extension."
    }
  )
  @ApiParam({
    name: "id",
    description: "The image identifier",
    schema: imageIdSchema,
    required: true
  })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiBody({
    description: "The image tags",
    schema:
      {
        type: "array",
        items: {
          type: "string",
          pattern: alphaNumericPlusPattern,
          minLength: 1,
          maxLength: FieldLengths.l64
        },
        minItems: 0,
        maxItems: ExtensionImageTag.PER_EXTENSION_TAGS_MAXIMUM
      },
    required: true
  })
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageTagWrite ]))
  async setTags(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType, @Body() tags: ImageTag[]): Promise<void>
  {
    checkExtensionOwnership(policyContext, extensionId);
    return await this.imageService.setTags(id, extensionId, tags, false);
  }

  @Put(":id/ensureTags")
  @ApiOperation(
    {
      summary: "Ensures that tags are set on an image",
      description: "Ensures that some tags are set on an image for a given extension."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiBody({
    description: "The image tags",
    schema:
      {
        type: "array",
        items: technicalSchema,
        minItems: 1,
        maxItems: ExtensionImageTag.PER_EXTENSION_TAGS_MAXIMUM
      },
    required: true
  })
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageTagWrite ]))
  async ensureTags(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType, @Body() tags: ImageTag[]): Promise<void>
  {
    checkExtensionOwnership(policyContext, extensionId);
    return await this.imageService.setTags(id, extensionId, tags, true);
  }

  @Get(":id/getAllRecipes")
  @ApiOperation(
    {
      summary: "Gets all the recipes of an image",
      description: "Returns the recipes of an image for all extensions."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image recipes for all extensions",
      type: GenerationRecipe,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getAllRecipes(@Param("id") id: ImageIdType): Promise<GenerationRecipe[]>
  {
    return await this.imageService.getAllRecipes(id);
  }

  @Get(":id/getAllEmbeddings")
  @ApiOperation(
    {
      summary: "Gets all the embeddings of an image",
      description: "Returns the computed embeddings of an image for all extensions."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image embeddings related to all extensions",
      type: ExtensionImageEmbeddings,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getAllEmbeddings(@Param("id") id: ImageIdType): Promise<ExtensionImageEmbeddings []>
  {
    return await this.imageService.getAllEmbeddings(id);
  }

  @Get(":id/getEmbeddings")
  @ApiOperation(
    {
      summary: "Gets the embeddings of an image",
      description: "Returns the computed embeddings of an image for a given extension."
    }
  )
  @ApiParam({
    name: "id",
    description: "The image identifier",
    schema: imageIdSchema,
    required: true
  })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The image embeddings related to the extension",
      type: ExtensionImageEmbeddings
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getEmbeddings(@Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType): Promise<ExtensionImageEmbeddings>
  {
    return await this.imageService.getEmbeddings(id, extensionId);
  }

  @Put(":id/setEmbeddings")
  @ApiOperation(
    {
      summary: "Sets the embeddings of an image",
      description: "Sets the computed embeddings of an image for a given extension."
    }
  )
  @ApiParam({
    name: "id",
    description: "The image identifier",
    schema: imageIdSchema,
    required: true
  })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiBody({
    description: "The image embeddings", schema:
      {
        type: "array",
        items: { $ref: getSchemaPath(ImageEmbedding) },
        minItems: 0,
        maxItems: ImageEmbedding.PER_EXTENSION_EMBEDDINGS_MAXIMUM
      },
    required: true
  })
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageEmbeddingWrite ]))
  async setEmbeddings(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType, @Body(new ParseArrayPipe({ items: ImageEmbedding })) embeddings: ImageEmbedding[]): Promise<void>
  {
    checkExtensionOwnership(policyContext, extensionId);
    return await this.imageService.setEmbeddings(id, extensionId, embeddings);
  }

  @Put(":id/ensureEmbeddings")
  @ApiOperation(
    {
      summary: "Ensures the image embeddings",
      description: "Ensures the given embeddings for an image and an extension without removing existing embeddings of other collections."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiBody({
    description: "The image embeddings",
    schema:
      {
        type: "array",
        items: { $ref: getSchemaPath(ImageEmbedding) },
        minItems: 1,
        maxItems: ImageEmbedding.PER_EXTENSION_EMBEDDINGS_MAXIMUM
      },
    required: true
  })
  @HttpCode(NO_CONTENT)
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageEmbeddingWrite ]))
  async ensureEmbeddings(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType, @Body(new ParseArrayPipe({
    items: ImageEmbedding,
    exceptionFactory
  })) embeddings: ImageEmbedding[]): Promise<void>
  {
    checkExtensionOwnership(policyContext, extensionId);
    return await this.imageService.setEmbeddings(id, extensionId, embeddings, true);
  }

  @Get(":id/closestImages")
  @ApiOperation(
    {
      summary: "Gets the image closest images",
      description: "Returns the image closest images following its specific embedding computed by an extension."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiQuery({
    name: "aiModelTechnicalId",
    description: "The AI model technical identifier",
    schema: aiModelTechnicalIdSchema,
    required: true
  })
  @ApiQuery({
    name: "count",
    description: "The number of images to return",
    type: "integer",
    format: "int64",
    required: true,
    example: 3
  })
  @ApiResponse(
    {
      status: OK,
      description: "The closest image summaries, sorting by descending proximity",
      type: ImageDistance,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async closestImages(@Param("id") id: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType, @Query("aiModelTechnicalId") aiModelTechnicalId: string, @Query("count", ParseIntPipe) count: number): Promise<ImageDistances>
  {
    return await this.imageService.closestImages(id, extensionId, aiModelTechnicalId, count);
  }

  @Get(":id/collectionIds")
  @ApiOperation(
    {
      summary: "Gets the identifiers of the image collections",
      description: "Returns the identifiers of the collections the image belongs to."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The collections identifiers",
      schema: { items: integerIdSchema }
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getCollectionIds(@Param("id") id: ImageIdType): Promise<CollectionIdType[]>
  {
    return await this.imageService.getCollectionIds(id);
  }

  @Get(":id/references")
  @ApiOperation(
    {
      summary: "Gets the references to an image",
      description: "Returns the identifiers of images and generation jobs referencing this image."
    }
  )
  @ApiParam({ name: "id", description: "The image identifier", schema: imageIdSchema, required: true })
  @ApiResponse(
    {
      status: OK,
      description: "The image references",
      type: ImageReferences
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async getReferences(@Param("id") id: ImageIdType): Promise<ImageReferences>
  {
    return await this.imageService.getReferences(id);
  }

  @Put("closestEmbeddingsImages")
  @ApiOperation(
    {
      summary: "Gets the closest images to some embeddings attached to an extension",
      description: "Returns the closest images given some embeddings and for a given extension."
    }
  )
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiBody({ description: "The image embeddings", type: ImageEmbedding, required: true })
  @ApiQuery({ name: "count", description: "The number of images to return", type: Number, required: true, example: 3 })
  @ApiResponse(
    {
      status: OK,
      description: "The closest image summaries, sorting by descending proximity",
      type: ImageDistance,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async closestEmbeddingsImages(@Query("extensionId") extensionId: ExtensionIdType, @Query("count", ParseIntPipe) count: number, @Body() embeddings: ImageEmbedding): Promise<ImageDistances>
  {
    return await this.imageService.closestEmbeddingsImages(extensionId, embeddings, count);
  }

  @Get("textToImages")
  @ApiOperation(
    {
      summary: "Gets the closest images to a text following the embeddings of an extension",
      description: "Returns the closest images for a given text which will be turned into embeddings, following the embeddings of a given extension."
    }
  )
  @ApiQuery({ name: "text", description: "The text", type: String, required: true })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiQuery({
    name: "aiModelTechnicalId",
    description: "The AI model technical identifier",
    schema: aiModelTechnicalIdSchema,
    required: true
  })
  @ApiQuery({ name: "count", description: "The number of images to return", type: Number, required: true, example: 3 })
  @ApiResponse(
    {
      status: OK,
      description: "The closest image summaries, sorting by descending proximity",
      type: ImageDistance,
      isArray: true
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async textToImages(@Query("text") text: string, @Query("extensionId") extensionId: ExtensionIdType, @Query("aiModelTechnicalId") aiModelTechnicalId: string, @Query("count", ParseIntPipe) count: number): Promise<ImageDistances>
  {
    return await this.imageService.textToImages(text, extensionId, aiModelTechnicalId, count);
  }

  @Put("format")
  @ApiOperation(
    {
      summary: "Computes the format of an image",
      description: "Analyzes the provided image, computes its format and returns it."
    }
  )
  @ApiConsumes(...imageSupportedMimeTypes)
  @ApiBody({
    description: "The image file",
    schema: binarySchemaWithMaxLength(Image.IMAGE_MAXIMUM_BINARY_WEIGHT_IN_BYTES),
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The image format",
      type: ComputedImageFormat
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async computeFormat(@Body() buffer: Buffer): Promise<ComputedImageFormat>
  {
    return new ComputedImageFormat(await this.imageService.computeFormat(buffer));
  }

  @Put("convert")
  @ApiOperation(
    {
      summary: "Converts an image into a format",
      description: "Converts the provided image into the requested format and returns it."
    }
  )
  @ApiQuery({
    name: "format",
    description: "The image format",
    enum: ImageFormat,
    enumName: "ImageFormat",
    required: true
  })
  @ApiQuery({
    name: "quality",
    description: "The image quality, in case of a lossy format like JPEG or WEBP",
    type: "integer",
    format: "int32",
    required: false,
    minimum: 1,
    maximum: 100
  })
  @ApiConsumes(...imageSupportedMimeTypes)
  @ApiBody({
    description: "The image file",
    schema: binarySchemaWithMaxLength(Image.IMAGE_MAXIMUM_BINARY_WEIGHT_IN_BYTES),
    required: true
  })
  @ApiResponse(
    {
      status: OK,
      description: "The converted image, with no metadata",
      content: imageContent
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  @ApiProduces(...imageSupportedMimeTypes)
  async convert(@Query("format") format: ImageFormat, @Query("quality") quality: NumericRange<1, 100> | undefined = undefined, @Body() buffer: Buffer): Promise<StreamableFile>
  {
    return await this.imageService.convertInto(format, quality, buffer);
  }

}

const imageAttachmentResourceName: string = "imageAttachment";

/**
 * Manages the binary attachments to an image.
 */
@ApiTags(imageAttachmentResourceName)
@Controller(computeControllerPath(imageAttachmentResourceName))
@ApiConsumes(types.bin)
@ApiProduces(types.json)
export class ImageAttachmentController
{

  constructor(private readonly imageAttachmentService: ImageAttachmentService)
  {
  }

  @Post("create")
  @ApiOperation(
    {
      summary: "Declares an image binary attachment",
      description: "Stores a binary attachment related to an image for a given extension."
    }
  )
  @ApiQuery({
    name: "imageId",
    description: "The image identifier",
    required: true,
    schema: imageIdSchema
  })
  @ApiQuery({
    name: "extensionId",
    description: "The extension identifier",
    schema: extensionIdSchema,
    required: true
  })
  @ApiQuery({
    name: "mimeType",
    description: "The MIME type of the attachment payload",
    type: String,
    minLength: 1,
    maxLength: FieldLengths.l32,
    required: true,
    example: "image/png"
  })
  @ApiConsumes(...imageSupportedMimeTypes, types.bin)
  @ApiBody({
    description: "The attachment payload",
    schema: binarySchemaWithMaxLength(Image.ATTACHMENT_MAXIMUM_BINARY_WEIGHT_IN_BYTES),
    required: true
  })
  @ApiResponse(
    {
      status: CREATED,
      description: "The URI of the created attachment",
      schema: attachmentUriSchema
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageAttachmentWrite ]))
  async create(@RequestPolicyContext() policyContext: PolicyContext, @Query("imageId") imageId: ImageIdType, @Query("extensionId") extensionId: ExtensionIdType, @Query("mimeType") mimeType: string, @Body() payload: Buffer): Promise<string>
  {
    checkExtensionOwnership(policyContext, extensionId);
    return this.imageAttachmentService.create(imageId, extensionId, mimeType, payload);
  }

  @Get(":uri/download")
  @ApiOperation(
    {
      summary: "Downloads an image binary attachment",
      description: "Retrieves the payload of a binary attachment related to an image for a given extension."
    }
  )
  @ApiParam({
    name: "uri",
    description: "The attachment URI",
    required: true,
    schema: attachmentUriSchema
  })
  @ApiResponse(
    {
      status: OK,
      description: "The payload of the attachment",
      content: imageContent
    }
  )
  @ApiProduces(...imageSupportedMimeTypes, types.bin)
  @CheckPolicies(withOneOfPolicies([ ApiScope.ImageRead ]))
  async download(@Param("uri") uri: string): Promise<StreamableFile>
  {
    return await this.imageAttachmentService.download(uri);
  }

}

const generationResourceName: string = "generation";

/**
 * Manages AI assets generation.
 */
@ApiTags(generationResourceName)
@ApiExtraModels(GenerationJobProgressReport, GenerationJobCompletedReport, GenerationJobFailedReport)
@Controller(computeControllerPath(generationResourceName))
@ApiConsumes(types.json)
@ApiProduces(types.json)
export class GenerationController
{

  constructor(private readonly generationService: GenerationService)
  {
    logger.debug("Instantiating a GenerationController");
  }

  @Post()
  @HttpCode(CREATED)
  @ApiOperation(
    {
      summary: "Creates a new generation job",
      description: "Validates the request against the declared AI model specifications, persists a queued generation job, and schedules dispatch to the owning extension."
    }
  )
  @ApiBody(
    {
      description: "The generation job request payload",
      type: CreateGenerationJob,
      required: true
    }
  )
  @ApiResponse(
    {
      status: CREATED,
      description: "The created generation job",
      type: GenerationJob
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.GenerationWrite ]))
  async create(@Body() createJob: CreateGenerationJob): Promise<GenerationJob>
  {
    return await this.generationService.create(createJob);
  }

  @Get("list")
  @ApiOperation(
    {
      summary: "Lists generation jobs",
      description: "Returns a paginated list of persisted generation jobs ordered by creation date descending."
    }
  )
  @ApiQuery(
    {
      name: "status",
      description: "The lifecycle status filter",
      enum: GenerationJobStatus,
      enumName: "GenerationJobStatus",
      required: false
    }
  )
  @ApiQuery(
    {
      name: "extensionId",
      description: "The extension identifier filter",
      schema: extensionIdSchema,
      required: false
    }
  )
  @ApiQuery(
    {
      name: "aiModelTechnicalId",
      description: "The AI model technical identifier filter",
      schema: aiModelTechnicalIdSchema,
      required: false
    }
  )
  @ApiQuery(
    {
      name: "modality",
      description: "The generation modality filter",
      enum: AiModelModality,
      enumName: "AiModelModality",
      required: false
    }
  )
  @ApiQuery(
    {
      name: "inputAssetId",
      description: "The input asset identifier filter",
      schema: generationAssetIdSchema,
      required: false
    }
  )
  @ApiQuery(
    {
      name: "outputAssetId",
      description: "The stored output asset identifier filter",
      schema: generationAssetIdSchema,
      required: false
    }
  )
  @ApiQuery(
    {
      name: "outputAssetKind",
      description: "The stored output asset media kind filter",
      enum: AssetKind,
      enumName: "AssetKind",
      required: false
    }
  )
  @ApiQuery(
    {
      name: "skip",
      description: "Number of records to skip",
      type: "integer",
      format: "int32",
      required: false,
      example: 0
    }
  )
  @ApiQuery(
    {
      name: "take",
      description: "Maximum number of records to return (default 50, max 200)",
      type: "integer",
      format: "int32",
      required: false,
      example: 50
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The paginated list of matching generation jobs",
      type: GenerationJobSearchResult
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.GenerationRead ]))
  async list(
    @Query("status") status?: GenerationJobStatus,
    @Query("extensionId") extensionId?: ExtensionIdType,
    @Query("aiModelTechnicalId") aiModelTechnicalId?: string,
    @Query("modality") modality?: AiModelModality,
    @Query("inputAssetId") inputAssetId?: string,
    @Query("outputAssetId") outputAssetId?: string,
    @Query("outputAssetKind") outputAssetKind?: AssetKind,
    @Query("skip", new ParseIntPipe({ optional: true })) skip?: number,
    @Query("take", new ParseIntPipe({ optional: true })) take?: number
  ): Promise<GenerationJobSearchResult>
  {
    return await this.generationService.list({
      status,
      extensionId,
      aiModelTechnicalId,
      modality,
      inputAssetId,
      outputAssetId,
      outputAssetKind,
      skip,
      take
    });
  }

  @Get(":id")
  @ApiOperation(
    {
      summary: "Gets a generation job",
      description: "Returns a single generation job by its identifier."
    }
  )
  @ApiParam(
    {
      name: "id",
      description: "The generation job identifier",
      schema: generationJobIdSchema,
      required: true
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The generation job",
      type: GenerationJob
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.GenerationRead ]))
  async get(@Param("id") id: GenerationJobIdType): Promise<GenerationJob>
  {
    return await this.generationService.get(id);
  }

  @Put(":id/cancel")
  @ApiOperation(
    {
      summary: "Cancels a generation job",
      description: "Cancels a queued, running, or polling generation job."
    }
  )
  @ApiParam(
    {
      name: "id",
      description: "The generation job identifier",
      schema: generationJobIdSchema,
      required: true
    }
  )
  @ApiResponse(
    {
      status: OK,
      description: "The updated generation job",
      type: GenerationJob
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.GenerationWrite ]))
  async cancel(@Param("id") id: GenerationJobIdType): Promise<GenerationJob>
  {
    return await this.generationService.cancel(id);
  }

  @Post(":id/retry")
  @HttpCode(CREATED)
  @ApiOperation(
    {
      summary: "Retries a failed or cancelled generation job",
      description: "Clones a failed or cancelled generation job into a fresh queued job."
    }
  )
  @ApiParam(
    {
      name: "id",
      description: "The generation job identifier to retry",
      schema: generationJobIdSchema,
      required: true
    }
  )
  @ApiResponse(
    {
      status: CREATED,
      description: "The newly created generation job",
      type: GenerationJob
    }
  )
  @CheckPolicies(withOneOfPolicies([ ApiScope.GenerationWrite ]))
  async retry(@Param("id") id: GenerationJobIdType): Promise<GenerationJob>
  {
    return await this.generationService.retry(id);
  }

  @Delete(":id")
  @HttpCode(NO_CONTENT)
  @ApiOperation(
    {
      summary: "Deletes a terminal generation job",
      description: "Deletes a completed, failed, or cancelled generation job record from history without deleting stored assets."
    }
  )
  @ApiParam(
    {
      name: "id",
      description: "The generation job identifier",
      schema: generationJobIdSchema,
      required: true
    }
  )
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.GenerationWrite ]))
  async delete(@Param("id") id: GenerationJobIdType): Promise<void>
  {
    await this.generationService.delete(id);
  }

  @Put(":id/submit")
  @HttpCode(NO_CONTENT)
  @ApiOperation(
    {
      summary: "Submits an asynchronous generation job to back-end polling",
      description: "Extension callback handing off an asynchronous provider task handle and opaque state to the back-end poller."
    }
  )
  @ApiParam(
    {
      name: "id",
      description: "The generation job identifier",
      schema: generationJobIdSchema,
      required: true
    }
  )
  @ApiBody(
    {
      description: "The asynchronous submission handshake payload",
      type: GenerationJobSubmit,
      required: true
    }
  )
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.GenerationReport ]))
  async submit(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: GenerationJobIdType, @Body() submit: GenerationJobSubmit): Promise<void>
  {
    await this.generationService.submit(id, policyContext.extensionId, submit);
  }

  @Put(":id/report")
  @HttpCode(NO_CONTENT)
  @ApiOperation(
    {
      summary: "Reports progress, completion, or failure for a generation job",
      description: "This is an unified extension status-reporting callback accepting a discriminated GenerationJobReport payload."
    }
  )
  @ApiParam(
    {
      name: "id",
      description: "The generation job identifier",
      schema: generationJobIdSchema,
      required: true
    }
  )
  @ApiBody(
    {
      description: "The discriminated generation job report payload",
      required: true,
      schema:
        {
          oneOf:
            [
              { $ref: getSchemaPath(GenerationJobProgressReport) },
              { $ref: getSchemaPath(GenerationJobCompletedReport) },
              { $ref: getSchemaPath(GenerationJobFailedReport) }
            ],
          discriminator:
            {
              propertyName: "kind",
              mapping:
                {
                  [GenerationJobReportKind.Progress]: getSchemaPath(GenerationJobProgressReport),
                  [GenerationJobReportKind.Completed]: getSchemaPath(GenerationJobCompletedReport),
                  [GenerationJobReportKind.Failed]: getSchemaPath(GenerationJobFailedReport)
                }
            }
        }
    }
  )
  @ApiResponse(noContentApiResponseOptions)
  @CheckPolicies(withOneOfPolicies([ ApiScope.GenerationReport ]))
  async report(@RequestPolicyContext() policyContext: PolicyContext, @Param("id") id: GenerationJobIdType, @Body(new DiscriminatedUnionValidationPipe<GenerationJobReport>(
    "kind", {
      [GenerationJobReportKind.Progress]: GenerationJobProgressReport,
      [GenerationJobReportKind.Completed]: GenerationJobCompletedReport,
      [GenerationJobReportKind.Failed]: GenerationJobFailedReport
    }, "generation job report payload")) report: GenerationJobReport): Promise<void>
  {
    await this.generationService.report(id, policyContext.extensionId, report);
  }

}

const searchResourceName: string = "search";

/**
 * Enables to search in images.
 */
@ApiTags(searchResourceName)
@Controller(computeControllerPath(searchResourceName))
@ApiConsumes(types.json)
@ApiProduces(types.json)
export class SearchController
{

  constructor()
  {
    logger.debug("Instantiating a SearchController");
  }

  // @Get("ls")
  // @ApiOperation(
  //   {
  //     summary: "Searches for images",
  //     description: "Searches images with the provided criteria."
  //   }
  // )
  // @ApiResponse(
  //   {
  //     status: OK,
  //     description: "The list of images corresponding to the criteria",
  //     type: [Image]
  //   }
  // )
  // async ls(@Query("criteria") criteria: SearchCriteria, @Query("range") range?: SearchRange): Promise<ImageSummaryList>
  // {
  //   return await this.service.ls(new RepositoryLocation(RepositoryLocationType.File, fileWithProtocol + "/Volumes/data/edouardmercier/generateAI/outputs/ComfyUI"), criteria, range);
  // }

}
