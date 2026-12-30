import { type ReactElement } from "react";
import { useTranslation } from "react-i18next";

import { GenerationsSortCriterionType } from "types";
import { SortableTableHeader, StandardTable, TableHeaderCell } from "app/components";
import {
  GenerationJobRow,
  type GenerationJobsCollectionPropsType,
  resolveExtensionDisplayName,
  resolveJobOutputSummaries
} from "..";


const EXTENSION_COLUMN_WIDTH = 180;
const MODALITY_COLUMN_WIDTH = 132;
const OUTPUTS_COLUMN_WIDTH = 188;
const STATUS_COLUMN_WIDTH = 132;
const DURATION_COLUMN_WIDTH = 132;
const CREATED_ON_COLUMN_WIDTH = 172;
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
    <StandardTable
      isScrollable={false}
      header={(
        <>
          <TableHeaderCell w={EXTENSION_COLUMN_WIDTH} miw={EXTENSION_COLUMN_WIDTH}>
            {t("generation.catalog.table.extension")}
          </TableHeaderCell>
          <SortableTableHeader
            criterion="model"
            label={t("generation.catalog.table.model")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
          />
          <TableHeaderCell w={MODALITY_COLUMN_WIDTH} miw={MODALITY_COLUMN_WIDTH}>
            {t("generation.catalog.table.modality")}
          </TableHeaderCell>
          <TableHeaderCell w={OUTPUTS_COLUMN_WIDTH} miw={OUTPUTS_COLUMN_WIDTH}>
            {t("generation.catalog.table.outputs")}
          </TableHeaderCell>
          <SortableTableHeader
            criterion="status"
            label={t("field.status")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            w={STATUS_COLUMN_WIDTH}
            miw={STATUS_COLUMN_WIDTH}
          />
          <SortableTableHeader
            criterion="duration"
            label={t("generation.catalog.table.duration")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            w={DURATION_COLUMN_WIDTH}
            miw={DURATION_COLUMN_WIDTH}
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
          <TableHeaderCell ta="right" w={ACTIONS_COLUMN_WIDTH} miw={ACTIONS_COLUMN_WIDTH}/>
        </>
      )}
    >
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
    </StandardTable>
  );
}
