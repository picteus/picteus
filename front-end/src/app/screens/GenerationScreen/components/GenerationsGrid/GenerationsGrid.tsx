import { type ReactElement } from "react";
import { SimpleGrid } from "@mantine/core";

import {
  GenerationJobCard,
  type GenerationJobsCollectionPropsType,
  resolveExtensionDisplayName,
  resolveJobOutputSummaries
} from "..";


const CARD_MINIMUM_COLUMN_WIDTH = 280;

type GenerationsGridPropsType = GenerationJobsCollectionPropsType;

export default function GenerationsGrid({
  jobs,
  extensionsById,
  outputSummariesById,
  hasGenerationModels,
  onRerun,
  onOpenImageDetail,
  onOpenInDesk,
  onCancel,
  onRetry,
  onDelete
}: GenerationsGridPropsType): ReactElement
{
  return (
    <SimpleGrid
      minColWidth={CARD_MINIMUM_COLUMN_WIDTH}
      spacing="md"
      verticalSpacing="md"
      autoRows="1fr"
    >
      {jobs.map(job => (
        <GenerationJobCard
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
    </SimpleGrid>
  );
}
