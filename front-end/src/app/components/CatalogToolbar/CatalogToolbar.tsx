import { ReactElement, ReactNode } from "react";
import { Flex, MantineSpacing } from "@mantine/core";

import { CatalogViewModeType } from "types";
import CountedSegmentedControl, {
  CountedSegmentedControlItemType
} from "../CountedSegmentedControl/CountedSegmentedControl.tsx";
import SearchInput from "../SearchInput/SearchInput.tsx";
import SortControl, { SortCriterionOptionType } from "../SortControl/SortControl.tsx";
import ViewModeSwitch from "../ViewModeSwitch/ViewModeSwitch.tsx";


type CatalogToolbarPropsType<TSegment extends string, TSort extends string> = {
  readonly searchText: string;
  readonly searchPlaceholder: string;
  readonly onSearchTextChange: (searchText: string) => void;
  readonly segmentValue: TSegment;
  readonly segmentItems: readonly CountedSegmentedControlItemType<TSegment>[];
  readonly onSegmentChange: (value: TSegment) => void;
  readonly extraFilters?: ReactNode;
  readonly viewMode?: CatalogViewModeType;
  readonly onViewModeChange?: (viewMode: CatalogViewModeType) => void;
  readonly sortCriteria: readonly SortCriterionOptionType<TSort>[];
  readonly sortCriterion: TSort;
  readonly isSortAscending: boolean;
  readonly onSortCriterionChange: (criterion: TSort) => void;
  readonly onSortDirectionToggle: () => void;
  readonly sortMenuWidth?: number;
  readonly sortMenuNote?: string;
  readonly size?: "xs" | "sm";
  readonly gap?: MantineSpacing;
};

export default function CatalogToolbar<TSegment extends string, TSort extends string>({
  searchText,
  searchPlaceholder,
  onSearchTextChange,
  segmentValue,
  segmentItems,
  onSegmentChange,
  extraFilters,
  viewMode,
  onViewModeChange,
  sortCriteria,
  sortCriterion,
  isSortAscending,
  onSortCriterionChange,
  onSortDirectionToggle,
  sortMenuWidth,
  sortMenuNote,
  size = "sm",
  gap = "sm"
}: CatalogToolbarPropsType<TSegment, TSort>): ReactElement
{
  const isSmall = size === "xs";

  return (
    <Flex gap={isSmall === true ? "xs" : gap} align="center" wrap="wrap">
      <SearchInput
        value={searchText}
        onChange={onSearchTextChange}
        placeholder={searchPlaceholder}
        size={size}
        w={isSmall === true ? 200 : undefined}
      />
      <CountedSegmentedControl
        value={segmentValue}
        onChange={onSegmentChange}
        items={segmentItems}
        size={size}
      />
      {extraFilters}
      <Flex gap="xs" align="center" wrap="wrap" ml="auto">
        {viewMode !== undefined && onViewModeChange !== undefined && (
          <ViewModeSwitch value={viewMode} onChange={onViewModeChange}/>
        )}
        <SortControl
          criteria={sortCriteria}
          value={sortCriterion}
          isAscending={isSortAscending}
          onCriterionChange={onSortCriterionChange}
          onDirectionToggle={onSortDirectionToggle}
          size={size}
          menuWidth={sortMenuWidth}
          menuNote={sortMenuNote}
        />
      </Flex>
    </Flex>
  );
}
