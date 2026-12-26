import { ReactElement } from "react";
import { useTranslation } from "react-i18next";
import {
  ActionIcon,
  Box,
  Collapse,
  Divider,
  Flex,
  Group,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Tooltip,
  UnstyledButton
} from "@mantine/core";
import { IconChevronDown, IconChevronRight, IconTrash } from "@tabler/icons-react";

import { AiModelInstructionFormEntryType, AiModelInstructionsService } from "app/services";
import CaptionInstructionSection from "../../../CaptionInstructionSection/CaptionInstructionSection.tsx";
import Common from "../../../Common/Common.ts";
import CopyText from "../../../CopyText/CopyText.tsx";
import EligibleTagsInstructionSection from "../../../EligibleTagsInstructionSection/EligibleTagsInstructionSection.tsx";


type ModelInstructionCardPropsType =
  {
    readonly modelEntry: AiModelInstructionFormEntryType;
    readonly isExpanded: boolean;
    readonly hasCaptionCapability: boolean;
    readonly hasEligibleTagsCapability: boolean;
    readonly hasEmbeddingsCapability: boolean;
    readonly onToggleExpanded: () => void;
    readonly onChange: (updatedEntry: AiModelInstructionFormEntryType) => void;
    readonly onDelete: (technicalId: string) => void;
  };

export default function ModelInstructionCard({
  modelEntry,
  isExpanded,
  hasCaptionCapability,
  hasEligibleTagsCapability,
  hasEmbeddingsCapability,
  onToggleExpanded,
  onChange,
  onDelete
}: ModelInstructionCardPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const {
    supportsCaptions,
    supportsEligibleTags,
    supportsEmbeddings
  } = AiModelInstructionsService.getModelSupportedCapabilities(modelEntry.modalities, {
    hasCaptionCapability,
    hasEligibleTagsCapability,
    hasEmbeddingsCapability
  });

  const summaryParts: string[] = [];
  if (supportsCaptions === true)
  {
    summaryParts.push(
      t(modelEntry.captionEnabled === false
        ? "extensionPage.aiModels.rowSummaryCaptionsOff"
        : (modelEntry.captionIsAuto === true
          ? "extensionPage.aiModels.rowSummaryCaptionsAuto"
          : "extensionPage.aiModels.rowSummaryCaptionsManual"))
    );
  }
  if (supportsEligibleTags === true)
  {
    summaryParts.push(
      t(modelEntry.eligibleTagsEnabled === false
        ? "extensionPage.aiModels.rowSummaryTagsOff"
        : (modelEntry.eligibleTagsIsAuto === true
          ? "extensionPage.aiModels.rowSummaryTagsAuto"
          : "extensionPage.aiModels.rowSummaryTagsManual"))
    );
  }
  if (supportsEmbeddings === true)
  {
    summaryParts.push(
      t(modelEntry.embeddingEnabled === false
        ? "extensionPage.aiModels.rowSummaryEmbeddingsOff"
        : (modelEntry.embeddingIsAuto === true
          ? "extensionPage.aiModels.rowSummaryEmbeddingsAuto"
          : "extensionPage.aiModels.rowSummaryEmbeddingsManual"))
    );
  }

  const hasTwoColumns = supportsCaptions === true && supportsEligibleTags === true;

  return (
    <Box>
      <Flex
        align="center"
        justify="space-between"
        gap="sm"
        px="md"
        py="xs"
        bg={isExpanded === true ? "var(--mantine-color-default-hover)" : undefined}
      >
        <UnstyledButton flex={1} miw={0} onClick={onToggleExpanded}>
          <Flex align="center" justify="space-between" gap="md" wrap="nowrap" miw={0}>
            <Group gap="xs" align="center" wrap="nowrap" miw={0}>
              <Box display="inline-flex" c="dimmed" flex="0 0 auto">
                {isExpanded === true ? (
                  <IconChevronDown size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
                ) : (
                  <IconChevronRight size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
                )}
              </Box>
              <Text fw={600} size="sm" truncate>
                {modelEntry.name}
              </Text>
              <Box onClick={event => event.stopPropagation()}>
                <CopyText value={modelEntry.technicalId} inline={true}>
                  <Text size="xs" c="dimmed" truncate>
                    {modelEntry.technicalId}
                  </Text>
                </CopyText>
              </Box>
            </Group>
            {summaryParts.length > 0 && (
              <Text size="xs" c="dimmed" flex="0 0 auto">
                {summaryParts.join(Common.DotSeparator)}
              </Text>
            )}
          </Flex>
        </UnstyledButton>

        <Tooltip label={t("extensionConfiguration.instructions.deleteModel")}>
          <ActionIcon
            variant="subtle"
            color="red"
            size="sm"
            flex="0 0 auto"
            onClick={() => onDelete(modelEntry.technicalId)}
          >
            <IconTrash size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
          </ActionIcon>
        </Tooltip>
      </Flex>

      <Collapse expanded={isExpanded}>
        <Divider/>
        <Box px="md" py="md">
          <Stack gap="md">
            {modelEntry.comment !== undefined && modelEntry.comment.trim().length > 0 && (
              <Text size="xs" c="dimmed">
                {modelEntry.comment}
              </Text>
            )}

            {(supportsCaptions === true || supportsEligibleTags === true) && (
              <SimpleGrid cols={{ base: 1, md: hasTwoColumns === true ? 2 : 1 }} spacing="lg">
                {supportsCaptions === true && (
                  <CaptionInstructionSection
                    isEnabled={modelEntry.captionEnabled}
                    isAuto={modelEntry.captionIsAuto}
                    question={modelEntry.captionQuestion}
                    switchLayout="column"
                    onIsEnabledChange={captionEnabled => onChange({ ...modelEntry, captionEnabled })}
                    onIsAutoChange={captionIsAuto => onChange({ ...modelEntry, captionIsAuto })}
                    onQuestionChange={captionQuestion => onChange({ ...modelEntry, captionQuestion })}
                  />
                )}

                {supportsEligibleTags === true && (
                  <EligibleTagsInstructionSection
                    isEnabled={modelEntry.eligibleTagsEnabled}
                    isAuto={modelEntry.eligibleTagsIsAuto}
                    question={modelEntry.eligibleTagsQuestion}
                    tags={modelEntry.eligibleTags}
                    switchLayout="column"
                    isCollapsible={false}
                    onIsEnabledChange={eligibleTagsEnabled => onChange({ ...modelEntry, eligibleTagsEnabled })}
                    onIsAutoChange={eligibleTagsIsAuto => onChange({ ...modelEntry, eligibleTagsIsAuto })}
                    onQuestionChange={eligibleTagsQuestion => onChange({ ...modelEntry, eligibleTagsQuestion })}
                    onTagsChange={eligibleTags => onChange({ ...modelEntry, eligibleTags })}
                  />
                )}
              </SimpleGrid>
            )}

            {supportsEmbeddings === true && (
              <>
                {(supportsCaptions === true || supportsEligibleTags === true) && <Divider/>}
                <Group gap="lg" align="center" wrap="wrap">
                  <Switch
                    checked={modelEntry.embeddingEnabled}
                    onChange={event =>
                    {
                      onChange({
                        ...modelEntry,
                        embeddingEnabled: event.currentTarget.checked
                      });
                    }}
                    label={t("extensionConfiguration.instructions.enableEmbeddings")}
                  />
                  {modelEntry.embeddingEnabled === true && (
                    <Switch
                      checked={modelEntry.embeddingIsAuto}
                      onChange={event =>
                      {
                        onChange({
                          ...modelEntry,
                          embeddingIsAuto: event.currentTarget.checked
                        });
                      }}
                      label={t("extensionConfiguration.instructions.isAuto")}
                    />
                  )}
                </Group>
              </>
            )}
          </Stack>
        </Box>
      </Collapse>
    </Box>
  );
}
