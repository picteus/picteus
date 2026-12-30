import { type ReactElement, useCallback } from "react";
import { useTranslation } from "react-i18next";

import { type Collection } from "@picteus/ws-client";

import { type CollectionsKindFilterType, type CollectionsSortCriterionType } from "types";
import { useCollections } from "app/hooks";
import { CollectionService } from "app/services";
import CollectionLabel from "../../../CollectionLabel/CollectionLabel.tsx";
import CollectionsToolbar from "../../../CollectionsToolbar/CollectionsToolbar.tsx";
import { type ImagePickerConstraintsType } from "../../ImagePickerUtils.ts";
import useGroupedPickerToolbarState from "../../useGroupedPickerToolbarState.ts";
import GroupedImagesPickerTab from "../GroupedImagesPickerTab/GroupedImagesPickerTab.tsx";


interface CollectionsPickerTabPropsType
{

  readonly isActive: boolean;
  readonly selectedIds: readonly string[];
  readonly constraints?: ImagePickerConstraintsType;
  readonly onToggle: (imageId: string) => void;
  readonly onSelectMany: (imageIds: readonly string[]) => void;

}

export default function CollectionsPickerTab({
  isActive,
  selectedIds,
  constraints,
  onToggle,
  onSelectMany
}: CollectionsPickerTabPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { data: collections = [], isLoading: isCollectionsLoading } = useCollections();
  const {
    searchText,
    setSearchText,
    segmentFilter: kindFilter,
    setSegmentFilter: setKindFilter,
    sortCriterion,
    isSortAscending,
    handleSortCriterionChange,
    handleSortDirectionToggle,
    handleClearFilter,
    hasActiveFilter
  } = useGroupedPickerToolbarState<CollectionsKindFilterType, CollectionsSortCriterionType>({
    defaultSegment: "all",
    defaultSortCriterion: "name",
    getDefaultAscending: CollectionService.isDefaultSortAscending
  });

  const filterAndSortItems = useCallback((
    nonEmptyCollections: readonly Collection[],
    imageCounts: Readonly<Record<number, number>>
  ): readonly Collection[] =>
  {
    const normalizedSearch = searchText.trim().toLowerCase();
    return nonEmptyCollections
      .filter(collection =>
      {
        if (kindFilter !== "all" && CollectionService.getKind(collection) !== kindFilter)
        {
          return false;
        }
        return CollectionService.matchesSearch(collection, normalizedSearch);
      })
      .sort((first, second) =>
        CollectionService.compareCollections(first, second, sortCriterion, isSortAscending, imageCounts)
      );
  }, [ isSortAscending, kindFilter, searchText, sortCriterion ]);

  const renderToolbar = useCallback((nonEmptyCollections: readonly Collection[]): ReactElement =>
  {
    const kindCounts = CollectionService.computeKindCounts(nonEmptyCollections);
    return (
      <CollectionsToolbar
        searchText={searchText}
        onSearchTextChange={setSearchText}
        kindFilter={kindFilter}
        onKindFilterChange={setKindFilter}
        kindCounts={kindCounts}
        sortCriterion={sortCriterion}
        isSortAscending={isSortAscending}
        onSortCriterionChange={handleSortCriterionChange}
        onSortDirectionToggle={handleSortDirectionToggle}
        size="xs"
      />
    );
  }, [
    handleSortCriterionChange,
    handleSortDirectionToggle,
    isSortAscending,
    kindFilter,
    searchText,
    setKindFilter,
    setSearchText,
    sortCriterion
  ]);

  return (
    <GroupedImagesPickerTab<Collection, number>
      isActive={isActive}
      items={collections}
      isItemsLoading={isCollectionsLoading}
      getItemId={collection => collection.id}
      getItemSearchFilter={collection => collection.filter}
      renderCardLabel={collection => <CollectionLabel collection={collection}/>}
      renderActivePill={collection => <CollectionLabel collection={collection} variant="pill"/>}
      renderToolbar={renderToolbar}
      filterAndSortItems={filterAndSortItems}
      hasActiveFilter={hasActiveFilter}
      onClearFilter={handleClearFilter}
      noMatchingItemsTitle={t("collectionsScreen.emptyFiltered.title")}
      noMatchingItemsDescription={t("collectionsScreen.emptyFiltered.description")}
      clearFilterLabel={t("collectionsScreen.emptyFiltered.clearFilters")}
      backButtonLabel={t("field.collections")}
      previewQueryScope="collectionPreview"
      imagesQueryScope="collectionImages"
      emptyStateScope="collection"
      noItemsTitle={t("imagePicker.noCollectionsTitle")}
      noItemsDescription={t("imagePicker.noCollectionsDescription")}
      emptyItemTitle={t("imagePicker.emptyCollectionTitle")}
      emptyItemDescription={t("imagePicker.emptyCollectionDescription")}
      selectedIds={selectedIds}
      constraints={constraints}
      onToggle={onToggle}
      onSelectMany={onSelectMany}
    />
  );
}
