import { type ReactElement } from "react";
import { Badge, Box, Flex, Stack, Text } from "@mantine/core";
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
  InteractiveCard
} from "app/components";
import {
  formatJobErrorSummary,
  formatUsageMetrics,
  type GenerationJobEntryPropsType,
  GenerationJobMenu,
  GenerationJobProgress
} from "..";


const CARD_ICON_TILE_SIZE = 36;
const CARD_THUMBNAIL_EDGE = 56;
const CARD_THUMBNAIL_GAP = 6;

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
            <Flex align="center" gap="sm" miw={0} flex={1}>
              <IconTile size={CARD_ICON_TILE_SIZE}>
                <ExtensionIcon idOrExtension={extension ?? job.extensionId} size="md"/>
              </IconTile>
              <Box miw={0}>
                <Text size="sm" fw={600} lineClamp={1}>
                  {job.aiModelName}
                </Text>
                <Text size="xs" c="dimmed" lineClamp={1}>
                  {extensionName}
                </Text>
              </Box>
            </Flex>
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
            <Text size="xs" c="red" lineClamp={2}>
              {formatJobErrorSummary(job, t)}
            </Text>
          )}

          {outputSummaries.length > 0 && (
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
          )}
        </Stack>

        <Flex justify="space-between" align="flex-end" gap="xs" wrap="nowrap">
          <Box miw={0} flex={1}>
            <DotSeparated size="xs">
              <Badge variant="light" color="gray" size="xs">
                {t(GenerationService.getModalityTranslationKey(job.modality))}
              </Badge>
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
