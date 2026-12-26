import { ReactElement } from "react";
import { Accordion, Button, Flex, Group, Stack, TagsInput, Text, Textarea } from "@mantine/core";
import { IconCopy } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { AiModelInstructionFormEntryType, AiModelInstructionsService } from "app/services";
import Common from "../../../../../Common/Common.ts";


const MAX_BATCH_PREVIEW_MODEL_NAMES = 4;

function formatModelNamesList(
  names: readonly string[],
  formatConjunction: (first: string, second: string) => string,
  moreLabel: (count: number) => string
): string
{
  if (names.length === 0)
  {
    return "";
  }
  if (names.length === 1)
  {
    return names[0];
  }
  if (names.length <= MAX_BATCH_PREVIEW_MODEL_NAMES)
  {
    return formatConjunction(names.slice(0, -1).join(", "), names[names.length - 1]);
  }
  const visibleNames = names.slice(0, MAX_BATCH_PREVIEW_MODEL_NAMES);
  const remainingCount = names.length - MAX_BATCH_PREVIEW_MODEL_NAMES;
  return `${visibleNames.join(", ")} (${moreLabel(remainingCount)})`;
}

type BatchInstructionAccordionPropsType =
  {
    readonly hasCaptionCapability: boolean;
    readonly hasEligibleTagsCapability: boolean;
    readonly batchCaptionQuestion: string;
    readonly batchEligibleTagsQuestion: string;
    readonly batchEligibleTags: string[];
    readonly hasBatchContent: boolean;
    readonly affectedModels: readonly AiModelInstructionFormEntryType[];
    readonly onBatchCaptionQuestionChange: (value: string) => void;
    readonly onBatchEligibleTagsQuestionChange: (value: string) => void;
    readonly onBatchEligibleTagsChange: (tags: string[]) => void;
    readonly onApply: () => void;
  };

export default function BatchInstructionAccordion({
  hasCaptionCapability,
  hasEligibleTagsCapability,
  batchCaptionQuestion,
  batchEligibleTagsQuestion,
  batchEligibleTags,
  hasBatchContent,
  affectedModels,
  onBatchCaptionQuestionChange,
  onBatchEligibleTagsQuestionChange,
  onBatchEligibleTagsChange,
  onApply
}: BatchInstructionAccordionPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const affectedModelNames = formatModelNamesList(
    affectedModels.map(entry => entry.name),
    (first, second) => t("extensionConfiguration.instructions.batchModelsConjunction", { first, second }),
    count => t("extension.diagnostics.moreCount", { count })
  );

  return (
    <Accordion variant="separated" radius="md">
      <Accordion.Item value="batch">
        <Accordion.Control icon={<IconCopy size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}>
          <Group gap="xs" align="baseline" wrap="wrap">
            <Text fw={600} size="sm">
              {t("extensionConfiguration.instructions.batchTitle")}
            </Text>
            <Text size="xs" c="dimmed">
              {t("extensionConfiguration.instructions.batchSubtitle")}
            </Text>
          </Group>
        </Accordion.Control>
        <Accordion.Panel>
          <Stack gap="xs">
            <Text size="xs" c="dimmed">
              {t("extensionConfiguration.instructions.batchDescription")}
            </Text>

            {hasCaptionCapability === true && (
              <Textarea
                label={t("extensionConfiguration.instructions.commonCaptionQuestion")}
                placeholder={t("extensionConfiguration.instructions.captionQuestionPlaceholder")}
                value={batchCaptionQuestion}
                onChange={event => onBatchCaptionQuestionChange(event.currentTarget.value)}
                autosize
                minRows={2}
                maxRows={4}
              />
            )}

            {hasEligibleTagsCapability === true && (
              <>
                <Textarea
                  label={t("extensionConfiguration.instructions.commonEligibleTagsQuestion", { tags: AiModelInstructionsService.TAGS_PLACEHOLDER })}
                  placeholder={t("extensionConfiguration.instructions.eligibleTagsQuestionPlaceholder", { tags: AiModelInstructionsService.TAGS_PLACEHOLDER })}
                  value={batchEligibleTagsQuestion}
                  onChange={event => onBatchEligibleTagsQuestionChange(event.currentTarget.value)}
                  autosize
                  minRows={2}
                  maxRows={4}
                />
                <TagsInput
                  label={t("extensionConfiguration.instructions.commonEligibleTags")}
                  placeholder={t("extensionConfiguration.instructions.eligibleTagsPlaceholder")}
                  value={batchEligibleTags}
                  onChange={onBatchEligibleTagsChange}
                  clearable
                />
              </>
            )}

            <Flex justify="space-between" align="center" gap="md" wrap="wrap" mt="xs">
              <Stack gap={2} miw={0} flex={1}>
                {affectedModels.length > 0 ? (
                  <>
                    <Text size="xs" fw={600}>
                      {t("extensionConfiguration.instructions.batchChangesModels", {
                        count: affectedModels.length,
                        names: affectedModelNames
                      })}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {t("extensionConfiguration.instructions.batchChangesHint")}
                    </Text>
                  </>
                ) : (
                  <Text size="xs" c="dimmed">
                    {t("extensionConfiguration.instructions.batchChangesNone")}
                  </Text>
                )}
              </Stack>
              <Button
                size="xs"
                leftSection={<IconCopy size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
                onClick={onApply}
                disabled={hasBatchContent === false || affectedModels.length === 0}
              >
                {t("extensionConfiguration.instructions.applyToModels", { count: affectedModels.length })}
              </Button>
            </Flex>
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
