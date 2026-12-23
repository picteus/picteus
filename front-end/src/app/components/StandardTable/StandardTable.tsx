import { ReactElement, ReactNode } from "react";
import { Stack, Table } from "@mantine/core";

import variables from "assets/style/variablesExport.module.scss";
import LoadingView from "../LoadingView/LoadingView.tsx";
import PaginationBar, { type PaginationBarType } from "../PaginationBar/PaginationBar.tsx";


type StandardTablePropsType = {
  readonly header: ReactNode;
  readonly isLoading?: boolean;
  readonly isEmpty?: boolean;
  readonly isScrollable?: boolean;
  readonly isStriped?: boolean;
  readonly layout?: "auto" | "fixed";
  readonly pagination?: PaginationBarType;
  readonly emptyResults?: ReactElement;
  readonly children: ReactNode;
};

export default function StandardTable({
  header,
  isLoading = false,
  isEmpty = false,
  isScrollable = true,
  isStriped = false,
  layout,
  pagination,
  emptyResults,
  children
}: StandardTablePropsType): ReactElement
{
  if (isLoading === false && isEmpty === true && emptyResults !== undefined)
  {
    return emptyResults;
  }

  const tableElement = (
    <Table
      stickyHeader
      highlightOnHover
      striped={isStriped}
      layout={layout}
      horizontalSpacing={12}
      style={{ isolation: "isolate" }}
    >
      <Table.Thead>
        <Table.Tr>
          {header}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>{children}</Table.Tbody>
    </Table>
  );

  if (isScrollable === false)
  {
    return tableElement;
  }

  return (
    <LoadingView visible={isLoading === true} isFullHeight={true}>
      <Stack gap="lg" flex={1} mih={0}>
        <Table.ScrollContainer
          minWidth={variables.tableMinimalWidth}
          flex={1}
          mih={0}
          pr={variables.contentPaddingHorizontal}
          mr={`-${variables.contentPaddingHorizontal}`}
        >
          {tableElement}
        </Table.ScrollContainer>
        {isLoading === false && isEmpty === false && pagination !== undefined && (
          <PaginationBar {...pagination}/>
        )}
      </Stack>
    </LoadingView>
  );
}
