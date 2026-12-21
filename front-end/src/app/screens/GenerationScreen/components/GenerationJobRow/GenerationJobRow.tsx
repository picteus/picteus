import { type KeyboardEvent, type ReactElement } from "react";
import { Badge, Box, Flex, Table, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { GenerationJobStatus } from "@picteus/ws-client";

import { GenerationService } from "app/services";
import {
  DotSeparated,
  ExtensionIcon,
  FormatedDate,
  GenerationStatusPill,
  IconTile,
  ImageThumbnailStrip,
  NoValue
} from "app/components";
import {
  formatJobErrorSummary,
  formatUsageMetrics,
  type GenerationJobEntryPropsType,
  GenerationJobMenu,
  GenerationJobProgress
} from "..";


const ROW_ICON_TILE_SIZE = 32;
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
  const usageMetrics = formatUsageMetrics(job.usage, t);
  const trimmedPrompt = job.prompt?.trim();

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
      return (
        <Text size="xs" c="red" lineClamp={1} maw={260}>
          {formatJobErrorSummary(job, t)}
        </Text>
      );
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
        <Flex align="center" gap="sm" miw={0}>
          <IconTile size={ROW_ICON_TILE_SIZE}>
            <ExtensionIcon idOrExtension={extension ?? job.extensionId} size="sm"/>
          </IconTile>
          <Box miw={0}>
            <Flex align="center" gap="xs" wrap="nowrap" miw={0}>
              <Text size="sm" fw={600} lineClamp={1}>
                {job.aiModelName}
              </Text>
              <Badge variant="light" color="gray" size="xs" flex="0 0 auto">
                {t(GenerationService.getModalityTranslationKey(job.modality))}
              </Badge>
            </Flex>
            <Text size="xs" c="dimmed" lineClamp={1}>
              {extensionName}
            </Text>
            {trimmedPrompt !== undefined && trimmedPrompt.length > 0 && (
              <Text size="xs" c="dimmed" lineClamp={1}>
                {trimmedPrompt}
              </Text>
            )}
          </Box>
        </Flex>
      </Table.Td>

      <Table.Td>
        {renderOutputsCell()}
      </Table.Td>

      <Table.Td>
        {usageMetrics.length > 0 ? (
          <DotSeparated size="xs">
            {usageMetrics.map(metric => (
              <Text key={metric} size="xs" c="dimmed">
                {metric}
              </Text>
            ))}
          </DotSeparated>
        ) : (
          <NoValue/>
        )}
      </Table.Td>

      <Table.Td style={{ whiteSpace: "nowrap" }}>
        <Text size="sm">
          <FormatedDate timestamp={job.creationDate}/>
        </Text>
      </Table.Td>

      <Table.Td style={{ whiteSpace: "nowrap" }}>
        <GenerationStatusPill status={job.status}/>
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
