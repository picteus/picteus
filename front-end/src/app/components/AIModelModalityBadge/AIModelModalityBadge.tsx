import { type ReactElement } from "react";
import { Badge } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type AiModelModality } from "@picteus/ws-client";

import { GenerationService } from "app/services";


type AIModelModalityBadgePropsType =
  {
    readonly modality: AiModelModality;
  };

export default function AIModelModalityBadge({
  modality
}: AIModelModalityBadgePropsType): ReactElement
{
  const [ t ] = useTranslation();

  return (
    <Badge
      variant="light"
      color="gray"
      size="xs"
      radius="sm"
      fw={500}
      tt="none"
      flex="0 0 auto"
    >
      {t(GenerationService.getModalityTranslationKey(modality))}
    </Badge>
  );
}
