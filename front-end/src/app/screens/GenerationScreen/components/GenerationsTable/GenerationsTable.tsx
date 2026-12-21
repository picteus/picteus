import { type ReactElement } from "react";
import { Table } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { GenerationsSortCriterionType } from "types";
import { SortableTableHeader, TableHeaderCell } from "app/components";
import {
  GenerationJobRow,
  type GenerationJobsCollectionPropsType,
  resolveExtensionDisplayName,
  resolveJobOutputSummaries
} from "..";


const OUTPUTS_COLUMN_WIDTH = 196;
const USAGE_COLUMN_WIDTH = 148;
const CREATED_ON_COLUMN_WIDTH = 180;
const STATUS_COLUMN_WIDTH = 140;
const ACTIONS_COLUMN_WIDTH = 56;

type GenerationsTablePropsType = GenerationJobsCollectionPropsType &
  {
    readonly sortCriterion: GenerationsSortCriterionType;
    readonly isSortAscending: boolean;
    readonly onSort: (criterion: GenerationsSortCriterionType) => void;
  };

export default function GenerationsTable({
  jobs,
  extensionsById,
  outputSummariesById,
  hasGenerationModels,
  sortCriterion,
  isSortAscending,
  onSort,
  onRerun,
  onOpenImageDetail,
  onOpenInDesk,
  onCancel,
  onRetry,
  onDelete
}: GenerationsTablePropsType): ReactElement
{
  const [ t ] = useTranslation();

  return (
    <Table stickyHeader highlightOnHover horizontalSpacing={12} styles={{ thead: { zIndex: 1 } }}>
      <Table.Thead>
        <Table.Tr>
          <SortableTableHeader
            criterion="model"
            label={t("generation.catalog.table.model")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
          />
          <TableHeaderCell w={OUTPUTS_COLUMN_WIDTH} miw={OUTPUTS_COLUMN_WIDTH}>
            {t("generation.catalog.table.outputs")}
          </TableHeaderCell>
          <SortableTableHeader
            criterion="duration"
            label={t("generation.catalog.table.usage")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            w={USAGE_COLUMN_WIDTH}
            miw={USAGE_COLUMN_WIDTH}
          />
          <SortableTableHeader
            criterion="createdOn"
            label={t("field.createdOn")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            w={CREATED_ON_COLUMN_WIDTH}
            miw={CREATED_ON_COLUMN_WIDTH}
          />
          <SortableTableHeader
            criterion="status"
            label={t("field.status")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            w={STATUS_COLUMN_WIDTH}
            miw={STATUS_COLUMN_WIDTH}
          />
          <TableHeaderCell ta="right" w={ACTIONS_COLUMN_WIDTH} miw={ACTIONS_COLUMN_WIDTH}/>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {jobs.map(job => (
          <GenerationJobRow
            key={job.id}
            job={job}
            extension={extensionsById.get(job.extensionId)}
            extensionName={resolveExtensionDisplayName(job.extensionId, extensionsById)}
            outputSummaries={resolveJobOutputSummaries(job, outputSummariesById)}
            hasGenerationModels={hasGenerationModels}
            onRerun={onRerun}
            onOpenImageDetail={onOpenImageDetail}
            onOpenInDesk={onOpenInDesk}
            onCancel={onCancel}
            onRetry={onRetry}
            onDelete={onDelete}
          />
        ))}
      </Table.Tbody>
    </Table>
  );
}
