import { type ReactElement } from "react";
import { Button } from "@mantine/core";
import { IconSparkles } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Common, ScreenHeader } from "app/components";


type GenerationsHeaderPropsType =
  {
    readonly jobsCount: number;
    readonly hasGenerationModels: boolean;
    readonly onNewGeneration: () => void;
  };

export default function GenerationsHeader({
  jobsCount,
  hasGenerationModels,
  onNewGeneration
}: GenerationsHeaderPropsType): ReactElement
{
  const [ t ] = useTranslation();

  return (
    <ScreenHeader
      title={t("generation.title")}
      countLabel={t("generation.catalog.jobsCount", { count: jobsCount })}
      subtitle={t("generation.subtitle")}
      actions={(
        <Button
          leftSection={<IconSparkles size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
          disabled={hasGenerationModels === false}
          onClick={onNewGeneration}
        >
          {t("generation.catalog.newGenerationAction")}
        </Button>
      )}
    />
  );
}
