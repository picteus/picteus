import { type ReactElement, useCallback, useMemo, useState } from "react";
import { Button, Stack } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import {
  AiModelModality,
  Extension,
  ExtensionAiModel,
  GenerationApiGenerationListRequest,
  GenerationJob,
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
  compareGenerationJobs,
  computeGenerationFilterFacets,
  computeGenerationStatusCounts,
  type GenerationFilterSelectionType,
  GenerationsGrid,
  GenerationsHeader,
  GenerationsTable,
  GenerationsToolbar,
  mapStatusScopeToServerStatus,
  matchesGenerationJobStatusSelection,
  matchesGenerationSearch,
  resolveExtensionDisplayName
} from "./components";


const GENERATION_HISTORY_FETCH_LIMIT = 200;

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

  const effectiveServerStatus = useMemo<GenerationJobStatus | undefined>(
    () => viewSettings.selectedStatus ?? mapStatusScopeToServerStatus(viewSettings.statusScope),
    [ viewSettings.selectedStatus, viewSettings.statusScope ]
  );

  const serverListParameters = useMemo<GenerationApiGenerationListRequest>(() =>
  {
    const parameters: GenerationApiGenerationListRequest = {
      take: GENERATION_HISTORY_FETCH_LIMIT
    };
    if (effectiveServerStatus !== undefined)
    {
      parameters.status = effectiveServerStatus;
    }
    if (viewSettings.selectedExtensionId !== undefined)
    {
      parameters.extensionId = viewSettings.selectedExtensionId;
    }
    if (viewSettings.selectedAiModelTechnicalId !== undefined)
    {
      parameters.aiModelTechnicalId = viewSettings.selectedAiModelTechnicalId;
    }
    if (viewSettings.selectedModality !== undefined)
    {
      parameters.modality = viewSettings.selectedModality;
    }
    return parameters;
  }, [
    effectiveServerStatus,
    viewSettings.selectedExtensionId,
    viewSettings.selectedAiModelTechnicalId,
    viewSettings.selectedModality
  ]);

  const { data: baselineJobsResult, isLoading: isLoadingBaselineJobs } = useGenerationJobs({
    take: GENERATION_HISTORY_FETCH_LIMIT
  });
  const { data: filteredJobsResult, isLoading: isLoadingFilteredJobs } = useGenerationJobs(serverListParameters);

  const generationModels = useMemo<ExtensionAiModel[]>(
    () => GenerationService.filterGenerationModels(aiModels),
    [ aiModels ]
  );
  const hasGenerationModels = generationModels.length > 0;

  const extensionsById = useMemo<Map<string, Extension>>(
    () => new Map<string, Extension>(extensions.map(extension => [ extension.manifest.id, extension ])),
    [ extensions ]
  );

  const baselineJobs = useMemo<GenerationJob[]>(() => baselineJobsResult?.items ?? [], [ baselineJobsResult ]);
  const filteredJobs = useMemo<GenerationJob[]>(() => filteredJobsResult?.items ?? [], [ filteredJobsResult ]);
  const totalBaselineJobsCount = baselineJobsResult?.totalCount ?? baselineJobs.length;

  const normalizedSearchQuery = searchText.trim().toLowerCase();

  const searchMatchedBaselineJobs = useMemo<GenerationJob[]>(
    () => baselineJobs.filter(job => matchesGenerationSearch(job, normalizedSearchQuery, extensionsById) === true),
    [ baselineJobs, normalizedSearchQuery, extensionsById ]
  );

  const filterSelection = useMemo<GenerationFilterSelectionType>(() => ({
    statusScope: viewSettings.statusScope,
    selectedStatus: viewSettings.selectedStatus,
    selectedExtensionId: viewSettings.selectedExtensionId,
    selectedAiModelTechnicalId: viewSettings.selectedAiModelTechnicalId,
    selectedModality: viewSettings.selectedModality
  }), [
    viewSettings.statusScope,
    viewSettings.selectedStatus,
    viewSettings.selectedExtensionId,
    viewSettings.selectedAiModelTechnicalId,
    viewSettings.selectedModality
  ]);

  const statusCounts = useMemo(
    () => computeGenerationStatusCounts(baselineJobs, filterSelection),
    [ baselineJobs, filterSelection ]
  );

  const filterFacets = useMemo(
    () => computeGenerationFilterFacets(
      baselineJobs,
      searchMatchedBaselineJobs,
      generationModels,
      extensionsById,
      filterSelection
    ),
    [ baselineJobs, searchMatchedBaselineJobs, generationModels, extensionsById, filterSelection ]
  );

  const visibleJobs = useMemo<GenerationJob[]>(() =>
  {
    const filtered = filteredJobs.filter(job =>
      matchesGenerationJobStatusSelection(job, viewSettings.statusScope, viewSettings.selectedStatus) === true
      && matchesGenerationSearch(job, normalizedSearchQuery, extensionsById) === true
    );
    return filtered.sort((firstJob, secondJob) =>
      compareGenerationJobs(firstJob, secondJob, viewSettings.sortCriterion, viewSettings.isSortAscending)
    );
  }, [
    filteredJobs,
    viewSettings.statusScope,
    viewSettings.selectedStatus,
    normalizedSearchQuery,
    viewSettings.sortCriterion,
    viewSettings.isSortAscending,
    extensionsById
  ]);

  const pageSize = viewSettings.pageSize;
  const totalPages = Math.max(1, Math.ceil(visibleJobs.length / pageSize));
  const effectivePage = Math.min(currentPage, totalPages);

  const paginatedJobs = useMemo<GenerationJob[]>(() =>
  {
    const startIndex = (effectivePage - 1) * pageSize;
    return visibleJobs.slice(startIndex, startIndex + pageSize);
  }, [ visibleJobs, effectivePage, pageSize ]);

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
      selectedStatus: undefined
    }));
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleSelectStatus = useCallback((selectedStatus?: GenerationJobStatus): void =>
  {
    updateSettings(previous => ({
      ...previous,
      selectedStatus,
      statusScope: selectedStatus !== undefined ? "all" : previous.statusScope
    }));
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleSelectExtension = useCallback((selectedExtensionId?: string): void =>
  {
    updateSettings(previous =>
    {
      let nextModelTechnicalId = previous.selectedAiModelTechnicalId;
      if (selectedExtensionId !== undefined && nextModelTechnicalId !== undefined)
      {
        const modelMatchesExtension = generationModels.some(
          model => model.extensionId === selectedExtensionId && model.technicalId === nextModelTechnicalId
        ) || baselineJobs.some(
          job => job.extensionId === selectedExtensionId && job.aiModelTechnicalId === nextModelTechnicalId
        );
        if (modelMatchesExtension === false)
        {
          nextModelTechnicalId = undefined;
        }
      }
      return {
        ...previous,
        selectedExtensionId,
        selectedAiModelTechnicalId: nextModelTechnicalId
      };
    });
    setCurrentPage(1);
  }, [ updateSettings, generationModels, baselineJobs ]);

  const handleSelectModel = useCallback((selectedAiModelTechnicalId?: string): void =>
  {
    updateSettings(previous => ({ ...previous, selectedAiModelTechnicalId }));
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleSelectModality = useCallback((selectedModality?: AiModelModality): void =>
  {
    updateSettings(previous => ({ ...previous, selectedModality }));
    setCurrentPage(1);
  }, [ updateSettings ]);

  const handleClearPopoverFilters = useCallback((): void =>
  {
    updateSettings(previous => ({
      ...previous,
      selectedStatus: undefined,
      selectedExtensionId: undefined,
      selectedAiModelTechnicalId: undefined,
      selectedModality: undefined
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
      selectedStatus: undefined,
      selectedExtensionId: undefined,
      selectedAiModelTechnicalId: undefined,
      selectedModality: undefined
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
    if (viewSettings.selectedStatus !== undefined)
    {
      const statusLabel = t(GenerationService.getJobStatusPresentation(viewSettings.selectedStatus).labelKey);
      pills.push({
        key: "status",
        label: t("catalog.filters.statusPill", { values: statusLabel }),
        onRemove: () => handleSelectStatus(undefined)
      });
    }
    if (viewSettings.selectedExtensionId !== undefined)
    {
      pills.push({
        key: "extension",
        label: t("generation.catalog.filters.extensionPill", {
          value: resolveExtensionDisplayName(viewSettings.selectedExtensionId, extensionsById)
        }),
        onRemove: () => handleSelectExtension(undefined)
      });
    }
    if (viewSettings.selectedAiModelTechnicalId !== undefined)
    {
      const matchedModel = filterFacets.modelOptions.find(
        option => option.technicalId === viewSettings.selectedAiModelTechnicalId
      );
      pills.push({
        key: "model",
        label: t("generation.catalog.filters.modelPill", {
          value: matchedModel?.name ?? viewSettings.selectedAiModelTechnicalId
        }),
        onRemove: () => handleSelectModel(undefined)
      });
    }
    if (viewSettings.selectedModality !== undefined)
    {
      pills.push({
        key: "modality",
        label: t("generation.catalog.filters.modalityPill", {
          value: t(GenerationService.getModalityTranslationKey(viewSettings.selectedModality))
        }),
        onRemove: () => handleSelectModality(undefined)
      });
    }
    return pills;
  }, [
    viewSettings.selectedStatus,
    viewSettings.selectedExtensionId,
    viewSettings.selectedAiModelTechnicalId,
    viewSettings.selectedModality,
    extensionsById,
    filterFacets.modelOptions,
    handleSelectStatus,
    handleSelectExtension,
    handleSelectModel,
    handleSelectModality,
    t
  ]);

  const isInitialLoading = isLoadingModels === true || isLoadingBaselineJobs === true || isLoadingFilteredJobs === true;
  const hasPopoverFilters = viewSettings.selectedStatus !== undefined
    || viewSettings.selectedExtensionId !== undefined
    || viewSettings.selectedAiModelTechnicalId !== undefined
    || viewSettings.selectedModality !== undefined;
  const hasActiveFilters = searchText.trim().length > 0
    || viewSettings.statusScope !== "all"
    || hasPopoverFilters === true;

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
          jobsCount={totalBaselineJobsCount}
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
            selectedStatus={viewSettings.selectedStatus}
            selectedExtensionId={viewSettings.selectedExtensionId}
            selectedAiModelTechnicalId={viewSettings.selectedAiModelTechnicalId}
            selectedModality={viewSettings.selectedModality}
            statusFilterCounts={filterFacets.statusCounts}
            extensionOptions={filterFacets.extensionOptions}
            modelOptions={filterFacets.modelOptions}
            modalityCounts={filterFacets.modalityCounts}
            onSelectStatus={handleSelectStatus}
            onSelectExtension={handleSelectExtension}
            onSelectModel={handleSelectModel}
            onSelectModality={handleSelectModality}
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
            shownCount={visibleJobs.length}
            totalCount={totalBaselineJobsCount}
            onClearAllFilters={handleClearPopoverFilters}
          />
        </Stack>
      )}
      isLoading={isInitialLoading}
      totalCount={totalBaselineJobsCount}
      visibleCount={visibleJobs.length}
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
        totalCount: visibleJobs.length,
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
