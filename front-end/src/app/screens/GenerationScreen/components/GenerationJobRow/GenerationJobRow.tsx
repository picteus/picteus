import { type KeyboardEvent, type ReactElement } from "react";
import { Flex, Stack, Table, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { GenerationJobStatus } from "@picteus/ws-client";

import { GenerationService } from "app/services";
import {
  AIModelIdentity,
  AIModelModalityBadge,
  DotSeparated,
  ExtensionIcon,
  FormatedDate,
  GenerationStatusPill,
  ImageThumbnailStrip,
  NoValue
} from "app/components";
import {
  formatDuration,
  formatJobErrorSummary,
  formatSpendMetrics,
  type GenerationJobEntryPropsType,
  GenerationJobError,
  GenerationJobMenu,
  GenerationJobProgress
} from "..";


const ROW_THUMBNAIL_EDGE = 40;
const ROW_THUMBNAIL_GAP = 4;
const ROW_MAX_VISIBLE_THUMBNAILS = 4;

type GenerationJobRowPropsType = GenerationJobEntryPropsType;

export default function GenerationJobRow({
  job,
  extension,
  extensionName,
  outputSummaries,
  hasGenerationModels,
  onRerun,
  onOpenImageDetail,
  onOpenInDesk,
  onCancel,
  onRetry,
  onDelete
}: GenerationJobRowPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const isActive = GenerationService.isActiveJobStatus(job.status);
  const trimmedPrompt = job.prompt?.trim();
  const formattedDuration = job.usage?.durationMilliseconds !== undefined
    ? formatDuration(job.usage.durationMilliseconds, t)
    : undefined;
  const spendMetrics = formatSpendMetrics(job.usage, t);

  function handleKeyDown(event: KeyboardEvent<HTMLTableRowElement>): void
  {
    if (event.target !== event.currentTarget)
    {
      return;
    }
    if (event.key === "Enter" || event.key === " ")
    {
      event.preventDefault();
      onRerun(job);
    }
  }

  function renderOutputsCell(): ReactElement
  {
    if (outputSummaries.length > 0)
    {
      return (
        <ImageThumbnailStrip
          images={outputSummaries}
          edge={ROW_THUMBNAIL_EDGE}
          gap={ROW_THUMBNAIL_GAP}
          fit="cover"
          maxVisible={ROW_MAX_VISIBLE_THUMBNAILS}
          withBorder={true}
          tooltip={t("generation.catalog.openImageDetailTooltip")}
          onImageClick={image => onOpenImageDetail(image, outputSummaries)}
        />
      );
    }

    if (isActive === true)
    {
      return <GenerationJobProgress job={job} maxWidth={220}/>;
    }

    if (job.status === GenerationJobStatus.Failed)
    {
      return <GenerationJobError message={formatJobErrorSummary(job, t)} variant="compact"/>;
    }

    return <NoValue/>;
  }

  return (
    <Table.Tr
      tabIndex={0}
      style={{ cursor: "pointer" }}
      onClick={() => onRerun(job)}
      onKeyDown={handleKeyDown}
    >
      <Table.Td>
        <Flex align="center" gap="xs" wrap="nowrap" miw={0}>
          <ExtensionIcon idOrExtension={extension ?? job.extensionId} size="sm"/>
          <Text size="sm" fw={500} truncate="end">
            {extensionName}
          </Text>
        </Flex>
      </Table.Td>

      <Table.Td>
        <AIModelIdentity
          model={{
            name: job.aiModelName,
            technicalId: job.aiModelTechnicalId,
            extensionId: job.extensionId
          }}
          withExtensionIcon={false}
          withTechnicalId={false}
          subtitle={trimmedPrompt !== undefined && trimmedPrompt.length > 0 ? (
            <Text size="xs" c="dimmed" lineClamp={1}>
              {trimmedPrompt}
            </Text>
          ) : undefined}
        />
      </Table.Td>

      <Table.Td style={{ whiteSpace: "nowrap" }}>
        <AIModelModalityBadge modality={job.modality}/>
      </Table.Td>

      <Table.Td>
        {renderOutputsCell()}
      </Table.Td>

      <Table.Td style={{ whiteSpace: "nowrap" }}>
        <GenerationStatusPill status={job.status}/>
      </Table.Td>

      <Table.Td>
        {formattedDuration !== undefined || spendMetrics.length > 0 ? (
          <Stack gap={2}>
            {formattedDuration !== undefined && (
              <Text size="sm" style={{ whiteSpace: "nowrap" }}>
                {formattedDuration}
              </Text>
            )}
            {spendMetrics.length > 0 && (
              <DotSeparated size="xs">
                {spendMetrics.map(metric => (
                  <Text key={metric} size="xs" c="dimmed">
                    {metric}
                  </Text>
                ))}
              </DotSeparated>
            )}
          </Stack>
        ) : (
          <NoValue/>
        )}
      </Table.Td>

      <Table.Td style={{ whiteSpace: "nowrap" }}>
        <Text size="sm">
          <FormatedDate timestamp={job.creationDate}/>
        </Text>
      </Table.Td>

      <Table.Td ta="right" onClick={event => event.stopPropagation()}>
        <Flex justify="flex-end">
          <GenerationJobMenu
            job={job}
            outputSummaries={outputSummaries}
            hasGenerationModels={hasGenerationModels}
            onRerun={onRerun}
            onOpenInDesk={onOpenInDesk}
            onCancel={onCancel}
            onRetry={onRetry}
            onDelete={onDelete}
          />
        </Flex>
      </Table.Td>
    </Table.Tr>
  );
}
