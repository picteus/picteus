import { useCallback, useState } from "react";


type UseGroupedPickerToolbarStateOptionsType<TSegment extends string, TSort extends string> = {
  readonly defaultSegment: TSegment;
  readonly defaultSortCriterion: TSort;
  readonly getDefaultAscending: (criterion: TSort) => boolean;
};

type UseGroupedPickerToolbarStateResultType<TSegment extends string, TSort extends string> = {
  readonly searchText: string;
  readonly setSearchText: (searchText: string) => void;
  readonly segmentFilter: TSegment;
  readonly setSegmentFilter: (segmentFilter: TSegment) => void;
  readonly sortCriterion: TSort;
  readonly isSortAscending: boolean;
  readonly handleSortCriterionChange: (criterion: TSort) => void;
  readonly handleSortDirectionToggle: () => void;
  readonly handleClearFilter: () => void;
  readonly hasActiveFilter: boolean;
};

export default function useGroupedPickerToolbarState<TSegment extends string, TSort extends string>({
  defaultSegment,
  defaultSortCriterion,
  getDefaultAscending
}: UseGroupedPickerToolbarStateOptionsType<TSegment, TSort>): UseGroupedPickerToolbarStateResultType<TSegment, TSort>
{
  const [ searchText, setSearchText ] = useState<string>("");
  const [ segmentFilter, setSegmentFilter ] = useState<TSegment>(defaultSegment);
  const [ sortCriterion, setSortCriterion ] = useState<TSort>(defaultSortCriterion);
  const [ isSortAscending, setIsSortAscending ] = useState<boolean>(() => getDefaultAscending(defaultSortCriterion));

  const handleSortCriterionChange = useCallback((criterion: TSort): void =>
  {
    setSortCriterion(criterion);
    setIsSortAscending(getDefaultAscending(criterion));
  }, [ getDefaultAscending ]);

  const handleSortDirectionToggle = useCallback((): void =>
  {
    setIsSortAscending(previous => previous === false);
  }, []);

  const handleClearFilter = useCallback((): void =>
  {
    setSearchText("");
    setSegmentFilter(defaultSegment);
  }, [ defaultSegment ]);

  const hasActiveFilter = searchText.trim().length > 0 || segmentFilter !== defaultSegment;

  return {
    searchText,
    setSearchText,
    segmentFilter,
    setSegmentFilter,
    sortCriterion,
    isSortAscending,
    handleSortCriterionChange,
    handleSortDirectionToggle,
    handleClearFilter,
    hasActiveFilter
  };
}
