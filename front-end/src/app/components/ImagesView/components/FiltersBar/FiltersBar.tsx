import { type ReactElement, type ReactNode, useCallback, useMemo } from "react";
import { Box, Flex } from "@mantine/core";
import {
  IconArrowsHorizontal,
  IconArrowsVertical,
  IconCalendarPlus,
  IconCalendarTime,
  IconLetterCase,
  IconWeight
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import {
  type SearchFeatures,
  type SearchFilter,
  type SearchProperties,
  SearchSortingProperty
} from "@picteus/ws-client";

import { type LocalFiltersType } from "types";
import { FiltersService } from "app/services";
import { Common, SortControl, type SortCriterionOptionType } from "app/components";

import { SearchFilters } from "./components";


type FiltersBarPropsType = {
  readonly lockedRepositoryId?: string;
  readonly filter: SearchFilter | undefined;
  readonly onFilterChange: (filter: SearchFilter) => void;
  readonly onClearAll: () => void;
  readonly children?: ReactNode;
};

const DEFAULT_SEARCH_IN: ("inName" | "inMetadata" | "inFeatures")[] = [ "inName", "inMetadata", "inFeatures" ];

const SORT_ICONS: Record<SearchSortingProperty, ReactElement> = {
  [SearchSortingProperty.Name]: <IconLetterCase size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>,
  [SearchSortingProperty.CreationDate]: <IconCalendarPlus size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>,
  [SearchSortingProperty.ModificationDate]: <IconCalendarTime size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>,
  [SearchSortingProperty.ImportDate]: <IconCalendarPlus size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>,
  [SearchSortingProperty.UpdateDate]: <IconCalendarTime size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>,
  [SearchSortingProperty.BinarySize]: <IconWeight size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>,
  [SearchSortingProperty.Width]: <IconArrowsHorizontal size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>,
  [SearchSortingProperty.Height]: <IconArrowsVertical size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
};

const SORT_DESCRIPTION_KEYS: Readonly<Record<SearchSortingProperty, string>> = {
  [SearchSortingProperty.Name]: "sort.descriptions.alphabetical",
  [SearchSortingProperty.CreationDate]: "sort.descriptions.newestFirst",
  [SearchSortingProperty.ModificationDate]: "sort.descriptions.newestFirst",
  [SearchSortingProperty.ImportDate]: "sort.descriptions.newestFirst",
  [SearchSortingProperty.UpdateDate]: "sort.descriptions.newestFirst",
  [SearchSortingProperty.BinarySize]: "sort.descriptions.largestFirst",
  [SearchSortingProperty.Width]: "sort.descriptions.widestFirst",
  [SearchSortingProperty.Height]: "sort.descriptions.tallestFirst"
} as const;

export default function FiltersBar({
  lockedRepositoryId,
  filter,
  onFilterChange,
  onClearAll,
  children
}: FiltersBarPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const effectiveFilters = useMemo<LocalFiltersType | undefined>(() =>
  {
    if (filter === undefined)
    {
      return undefined;
    }
    const localFilters = FiltersService.searchFilterToLocalFilters(filter);
    return lockedRepositoryId !== undefined
      ? { ...localFilters, repositories: [ lockedRepositoryId ] }
      : localFilters;
  }, [ filter, lockedRepositoryId ]);

  const emitUpdatedLocalFilters = useCallback((updatedLocalFilters: LocalFiltersType): void =>
  {
    const normalizedLocalFilters = lockedRepositoryId !== undefined
      ? { ...updatedLocalFilters, repositories: [ lockedRepositoryId ] }
      : updatedLocalFilters;
    onFilterChange(FiltersService.localFiltersToSearchFilter(normalizedLocalFilters));
  }, [ lockedRepositoryId, onFilterChange ]);

  const handleFilterPropertyChange = useCallback(
    (key: string, value?: string[] | SearchProperties | SearchFeatures | SearchSortingProperty | ("-1" | "1")): void =>
    {
      const updatedLocalFilters: LocalFiltersType = { ...effectiveFilters, [key]: value };
      if (key === "searchIn" && value === undefined)
      {
        delete updatedLocalFilters.keyword;
      }
      else if (Array.isArray(value) === true && value.length === 0)
      {
        delete updatedLocalFilters[key];
      }
      emitUpdatedLocalFilters(updatedLocalFilters);
    },
    [ effectiveFilters, emitUpdatedLocalFilters ]
  );

  const handleKeywordChange = useCallback((keyword: string): void =>
  {
    const updatedLocalFilters: LocalFiltersType = {
      ...effectiveFilters,
      keyword,
      searchIn: effectiveFilters?.searchIn ?? (keyword === "" ? undefined : DEFAULT_SEARCH_IN)
    };
    emitUpdatedLocalFilters(updatedLocalFilters);
  }, [ effectiveFilters, emitUpdatedLocalFilters ]);

  function handleToggleSortOrder(): void
  {
    handleFilterPropertyChange("sortOrder", effectiveFilters?.sortOrder === "1" ? "-1" : "1");
  }

  const sortCriteria = useMemo<readonly SortCriterionOptionType<SearchSortingProperty>[]>(
    () => FiltersService.sortByOptions.map(option => ({
      value: option.value,
      label: option.label,
      description: t(SORT_DESCRIPTION_KEYS[option.value]),
      icon: SORT_ICONS[option.value]
    })),
    [ t ]
  );

  const activeSortBy = effectiveFilters?.sortBy ?? SearchSortingProperty.ModificationDate;

  return (
    <Flex gap="xs" align="end">
      {children}
      <SortControl
        criteria={sortCriteria}
        value={activeSortBy}
        isAscending={effectiveFilters?.sortOrder === "1"}
        onCriterionChange={criterion => handleFilterPropertyChange("sortBy", criterion)}
        onDirectionToggle={handleToggleSortOrder}
      />
      {effectiveFilters?.images === undefined && (
        <Box flex={1} miw={0}>
          <SearchFilters
            filters={effectiveFilters}
            lockedRepositoryId={lockedRepositoryId}
            onKeywordChange={handleKeywordChange}
            onFilterChange={handleFilterPropertyChange}
            onClearAll={onClearAll}
          />
        </Box>
      )}
    </Flex>
  );
}
