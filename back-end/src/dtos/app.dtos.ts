import { ApiProperty, ApiSchema } from "@nestjs/swagger";

import {
  aiModelTechnicalIdSchema,
  alphaNumericPlusAdditionalAuthorizedCharactersPattern,
  alphaNumericPlusAdditionalAuthorizedCharactersPlusSpacePattern,
  alphaNumericPlusPattern,
  type ApiSecretIdType,
  applicationXGzipMimeType,
  assetIdSchema,
  AssetKind,
  AssetReference,
  attachmentUriPrefix,
  attachmentUriSchema,
  type CollectionIdType,
  computeImageFormatsExtensions,
  Dates,
  extensionIdSchema,
  ExtensionIdType,
  FieldLengths,
  fileUrlSchema,
  fileWithProtocol,
  formParametersSchema,
  fromMimeType,
  GenerationInputSlot,
  generationJobIdSchema,
  type GenerationJobIdType,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageFeatureValue,
  ImageFormat,
  ImageFormats,
  imageIdSchema,
  type ImageIdType,
  ImageTag,
  integerIdSchema,
  IntegerIdType,
  Json,
  NumericRange,
  repositoryIdSchema,
  type RepositoryIdType,
  SearchRange,
  shortTechnicalSchema,
  technicalLongRelaxedSchema,
  technicalSchema,
  technicalShortRelaxedSchema,
  technicalVeryLongRelaxedPattern,
  technicalVeryLongRelaxedSchema,
  toFileExtension,
  toFilePath,
  toMimeType,
  uriPathSchema,
  urlSchema
} from "./common.dtos";
import {
  AiModel,
  AiModelGenerationImageInputAsset,
  AiModelGenerationInputSlot,
  AiModelImageGenerationOutputSpecification,
  AiModelImageGenerationSpecification,
  AiModelModality,
  AiModelSpecifications,
  BasisInstruction,
  CaptionInstruction,
  CommandEntity,
  ConfigurationCapability,
  ConfigurationExtensionCommand,
  Diagnostic,
  DiagnosticConcern,
  DiagnosticOrigin,
  DiagnosticSeverity,
  EligibleTagsInstruction,
  EmbeddingInstruction,
  Extension,
  ExtensionActivities,
  ExtensionActivity,
  ExtensionActivityState,
  ExtensionAiModel,
  ExtensionAndManual,
  ExtensionCategory,
  ExtensionDiagnostic,
  ExtensionGenerationOptions,
  ExtensionInformation,
  ExtensionManual,
  ExtensionReport,
  ExtensionsConfiguration,
  ExtensionSettings,
  ExtensionState,
  GenerationExecutionMode,
  GenerationInputSlotRole,
  Information,
  KeyedDiagnostic,
  Manifest,
  ManifestCapability,
  ManifestCapabilityCaptionsDetails,
  ManifestCapabilityEligibleTagsDetails,
  ManifestCapabilityId,
  ManifestEmbeddingsCapability,
  ManifestEvent,
  ManifestExecution,
  ManifestExtensionCommand,
  ManifestImageFeaturesCapability,
  ManifestImageGenerationCapability,
  ManifestImageTagsCapability,
  ManifestInstructions,
  ManifestRuntime,
  ManifestRuntimeEnvironment,
  ManifestUserInterface,
  QuestionInstruction,
  Report,
  RunCommandParameters,
  UserInterfaceAnchor,
  UserInterfaceBasisIntegration,
  UserInterfaceSidebarIntegration,
  UserInterfaceWindowIntegration
} from "./extension.dtos";
import {
  CreateGenerationJob,
  GenerationErrorCode,
  GenerationJob,
  GenerationJobAiModelCount,
  GenerationJobBaseReport,
  GenerationJobCompletedReport,
  GenerationJobCountsParameters,
  GenerationJobCountsResult,
  GenerationJobError,
  GenerationJobExtensionCount,
  GenerationJobFailedReport,
  GenerationJobFilter,
  GenerationJobModalityCount,
  GenerationJobProgress,
  GenerationJobProgressReport,
  type GenerationJobReport,
  GenerationJobReportKind,
  GenerationJobSearchParameters,
  GenerationJobSearchResult,
  GenerationJobSorting,
  GenerationJobSortingProperty,
  GenerationJobStatus,
  GenerationJobStatusCount,
  GenerationJobSubmit,
  GenerationJobUsage,
  generationOutputFormatSchema,
  generationParametersSchema,
  providerJobIdSchema,
  providerStateSchema
} from "./generation.dtos";
import { MarketplaceExtension, MarketplaceExtensionDetails } from "./marketplace.dtos";
import {
  SearchCriteria,
  SearchFeatureComparisonOperator,
  SearchFeatureCondition,
  SearchFeatureLogicalOperator,
  SearchFeatures,
  SearchFilter,
  SearchImagesOrigin,
  SearchKeyword,
  SearchOriginKind,
  SearchProperties,
  SearchPropertyRange,
  SearchRepositoriesOrigin,
  SearchSorting,
  SearchSortingProperty,
  SearchTags
} from "./search.dtos";
import {
  FileNameCollisionStrategy,
  Repository,
  RepositoryActivities,
  RepositoryActivity,
  RepositoryActivityKind,
  RepositoryList,
  RepositoryLocation,
  RepositoryLocationType,
  RepositoryMode,
  RepositoryState
} from "./repository.dtos";
import { Collection } from "./collection.dtos";
import {
  ApplicationMetadata,
  ApplicationMetadataGeneration,
  ApplicationMetadataItem,
  ApplicationMetadataItemFreeValue,
  ComputedImageFormat,
  ExtensionIdImageEmbeddingName,
  ExtensionImageEmbeddings,
  ExtensionImageFeature,
  ExtensionImageFeatureName,
  ExtensionImageFeaturesAttribute,
  ExtensionImageTag,
  ExtensionImageTagsAttribute,
  GenerationRecipe,
  generationRecipeSchemaVersion,
  Image,
  ImageDimensions,
  ImageDistance,
  ImageDistances,
  ImageEmbedding,
  ImageFeature,
  ImageFeatureNullValue as ImageFeatureNullValueConstant,
  ImageMediaUrl,
  ImageMetadata,
  ImageReferences,
  ImageResizeRender,
  ImageSummary,
  InstructionsPrompt,
  PromptKind,
  SearchFeaturesResult,
  SearchImageIdResult,
  SearchImageResult,
  SearchImageSummaryResult,
  SearchMediaUrlResult,
  SearchParameters,
  SearchTagsResult,
  TextualPrompt
} from "./image.dtos";
import { apiScopesSeparator, ApiSecret, ApiSecretSummary, ApiSecretType } from "./apiSecret.dtos";
import { ApplicationConfiguration, ApplicationSettings } from "./miscellaneous.dtos";


/**
 * The name of the software.
 */
enum Software
{
  value = "picteus"
}

/**
 * The tags placeholder to be used in questions for eligible tags.
 */
enum TagsPlaceholder
{
  value = "{tags}"
}

/**
 * The generation recipe schema version.
 */
enum GenerationRecipeVersion
{
  value = generationRecipeSchemaVersion
}

/**
 * The value to pass to the image search web services to designate a 'non-null' feature value.
 */
enum ImageFeatureNullValue
{
  value = ImageFeatureNullValueConstant
}

/**
 * The maximum binary weight of an image in bytes.
 */
enum ImageMaximumBinaryWeightInBytes
{
  value = Image.IMAGE_MAXIMUM_BINARY_WEIGHT_IN_BYTES
}

@ApiSchema(
  {
    description: "Contains the definition of all the application constants"
  }
)
class ConstantsRegistry
{

  static readonly applicationName: string = Software.value;

  static readonly generationRecipeVersion: number = GenerationRecipeVersion.value;

  static readonly tagsPlaceholder: string = TagsPlaceholder.value;

  static readonly imageFeatureNullValue: string = ImageFeatureNullValue.value;

  static readonly imageMaximumBinaryWeightInBytes: number = ImageMaximumBinaryWeightInBytes.value;

  @ApiProperty(
    {
      description: "The application name",
      enum: Software,
      enumName: "Software",
      required: true
    }
  )
  applicationName: Software = Software.value;

  @ApiProperty(
    {
      description: "The generation recipe schema version",
      enum: GenerationRecipeVersion,
      enumName: "GenerationRecipeVersion",
      required: true
    }
  )
  generationRecipeVersion: GenerationRecipeVersion = GenerationRecipeVersion.value;

  @ApiProperty(
    {
      description: "The tags placeholder to be used in questions for eligible tags",
      enum: TagsPlaceholder,
      enumName: "TagsPlaceholder",
      required: true
    }
  )
  tagsPlaceholder: TagsPlaceholder = TagsPlaceholder.value;

  @ApiProperty(
    {
      description: "The value to pass to the image search web services to designate a 'non-null' feature value",
      enum: ImageFeatureNullValue,
      enumName: "ImageFeatureNullValue",
      required: true
    }
  )
  imageFeatureNullValue: ImageFeatureNullValue = ImageFeatureNullValue.value;

  @ApiProperty(
    {
      description: "The maximum binary weight of an image in bytes",
      enum: ImageMaximumBinaryWeightInBytes,
      enumName: "ImageMaximumBinaryWeightInBytes",
      required: true
    }
  )
  imageMaximumBinaryWeightInBytes: ImageMaximumBinaryWeightInBytes = ImageMaximumBinaryWeightInBytes.value;

}

export {
  alphaNumericPlusPattern,
  AiModel,
  AiModelGenerationImageInputAsset,
  AiModelGenerationInputSlot,
  AiModelImageGenerationOutputSpecification,
  AiModelImageGenerationSpecification,
  AiModelModality,
  AiModelSpecifications,
  aiModelTechnicalIdSchema,
  alphaNumericPlusAdditionalAuthorizedCharactersPattern,
  alphaNumericPlusAdditionalAuthorizedCharactersPlusSpacePattern,
  ApiSecret,
  type ApiSecretIdType,
  ApiSecretSummary,
  ApiSecretType,
  apiScopesSeparator,
  ApplicationConfiguration,
  ApplicationSettings,
  ApplicationMetadata,
  ApplicationMetadataGeneration,
  ApplicationMetadataItem,
  ApplicationMetadataItemFreeValue,
  applicationXGzipMimeType,
  assetIdSchema,
  AssetReference,
  attachmentUriPrefix,
  attachmentUriSchema,
  BasisInstruction,
  Collection,
  type CollectionIdType,
  CommandEntity,
  ComputedImageFormat,
  computeImageFormatsExtensions,
  ConfigurationCapability,
  ConfigurationExtensionCommand,
  ConstantsRegistry,
  CreateGenerationJob,
  Dates,
  Diagnostic,
  DiagnosticConcern,
  DiagnosticOrigin,
  DiagnosticSeverity,
  Extension,
  type ExtensionActivities,
  ExtensionActivity,
  ExtensionActivityState,
  ExtensionAiModel,
  ExtensionAndManual,
  ExtensionCategory,
  ExtensionDiagnostic,
  CaptionInstruction,
  EligibleTagsInstruction,
  EmbeddingInstruction,
  ExtensionsConfiguration,
  ExtensionGenerationOptions,
  extensionIdSchema,
  type ExtensionIdType,
  ExtensionImageEmbeddings,
  ExtensionImageFeature,
  ExtensionImageFeaturesAttribute,
  ExtensionImageFeatureName,
  ExtensionImageTag,
  ExtensionImageTagsAttribute,
  ExtensionInformation,
  ExtensionManual,
  ExtensionReport,
  ExtensionState,
  ExtensionSettings,
  FieldLengths,
  fileWithProtocol,
  formParametersSchema,
  fromMimeType,
  GenerationErrorCode,
  GenerationExecutionMode,
  GenerationInputSlot,
  GenerationInputSlotRole,
  GenerationJob,
  GenerationJobAiModelCount,
  GenerationJobBaseReport,
  GenerationJobCompletedReport,
  GenerationJobCountsParameters,
  GenerationJobCountsResult,
  GenerationJobError,
  GenerationJobExtensionCount,
  GenerationJobFailedReport,
  GenerationJobFilter,
  generationJobIdSchema,
  type GenerationJobIdType,
  GenerationJobModalityCount,
  GenerationJobProgress,
  GenerationJobProgressReport,
  type GenerationJobReport,
  GenerationJobReportKind,
  GenerationJobSearchParameters,
  GenerationJobSearchResult,
  GenerationJobSorting,
  GenerationJobSortingProperty,
  GenerationJobStatus,
  GenerationJobStatusCount,
  GenerationJobUsage,
  AssetKind,
  generationOutputFormatSchema,
  generationParametersSchema,
  GenerationRecipe,
  Image,
  ImageDimensions,
  ImageDistance,
  type ImageDistances,
  ImageEmbedding,
  ExtensionIdImageEmbeddingName,
  ImageFeature,
  ImageFeatureFormat,
  ImageFeatureType,
  type ImageFeatureValue,
  ImageFormat,
  ImageFormats,
  imageIdSchema,
  type ImageIdType,
  ImageMediaUrl,
  ImageMetadata,
  ImageReferences,
  ImageResizeRender,
  ImageSummary,
  type ImageTag,
  fileUrlSchema,
  Information,
  InstructionsPrompt,
  integerIdSchema,
  type IntegerIdType,
  type Json,
  KeyedDiagnostic,
  Manifest,
  ManifestCapability,
  ManifestCapabilityCaptionsDetails,
  ManifestCapabilityEligibleTagsDetails,
  ManifestCapabilityId,
  ManifestEmbeddingsCapability,
  ManifestEvent,
  ManifestExtensionCommand,
  ManifestExecution,
  ManifestImageFeaturesCapability,
  ManifestImageGenerationCapability,
  ManifestImageTagsCapability,
  ManifestInstructions,
  ManifestRuntime,
  ManifestRuntimeEnvironment,
  ManifestUserInterface,
  MarketplaceExtension,
  MarketplaceExtensionDetails,
  type NumericRange,
  PromptKind,
  providerJobIdSchema,
  providerStateSchema,
  QuestionInstruction,
  Report,
  Repository,
  RepositoryActivity,
  RepositoryActivityKind,
  type RepositoryActivities,
  repositoryIdSchema,
  type RepositoryIdType,
  type RepositoryList,
  RepositoryLocation,
  RepositoryLocationType,
  RepositoryMode,
  RepositoryState,
  FileNameCollisionStrategy,
  RunCommandParameters,
  SearchCriteria,
  SearchFeatureCondition,
  SearchFeatureComparisonOperator,
  SearchFeatureLogicalOperator,
  SearchFeaturesResult,
  SearchFeatures,
  SearchFilter,
  SearchImageIdResult,
  SearchImageResult,
  SearchImagesOrigin,
  SearchImageSummaryResult,
  SearchKeyword,
  SearchMediaUrlResult,
  SearchOriginKind,
  SearchParameters,
  SearchProperties,
  SearchPropertyRange,
  SearchRange,
  SearchRepositoriesOrigin,
  SearchSorting,
  SearchSortingProperty,
  SearchTagsResult,
  SearchTags,
  shortTechnicalSchema,
  GenerationJobSubmit,
  technicalSchema,
  technicalShortRelaxedSchema,
  technicalLongRelaxedSchema,
  technicalVeryLongRelaxedPattern,
  technicalVeryLongRelaxedSchema,
  TextualPrompt,
  toFileExtension,
  toFilePath,
  toMimeType,
  uriPathSchema,
  urlSchema,
  UserInterfaceBasisIntegration,
  UserInterfaceSidebarIntegration,
  UserInterfaceWindowIntegration,
  UserInterfaceAnchor
};
