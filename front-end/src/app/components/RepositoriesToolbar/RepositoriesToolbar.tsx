import { type ReactElement, type ReactNode, useMemo } from "react";
import { IconActivity, IconCalendarPlus, IconLetterCase } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import {
  CatalogViewModeType,
  RepositoriesOriginFilterType,
  RepositoriesSortCriterionType,
  type RepositoryOriginCountsType
} from "types";
import { EntityIcons } from "../AppIcons/AppIcons.ts";
import CatalogToolbar from "../CatalogToolbar/CatalogToolbar.tsx";
import Common from "../Common/Common.ts";
import { type CountedSegmentedControlItemType } from "../CountedSegmentedControl/CountedSegmentedControl.tsx";
import { type SortCriterionOptionType } from "../SortControl/SortControl.tsx";


type RepositoriesToolbarPropsType = {
  readonly searchText: string;
  readonly onSearchTextChange: (searchText: string) => void;
  readonly originFilter: RepositoriesOriginFilterType;
  readonly onOriginFilterChange: (originFilter: RepositoriesOriginFilterType) => void;
  readonly originCounts: RepositoryOriginCountsType;
  readonly extraFilters?: ReactNode;
  readonly viewMode?: CatalogViewModeType;
  readonly onViewModeChange?: (viewMode: CatalogViewModeType) => void;
  readonly withStatusSort?: boolean;
  readonly sortCriterion: RepositoriesSortCriterionType;
  readonly isSortAscending: boolean;
  readonly onSortCriterionChange: (criterion: RepositoriesSortCriterionType) => void;
  readonly onSortDirectionToggle: () => void;
  readonly size?: "xs" | "sm";
};

export default function RepositoriesToolbar({
  searchText,
  onSearchTextChange,
  originFilter,
  onOriginFilterChange,
  originCounts,
  extraFilters,
  viewMode,
  onViewModeChange,
  withStatusSort = true,
  sortCriterion,
  isSortAscending,
  onSortCriterionChange,
  onSortDirectionToggle,
  size
}: RepositoriesToolbarPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const originItems = useMemo<readonly CountedSegmentedControlItemType<RepositoriesOriginFilterType>[]>(() => [
    { value: "all", label: t("repositoryScreen.origin.all"), count: originCounts.all },
    { value: "user", label: t("repositoryScreen.origin.user"), count: originCounts.user },
    { value: "extensions", label: t("repositoryScreen.origin.extensions"), count: originCounts.extensions }
  ], [ originCounts.all, originCounts.extensions, originCounts.user, t ]);

  const sortCriteria = useMemo<readonly SortCriterionOptionType<RepositoriesSortCriterionType>[]>(() =>
  {
    const ImageIcon = EntityIcons.image;
    const baseCriteria: SortCriterionOptionType<RepositoriesSortCriterionType>[] = [
      {
        value: "name",
        label: t("field.name"),
        description: t("sort.descriptions.alphabetical"),
        icon: <IconLetterCase size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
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
    if (withStatusSort === true)
    {
      baseCriteria.push({
        value: "status",
        label: t("field.status"),
        description: t("repositoryScreen.sort.statusDescription"),
        icon: <IconActivity size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
      });
    }
    return baseCriteria;
  }, [ t, withStatusSort ]);

  return (
    <CatalogToolbar
      gap="md"
      searchText={searchText}
      searchPlaceholder={t("catalog.searchNamesAndComments")}
      onSearchTextChange={onSearchTextChange}
      segmentValue={originFilter}
      segmentItems={originItems}
      onSegmentChange={onOriginFilterChange}
      extraFilters={extraFilters}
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
