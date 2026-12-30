import { type KeyboardEvent, type ReactElement } from "react";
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
  Tooltip
} from "@mantine/core";
import { IconChevronDown, IconChevronRight, IconTrash } from "@tabler/icons-react";

import { AiModelInstructionFormEntryType, AiModelInstructionsService } from "app/services";
import AIModelIdentity from "../../../AIModelIdentity/AIModelIdentity.tsx";
import CaptionInstructionSection from "../../../CaptionInstructionSection/CaptionInstructionSection.tsx";
import Common from "../../../Common/Common.ts";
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

  function handleHeaderKeyDown(event: KeyboardEvent<HTMLDivElement>): void
  {
    if (event.target !== event.currentTarget)
    {
      return;
    }
    if (event.key === "Enter" || event.key === " ")
    {
      event.preventDefault();
      onToggleExpanded();
    }
  }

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
        <Flex
          role="button"
          tabIndex={0}
          align="center"
          justify="space-between"
          gap="md"
          wrap="nowrap"
          flex={1}
          miw={0}
          style={{ cursor: "pointer" }}
          onClick={onToggleExpanded}
          onKeyDown={handleHeaderKeyDown}
        >
          <Flex align="center" gap="xs" wrap="nowrap" miw={0} flex={1}>
            <Box display="inline-flex" c="dimmed" flex="0 0 auto">
              {isExpanded === true ? (
                <IconChevronDown size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
              ) : (
                <IconChevronRight size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
              )}
            </Box>
            <AIModelIdentity
              model={modelEntry}
              withExtensionIcon={false}
              withTechnicalId={true}
              withComment={true}
            />
          </Flex>
          {summaryParts.length > 0 && (
            <Text size="xs" c="dimmed" flex="0 0 auto">
              {summaryParts.join(Common.DotSeparator)}
            </Text>
          )}
        </Flex>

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
