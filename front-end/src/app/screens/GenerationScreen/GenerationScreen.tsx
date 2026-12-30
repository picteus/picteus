import { type ReactElement, useCallback, useMemo, useState } from "react";
import { Button, Stack } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import {
  AiModelModality,
  Extension,
  ExtensionAiModel,
  GenerationJob,
  GenerationJobCountsParameters,
  GenerationJobFilter,
  GenerationJobSearchParameters,
  GenerationJobStatus,
  ImageSummary
} from "@picteus/ws-client";

import { GenerationsSortCriterionType, GenerationsStatusScopeType, GenerationsViewSettingsType } from "types";
import { ApiCallError, ROUTES, ToastService } from "utils";
import {
  useAiModels,
  useCancelGenerationJobMutation,
  useCatalogViewSettings,
  useConfirmAction,
  useDeleteGenerationJobMutation,
  useExtensions,
  useGenerationJobCounts,
  useGenerationJobs,
  useImageDetailModal,
  useImageGenerationModal,
  useImageSummariesByIds,
  useOpenGeneratedImagesInDesk,
  useRetryGenerationJobMutation
} from "app/hooks";
import { GenerationService, StorageService } from "app/services";
import {
  type CatalogActiveFilterPillType,
  CatalogActiveFiltersBar,
  CatalogScreenLayout,
  Common,
  EmptyStateBox,
  StackableScreen
} from "app/components";
import {
  buildGenerationJobFilter,
  computeGenerationFilterFacetsFromCounts,
  computeGenerationStatusCountsFromFacets,
  GenerationsGrid,
  GenerationsHeader,
  GenerationsTable,
  GenerationsToolbar,
  mapSortCriterionToServerSorting,
  resolveExtensionDisplayName
} from "./components";


function toggleArrayItem<T>(items: readonly T[], value: T): T[]
{
  return items.includes(value) === true
    ? items.filter(item => item !== value)
    : [ ...items, value ];
}

export default function GenerationScreen(): ReactElement
{
  return (
    <StackableScreen screen="generation">
      <GenerationScreenContent/>
    </StackableScreen>
  );
}

function GenerationScreenContent(): ReactElement
{
  const [ t ] = useTranslation();
  const navigate = useNavigate();
  const confirmAction = useConfirmAction();
  const openImageDetailModal = useImageDetailModal();
  const openImageGenerationModal = useImageGenerationModal();
  const openGeneratedImagesInDesk = useOpenGeneratedImagesInDesk();

  const { data: aiModels = [], isLoading: isLoadingModels } = useAiModels();
  const { data: extensions = [] } = useExtensions();

  const cancelJobMutation = useCancelGenerationJobMutation();
  const retryJobMutation = useRetryGenerationJobMutation();
  const deleteJobMutation = useDeleteGenerationJobMutation();

  const {
    viewSettings,
    updateSettings,
    setViewMode,
    setSortCriterion,
    toggleSortDirection,
    handleHeaderSort
  } = useCatalogViewSettings<GenerationsViewSettingsType, GenerationsSortCriterionType>({
    load: StorageService.getGenerationsViewSettings,
    save: StorageService.setGenerationsViewSettings,
    // We sort alphabetically A to Z for model and lifecycle order for status, and newest or longest first for creation date and duration
    getDefaultAscending: criterion => criterion === "model" || criterion === "status"
  });

  const [ searchText, setSearchText ] = useState<string>("");
  const [ currentPage, setCurrentPage ] = useState<number>(1);

  const pageSize = viewSettings.pageSize;

  const jobFilter = useMemo<GenerationJobFilter>(
    () => buildGenerationJobFilter(viewSettings, searchText),
    [ viewSettings, searchText ]
  );

  const countsParameters = useMemo<GenerationJobCountsParameters>(
    () => ({ filter: jobFilter }),
    [ jobFilter ]
  );

  const searchParameters = useMemo<GenerationJobSearchParameters>(
    () => ({
      filter: jobFilter,
      sorting: mapSortCriterionToServerSorting(viewSettings.sortCriterion, viewSettings.isSortAscending),
      range: {
        skip: (currentPage - 1) * pageSize,
        take: pageSize
      }
    }),
    [ jobFilter, viewSettings.sortCriterion, viewSettings.isSortAscending, currentPage, pageSize ]
  );

  const { data: countsResult, isLoading: isLoadingCounts } = useGenerationJobCounts(countsParameters);
  const { data: searchResult, isLoading: isLoadingJobs } = useGenerationJobs(searchParameters);

  const generationModels = useMemo<ExtensionAiModel[]>(
    () => GenerationService.filterGenerationModels(aiModels),
    [ aiModels ]
  );
  const hasGenerationModels = generationModels.length > 0;

  const extensionsById = useMemo<Map<string, Extension>>(
    () => new Map<string, Extension>(extensions.map(extension => [ extension.manifest.id, extension ])),
    [ extensions ]
  );

  const paginatedJobs = useMemo<GenerationJob[]>(() => searchResult?.items ?? [], [ searchResult ]);
  const filteredTotalCount = searchResult?.totalCount ?? paginatedJobs.length;

  const statusCounts = useMemo(
    () => computeGenerationStatusCountsFromFacets(countsResult),
    [ countsResult ]
  );

  const filterFacets = useMemo(
    () => computeGenerationFilterFacetsFromCounts(
      countsResult,
      generationModels,
      extensionsById,
      viewSettings
    ),
    [ countsResult, generationModels, extensionsById, viewSettings ]
  );

  const totalPages = Math.max(1, Math.ceil(filteredTotalCount / pageSize));
  const effectivePage = Math.min(currentPage, totalPages);

  const pageOutputImageIds = useMemo<string[]>(() =>
  {
    const uniqueImageIds = new Set<string>();
    for (const job of paginatedJobs)
    {
      if (job.status === GenerationJobStatus.Completed)
      {
        for (const imageId of GenerationService.extractOutputImageIds(job))
        {
          uniqueImageIds.add(imageId);
        }
      }
    }
    return [ ...uniqueImageIds ];
  }, [ paginatedJobs ]);

  const { summaries: pageOutputSummaries } = useImageSummariesByIds(pageOutputImageIds, {
    scope: "generationScreen",
    keepPreviousData: true
  });

  const outputSummariesById = useMemo<Map<string, ImageSummary>>(() =>
  {
    const map = new Map<string, ImageSummary>();
    for (const summary of pageOutputSummaries)
    {
      map.set(summary.id, summary);
    }
    return map;
  }, [ pageOutputSummaries ]);

  const handleSearchTextChange = useCallback((updatedSearchText: string): void =>
  {
    setSearchText(updatedSearchText);
    setCurrentPage(1);
  }, []);

  const handleStatusScopeChange = useCallback((statusScope: GenerationsStatusScopeType): void =>
  {
    updateSettings(previous => ({
      ...previous,
      statusScope,
      selectedStatuses: []
    }));
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleToggleStatus = useCallback((status: GenerationJobStatus): void =>
  {
    updateSettings(previous =>
    {
      const nextStatuses = toggleArrayItem(previous.selectedStatuses, status);
      return {
        ...previous,
        selectedStatuses: nextStatuses,
        statusScope: nextStatuses.length > 0 ? "all" : previous.statusScope
      };
    });
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleToggleExtension = useCallback((extensionId: string): void =>
  {
    updateSettings(previous =>
    {
      const nextExtensionIds = toggleArrayItem(previous.selectedExtensionIds, extensionId);
      let nextModelTechnicalIds = previous.selectedAiModelTechnicalIds;
      if (nextExtensionIds.length > 0 && nextModelTechnicalIds.length > 0)
      {
        const allowedExtensions = new Set<string>(nextExtensionIds);
        nextModelTechnicalIds = nextModelTechnicalIds.filter(technicalId =>
          generationModels.some(model => allowedExtensions.has(model.extensionId) && model.technicalId === technicalId)
          || (countsResult?.aiModels ?? []).some(entry => allowedExtensions.has(entry.extensionId) && entry.aiModelTechnicalId === technicalId)
        );
      }
      return {
        ...previous,
        selectedExtensionIds: nextExtensionIds,
        selectedAiModelTechnicalIds: nextModelTechnicalIds
      };
    });
    setCurrentPage(1);
  }, [ updateSettings, generationModels, countsResult ]);

  const handleToggleModel = useCallback((technicalId: string): void =>
  {
    updateSettings(previous => ({
      ...previous,
      selectedAiModelTechnicalIds: toggleArrayItem(previous.selectedAiModelTechnicalIds, technicalId)
    }));
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleToggleModality = useCallback((modality: AiModelModality): void =>
  {
    updateSettings(previous => ({
      ...previous,
      selectedModalities: toggleArrayItem(previous.selectedModalities, modality)
    }));
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleClearPopoverFilters = useCallback((): void =>
  {
    updateSettings(previous => ({
      ...previous,
      selectedStatuses: [],
      selectedExtensionIds: [],
      selectedAiModelTechnicalIds: [],
      selectedModalities: []
    }));
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleSortCriterionChange = useCallback((sortCriterion: GenerationsSortCriterionType): void =>
  {
    setSortCriterion(sortCriterion);
    setCurrentPage(1);
  }, [ setSortCriterion ]);

  const handleSortDirectionToggle = useCallback((): void =>
  {
    toggleSortDirection();
    setCurrentPage(1);
  }, [ toggleSortDirection ]);

  const handleTableHeaderSort = useCallback((sortCriterion: GenerationsSortCriterionType): void =>
  {
    handleHeaderSort(sortCriterion);
    setCurrentPage(1);
  }, [ handleHeaderSort ]);

  const handlePageSizeChange = useCallback((updatedPageSize: number): void =>
  {
    updateSettings(previous => ({ ...previous, pageSize: updatedPageSize }));
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleClearAllFilters = useCallback((): void =>
  {
    setSearchText("");
    updateSettings(previous => ({
      ...previous,
      statusScope: "all",
      selectedStatuses: [],
      selectedExtensionIds: [],
      selectedAiModelTechnicalIds: [],
      selectedModalities: []
    }));
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleNewGeneration = useCallback((): void =>
  {
    openImageGenerationModal();
  }, [ openImageGenerationModal ]);

  const handleRerunJob = useCallback((job: GenerationJob): void =>
  {
    openImageGenerationModal({ initialJob: job });
  }, [ openImageGenerationModal ]);

  const handleOpenImageDetail = useCallback((image: ImageSummary, images: readonly ImageSummary[]): void =>
  {
    openImageDetailModal({
      image,
      images: [ ...images ]
    });
  }, [ openImageDetailModal ]);

  const handleOpenInDesk = useCallback((job: GenerationJob, outputSummaries: readonly ImageSummary[]): void =>
  {
    void openGeneratedImagesInDesk({ job, outputImages: outputSummaries });
  }, [ openGeneratedImagesInDesk ]);

  const handleCancelJob = useCallback((jobId: string): void =>
  {
    cancelJobMutation.mutate(jobId, {
      onError: (error: Error) =>
      {
        ToastService.apiCallError(error as unknown as ApiCallError);
      }
    });
  }, [ cancelJobMutation ]);

  const handleRetryJob = useCallback((jobId: string): void =>
  {
    retryJobMutation.mutate(jobId, {
      onError: (error: Error) =>
      {
        ToastService.apiCallError(error as unknown as ApiCallError);
      }
    });
  }, [ retryJobMutation ]);

  const handleDeleteJob = useCallback((job: GenerationJob): void =>
  {
    if (GenerationService.isActiveJobStatus(job.status) === true)
    {
      return;
    }

    confirmAction({
      onConfirm: () =>
      {
        deleteJobMutation.mutate(job.id, {
          onError: (error: Error) =>
          {
            ToastService.apiCallError(error as unknown as ApiCallError);
          }
        });
      },
      options: {
        title: t("generation.catalog.deleteConfirm.title"),
        message: t("generation.catalog.deleteConfirm.message"),
        question: t("generation.catalog.deleteConfirm.question", { modelName: job.aiModelName })
      },
      extensionId: job.extensionId
    });
  }, [ confirmAction, deleteJobMutation, t ]);

  const activeFilterPills = useMemo<CatalogActiveFilterPillType[]>(() =>
  {
    const pills: CatalogActiveFilterPillType[] = [];
    for (const status of viewSettings.selectedStatuses)
    {
      const statusLabel = t(GenerationService.getJobStatusPresentation(status).labelKey);
      pills.push({
        key: `status:${status}`,
        label: t("catalog.filters.statusPill", { values: statusLabel }),
        onRemove: () => handleToggleStatus(status)
      });
    }
    for (const extensionId of viewSettings.selectedExtensionIds)
    {
      pills.push({
        key: `extension:${extensionId}`,
        label: t("generation.catalog.filters.extensionPill", {
          value: resolveExtensionDisplayName(extensionId, extensionsById)
        }),
        onRemove: () => handleToggleExtension(extensionId)
      });
    }
    for (const technicalId of viewSettings.selectedAiModelTechnicalIds)
    {
      const matchedModel = filterFacets.modelOptions.find(option => option.technicalId === technicalId);
      pills.push({
        key: `model:${technicalId}`,
        label: t("generation.catalog.filters.modelPill", {
          value: matchedModel?.name ?? technicalId
        }),
        onRemove: () => handleToggleModel(technicalId)
      });
    }
    for (const modality of viewSettings.selectedModalities)
    {
      pills.push({
        key: `modality:${modality}`,
        label: t("generation.catalog.filters.modalityPill", {
          value: t(GenerationService.getModalityTranslationKey(modality))
        }),
        onRemove: () => handleToggleModality(modality)
      });
    }
    return pills;
  }, [
    viewSettings.selectedStatuses,
    viewSettings.selectedExtensionIds,
    viewSettings.selectedAiModelTechnicalIds,
    viewSettings.selectedModalities,
    extensionsById,
    filterFacets.modelOptions,
    handleToggleStatus,
    handleToggleExtension,
    handleToggleModel,
    handleToggleModality,
    t
  ]);

  const isInitialLoading = isLoadingModels === true || isLoadingCounts === true || isLoadingJobs === true;
  const hasPopoverFilters = viewSettings.selectedStatuses.length > 0
    || viewSettings.selectedExtensionIds.length > 0
    || viewSettings.selectedAiModelTechnicalIds.length > 0
    || viewSettings.selectedModalities.length > 0;
  const hasActiveFilters = searchText.trim().length > 0
    || viewSettings.statusScope !== "all"
    || hasPopoverFilters === true;
  const totalJobsCount = statusCounts.all;

  const noModelsEmptyFallback = isLoadingModels === false && hasGenerationModels === false ? (
    <EmptyStateBox
      icon={<IconSparkles size={Common.IconMediumSize} stroke={Common.IconStrokeSize}/>}
      title={t("generation.noModelsTitle")}
      description={t("generation.noModelsDescription")}
      action={(
        <Button onClick={() => navigate(ROUTES.extensions)}>
          {t("generation.openExtensionsAction")}
        </Button>
      )}
    />
  ) : undefined;

  return (
    <CatalogScreenLayout
      header={(
        <GenerationsHeader
          jobsCount={totalJobsCount}
          hasGenerationModels={hasGenerationModels}
          onNewGeneration={handleNewGeneration}
        />
      )}
      toolbar={(
        <Stack gap="xs">
          <GenerationsToolbar
            searchText={searchText}
            onSearchTextChange={handleSearchTextChange}
            statusScope={viewSettings.statusScope}
            onStatusScopeChange={handleStatusScopeChange}
            statusCounts={statusCounts}
            selectedStatuses={viewSettings.selectedStatuses}
            selectedExtensionIds={viewSettings.selectedExtensionIds}
            selectedAiModelTechnicalIds={viewSettings.selectedAiModelTechnicalIds}
            selectedModalities={viewSettings.selectedModalities}
            statusFilterCounts={filterFacets.statusCounts}
            extensionOptions={filterFacets.extensionOptions}
            modelOptions={filterFacets.modelOptions}
            modalityCounts={filterFacets.modalityCounts}
            onToggleStatus={handleToggleStatus}
            onToggleExtension={handleToggleExtension}
            onToggleModel={handleToggleModel}
            onToggleModality={handleToggleModality}
            onClearFilters={handleClearPopoverFilters}
            viewMode={viewSettings.viewMode}
            onViewModeChange={setViewMode}
            sortCriterion={viewSettings.sortCriterion}
            isSortAscending={viewSettings.isSortAscending}
            onSortCriterionChange={handleSortCriterionChange}
            onSortDirectionToggle={handleSortDirectionToggle}
          />
          <CatalogActiveFiltersBar
            pills={activeFilterPills}
            shownCount={filteredTotalCount}
            totalCount={totalJobsCount}
            onClearAllFilters={handleClearPopoverFilters}
          />
        </Stack>
      )}
      isLoading={isInitialLoading}
      totalCount={hasActiveFilters === true ? Math.max(totalJobsCount, 1) : totalJobsCount}
      visibleCount={filteredTotalCount}
      hasActiveFilters={hasActiveFilters}
      emptyIcon={IconSparkles}
      emptyFallback={noModelsEmptyFallback}
      emptyState={{
        title: t("generation.catalog.empty.title"),
        description: t("generation.catalog.empty.description"),
        buttonText: t("generation.catalog.newGenerationAction"),
        buttonAction: handleNewGeneration
      }}
      filteredEmptyState={{
        title: t("generation.catalog.emptyFiltered.title"),
        description: t("generation.catalog.emptyFiltered.description"),
        clearButtonText: t("generation.catalog.clearFilters"),
        onClear: handleClearAllFilters
      }}
      emptyScopeFallback={undefined}
      hasStickyHeader={viewSettings.viewMode === "list"}
      pagination={{
        currentPage: effectivePage,
        pageSize,
        totalCount: filteredTotalCount,
        onPageChange: setCurrentPage,
        onPageSizeChange: handlePageSizeChange
      }}
    >
      {viewSettings.viewMode === "cards" ? (
        <GenerationsGrid
          jobs={paginatedJobs}
          extensionsById={extensionsById}
          outputSummariesById={outputSummariesById}
          hasGenerationModels={hasGenerationModels}
          onRerun={handleRerunJob}
          onOpenImageDetail={handleOpenImageDetail}
          onOpenInDesk={handleOpenInDesk}
          onCancel={handleCancelJob}
          onRetry={handleRetryJob}
          onDelete={handleDeleteJob}
        />
      ) : (
        <GenerationsTable
          jobs={paginatedJobs}
          extensionsById={extensionsById}
          outputSummariesById={outputSummariesById}
          hasGenerationModels={hasGenerationModels}
          sortCriterion={viewSettings.sortCriterion}
          isSortAscending={viewSettings.isSortAscending}
          onSort={handleTableHeaderSort}
          onRerun={handleRerunJob}
          onOpenImageDetail={handleOpenImageDetail}
          onOpenInDesk={handleOpenInDesk}
          onCancel={handleCancelJob}
          onRetry={handleRetryJob}
          onDelete={handleDeleteJob}
        />
      )}
    </CatalogScreenLayout>
  );
}
