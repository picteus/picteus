import { type ReactElement, useMemo } from "react";
import { IconActivity, IconCalendarPlus, IconClock, IconLetterCase } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { CatalogViewModeType, GenerationsSortCriterionType, GenerationsStatusScopeType } from "types";
import { CatalogToolbar, Common, CountedSegmentedControlItemType, SortCriterionOptionType } from "app/components";


export type GenerationsStatusCountsType =
  {
    readonly all: number;
    readonly active: number;
    readonly completed: number;
    readonly failed: number;
    readonly cancelled: number;
  };

type GenerationsToolbarPropsType =
  {
    readonly searchText: string;
    readonly onSearchTextChange: (searchText: string) => void;
    readonly statusScope: GenerationsStatusScopeType;
    readonly onStatusScopeChange: (statusScope: GenerationsStatusScopeType) => void;
    readonly statusCounts: GenerationsStatusCountsType;
    readonly viewMode: CatalogViewModeType;
    readonly onViewModeChange: (viewMode: CatalogViewModeType) => void;
    readonly sortCriterion: GenerationsSortCriterionType;
    readonly isSortAscending: boolean;
    readonly onSortCriterionChange: (criterion: GenerationsSortCriterionType) => void;
    readonly onSortDirectionToggle: () => void;
  };

export default function GenerationsToolbar({
  searchText,
  onSearchTextChange,
  statusScope,
  onStatusScopeChange,
  statusCounts,
  viewMode,
  onViewModeChange,
  sortCriterion,
  isSortAscending,
  onSortCriterionChange,
  onSortDirectionToggle
}: GenerationsToolbarPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const statusItems = useMemo<readonly CountedSegmentedControlItemType<GenerationsStatusScopeType>[]>(() => [
    { value: "all", label: t("generation.catalog.scope.all"), count: statusCounts.all },
    { value: "active", label: t("generation.catalog.scope.active"), count: statusCounts.active },
    { value: "completed", label: t("generation.catalog.scope.completed"), count: statusCounts.completed },
    { value: "failed", label: t("generation.catalog.scope.failed"), count: statusCounts.failed },
    { value: "cancelled", label: t("generation.catalog.scope.cancelled"), count: statusCounts.cancelled }
  ], [
    statusCounts.all,
    statusCounts.active,
    statusCounts.completed,
    statusCounts.failed,
    statusCounts.cancelled,
    t
  ]);

  const sortCriteria = useMemo<readonly SortCriterionOptionType<GenerationsSortCriterionType>[]>(() => [
    {
      value: "createdOn",
      label: t("field.createdOn"),
      description: t("sort.descriptions.newestFirst"),
      icon: <IconCalendarPlus size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
    },
    {
      value: "model",
      label: t("generation.catalog.sort.model"),
      description: t("sort.descriptions.alphabetical"),
      icon: <IconLetterCase size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
    },
    {
      value: "duration",
      label: t("generation.catalog.sort.duration"),
      description: t("generation.catalog.sort.durationDescription"),
      icon: <IconClock size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
    },
    {
      value: "status",
      label: t("field.status"),
      description: t("generation.catalog.sort.statusDescription"),
      icon: <IconActivity size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
    }
  ], [ t ]);

  return (
    <CatalogToolbar
      searchText={searchText}
      searchPlaceholder={t("generation.catalog.searchPlaceholder")}
      onSearchTextChange={onSearchTextChange}
      segmentValue={statusScope}
      segmentItems={statusItems}
      onSegmentChange={onStatusScopeChange}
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
