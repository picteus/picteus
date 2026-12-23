import { ReactElement, useMemo } from "react";
import { IconActivity, IconCalendarPlus, IconLetterCase } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import {
  CatalogViewModeType,
  RepositoriesOriginFilterType,
  RepositoriesSortCriterionType,
  RepositoryFilterableStatusType
} from "types";
import {
  CatalogToolbar,
  Common,
  CountedSegmentedControlItemType,
  EntityIcons,
  SortCriterionOptionType
} from "app/components";

import RepositoriesFiltersPopover from "../RepositoriesFiltersPopover/RepositoriesFiltersPopover.tsx";


type OriginCountsType = {
  readonly all: number;
  readonly user: number;
  readonly extensions: number;
};

type RepositoriesToolbarPropsType = {
  readonly searchText: string;
  readonly onSearchTextChange: (searchText: string) => void;
  readonly originFilter: RepositoriesOriginFilterType;
  readonly onOriginFilterChange: (originFilter: RepositoriesOriginFilterType) => void;
  readonly originCounts: OriginCountsType;
  readonly selectedStatuses: readonly RepositoryFilterableStatusType[];
  readonly isFilteringWatchingOnly: boolean;
  readonly statusCounts: Readonly<Record<RepositoryFilterableStatusType, number>>;
  readonly watchingCount: number;
  readonly onToggleStatus: (status: RepositoryFilterableStatusType) => void;
  readonly onToggleWatchingOnly: () => void;
  readonly onClearFilters: () => void;
  readonly viewMode: CatalogViewModeType;
  readonly onViewModeChange: (viewMode: CatalogViewModeType) => void;
  readonly sortCriterion: RepositoriesSortCriterionType;
  readonly isSortAscending: boolean;
  readonly onSortCriterionChange: (criterion: RepositoriesSortCriterionType) => void;
  readonly onSortDirectionToggle: () => void;
};

export default function RepositoriesToolbar({
  searchText,
  onSearchTextChange,
  originFilter,
  onOriginFilterChange,
  originCounts,
  selectedStatuses,
  isFilteringWatchingOnly,
  statusCounts,
  watchingCount,
  onToggleStatus,
  onToggleWatchingOnly,
  onClearFilters,
  viewMode,
  onViewModeChange,
  sortCriterion,
  isSortAscending,
  onSortCriterionChange,
  onSortDirectionToggle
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
    return [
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
      },
      {
        value: "status",
        label: t("field.status"),
        description: t("repositoryScreen.sort.statusDescription"),
        icon: <IconActivity size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
      }
    ];
  }, [ t ]);

  return (
    <CatalogToolbar
      gap="md"
      searchText={searchText}
      searchPlaceholder={t("catalog.searchNamesAndComments")}
      onSearchTextChange={onSearchTextChange}
      segmentValue={originFilter}
      segmentItems={originItems}
      onSegmentChange={onOriginFilterChange}
      extraFilters={(
        <RepositoriesFiltersPopover
          selectedStatuses={selectedStatuses}
          isFilteringWatchingOnly={isFilteringWatchingOnly}
          statusCounts={statusCounts}
          watchingCount={watchingCount}
          onToggleStatus={onToggleStatus}
          onToggleWatchingOnly={onToggleWatchingOnly}
          onClearAll={onClearFilters}
        />
      )}
      viewMode={viewMode}
      onViewModeChange={onViewModeChange}
      sortCriteria={sortCriteria}
      sortCriterion={sortCriterion}
      isSortAscending={isSortAscending}
      onSortCriterionChange={onSortCriterionChange}
      onSortDirectionToggle={onSortDirectionToggle}
    />
  );
}
