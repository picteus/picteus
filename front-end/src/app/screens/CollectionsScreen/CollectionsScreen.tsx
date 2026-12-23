import { type ReactElement, useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconListSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Collection, SearchOriginNature } from "@picteus/ws-client";

import {
  CollectionsKindFilterType,
  CollectionsSortCriterionType,
  CollectionsViewSettingsType,
  ExplorerNavigationStateType
} from "types";
import { ROUTES, ToastService } from "utils";
import { useActionModalContext } from "app/context";
import {
  useCatalogViewSettings,
  useCollections,
  useCollectionsSummaries,
  useConfirmAction,
  useDeleteCollectionMutation,
  useUpdateCollectionMutation
} from "app/hooks";
import { CollectionService, StorageService } from "app/services";
import {
  AddOrUpdateCollection,
  CatalogDetailDrawer,
  CatalogScreenLayout,
  Common,
  EntityIcons,
  StackableScreen,
  useStackNavigator
} from "app/components";

import CollectionImagesScreen from "../CollectionImagesScreen/CollectionImagesScreen.tsx";
import {
  CollectionDrawerContent,
  CollectionDrawerHeader,
  type CollectionKindCountsType,
  CollectionModalTitle,
  CollectionsGettingStartedSlot,
  CollectionsGrid,
  CollectionsHeader,
  CollectionsTable,
  CollectionsToolbar
} from "./components";


export default function CollectionsScreen(): ReactElement
{
  return (
    <StackableScreen screen="collections">
      <CollectionsScreenContent/>
    </StackableScreen>
  );
}

function CollectionsScreenContent(): ReactElement
{
  const [ t ] = useTranslation();
  const navigate = useNavigate();
  const stackNavigator = useStackNavigator();
  const { addModal } = useActionModalContext();
  const confirmAction = useConfirmAction();
  const { data: collections = [], isLoading } = useCollections();
  const { summariesById, imageCounts } = useCollectionsSummaries(collections);
  const [ selectedCollectionId, setSelectedCollectionId ] = useState<number>();
  const updateCollectionMutation = useUpdateCollectionMutation();
  const deleteCollectionMutation = useDeleteCollectionMutation();

  const selectedCollection = useMemo<Collection | undefined>(
    () => selectedCollectionId !== undefined
      ? collections.find(collectionItem => collectionItem.id === selectedCollectionId)
      : undefined,
    [ collections, selectedCollectionId ]
  );

  const handleOpenCollection = useCallback((collection: Collection): void =>
  {
    setSelectedCollectionId(collection.id);
  }, []);

  const {
    viewSettings,
    updateSettings,
    setViewMode,
    setSortCriterion,
    toggleSortDirection,
    handleHeaderSort
  } = useCatalogViewSettings<CollectionsViewSettingsType, CollectionsSortCriterionType>({
    load: StorageService.getCollectionsViewSettings,
    save: StorageService.setCollectionsViewSettings,
    // A new criterion starts with its natural direction: A to Z for name, smart first for kind, most/newest first for counts and dates.
    getDefaultAscending: criterion => criterion === "name" || criterion === "kind"
  });

  const kindCounts = useMemo<CollectionKindCountsType>(() =>
  {
    let smart = 0;
    let manual = 0;
    for (const collection of collections)
    {
      if (CollectionService.isManual(collection) === true)
      {
        manual += 1;
      }
      else
      {
        smart += 1;
      }
    }
    return {
      all: collections.length,
      smart,
      manual
    };
  }, [ collections ]);

  const visibleCollections = useMemo<Collection[]>(() =>
  {
    const normalizedSearch = viewSettings.searchText.trim().toLowerCase();
    const filtered = collections.filter(collection =>
    {
      if (viewSettings.kindFilter !== "all" && CollectionService.getKind(collection) !== viewSettings.kindFilter)
      {
        return false;
      }
      return CollectionService.matchesSearch(collection, normalizedSearch);
    });

    return filtered.sort((firstCollection, secondCollection) =>
      CollectionService.compareCollections(
        firstCollection,
        secondCollection,
        viewSettings.sortCriterion,
        viewSettings.isSortAscending,
        imageCounts
      )
    );
  }, [
    collections,
    viewSettings.kindFilter,
    viewSettings.searchText,
    viewSettings.sortCriterion,
    viewSettings.isSortAscending,
    imageCounts
  ]);

  const handleOpenInExplore = useCallback((collection: Collection): void =>
  {
    setSelectedCollectionId(undefined);
    const navigationState: ExplorerNavigationStateType = {
      openCollectionId: collection.id,
      requestTimestamp: Date.now()
    };
    navigate(ROUTES.home, { state: navigationState });
  }, [ navigate ]);

  const handleViewImages = useCallback((collection: Collection): void =>
  {
    setSelectedCollectionId(undefined);
    stackNavigator.push({
      title: collection.name,
      icon: { icon: EntityIcons.collection },
      body: (
        <CollectionImagesScreen
          collectionId={collection.id}
          onOpenInExplore={handleOpenInExplore}
        />
      )
    });
  }, [ handleOpenInExplore, stackNavigator ]);

  const handleNewSmartCollection = useCallback((): void =>
  {
    const navigationState: ExplorerNavigationStateType = {
      shouldResetFilter: true,
      requestTimestamp: Date.now()
    };
    navigate(ROUTES.home, { state: navigationState });
  }, [ navigate ]);

  const buildCollectionModalTitle = useCallback((collection: Collection, title: string): ReactElement =>
  {
    const summary = summariesById.get(collection.id);
    return (
      <CollectionModalTitle
        collection={collection}
        title={title}
        previewImages={summary?.items}
        imageCount={summary?.totalCount}
      />
    );
  }, [ summariesById ]);

  const handleNewManualCollection = useCallback((): void =>
  {
    const CollectionModalIcon = EntityIcons.collection;
    addModal({
      title: t("addOrUpdateCollectionModal.addTitle"),
      icon: { icon: <CollectionModalIcon stroke={Common.IconStrokeSize}/> },
      size: "s",
      body: (
        <AddOrUpdateCollection
          mode="create"
          searchFilter={CollectionService.createEmptyManualFilter()}
        />
      )
    });
  }, [ addModal, t ]);

  const handleRenameCollection = useCallback((collection: Collection): void =>
  {
    addModal({
      title: buildCollectionModalTitle(collection, t("addOrUpdateCollectionModal.updateTitle")),
      size: "s",
      body: (
        <AddOrUpdateCollection
          mode="rename"
          collection={collection}
        />
      )
    });
  }, [ addModal, buildCollectionModalTitle, t ]);

  const handleDuplicateCollection = useCallback((collection: Collection): void =>
  {
    const summary = summariesById.get(collection.id);
    addModal({
      title: buildCollectionModalTitle(collection, t("addOrUpdateCollectionModal.duplicateTitle")),
      size: "s",
      body: (
        <AddOrUpdateCollection
          mode="duplicate"
          collection={collection}
          imageCount={summary?.totalCount}
        />
      )
    });
  }, [ addModal, buildCollectionModalTitle, summariesById, t ]);

  const handleEmptyCollection = useCallback((collection: Collection): void =>
  {
    const summary = summariesById.get(collection.id);
    const count = summary?.totalCount ?? 0;

    confirmAction({
      onConfirm: () =>
      {
        void (async (): Promise<void> =>
        {
          try
          {
            await updateCollectionMutation.mutateAsync({
              id: collection.id,
              name: collection.name,
              comment: collection.comment,
              searchFilter: {
                ...collection.filter,
                origin: {
                  kind: SearchOriginNature.Images,
                  ids: []
                }
              }
            });
            ToastService.success(t("collectionsScreen.successEmpty"));
          }
          catch (error)
          {
            ToastService.apiCallI18nError(error, "collectionsScreen.errorEmpty");
          }
        })();
      },
      options: {
        title: buildCollectionModalTitle(collection, t("collectionsScreen.confirmEmptyTitle")),
        confirmLabel: t("collectionsScreen.confirmEmptyButton"),
        message: t("collectionsScreen.confirmEmptyMessage", { count })
      }
    });
  }, [ buildCollectionModalTitle, confirmAction, summariesById, t, updateCollectionMutation ]);

  const handleDeleteCollection = useCallback((collection: Collection): void =>
  {
    const summary = summariesById.get(collection.id);
    const count = summary?.totalCount;

    confirmAction({
      onConfirm: () =>
      {
        void (async (): Promise<void> =>
        {
          try
          {
            await deleteCollectionMutation.mutateAsync(collection.id);
            ToastService.success(t("collectionsScreen.successDelete"));
          }
          catch (error)
          {
            ToastService.apiCallI18nError(error, "collectionsScreen.errorDelete");
          }
        })();
      },
      options: {
        title: buildCollectionModalTitle(collection, t("collectionsScreen.confirmDeleteTitle")),
        confirmLabel: t("button.delete"),
        message: count !== undefined
          ? t("collectionsScreen.confirmDeleteMessageWithCount", { count })
          : t("collectionsScreen.confirmDeleteMessage")
      }
    });
  }, [ buildCollectionModalTitle, confirmAction, deleteCollectionMutation, summariesById, t ]);

  const handleSearchTextChange = useCallback((searchText: string): void =>
  {
    updateSettings(previous => ({ ...previous, searchText }));
  }, [ updateSettings ]);

  const handleKindFilterChange = useCallback((kindFilter: CollectionsKindFilterType): void =>
  {
    updateSettings(previous => ({ ...previous, kindFilter }));
  }, [ updateSettings ]);

  const handleClearFilters = useCallback((): void =>
  {
    updateSettings(previous => ({ ...previous, searchText: "", kindFilter: "all" }));
  }, [ updateSettings ]);

  const hasActiveFilters = viewSettings.searchText.trim().length > 0 || viewSettings.kindFilter !== "all";

  return (
    <>
      <CatalogScreenLayout
        header={(
          <CollectionsHeader
            collectionsCount={collections.length}
            onNewSmartCollection={handleNewSmartCollection}
            onNewManualCollection={handleNewManualCollection}
          />
        )}
        toolbar={(
          <CollectionsToolbar
            searchText={viewSettings.searchText}
            onSearchTextChange={handleSearchTextChange}
            kindFilter={viewSettings.kindFilter}
            onKindFilterChange={handleKindFilterChange}
            kindCounts={kindCounts}
            viewMode={viewSettings.viewMode}
            onViewModeChange={setViewMode}
            sortCriterion={viewSettings.sortCriterion}
            isSortAscending={viewSettings.isSortAscending}
            onSortCriterionChange={setSortCriterion}
            onSortDirectionToggle={toggleSortDirection}
          />
        )}
        isLoading={isLoading}
        totalCount={collections.length}
        visibleCount={visibleCollections.length}
        hasActiveFilters={hasActiveFilters}
        emptyIcon={IconListSearch}
        emptyFallback={(
          <CollectionsGettingStartedSlot
            onNewSmartCollection={handleNewSmartCollection}
            onNewManualCollection={handleNewManualCollection}
          />
        )}
        filteredEmptyState={{
          title: t("collectionsScreen.emptyFiltered.title"),
          description: t("collectionsScreen.emptyFiltered.description"),
          clearButtonText: t("collectionsScreen.emptyFiltered.clearFilters"),
          onClear: handleClearFilters
        }}
        emptyScopeFallback={undefined}
        hasStickyHeader={viewSettings.viewMode === "list"}
      >
        {viewSettings.viewMode === "cards" ? (
          <CollectionsGrid
            collections={visibleCollections}
            summariesById={summariesById}
            onOpen={handleOpenCollection}
            onViewImages={handleViewImages}
            onViewInExplore={handleOpenInExplore}
            onRename={handleRenameCollection}
            onDuplicate={handleDuplicateCollection}
            onEmpty={handleEmptyCollection}
            onDelete={handleDeleteCollection}
          />
        ) : (
          <CollectionsTable
            collections={visibleCollections}
            summariesById={summariesById}
            sortCriterion={viewSettings.sortCriterion}
            isSortAscending={viewSettings.isSortAscending}
            onSort={handleHeaderSort}
            onOpen={handleOpenCollection}
            onViewImages={handleViewImages}
            onViewInExplore={handleOpenInExplore}
            onRename={handleRenameCollection}
            onDuplicate={handleDuplicateCollection}
            onEmpty={handleEmptyCollection}
            onDelete={handleDeleteCollection}
          />
        )}
      </CatalogScreenLayout>
      <CatalogDetailDrawer
        opened={selectedCollection !== undefined}
        onClose={() => setSelectedCollectionId(undefined)}
        title={
          selectedCollection !== undefined && (
            <CollectionDrawerHeader
              collection={selectedCollection}
              imageCount={summariesById.get(selectedCollection.id)?.totalCount}
              onViewImages={handleViewImages}
              onViewInExplore={handleOpenInExplore}
              onRename={handleRenameCollection}
              onDuplicate={handleDuplicateCollection}
              onEmpty={handleEmptyCollection}
              onDelete={handleDeleteCollection}
            />
          )
        }
      >
        {selectedCollection !== undefined && (
          <CollectionDrawerContent
            collection={selectedCollection}
            fallbackImageCount={summariesById.get(selectedCollection.id)?.totalCount}
            onViewImages={handleViewImages}
            onViewInExplore={handleOpenInExplore}
          />
        )}
      </CatalogDetailDrawer>
    </>
  );
}
