import {
  AiModelModality,
  Extension,
  ExtensionAiModel,
  GenerationJobCountsResult,
  GenerationJobFilter,
  GenerationJobSorting,
  GenerationJobSortingProperty,
  GenerationJobStatus
} from "@picteus/ws-client";

import { GenerationsSortCriterionType, GenerationsStatusScopeType, GenerationsViewSettingsType } from "types";
import { GenerationService } from "app/services";
import {
  type GenerationFilterExtensionOptionType,
  type GenerationFilterModelOptionType
} from "./GenerationsFiltersPopover/GenerationsFiltersPopover.tsx";
import { type GenerationsStatusCountsType } from "./GenerationsToolbar/GenerationsToolbar.tsx";
import { resolveExtensionDisplayName } from "./generationJobFormatting.ts";


type GenerationFilterFacetsType =
  {
    readonly statusCounts: Record<GenerationJobStatus, number>;
    readonly extensionOptions: GenerationFilterExtensionOptionType[];
    readonly modelOptions: GenerationFilterModelOptionType[];
    readonly modalityCounts: Record<AiModelModality, number>;
  };

function mapStatusScopeToServerStatuses(
  statusScope: GenerationsStatusScopeType
): GenerationJobStatus[] | undefined
{
  switch (statusScope)
  {
    case "active":
      return [ ...GenerationService.activeJobStatuses ];
    case "completed":
      return [ GenerationJobStatus.Completed ];
    case "failed":
      return [ GenerationJobStatus.Failed ];
    case "cancelled":
      return [ GenerationJobStatus.Cancelled ];
    default:
      return undefined;
  }
}

export function buildGenerationJobFilter(
  viewSettings: GenerationsViewSettingsType,
  searchText: string
): GenerationJobFilter
{
  const filter: GenerationJobFilter = {};
  const effectiveStatuses = viewSettings.selectedStatuses.length > 0
    ? [ ...viewSettings.selectedStatuses ]
    : mapStatusScopeToServerStatuses(viewSettings.statusScope);
  if (effectiveStatuses !== undefined && effectiveStatuses.length > 0)
  {
    filter.statuses = effectiveStatuses;
  }
  if (viewSettings.selectedExtensionIds.length > 0)
  {
    filter.extensionIds = [ ...viewSettings.selectedExtensionIds ];
  }
  if (viewSettings.selectedAiModelTechnicalIds.length > 0)
  {
    filter.aiModelTechnicalIds = [ ...viewSettings.selectedAiModelTechnicalIds ];
  }
  if (viewSettings.selectedModalities.length > 0)
  {
    filter.modalities = [ ...viewSettings.selectedModalities ];
  }
  const trimmedSearch = searchText.trim();
  if (trimmedSearch.length > 0)
  {
    filter.search = trimmedSearch;
  }
  return filter;
}

export function mapSortCriterionToServerSorting(
  sortCriterion: GenerationsSortCriterionType,
  isSortAscending: boolean
): GenerationJobSorting
{
  let property: GenerationJobSortingProperty;
  switch (sortCriterion)
  {
    case "model":
      property = GenerationJobSortingProperty.Model;
      break;
    case "duration":
      property = GenerationJobSortingProperty.Duration;
      break;
    case "status":
      property = GenerationJobSortingProperty.Status;
      break;
    case "createdOn":
    default:
      property = GenerationJobSortingProperty.CreationDate;
      break;
  }
  return {
    property,
    isAscending: isSortAscending
  };
}

export function computeGenerationStatusCountsFromFacets(
  countsResult?: GenerationJobCountsResult
): GenerationsStatusCountsType
{
  let all = 0;
  let active = 0;
  let completed = 0;
  let failed = 0;
  let cancelled = 0;

  for (const entry of countsResult?.statuses ?? [])
  {
    all += entry.count;
    if (GenerationService.isActiveJobStatus(entry.status) === true)
    {
      active += entry.count;
    }
    else if (entry.status === GenerationJobStatus.Completed)
    {
      completed += entry.count;
    }
    else if (entry.status === GenerationJobStatus.Failed)
    {
      failed += entry.count;
    }
    else if (entry.status === GenerationJobStatus.Cancelled)
    {
      cancelled += entry.count;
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

export function computeGenerationFilterFacetsFromCounts(
  countsResult: GenerationJobCountsResult | undefined,
  generationModels: readonly ExtensionAiModel[],
  extensionsById: ReadonlyMap<string, Extension>,
  viewSettings: GenerationsViewSettingsType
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
  for (const entry of countsResult?.statuses ?? [])
  {
    statusCounts[entry.status] = entry.count;
  }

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
  for (const entry of countsResult?.modalities ?? [])
  {
    modalityCounts[entry.modality] = entry.count;
  }

  const countsByExtensionId = new Map<string, number>();
  for (const entry of countsResult?.extensions ?? [])
  {
    countsByExtensionId.set(entry.extensionId, entry.count);
  }

  const extensionIds = new Set<string>();
  for (const model of generationModels)
  {
    extensionIds.add(model.extensionId);
  }
  for (const entry of countsResult?.extensions ?? [])
  {
    extensionIds.add(entry.extensionId);
  }
  for (const selectedExtensionId of viewSettings.selectedExtensionIds)
  {
    extensionIds.add(selectedExtensionId);
  }

  const extensionOptions = [ ...extensionIds ]
    .map<GenerationFilterExtensionOptionType>(extensionId => ({
      id: extensionId,
      name: resolveExtensionDisplayName(extensionId, extensionsById),
      extension: extensionsById.get(extensionId),
      count: countsByExtensionId.get(extensionId) ?? 0
    }))
    .sort((first, second) => first.name.localeCompare(second.name));

  const selectedExtensionSet = new Set<string>(viewSettings.selectedExtensionIds);
  const countsByTechnicalId = new Map<string, number>();
  const modelsByTechnicalId = new Map<string, { readonly technicalId: string; readonly name: string; readonly extensionId: string }>();

  function registerModel(technicalId: string, name: string, extensionId: string): void
  {
    if (selectedExtensionSet.size > 0 && selectedExtensionSet.has(extensionId) === false)
    {
      return;
    }
    if (modelsByTechnicalId.has(technicalId) === false)
    {
      modelsByTechnicalId.set(technicalId, { technicalId, name, extensionId });
    }
  }

  for (const entry of countsResult?.aiModels ?? [])
  {
    countsByTechnicalId.set(entry.aiModelTechnicalId, (countsByTechnicalId.get(entry.aiModelTechnicalId) ?? 0) + entry.count);
    registerModel(entry.aiModelTechnicalId, entry.aiModelName, entry.extensionId);
  }

  for (const model of generationModels)
  {
    registerModel(model.technicalId, model.name, model.extensionId);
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
