import { type ReactElement, useMemo } from "react";
import { IconCalendarPlus, IconFilter, IconLetterCase } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import {
  CatalogViewModeType,
  type CollectionKindCountsType,
  CollectionsKindFilterType,
  CollectionsSortCriterionType
} from "types";
import { EntityIcons } from "../AppIcons/AppIcons.ts";
import CatalogToolbar from "../CatalogToolbar/CatalogToolbar.tsx";
import Common from "../Common/Common.ts";
import { type CountedSegmentedControlItemType } from "../CountedSegmentedControl/CountedSegmentedControl.tsx";
import { type SortCriterionOptionType } from "../SortControl/SortControl.tsx";


type CollectionsToolbarPropsType = {
  readonly searchText: string;
  readonly onSearchTextChange: (searchText: string) => void;
  readonly kindFilter: CollectionsKindFilterType;
  readonly onKindFilterChange: (kindFilter: CollectionsKindFilterType) => void;
  readonly kindCounts: CollectionKindCountsType;
  readonly viewMode?: CatalogViewModeType;
  readonly onViewModeChange?: (viewMode: CatalogViewModeType) => void;
  readonly sortCriterion: CollectionsSortCriterionType;
  readonly isSortAscending: boolean;
  readonly onSortCriterionChange: (criterion: CollectionsSortCriterionType) => void;
  readonly onSortDirectionToggle: () => void;
  readonly size?: "xs" | "sm";
};

export default function CollectionsToolbar({
  searchText,
  onSearchTextChange,
  kindFilter,
  onKindFilterChange,
  kindCounts,
  viewMode,
  onViewModeChange,
  sortCriterion,
  isSortAscending,
  onSortCriterionChange,
  onSortDirectionToggle,
  size
}: CollectionsToolbarPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const kindItems = useMemo<readonly CountedSegmentedControlItemType<CollectionsKindFilterType>[]>(() => [
    { value: "all", label: t("collectionsScreen.kind.all"), count: kindCounts.all },
    { value: "smart", label: t("collectionsScreen.kind.smart"), count: kindCounts.smart },
    { value: "manual", label: t("collectionsScreen.kind.manual"), count: kindCounts.manual }
  ], [ kindCounts.all, kindCounts.manual, kindCounts.smart, t ]);

  const sortCriteria = useMemo<readonly SortCriterionOptionType<CollectionsSortCriterionType>[]>(() =>
  {
    const ImageIcon = EntityIcons.image;
    return [
      {
        value: "name",
        label: t("field.name"),
        description: t("sort.descriptions.alphabetical"),
        icon: <IconLetterCase size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
      },
      {
        value: "kind",
        label: t("collectionsScreen.kind.label"),
        description: t("collectionsScreen.sort.kindDescription"),
        icon: <IconFilter size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
      },
      {
        value: "imageCount",
        label: t("field.imageCount"),
        description: t("sort.descriptions.mostImagesFirst"),
        icon: <ImageIcon size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
      },
      {
        value: "createdOn",
        label: t("field.createdOn"),
        description: t("sort.descriptions.newestFirst"),
        icon: <IconCalendarPlus size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
      }
    ];
  }, [ t ]);

  return (
    <CatalogToolbar
      gap="md"
      searchText={searchText}
      searchPlaceholder={t("catalog.searchNamesAndComments")}
      onSearchTextChange={onSearchTextChange}
      segmentValue={kindFilter}
      segmentItems={kindItems}
      onSegmentChange={onKindFilterChange}
      viewMode={viewMode}
      onViewModeChange={onViewModeChange}
      sortCriteria={sortCriteria}
      sortCriterion={sortCriterion}
      isSortAscending={isSortAscending}
      onSortCriterionChange={onSortCriterionChange}
      onSortDirectionToggle={onSortDirectionToggle}
      size={size}
    />
  );
}
