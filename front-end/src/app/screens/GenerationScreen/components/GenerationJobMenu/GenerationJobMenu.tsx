import { type ReactElement } from "react";
import { Menu } from "@mantine/core";
import { IconPlayerStop, IconRefresh, IconSparkles, IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { GenerationJob, GenerationJobStatus, ImageSummary } from "@picteus/ws-client";

import { GenerationService } from "app/services";
import { Common, OverflowMenu, ScreenIcons } from "app/components";
import { type GenerationJobActionHandlersType } from "..";


const MENU_WIDTH = 220;

type GenerationJobMenuPropsType = GenerationJobActionHandlersType &
  {
    readonly job: GenerationJob;
    readonly outputSummaries: readonly ImageSummary[];
    readonly hasGenerationModels: boolean;
  };

export default function GenerationJobMenu({
  job,
  outputSummaries,
  hasGenerationModels,
  onRerun,
  onOpenInDesk,
  onCancel,
  onRetry,
  onDelete
}: GenerationJobMenuPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const isActive = GenerationService.isActiveJobStatus(job.status);
  const canOpenInDesk = job.status === GenerationJobStatus.Completed && outputSummaries.length > 0;
  const canCancel = isActive === true && job.status !== GenerationJobStatus.Cancelling;
  const canRetry = job.status === GenerationJobStatus.Failed || job.status === GenerationJobStatus.Cancelled;
  const DeskIcon = ScreenIcons.desk;

  return (
    <OverflowMenu width={MENU_WIDTH}>
      <Menu.Item
        disabled={hasGenerationModels === false}
        leftSection={<IconSparkles size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => onRerun(job)}
      >
        {t("generation.catalog.menu.rerun")}
      </Menu.Item>

      {canOpenInDesk === true && (
        <Menu.Item
          leftSection={<DeskIcon size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={() => onOpenInDesk(job, outputSummaries)}
        >
          {t("generation.catalog.menu.openInDesk")}
        </Menu.Item>
      )}

      {canCancel === true && (
        <Menu.Item
          leftSection={<IconPlayerStop size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={() => onCancel(job.id)}
        >
          {t("generation.catalog.menu.cancel")}
        </Menu.Item>
      )}

      {canRetry === true && (
        <Menu.Item
          leftSection={<IconRefresh size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={() => onRetry(job.id)}
        >
          {t("button.retry")}
        </Menu.Item>
      )}

      <Menu.Divider/>

      <Menu.Item
        color="red"
        disabled={isActive === true}
        leftSection={<IconTrash size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => onDelete(job)}
      >
        {t("button.delete")}
      </Menu.Item>
    </OverflowMenu>
  );
}
