import {
  AiModelGenerationInputSlot,
  AiModelImageGenerationSpecification,
  AiModelModality,
  ApplicationMetadata,
  AssetKind,
  CreateGenerationJob,
  ExtensionAiModel,
  GenerationApi,
  GenerationErrorCode,
  GenerationInputSlot,
  GenerationInputSlotRole,
  GenerationJob,
  GenerationJobCountsParameters,
  GenerationJobCountsResult,
  GenerationJobSearchParameters,
  GenerationJobSearchResult,
  GenerationJobStatus,
  ImageFormat,
  instanceOfGenerationRecipe,
  PromptKind
} from "@picteus/ws-client";

import { ImageOrSummary } from "types";
import { isPlainRecord } from "utils";


export type GenerationInitialConfigurationType =
  {
    readonly extensionId: string;
    readonly aiModelTechnicalId: string;
    readonly aiModelName: string;
    readonly modality?: AiModelModality;
    readonly parameters?: Record<string, unknown>;
    readonly textualPrompt?: string;
    readonly inputSlots?: readonly GenerationInputSlot[];
    readonly outputCount?: number;
    readonly outputFormat?: string;
    readonly targetRepositoryId?: string;
  };


const generationApi = new GenerationApi();

const GENERATION_MODALITIES: readonly AiModelModality[] = [
  AiModelModality.ImageGeneration,
  AiModelModality.ImageEditing,
  AiModelModality.ImageInpainting,
  AiModelModality.ImageOutpainting,
  AiModelModality.ImageUpscaling,
  AiModelModality.ImageBackgroundRemoval
];

const GENERATION_MODALITY_SET: ReadonlySet<AiModelModality> = new Set<AiModelModality>(GENERATION_MODALITIES);

const ALL_JOB_STATUSES: readonly GenerationJobStatus[] = [
  GenerationJobStatus.Running,
  GenerationJobStatus.Polling,
  GenerationJobStatus.Queued,
  GenerationJobStatus.Cancelling,
  GenerationJobStatus.Completed,
  GenerationJobStatus.Failed,
  GenerationJobStatus.Cancelled
];

const ACTIVE_JOB_STATUS_LIST: readonly GenerationJobStatus[] = [
  GenerationJobStatus.Queued,
  GenerationJobStatus.Running,
  GenerationJobStatus.Polling,
  GenerationJobStatus.Cancelling
];

const ACTIVE_JOB_STATUSES: ReadonlySet<GenerationJobStatus> = new Set<GenerationJobStatus>(ACTIVE_JOB_STATUS_LIST);

const SEED_SLOT_ROLE_PRIORITY: readonly GenerationInputSlotRole[] = [
  GenerationInputSlotRole.Source,
  GenerationInputSlotRole.Reference
];

type JobStatusPresentationType =
  {
    readonly color: string;
    readonly labelKey: string;
    readonly isLoading: boolean;
  };

async function search(parameters: GenerationJobSearchParameters = {}): Promise<GenerationJobSearchResult>
{
  return await generationApi.generationSearch({ generationJobSearchParameters: parameters });
}

async function counts(parameters: GenerationJobCountsParameters = {}): Promise<GenerationJobCountsResult>
{
  return await generationApi.generationCounts({ generationJobCountsParameters: parameters });
}

async function get(id: string): Promise<GenerationJob>
{
  return await generationApi.generationGet({ id });
}

async function create(createGenerationJob: CreateGenerationJob): Promise<GenerationJob>
{
  return await generationApi.generationCreate({ createGenerationJob });
}

async function cancel(id: string): Promise<GenerationJob>
{
  return await generationApi.generationCancel({ id });
}

async function retry(id: string): Promise<GenerationJob>
{
  return await generationApi.generationRetry({ id });
}

async function deleteJob(id: string): Promise<void>
{
  await generationApi.generationDelete({ id });
}

function isGenerationModality(modality: AiModelModality): boolean
{
  return GENERATION_MODALITY_SET.has(modality) === true;
}

function getModelGenerationModalities(model: ExtensionAiModel): AiModelModality[]
{
  return (model.modalities ?? []).filter(isGenerationModality);
}

function filterGenerationModels(models: readonly ExtensionAiModel[]): ExtensionAiModel[]
{
  return models.filter(model =>
    model.specifications?.imageGeneration !== undefined
    && (model.modalities ?? []).some(isGenerationModality) === true
  );
}

function getSlotAcceptedImageFormats(slot: AiModelGenerationInputSlot): readonly ImageFormat[] | undefined
{
  if (slot.acceptedAssets === undefined || slot.acceptedAssets.length === 0)
  {
    return undefined;
  }
  const imageAsset = slot.acceptedAssets.find(asset => asset.kind === AssetKind.Image);
  if (imageAsset === undefined)
  {
    return undefined;
  }
  return imageAsset.formats;
}

function doesSlotAcceptImageKind(slot: AiModelGenerationInputSlot): boolean
{
  if (slot.acceptedAssets === undefined || slot.acceptedAssets.length === 0)
  {
    return true;
  }
  return slot.acceptedAssets.some(asset => asset.kind === AssetKind.Image);
}

function isSlotCompatibleWithSeedImages(
  slot: AiModelGenerationInputSlot,
  seedImages: readonly ImageOrSummary[]
): boolean
{
  if (SEED_SLOT_ROLE_PRIORITY.includes(slot.role) === false)
  {
    return false;
  }
  if (doesSlotAcceptImageKind(slot) === false)
  {
    return false;
  }
  if (slot.maximumCount < Math.max(1, seedImages.length))
  {
    return false;
  }
  const acceptedFormats = getSlotAcceptedImageFormats(slot);
  if (acceptedFormats !== undefined && acceptedFormats.length > 0)
  {
    return seedImages.every(image => acceptedFormats.includes(image.format) === true);
  }
  return true;
}

function findPreferredSeedSlot(
  specification: AiModelImageGenerationSpecification | undefined,
  seedImages: readonly ImageOrSummary[]
): AiModelGenerationInputSlot | undefined
{
  const inputSlots = specification?.inputSlots;
  if (inputSlots === undefined || inputSlots.length === 0 || seedImages.length === 0)
  {
    return undefined;
  }
  for (const preferredRole of SEED_SLOT_ROLE_PRIORITY)
  {
    const matchingSlot = inputSlots.find(slot =>
      slot.role === preferredRole && isSlotCompatibleWithSeedImages(slot, seedImages) === true
    );
    if (matchingSlot !== undefined)
    {
      return matchingSlot;
    }
  }
  return undefined;
}

function filterCompatibleModelsForSeedImages(
  models: readonly ExtensionAiModel[],
  seedImages: readonly ImageOrSummary[]
): ExtensionAiModel[]
{
  const generationModels = filterGenerationModels(models);
  if (seedImages.length === 0)
  {
    return generationModels;
  }
  return generationModels.filter(model =>
    findPreferredSeedSlot(model.specifications?.imageGeneration, seedImages) !== undefined
  );
}

function resolveDefaultTargetRepositoryId(seedImages: readonly ImageOrSummary[]): string | undefined
{
  return seedImages[0]?.repositoryId;
}

function isActiveJobStatus(status: GenerationJobStatus): boolean
{
  return ACTIVE_JOB_STATUSES.has(status) === true;
}

function getModelKey(extensionId: string, technicalId: string): string
{
  return `${extensionId}::${technicalId}`;
}

function getModalityTranslationKey(modality: AiModelModality): string
{
  switch (modality)
  {
    case AiModelModality.ImageGeneration:
      return "generation.modalities.generation";
    case AiModelModality.ImageEditing:
      return "generation.modalities.editing";
    case AiModelModality.ImageInpainting:
      return "generation.modalities.inpainting";
    case AiModelModality.ImageOutpainting:
      return "generation.modalities.outpainting";
    case AiModelModality.ImageUpscaling:
      return "generation.modalities.upscaling";
    case AiModelModality.ImageBackgroundRemoval:
      return "generation.modalities.backgroundRemoval";
    default:
      return "generation.modalities.generation";
  }
}

function getJobStatusPresentation(status: GenerationJobStatus): JobStatusPresentationType
{
  switch (status)
  {
    case GenerationJobStatus.Queued:
      return { color: "gray", labelKey: "generation.status.queued", isLoading: true };
    case GenerationJobStatus.Running:
      return { color: "blue", labelKey: "generation.status.running", isLoading: true };
    case GenerationJobStatus.Polling:
      return { color: "blue", labelKey: "generation.status.polling", isLoading: true };
    case GenerationJobStatus.Cancelling:
      return { color: "orange", labelKey: "generation.status.cancelling", isLoading: true };
    case GenerationJobStatus.Completed:
      return { color: "green", labelKey: "generation.status.completed", isLoading: false };
    case GenerationJobStatus.Failed:
      return { color: "red", labelKey: "generation.status.failed", isLoading: false };
    case GenerationJobStatus.Cancelled:
      return { color: "gray", labelKey: "generation.status.cancelled", isLoading: false };
    default:
      return { color: "gray", labelKey: "generation.status.queued", isLoading: false };
  }
}

function getErrorCodeTranslationKey(code: GenerationErrorCode): string
{
  switch (code)
  {
    case GenerationErrorCode.InvalidParameters:
      return "generation.errors.invalidParameters";
    case GenerationErrorCode.Authentication:
      return "generation.errors.authentication";
    case GenerationErrorCode.Quota:
      return "generation.errors.quota";
    case GenerationErrorCode.SafetyFilter:
      return "generation.errors.safetyFilter";
    case GenerationErrorCode.ProviderError:
      return "generation.errors.providerError";
    case GenerationErrorCode.Timeout:
      return "generation.errors.timeout";
    case GenerationErrorCode.ExtensionDisconnected:
      return "generation.errors.extensionDisconnected";
    case GenerationErrorCode.Cancelled:
      return "generation.errors.cancelled";
    case GenerationErrorCode.Internal:
    default:
      return "generation.errors.internal";
  }
}

function extractOutputImageIds(job: GenerationJob): string[]
{
  return job.outputAssets
    .filter(asset => asset.kind === AssetKind.Image)
    .map(asset => asset.id);
}

function buildInitialConfigurationFromApplicationMetadata(
  image: ImageOrSummary,
  applicationMetadata: ApplicationMetadata | undefined,
  aiModels: readonly ExtensionAiModel[]
): GenerationInitialConfigurationType | undefined
{
  const items = applicationMetadata?.items ?? [];
  const candidateItem = items.find(
    item => item.generation !== undefined && instanceOfGenerationRecipe(item.value) === true
  ) ?? items.find(item => item.generation !== undefined);
  if (candidateItem === undefined || candidateItem.generation === undefined)
  {
    return undefined;
  }

  const { extensionId, generation, value } = candidateItem;
  const matchingModel = aiModels.find(
    model => model.extensionId === extensionId && model.technicalId === generation.aiModelTechnicalId
  );

  let parameters: Record<string, unknown> | undefined = undefined;
  let textualPrompt: string | undefined = undefined;
  if (instanceOfGenerationRecipe(value) === true)
  {
    if (value.prompt.kind === PromptKind.Instructions && isPlainRecord(value.prompt.value) === true)
    {
      parameters = value.prompt.value;
    }
    else if (value.prompt.kind === PromptKind.Textual && typeof value.prompt.text === "string" && value.prompt.text.length > 0)
    {
      textualPrompt = value.prompt.text;
    }
  }

  return {
    extensionId,
    aiModelTechnicalId: generation.aiModelTechnicalId,
    aiModelName: matchingModel?.name ?? generation.aiModelTechnicalId,
    ...(parameters !== undefined ? { parameters } : {}),
    ...(textualPrompt !== undefined ? { textualPrompt } : {}),
    ...(generation.inputSlots !== undefined && generation.inputSlots.length > 0 ? { inputSlots: generation.inputSlots } : {}),
    outputCount: 1,
    outputFormat: image.format,
    targetRepositoryId: image.repositoryId
  };
}

export default {
  search,
  counts,
  get,
  create,
  cancel,
  retry,
  delete: deleteJob,
  generationModalities: GENERATION_MODALITIES,
  allJobStatuses: ALL_JOB_STATUSES,
  activeJobStatuses: ACTIVE_JOB_STATUS_LIST,
  isGenerationModality,
  getModelGenerationModalities,
  filterGenerationModels,
  findPreferredSeedSlot,
  filterCompatibleModelsForSeedImages,
  resolveDefaultTargetRepositoryId,
  isActiveJobStatus,
  getModelKey,
  getModalityTranslationKey,
  getJobStatusPresentation,
  getErrorCodeTranslationKey,
  extractOutputImageIds,
  buildInitialConfigurationFromApplicationMetadata
};
