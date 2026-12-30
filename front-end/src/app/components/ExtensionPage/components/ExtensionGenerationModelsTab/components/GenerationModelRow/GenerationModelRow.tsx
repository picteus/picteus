import { ReactElement, useMemo } from "react";
import { Badge, Box, Button, Group, Text, Tooltip } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { ExtensionAiModel } from "@picteus/ws-client";

import { GenerationService } from "app/services";
import AIModelIdentity from "../../../../../AIModelIdentity/AIModelIdentity.tsx";
import AIModelModalityBadge from "../../../../../AIModelModalityBadge/AIModelModalityBadge.tsx";
import { EntityIcons } from "../../../../../AppIcons/AppIcons.ts";
import Common from "../../../../../Common/Common.ts";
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
      <AIModelIdentity
        model={model}
        withExtensionIcon={false}
        withTechnicalId={true}
        withComment={true}
        badges={isNew === true || modalities.length > 0 ? (
          <>
            {isNew === true && (
              <Badge variant="light" color="green" size="xs" radius="sm" tt="none" flex="0 0 auto">
                {t("extensionPage.aiModels.newBadge")}
              </Badge>
            )}
            {modalities.map(modality => (
              <AIModelModalityBadge key={modality} modality={modality}/>
            ))}
          </>
        ) : undefined}
        subtitle={metadataParts.length > 0 ? (
          <Text size="xs" c="dimmed">
            {metadataParts.join(Common.DotSeparator)}
          </Text>
        ) : undefined}
      />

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
