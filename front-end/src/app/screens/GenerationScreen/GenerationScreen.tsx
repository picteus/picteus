import { type ReactElement, useCallback, useMemo, useState } from "react";
import { Button } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { Extension, ExtensionAiModel, GenerationJob, GenerationJobStatus, ImageSummary } from "@picteus/ws-client";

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
import { CatalogScreenLayout, Common, EmptyStateBox, StackableScreen } from "app/components";
import {
  compareGenerationJobs,
  GenerationsGrid,
  GenerationsHeader,
  GenerationsStatusCountsType,
  GenerationsTable,
  GenerationsToolbar,
  matchesGenerationSearch,
  matchesGenerationStatusScope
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
  const { data: jobsResult, isLoading: isLoadingJobs } = useGenerationJobs({ take: GENERATION_HISTORY_FETCH_LIMIT });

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

  const generationModels = useMemo<ExtensionAiModel[]>(
    () => GenerationService.filterGenerationModels(aiModels),
    [ aiModels ]
  );
  const hasGenerationModels = generationModels.length > 0;

  const extensionsById = useMemo<Map<string, Extension>>(
    () => new Map<string, Extension>(extensions.map(extension => [ extension.manifest.id, extension ])),
    [ extensions ]
  );

  const jobs = useMemo<GenerationJob[]>(() => jobsResult?.items ?? [], [ jobsResult ]);

  const statusCounts = useMemo<GenerationsStatusCountsType>(() =>
  {
    let active = 0;
    let completed = 0;
    let failed = 0;
    let cancelled = 0;
    for (const job of jobs)
    {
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
      all: jobs.length,
      active,
      completed,
      failed,
      cancelled
    };
  }, [ jobs ]);

  const visibleJobs = useMemo<GenerationJob[]>(() =>
  {
    const normalizedQuery = searchText.trim().toLowerCase();
    const filtered = jobs.filter(job =>
      matchesGenerationStatusScope(job, viewSettings.statusScope) === true
      && matchesGenerationSearch(job, normalizedQuery, extensionsById) === true
    );
    return filtered.sort((firstJob, secondJob) =>
      compareGenerationJobs(firstJob, secondJob, viewSettings.sortCriterion, viewSettings.isSortAscending)
    );
  }, [
    jobs,
    searchText,
    viewSettings.statusScope,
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
    updateSettings(previous => ({ ...previous, statusScope }));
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

  const handleClearFilters = useCallback((): void =>
  {
    setSearchText("");
    updateSettings(previous => ({ ...previous, statusScope: "all" }));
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

  const isInitialLoading = isLoadingModels === true || isLoadingJobs === true;
  const hasActiveFilters = searchText.trim().length > 0 || viewSettings.statusScope !== "all";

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
          jobsCount={jobs.length}
          hasGenerationModels={hasGenerationModels}
          onNewGeneration={handleNewGeneration}
        />
      )}
      toolbar={(
        <GenerationsToolbar
          searchText={searchText}
          onSearchTextChange={handleSearchTextChange}
          statusScope={viewSettings.statusScope}
          onStatusScopeChange={handleStatusScopeChange}
          statusCounts={statusCounts}
          viewMode={viewSettings.viewMode}
          onViewModeChange={setViewMode}
          sortCriterion={viewSettings.sortCriterion}
          isSortAscending={viewSettings.isSortAscending}
          onSortCriterionChange={handleSortCriterionChange}
          onSortDirectionToggle={handleSortDirectionToggle}
        />
      )}
      isLoading={isInitialLoading}
      totalCount={jobs.length}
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
        onClear: handleClearFilters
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
