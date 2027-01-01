import { type ReactElement, useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Stack } from "@mantine/core";
import { IconFolderSearch, IconUpload } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Repository, RepositoryActivity } from "@picteus/ws-client";

import {
  ExplorerNavigationStateType,
  FolderTypes,
  RepositoriesSortCriterionType,
  RepositoriesViewSettingsType,
  RepositoryFilterableStatusType
} from "types";
import { computeMainRoute, computeRepositoryRoute, ROUTES } from "utils";
import { useActionModalContext } from "app/context";
import {
  useCatalogViewSettings,
  useFolderPicker,
  useOpenWindow,
  useRepositories,
  useRepositoriesImageCounts,
  useRepositoryActivities
} from "app/hooks";
import { RepositoriesService, StorageService } from "app/services";
import {
  CatalogActiveFilterPillType,
  CatalogActiveFiltersBar,
  CatalogDetailDrawer,
  CatalogScreenLayout,
  Common,
  EntityIcons,
  RepositoriesToolbar,
  RepositoryIcon,
  RepositoryModalTitle,
  StackableScreen,
  useStackNavigator
} from "app/components";

import RepositoryImagesScreen from "../RepositoryImagesScreen/RepositoryImagesScreen.tsx";
import {
  AddOrUpdateRepository,
  RepositoriesFiltersPopover,
  RepositoriesGettingStartedSlot,
  RepositoriesGrid,
  RepositoriesHeader,
  RepositoriesTable,
  RepositoryDrawerContent,
  RepositoryDrawerHeader,
  UploadImagesModal
} from "./components";


export default function RepositoriesScreen(): ReactElement
{
  return (
    <StackableScreen screen="repositories">
      <RepositoriesScreenContent/>
    </StackableScreen>
  );
}

function RepositoriesScreenContent(): ReactElement
{
  const [ t ] = useTranslation();
  const navigate = useNavigate();
  const { data: repositories = [], isLoading } = useRepositories();
  const { data: activities = [] } = useRepositoryActivities();
  const [ selectedRepositoryId, setSelectedRepositoryId ] = useState<string>();
  const { addModal } = useActionModalContext();
  const openFolderPicker = useFolderPicker();
  const stackNavigator = useStackNavigator();
  const openWindow = useOpenWindow();

  const {
    viewSettings,
    updateSettings,
    setViewMode,
    setSortCriterion,
    toggleSortDirection,
    handleHeaderSort
  } = useCatalogViewSettings<RepositoriesViewSettingsType, RepositoriesSortCriterionType>({
    load: StorageService.getRepositoriesViewSettings,
    save: StorageService.setRepositoriesViewSettings,
    // A new criterion starts with its natural direction: A to Z for name, issues first for status, most/newest first for counts and dates
    getDefaultAscending: RepositoriesService.isDefaultSortAscending
  });

  const selectedRepository = useMemo<Repository | undefined>(
    () => selectedRepositoryId !== undefined
      ? repositories.find(repositoryItem => repositoryItem.id === selectedRepositoryId)
      : undefined,
    [ repositories, selectedRepositoryId ]
  );

  const handleOpenRepository = useCallback((repository: Repository): void =>
  {
    setSelectedRepositoryId(repository.id);
  }, []);

  const activitiesByRepositoryId = useMemo(
    () => new Map<string, RepositoryActivity>(activities.map(activity => [ activity.id, activity ])),
    [ activities ]
  );

  const imageCounts = useRepositoriesImageCounts(repositories);

  const originCounts = useMemo(
    () => RepositoriesService.computeOriginCounts(repositories),
    [ repositories ]
  );

  const scopedRepositories = useMemo<Repository[]>(
    () => repositories.filter(repository => RepositoriesService.matchesOrigin(repository, viewSettings.originFilter)),
    [ repositories, viewSettings.originFilter ]
  );

  const scopedSearchRepositories = useMemo<Repository[]>(() =>
  {
    const normalizedSearch = viewSettings.searchText.trim().toLowerCase();
    if (normalizedSearch.length === 0)
    {
      return scopedRepositories;
    }
    return scopedRepositories.filter(repository =>
      repository.name.toLowerCase().includes(normalizedSearch) === true
      || (repository.comment ?? "").toLowerCase().includes(normalizedSearch) === true
    );
  }, [ scopedRepositories, viewSettings.searchText ]);

  const statusCounts = useMemo<Record<RepositoryFilterableStatusType, number>>(() =>
  {
    const counts: Record<RepositoryFilterableStatusType, number> = {
      ready: 0,
      indexing: 0,
      disabled: 0,
      unavailable: 0
    };
    for (const repository of scopedSearchRepositories)
    {
      const activity = activitiesByRepositoryId.get(repository.id);
      if (viewSettings.isFilteringWatchingOnly === true && RepositoriesService.isWatching(repository, activity) === false)
      {
        continue;
      }
      counts[RepositoriesService.deriveFilterableStatus(repository, activity)] += 1;
    }
    return counts;
  }, [ scopedSearchRepositories, activitiesByRepositoryId, viewSettings.isFilteringWatchingOnly ]);

  const watchingCount = useMemo<number>(() =>
  {
    let count = 0;
    for (const repository of scopedSearchRepositories)
    {
      const activity = activitiesByRepositoryId.get(repository.id);
      if (RepositoriesService.isWatching(repository, activity) === false)
      {
        continue;
      }
      if (viewSettings.selectedStatuses.length > 0
        && viewSettings.selectedStatuses.includes(RepositoriesService.deriveFilterableStatus(repository, activity)) === false)
      {
        continue;
      }
      count += 1;
    }
    return count;
  }, [ scopedSearchRepositories, activitiesByRepositoryId, viewSettings.selectedStatuses ]);

  const visibleRepositories = useMemo<Repository[]>(
    () =>
    {
      const filtered = scopedSearchRepositories.filter(repository =>
      {
        const activity = activitiesByRepositoryId.get(repository.id);
        if (viewSettings.isFilteringWatchingOnly === true && RepositoriesService.isWatching(repository, activity) === false)
        {
          return false;
        }
        return viewSettings.selectedStatuses.length === 0
          || viewSettings.selectedStatuses.includes(RepositoriesService.deriveFilterableStatus(repository, activity)) === true;
      });
      return [ ...filtered ].sort((repositoryA, repositoryB) =>
        RepositoriesService.compareRepositories(
          repositoryA,
          repositoryB,
          viewSettings.sortCriterion,
          viewSettings.isSortAscending,
          imageCounts,
          activitiesByRepositoryId
        )
      );
    },
    [
      scopedSearchRepositories,
      viewSettings.selectedStatuses,
      viewSettings.isFilteringWatchingOnly,
      viewSettings.isSortAscending,
      viewSettings.sortCriterion,
      imageCounts,
      activitiesByRepositoryId
    ]
  );

  const gettingStartedSlot = (isLoading === false && originCounts.user === 0) ? (
    <RepositoriesGettingStartedSlot onChooseFolder={() => void handleOnChooseFolder()}/>
  ) : undefined;

  function nothing(): void
  {
  }

  function handleOnViewImages(repository: Repository): void
  {
    setSelectedRepositoryId(undefined);
    stackNavigator.push({
      title: repository.name,
      icon: { icon: EntityIcons.repository },
      body: <RepositoryImagesScreen repositoryId={repository.id}/>
    });
  }

  const handleOpenInExplore = useCallback((repository: Repository): void =>
  {
    setSelectedRepositoryId(undefined);
    const navigationState: ExplorerNavigationStateType = {
      openRepositoryId: repository.id,
      requestTimestamp: Date.now()
    };
    navigate(ROUTES.home, { state: navigationState });
  }, [ navigate ]);

  function handleOnOpenInNewWindow(repository: Repository): void
  {
    const url = `${computeMainRoute()}${computeRepositoryRoute(repository.id)}`;
    void openWindow(`repository-${repository.id}`, { url }, false);
  }

  function openAddOrUpdateRepositoryModal(repository?: Repository, initialUrl?: string): void
  {
    if (repository !== undefined)
    {
      addModal({
        title: (
          <RepositoryModalTitle
            repository={repository}
            title={t("addOrUpdateRepositoryModal.updateTitle")}
          />
        ),
        size: "m",
        body: <AddOrUpdateRepository repository={repository} initialUrl={initialUrl}/>
      });
      return;
    }

    addModal({
      title: t("addOrUpdateRepositoryModal.addTitle"),
      icon: { icon: <RepositoryIcon size="md"/> },
      size: "m",
      body: <AddOrUpdateRepository initialUrl={initialUrl}/>
    });
  }

  function openUploadImagesModal(repository?: Repository): void
  {
    if (repository !== undefined)
    {
      addModal({
        title: (
          <RepositoryModalTitle
            repository={repository}
            title={t("repositoryScreen.uploadModal.title")}
          />
        ),
        size: "m",
        body: <UploadImagesModal repository={repository}/>
      });
      return;
    }

    addModal({
      title: t("repositoryScreen.uploadModal.title"),
      icon: { icon: <IconUpload stroke={Common.IconStrokeSize}/> },
      size: "m",
      body: <UploadImagesModal/>
    });
  }

  async function handleOnChooseFolder(): Promise<void>
  {
    const directoryPath = await openFolderPicker(FolderTypes.REPOSITORY);
    if (directoryPath === undefined || directoryPath === "")
    {
      return;
    }
    openAddOrUpdateRepositoryModal(undefined, directoryPath);
  }

  const handleOnSearchTextChange = useCallback((searchText: string): void =>
  {
    updateSettings(previous => ({ ...previous, searchText }));
  }, [ updateSettings ]);

  const handleOnOriginFilterChange = useCallback((originFilter: RepositoriesViewSettingsType["originFilter"]): void =>
  {
    updateSettings(previous => ({ ...previous, originFilter }));
  }, [ updateSettings ]);

  const handleToggleStatus = useCallback((status: RepositoryFilterableStatusType): void =>
  {
    updateSettings(previous => ({
      ...previous,
      selectedStatuses: previous.selectedStatuses.includes(status)
        ? previous.selectedStatuses.filter(existing => existing !== status)
        : [ ...previous.selectedStatuses, status ]
    }));
  }, [ updateSettings ]);

  const handleToggleWatchingOnly = useCallback((): void =>
  {
    updateSettings(previous => ({
      ...previous,
      isFilteringWatchingOnly: previous.isFilteringWatchingOnly === false
    }));
  }, [ updateSettings ]);

  const handleClearFilters = useCallback((): void =>
  {
    updateSettings(previous => ({
      ...previous,
      selectedStatuses: [],
      isFilteringWatchingOnly: false
    }));
  }, [ updateSettings ]);

  const handleClearAllFiltersAndSearch = useCallback((): void =>
  {
    updateSettings(previous => ({
      ...previous,
      searchText: "",
      selectedStatuses: [],
      isFilteringWatchingOnly: false
    }));
  }, [ updateSettings ]);

  const activeFilterPills = useMemo<CatalogActiveFilterPillType[]>(() =>
  {
    const pills: CatalogActiveFilterPillType[] = [];
    if (viewSettings.selectedStatuses.length > 0)
    {
      const statusLabels = viewSettings.selectedStatuses
        .map(status => t(`repositoryScreen.status.${status}`))
        .join(", ");
      pills.push({
        key: "statuses",
        label: t("catalog.filters.statusPill", { values: statusLabels }),
        onRemove: () => updateSettings(previous => ({ ...previous, selectedStatuses: [] }))
      });
    }
    if (viewSettings.isFilteringWatchingOnly === true)
    {
      pills.push({
        key: "watching",
        label: t("repositoryScreen.filters.watchingPill"),
        onRemove: () => updateSettings(previous => ({ ...previous, isFilteringWatchingOnly: false }))
      });
    }
    return pills;
  }, [ viewSettings.selectedStatuses, viewSettings.isFilteringWatchingOnly, updateSettings, t ]);

  const hasOperableUserRepository = useMemo<boolean>(
    () => repositories.some(RepositoriesService.isOperableUserRepository),
    [ repositories ]
  );

  const hasSearchText = viewSettings.searchText.trim().length > 0;
  const hasActiveFiltersOrSearch = hasSearchText === true
    || viewSettings.selectedStatuses.length > 0
    || viewSettings.isFilteringWatchingOnly === true;
  const isHeaderFiltered = hasActiveFiltersOrSearch === true || viewSettings.originFilter !== "all";

  return (
    <>
      <CatalogScreenLayout
        header={(
          <RepositoriesHeader
            repositoriesCount={repositories.length}
            shownCount={visibleRepositories.length}
            isFiltered={isHeaderFiltered}
            canUploadImages={hasOperableUserRepository}
            onAddRepository={() => openAddOrUpdateRepositoryModal()}
            onUploadImages={() => openUploadImagesModal()}
          />
        )}
        toolbar={(
          <Stack gap="xs">
            <RepositoriesToolbar
              searchText={viewSettings.searchText}
              onSearchTextChange={handleOnSearchTextChange}
              originFilter={viewSettings.originFilter}
              onOriginFilterChange={handleOnOriginFilterChange}
              originCounts={originCounts}
              extraFilters={(
                <RepositoriesFiltersPopover
                  selectedStatuses={viewSettings.selectedStatuses}
                  isFilteringWatchingOnly={viewSettings.isFilteringWatchingOnly}
                  statusCounts={statusCounts}
                  watchingCount={watchingCount}
                  onToggleStatus={handleToggleStatus}
                  onToggleWatchingOnly={handleToggleWatchingOnly}
                  onClearAll={handleClearFilters}
                />
              )}
              viewMode={viewSettings.viewMode}
              onViewModeChange={setViewMode}
              sortCriterion={viewSettings.sortCriterion}
              isSortAscending={viewSettings.isSortAscending}
              onSortCriterionChange={setSortCriterion}
              onSortDirectionToggle={toggleSortDirection}
            />
            <CatalogActiveFiltersBar
              pills={activeFilterPills}
              shownCount={visibleRepositories.length}
              totalCount={scopedRepositories.length}
              onClearAllFilters={handleClearFilters}
            />
          </Stack>
        )}
        isLoading={isLoading}
        totalCount={repositories.length}
        visibleCount={visibleRepositories.length}
        hasActiveFilters={hasActiveFiltersOrSearch}
        emptyIcon={IconFolderSearch}
        emptyFallback={gettingStartedSlot}
        filteredEmptyState={{
          title: t("repositoryScreen.emptyFiltered.title"),
          description: t("repositoryScreen.emptyFiltered.description"),
          clearButtonText: t("catalog.filters.clearFilters"),
          onClear: handleClearAllFiltersAndSearch
        }}
        emptyScopeFallback={gettingStartedSlot}
        hasStickyHeader={viewSettings.viewMode === "list"}
      >
        <Stack gap="lg">
          {gettingStartedSlot}
          {viewSettings.viewMode === "cards" ? (
            <RepositoriesGrid
              repositories={visibleRepositories}
              imageCounts={imageCounts}
              activities={activitiesByRepositoryId}
              onOpen={handleOpenRepository}
              onViewImages={handleOnViewImages}
              onViewInExplore={handleOpenInExplore}
              onOpenInNewWindow={handleOnOpenInNewWindow}
              onUploadImages={openUploadImagesModal}
              onEdit={openAddOrUpdateRepositoryModal}
              onDeleted={nothing}
            />
          ) : (
            <RepositoriesTable
              repositories={visibleRepositories}
              imageCounts={imageCounts}
              activities={activitiesByRepositoryId}
              sortCriterion={viewSettings.sortCriterion}
              isSortAscending={viewSettings.isSortAscending}
              onSort={handleHeaderSort}
              onOpen={handleOpenRepository}
              onViewImages={handleOnViewImages}
              onViewInExplore={handleOpenInExplore}
              onOpenInNewWindow={handleOnOpenInNewWindow}
              onUploadImages={openUploadImagesModal}
              onEdit={openAddOrUpdateRepositoryModal}
              onDeleted={nothing}
            />
          )}
        </Stack>
      </CatalogScreenLayout>
      <CatalogDetailDrawer
        opened={selectedRepository !== undefined}
        onClose={() => setSelectedRepositoryId(undefined)}
        title={
          selectedRepository !== undefined && (
            <RepositoryDrawerHeader
              repository={selectedRepository}
              imageCount={imageCounts[selectedRepository.id]}
              onEdit={openAddOrUpdateRepositoryModal}
              onUploadImages={openUploadImagesModal}
              onViewImages={() => handleOnViewImages(selectedRepository)}
              onViewInExplore={() => handleOpenInExplore(selectedRepository)}
              onOpenInNewWindow={() => handleOnOpenInNewWindow(selectedRepository)}
              onDeleted={nothing}
            />
          )
        }
      >
        {selectedRepository && (
          <RepositoryDrawerContent
            repository={selectedRepository}
            activity={activitiesByRepositoryId.get(selectedRepository.id)}
            imageCount={imageCounts[selectedRepository.id]}
            onViewImages={() => handleOnViewImages(selectedRepository)}
            onViewInExplore={() => handleOpenInExplore(selectedRepository)}
            onOpenInNewWindow={() => handleOnOpenInNewWindow(selectedRepository)}
            onUploadImages={() => openUploadImagesModal(selectedRepository)}
          />
        )}
      </CatalogDetailDrawer>
    </>
  );
}
