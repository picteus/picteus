import { ReactElement, useMemo } from "react";
import { Badge, Box, Button, Group, Stack, Text, Tooltip } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { ExtensionAiModel } from "@picteus/ws-client";

import { GenerationService } from "app/services";
import { EntityIcons } from "../../../../../AppIcons/AppIcons.ts";
import Common from "../../../../../Common/Common.ts";
import CopyText from "../../../../../CopyText/CopyText.tsx";
import { extractGenerationModelMetadata } from "../../generationModelFormatting.ts";


type GenerationModelRowPropsType =
  {
    readonly model: ExtensionAiModel;
    readonly isNew: boolean;
    readonly isGenerateDisabled: boolean;
    readonly generateDisabledTooltip: string | undefined;
    readonly onGenerate: (model: ExtensionAiModel) => void;
  };

export default function GenerationModelRow({
  model,
  isNew,
  isGenerateDisabled,
  generateDisabledTooltip,
  onGenerate
}: GenerationModelRowPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const GenerationIcon = EntityIcons.generation;

  const modalities = useMemo(
    () => GenerationService.getModelGenerationModalities(model),
    [ model ]
  );

  const metadataParts = useMemo(
    () => extractGenerationModelMetadata(model, t),
    [ model, t ]
  );

  const generateButton = (
    <Button
      size="sm"
      disabled={isGenerateDisabled}
      leftSection={<GenerationIcon size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
      onClick={() => onGenerate(model)}
    >
      {t("generation.composer.generateButton")}
    </Button>
  );

  return (
    <Group justify="space-between" align="center" wrap="nowrap" px="md" py="xs">
      <Stack gap={2} flex={1} miw={0}>
        <Group gap="xs" align="center" wrap="wrap">
          <Text size="sm" fw={600} truncate>
            {model.name}
          </Text>
          {isNew === true && (
            <Badge variant="light" color="green" size="xs" radius="sm" tt="none" flex="0 0 auto">
              {t("extensionPage.aiModels.newBadge")}
            </Badge>
          )}
          {modalities.map(modality => (
            <Badge
              key={modality}
              variant="light"
              color="gray"
              size="xs"
              radius="sm"
              fw={500}
              tt="none"
            >
              {t(GenerationService.getModalityTranslationKey(modality))}
            </Badge>
          ))}
        </Group>

        {model.comment !== undefined && model.comment.trim().length > 0 && (
          <Text size="xs" c="dimmed" lineClamp={2}>
            {model.comment}
          </Text>
        )}

        <CopyText value={model.technicalId} inline={true}>
          <Text size="xs" c="dimmed" truncate>
            {model.technicalId}
          </Text>
        </CopyText>

        {metadataParts.length > 0 && (
          <Text size="xs" c="dimmed">
            {metadataParts.join(Common.DotSeparator)}
          </Text>
        )}
      </Stack>

      <Box flex="0 0 auto">
        {isGenerateDisabled === true && generateDisabledTooltip !== undefined ? (
          <Tooltip label={generateDisabledTooltip} withArrow>
            <Box component="span" display="inline-flex">
              {generateButton}
            </Box>
          </Tooltip>
        ) : (
          generateButton
        )}
      </Box>
    </Group>
  );
}
