import { ReactElement } from "react";
import { Divider, Flex, Pagination, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";


export type CatalogPaginationType = {
  readonly currentPage: number;
  readonly pageSize: number;
  readonly totalCount: number;
  readonly onPageChange: (page: number) => void;
};

type CatalogPaginationPropsType = CatalogPaginationType;

export default function CatalogPagination({
  currentPage,
  pageSize,
  totalCount,
  onPageChange
}: CatalogPaginationPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const clampedPage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (clampedPage - 1) * pageSize + 1;
  const endItem = Math.min(clampedPage * pageSize, totalCount);

  return (
    <Stack gap="sm">
      <Divider/>
      <Flex justify="space-between" align="center" gap="md" wrap="wrap">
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
