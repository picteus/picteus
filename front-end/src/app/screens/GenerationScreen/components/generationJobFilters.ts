import { AiModelModality, Extension, ExtensionAiModel, GenerationJob, GenerationJobStatus } from "@picteus/ws-client";

import { GenerationsStatusScopeType } from "types";
import { GenerationService } from "app/services";
import {
  type GenerationFilterExtensionOptionType,
  type GenerationFilterModelOptionType
} from "./GenerationsFiltersPopover/GenerationsFiltersPopover.tsx";
import { type GenerationsStatusCountsType } from "./GenerationsToolbar/GenerationsToolbar.tsx";
import { matchesGenerationStatusScope, resolveExtensionDisplayName } from "./generationJobFormatting.ts";


export type GenerationFilterSelectionType =
  {
    readonly statusScope: GenerationsStatusScopeType;
    readonly selectedStatus?: GenerationJobStatus;
    readonly selectedExtensionId?: string;
    readonly selectedAiModelTechnicalId?: string;
    readonly selectedModality?: AiModelModality;
  };

type GenerationFilterFacetsType =
  {
    readonly statusCounts: Record<GenerationJobStatus, number>;
    readonly extensionOptions: GenerationFilterExtensionOptionType[];
    readonly modelOptions: GenerationFilterModelOptionType[];
    readonly modalityCounts: Record<AiModelModality, number>;
  };

export function mapStatusScopeToServerStatus(
  statusScope: GenerationsStatusScopeType
): GenerationJobStatus | undefined
{
  switch (statusScope)
  {
    case "completed":
      return GenerationJobStatus.Completed;
    case "failed":
      return GenerationJobStatus.Failed;
    case "cancelled":
      return GenerationJobStatus.Cancelled;
    default:
      return undefined;
  }
}

export function matchesGenerationJobStatusSelection(
  job: GenerationJob,
  statusScope: GenerationsStatusScopeType,
  selectedStatus?: GenerationJobStatus
): boolean
{
  if (selectedStatus !== undefined)
  {
    return job.status === selectedStatus;
  }
  return matchesGenerationStatusScope(job, statusScope);
}

function matchesDimensionFilters(
  job: GenerationJob,
  selection: GenerationFilterSelectionType,
  excludedDimension?: "status" | "extension" | "model" | "modality"
): boolean
{
  if (
    excludedDimension !== "status"
    && matchesGenerationJobStatusSelection(job, selection.statusScope, selection.selectedStatus) === false
  )
  {
    return false;
  }
  if (
    excludedDimension !== "extension"
    && selection.selectedExtensionId !== undefined
    && job.extensionId !== selection.selectedExtensionId
  )
  {
    return false;
  }
  if (
    excludedDimension !== "model"
    && selection.selectedAiModelTechnicalId !== undefined
    && job.aiModelTechnicalId !== selection.selectedAiModelTechnicalId
  )
  {
    return false;
  }
  return !(excludedDimension !== "modality"
    && selection.selectedModality !== undefined
    && job.modality !== selection.selectedModality);
}

export function computeGenerationStatusCounts(
  baselineJobs: readonly GenerationJob[],
  selection: GenerationFilterSelectionType
): GenerationsStatusCountsType
{
  let all = 0;
  let active = 0;
  let completed = 0;
  let failed = 0;
  let cancelled = 0;

  for (const job of baselineJobs)
  {
    if (matchesDimensionFilters(job, selection, "status") === false)
    {
      continue;
    }
    all += 1;
    if (GenerationService.isActiveJobStatus(job.status) === true)
    {
      active += 1;
    }
    else if (job.status === GenerationJobStatus.Completed)
    {
      completed += 1;
    }
    else if (job.status === GenerationJobStatus.Failed)
    {
      failed += 1;
    }
    else if (job.status === GenerationJobStatus.Cancelled)
    {
      cancelled += 1;
    }
  }

  return {
    all,
    active,
    completed,
    failed,
    cancelled
  };
}

export function computeGenerationFilterFacets(
  baselineJobs: readonly GenerationJob[],
  searchMatchedBaselineJobs: readonly GenerationJob[],
  generationModels: readonly ExtensionAiModel[],
  extensionsById: ReadonlyMap<string, Extension>,
  selection: GenerationFilterSelectionType
): GenerationFilterFacetsType
{
  const statusCounts: Record<GenerationJobStatus, number> = {
    [GenerationJobStatus.Queued]: 0,
    [GenerationJobStatus.Running]: 0,
    [GenerationJobStatus.Polling]: 0,
    [GenerationJobStatus.Cancelling]: 0,
    [GenerationJobStatus.Completed]: 0,
    [GenerationJobStatus.Failed]: 0,
    [GenerationJobStatus.Cancelled]: 0
  };
  const modalityCounts: Record<AiModelModality, number> = {
    [AiModelModality.ImageCaptions]: 0,
    [AiModelModality.ImageEligibleTags]: 0,
    [AiModelModality.ImageEmbeddings]: 0,
    [AiModelModality.TextEmbeddings]: 0,
    [AiModelModality.ImageGeneration]: 0,
    [AiModelModality.ImageEditing]: 0,
    [AiModelModality.ImageInpainting]: 0,
    [AiModelModality.ImageOutpainting]: 0,
    [AiModelModality.ImageUpscaling]: 0,
    [AiModelModality.ImageBackgroundRemoval]: 0
  };
  const countsByExtensionId = new Map<string, number>();
  const countsByTechnicalId = new Map<string, number>();

  for (const job of searchMatchedBaselineJobs)
  {
    if (matchesDimensionFilters(job, selection, "status") === true)
    {
      statusCounts[job.status] = (statusCounts[job.status] ?? 0) + 1;
    }
    if (matchesDimensionFilters(job, selection, "extension") === true)
    {
      countsByExtensionId.set(job.extensionId, (countsByExtensionId.get(job.extensionId) ?? 0) + 1);
    }
    if (matchesDimensionFilters(job, selection, "model") === true)
    {
      countsByTechnicalId.set(job.aiModelTechnicalId, (countsByTechnicalId.get(job.aiModelTechnicalId) ?? 0) + 1);
    }
    if (matchesDimensionFilters(job, selection, "modality") === true)
    {
      modalityCounts[job.modality] = (modalityCounts[job.modality] ?? 0) + 1;
    }
  }

  const extensionIds = new Set<string>();
  for (const model of generationModels)
  {
    extensionIds.add(model.extensionId);
  }
  for (const job of baselineJobs)
  {
    extensionIds.add(job.extensionId);
  }
  if (selection.selectedExtensionId !== undefined)
  {
    extensionIds.add(selection.selectedExtensionId);
  }

  const extensionOptions = [ ...extensionIds ]
    .map<GenerationFilterExtensionOptionType>(extensionId => ({
      id: extensionId,
      name: resolveExtensionDisplayName(extensionId, extensionsById),
      extension: extensionsById.get(extensionId),
      count: countsByExtensionId.get(extensionId) ?? 0
    }))
    .sort((first, second) => first.name.localeCompare(second.name));

  const modelsByTechnicalId = new Map<string, { readonly technicalId: string; readonly name: string; readonly extensionId: string }>();
  for (const model of generationModels)
  {
    if (selection.selectedExtensionId !== undefined && model.extensionId !== selection.selectedExtensionId)
    {
      continue;
    }
    if (modelsByTechnicalId.has(model.technicalId) === false)
    {
      modelsByTechnicalId.set(model.technicalId, {
        technicalId: model.technicalId,
        name: model.name,
        extensionId: model.extensionId
      });
    }
  }
  for (const job of baselineJobs)
  {
    if (selection.selectedExtensionId !== undefined && job.extensionId !== selection.selectedExtensionId)
    {
      continue;
    }
    if (modelsByTechnicalId.has(job.aiModelTechnicalId) === false)
    {
      modelsByTechnicalId.set(job.aiModelTechnicalId, {
        technicalId: job.aiModelTechnicalId,
        name: job.aiModelName,
        extensionId: job.extensionId
      });
    }
  }

  const modelOptions = [ ...modelsByTechnicalId.values() ]
    .map<GenerationFilterModelOptionType>(model => ({
      technicalId: model.technicalId,
      name: model.name,
      extensionId: model.extensionId,
      extension: extensionsById.get(model.extensionId),
      count: countsByTechnicalId.get(model.technicalId) ?? 0
    }))
    .sort((first, second) => first.name.localeCompare(second.name));

  return {
    statusCounts,
    extensionOptions,
    modelOptions,
    modalityCounts
  };
}
