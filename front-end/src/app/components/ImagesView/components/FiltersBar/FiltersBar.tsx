import React, {
  forwardRef,
  type ReactElement,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef
} from "react";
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

import { SearchFeatures, SearchFilter, SearchProperties, SearchSortingProperty } from "@picteus/ws-client";

import { FilterOrCollectionId, LocalFiltersType } from "types";
import { useInterceptedState } from "app/hooks";
import { FiltersService } from "app/services";
import { Common, SortControl, type SortCriterionOptionType } from "app/components";
import { SearchFilters } from "./components";


export interface FiltersBarRef
{
  setFilter: (filter: SearchFilter) => void;
}

type FiltersBarType = {
  lockedRepositoryId?: string;
  initialFilterOrCollectionId: FilterOrCollectionId;
  onFilterOrCollectionId: (filterOrCollectionId: FilterOrCollectionId) => void;
  onClearAll: () => void;
  children?: React.ReactNode;
};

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

export const FiltersBar = forwardRef<FiltersBarRef, FiltersBarType>(({
  lockedRepositoryId,
  initialFilterOrCollectionId,
  onFilterOrCollectionId,
  onClearAll,
  children
}, ref) =>
{
  const [ t ] = useTranslation();
  const [ filters, setFilters ] = useInterceptedState<LocalFiltersType | undefined>("filter" in initialFilterOrCollectionId ? FiltersService.searchFilterToLocalFilters(initialFilterOrCollectionId.filter) : undefined);
  const isProgrammaticUpdateRef = useRef<boolean>(true);

  const effectiveFilters = useMemo<LocalFiltersType | undefined>(
    () => lockedRepositoryId !== undefined && filters !== undefined ? { ...filters, repositories: [ lockedRepositoryId ] } : filters,
    [ filters, lockedRepositoryId ]
  );

  useImperativeHandle(ref, (): FiltersBarRef => ({
    setFilter: (filter: SearchFilter): void =>
    {
      isProgrammaticUpdateRef.current = true;
      setFilters(FiltersService.searchFilterToLocalFilters(filter));
    }
  }));

  const onFilterChangeWrapper = useCallback((key: string, value?: string[] | SearchProperties | SearchFeatures | SearchSortingProperty | ("-1" | "1")) =>
  {
    setFilters((previousLocalFilters: LocalFiltersType | undefined) =>
    {
      const updatedLocalFilters = { ...previousLocalFilters, [key]: value };
      if (key === "searchIn" && value === undefined)
      {
        delete updatedLocalFilters.keyword;
      }
      else if (Array.isArray(value) === true && value.length === 0)
      {
        delete updatedLocalFilters[key];
      }
      return updatedLocalFilters;
    });
  }, [ setFilters ]);

  useEffect(() =>
  {
    if (isProgrammaticUpdateRef.current)
    {
      isProgrammaticUpdateRef.current = false;
      return;
    }

    const updatedSearchFilter = effectiveFilters === undefined ? undefined : FiltersService.localFiltersToSearchFilter(effectiveFilters);
    if (updatedSearchFilter !== undefined)
    {
      onFilterOrCollectionId({ filter: updatedSearchFilter });
    }
  }, [ effectiveFilters, onFilterOrCollectionId ]);

  function handleOnClearAll()
  {
    const clearedFilters = FiltersService.searchFilterToLocalFilters(FiltersService.defaultFilter);
    setFilters(lockedRepositoryId !== undefined ? { ...clearedFilters, repositories: [ lockedRepositoryId ] } : clearedFilters);
    onClearAll();
  }

  function handleToggleSortOrder(): void
  {
    onFilterChangeWrapper("sortOrder", filters?.sortOrder === "1" ? "-1" : "1");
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

  const activeSortBy = filters?.sortBy ?? SearchSortingProperty.ModificationDate;

  return (
    <Flex gap="xs" align="end">
      {children}
      <SortControl
        criteria={sortCriteria}
        value={activeSortBy}
        isAscending={filters?.sortOrder === "1"}
        onCriterionChange={criterion => onFilterChangeWrapper("sortBy", criterion)}
        onDirectionToggle={handleToggleSortOrder}
      />
      {filters?.images === undefined && <Box flex={1} miw={0}>
        <SearchFilters
          filters={effectiveFilters}
          lockedRepositoryId={lockedRepositoryId}
          setFilters={setFilters}
          onFilterChange={onFilterChangeWrapper}
          onClearAll={handleOnClearAll}
        />
      </Box>}
    </Flex>
  );
});
FiltersBar.displayName = "FiltersBar";
