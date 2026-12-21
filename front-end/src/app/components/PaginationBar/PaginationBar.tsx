import { ReactElement, useMemo } from "react";
import { Divider, Flex, Pagination, Select, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";


const DEFAULT_PAGE_SIZE_OPTIONS: readonly number[] = [ 10, 15, 20, 50, 100 ];
const RESULTS_PER_PAGE_KEY = "pagination.resultsPerPage";

export type PaginationBarType = {
  readonly currentPage: number;
  readonly pageSize: number;
  readonly pageSizeOptions?: readonly number[];
  readonly totalCount: number;
  readonly onPageChange: (page: number) => void;
  readonly onPageSizeChange?: (pageSize: number) => void;
};

type PaginationBarPropsType = PaginationBarType;

export default function PaginationBar({
  currentPage,
  pageSize,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  totalCount,
  onPageChange,
  onPageSizeChange
}: PaginationBarPropsType): ReactElement | null
{
  const [ t ] = useTranslation();

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const clampedPage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (clampedPage - 1) * pageSize + 1;
  const endItem = Math.min(clampedPage * pageSize, totalCount);

  const pageSizeSelectData = useMemo(
    () => pageSizeOptions.map(option => ({
      value: option.toString(),
      label: t(RESULTS_PER_PAGE_KEY, { count: option }).trim()
    })),
    [ pageSizeOptions, t ]
  );

  if (onPageSizeChange === undefined && totalCount <= pageSize)
  {
    return null;
  }

  function handlePageSizeSelect(selectedValue: string | null): void
  {
    if (selectedValue === null || onPageSizeChange === undefined)
    {
      return;
    }
    const parsedPageSize = Number.parseInt(selectedValue, 10);
    if (Number.isNaN(parsedPageSize) === false && parsedPageSize > 0)
    {
      onPageSizeChange(parsedPageSize);
    }
  }

  return (
    <Stack gap="sm">
      <Divider/>
      <Flex justify="space-between" align="center" gap="md" wrap="wrap">
        {onPageSizeChange !== undefined && (
          <Select
            value={pageSize.toString()}
            data={pageSizeSelectData}
            allowDeselect={false}
            onChange={handlePageSizeSelect}
          />
        )}
        <Text size="sm" c="dimmed">
          {`${startItem} - ${endItem} ${t("pagination.of")} ${totalCount} ${t("pagination.results")}`}
        </Text>
        <Pagination
          value={clampedPage}
          total={totalPages}
          onChange={onPageChange}
        />
      </Flex>
    </Stack>
  );
}
