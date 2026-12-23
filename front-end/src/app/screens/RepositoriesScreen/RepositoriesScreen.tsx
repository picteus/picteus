import { type ReactElement, useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Stack } from "@mantine/core";
import { IconFolderSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Repository, RepositoryActivity } from "@picteus/ws-client";

import {
  ExplorerNavigationStateType,
  FolderTypes,
  RepositoriesSortCriterionType,
  RepositoriesViewSettingsType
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
  CatalogDetailDrawer,
  CatalogScreenLayout,
  EntityIcons,
  RepositoryIcon,
  RepositoryIdentity,
  RepositoryModalTitle,
  StackableScreen,
  useStackNavigator
} from "app/components";

import RepositoryImagesScreen from "../RepositoryImagesScreen/RepositoryImagesScreen.tsx";
import {
  AddOrUpdateRepository,
  RepositoriesGettingStartedSlot,
  RepositoriesGrid,
  RepositoriesHeader,
  RepositoriesTable,
  RepositoriesToolbar,
  RepositoryDrawerContent,
  RepositoryMenu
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
    getDefaultAscending: criterion => criterion === "name" || criterion === "status"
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
    () => ({
      all: repositories.length,
      user: repositories.filter(repository => RepositoriesService.isFromExtension(repository) === false).length,
      extensions: repositories.filter(repository => RepositoriesService.isFromExtension(repository) === true).length
    }),
    [ repositories ]
  );

  const visibleRepositories = useMemo(
    () =>
    {
      const searchText = viewSettings.searchText.trim().toLowerCase();
      const filtered = repositories.filter(repository =>
      {
        if (viewSettings.originFilter === "user" && RepositoriesService.isFromExtension(repository) === true)
        {
          return false;
        }
        if (viewSettings.originFilter === "extensions" && RepositoriesService.isFromExtension(repository) === false)
        {
          return false;
        }
        return !(searchText !== "" && repository.name.toLowerCase().includes(searchText) === false && (repository.comment ?? "").toLowerCase().includes(searchText) === false);
      });
      const direction = viewSettings.isSortAscending === true ? 1 : -1;
      return filtered.sort((repositoryA, repositoryB) =>
      {
        switch (viewSettings.sortCriterion)
        {
          case "name":
            return direction * repositoryA.name.localeCompare(repositoryB.name);
          case "createdOn":
            return direction * (repositoryA.creationDate - repositoryB.creationDate);
          case "imageCount":
            return direction * ((imageCounts[repositoryA.id] ?? -1) - (imageCounts[repositoryB.id] ?? -1));
          case "status":
          {
            const statusDelta =
              RepositoriesService.getStatusSortRank(repositoryA, activitiesByRepositoryId.get(repositoryA.id))
              - RepositoriesService.getStatusSortRank(repositoryB, activitiesByRepositoryId.get(repositoryB.id));
            if (statusDelta !== 0)
            {
              return direction * statusDelta;
            }
            return repositoryA.name.localeCompare(repositoryB.name);
          }
        }
      });
    },
    [ repositories, viewSettings, imageCounts, activitiesByRepositoryId ]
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

  const hasSearchText = viewSettings.searchText.trim().length > 0;

  return (
    <>
      <CatalogScreenLayout
        header={(
          <RepositoriesHeader
            repositoriesCount={repositories.length}
            onAddRepository={() => openAddOrUpdateRepositoryModal()}
          />
        )}
        toolbar={(
          <RepositoriesToolbar
            searchText={viewSettings.searchText}
            onSearchTextChange={handleOnSearchTextChange}
            originFilter={viewSettings.originFilter}
            onOriginFilterChange={handleOnOriginFilterChange}
            originCounts={originCounts}
            viewMode={viewSettings.viewMode}
            onViewModeChange={setViewMode}
            sortCriterion={viewSettings.sortCriterion}
            isSortAscending={viewSettings.isSortAscending}
            onSortCriterionChange={setSortCriterion}
            onSortDirectionToggle={toggleSortDirection}
          />
        )}
        isLoading={isLoading}
        totalCount={repositories.length}
        visibleCount={visibleRepositories.length}
        hasActiveFilters={hasSearchText}
        emptyIcon={IconFolderSearch}
        emptyFallback={gettingStartedSlot}
        filteredEmptyState={{
          title: t("repositoryScreen.emptyFiltered.title"),
          description: t("repositoryScreen.emptyFiltered.description"),
          clearButtonText: t("button.clearSearch"),
          onClear: () => handleOnSearchTextChange("")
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
          selectedRepository && (
            <RepositoryIdentity
              repository={selectedRepository}
              subtitle={RepositoriesService.isFromExtension(selectedRepository) === false ? t("repositoryScreen.drawer.addedByYou") : undefined}
              footer={
                <RepositoryMenu
                  repository={selectedRepository}
                  imageCount={imageCounts[selectedRepository.id]}
                  onEdit={openAddOrUpdateRepositoryModal}
                  onViewImages={() => handleOnViewImages(selectedRepository)}
                  onViewInExplore={() => handleOpenInExplore(selectedRepository)}
                  onOpenInNewWindow={() => handleOnOpenInNewWindow(selectedRepository)}
                  onDeleted={nothing}
                />
              }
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
          />
        )}
      </CatalogDetailDrawer>
    </>
  );
}
