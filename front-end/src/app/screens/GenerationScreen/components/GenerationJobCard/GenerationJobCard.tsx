import { type MouseEvent, type ReactElement } from "react";
import { Box, Flex, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { GenerationJobStatus } from "@picteus/ws-client";

import { GenerationService } from "app/services";
import {
  AIModelModalityBadge,
  DotSeparated,
  FormatedDate,
  GenerationJobIdentity,
  GenerationStatusPill,
  ImageIdentity,
  ImageThumbnailStrip,
  InteractiveCard
} from "app/components";
import {
  formatJobErrorSummary,
  formatUsageMetrics,
  type GenerationJobEntryPropsType,
  GenerationJobError,
  GenerationJobMenu,
  GenerationJobProgress
} from "..";


const CARD_THUMBNAIL_EDGE = 56;
const CARD_THUMBNAIL_GAP = 6;
const OUTPUT_TOOLTIP_OPEN_DELAY_IN_MILLISECONDS = 400;

type GenerationJobCardPropsType = GenerationJobEntryPropsType;

export default function GenerationJobCard({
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
}: GenerationJobCardPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const isActive = GenerationService.isActiveJobStatus(job.status);
  const usageMetrics = formatUsageMetrics(job.usage, t);
  const trimmedPrompt = job.prompt?.trim();

  return (
    <InteractiveCard p="md" h="100%" onClick={() => onRerun(job)}>
      <Flex direction="column" justify="space-between" gap="md" h="100%">
        <Stack gap="sm">
          <Flex justify="space-between" align="flex-start" gap="sm">
            <GenerationJobIdentity
              job={job}
              extension={extension}
              extensionName={extensionName}
              size="md"
            />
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

          <Text
            size="sm"
            c="dimmed"
            lineClamp={2}
            mih="calc(2 * 1em * var(--mantine-line-height-sm))"
          >
            {trimmedPrompt}
          </Text>

          {isActive === true && <GenerationJobProgress job={job}/>}

          {job.status === GenerationJobStatus.Failed && (
            <GenerationJobError message={formatJobErrorSummary(job, t)} variant="card"/>
          )}

          {outputSummaries.length === 1 ? (
            <Tooltip
              label={t("generation.catalog.openImageDetailTooltip")}
              openDelay={OUTPUT_TOOLTIP_OPEN_DELAY_IN_MILLISECONDS}
              withArrow={true}
            >
              <UnstyledButton
                type="button"
                w="100%"
                ta="left"
                display="block"
                miw={0}
                onClick={(event: MouseEvent<HTMLButtonElement>) =>
                {
                  event.stopPropagation();
                  onOpenImageDetail(outputSummaries[0], outputSummaries);
                }}
              >
                <ImageIdentity image={outputSummaries[0]} size="md"/>
              </UnstyledButton>
            </Tooltip>
          ) : outputSummaries.length > 1 ? (
            <ImageThumbnailStrip
              images={outputSummaries}
              edge={CARD_THUMBNAIL_EDGE}
              gap={CARD_THUMBNAIL_GAP}
              fit="cover"
              wrap={true}
              withBorder={true}
              tooltip={t("generation.catalog.openImageDetailTooltip")}
              onImageClick={image => onOpenImageDetail(image, outputSummaries)}
            />
          ) : null}
        </Stack>

        <Flex justify="space-between" align="flex-end" gap="xs" wrap="nowrap">
          <Box miw={0} flex={1}>
            <DotSeparated size="xs">
              <AIModelModalityBadge modality={job.modality}/>
              {usageMetrics.map(metric => (
                <Text key={metric} size="xs" c="dimmed">
                  {metric}
                </Text>
              ))}
              <Text size="xs" c="dimmed">
                <FormatedDate timestamp={job.creationDate} options={{ mode: "relative" }}/>
              </Text>
            </DotSeparated>
          </Box>
          <Box flex="0 0 auto">
            <GenerationStatusPill status={job.status}/>
          </Box>
        </Flex>
      </Flex>
    </InteractiveCard>
  );
}
