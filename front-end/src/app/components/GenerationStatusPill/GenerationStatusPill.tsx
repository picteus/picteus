import { type ReactElement } from "react";
import { useTranslation } from "react-i18next";

import { GenerationJobStatus } from "@picteus/ws-client";

import { GenerationService } from "app/services";
import StatusPill from "../StatusPill/StatusPill.tsx";


type GenerationStatusPillPropsType =
  {
    readonly status: GenerationJobStatus;
  };

export default function GenerationStatusPill({ status }: GenerationStatusPillPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const presentation = GenerationService.getJobStatusPresentation(status);

  return (
    <StatusPill
      label={t(presentation.labelKey)}
      color={presentation.color}
      isLoading={presentation.isLoading}
    />
  );
}
