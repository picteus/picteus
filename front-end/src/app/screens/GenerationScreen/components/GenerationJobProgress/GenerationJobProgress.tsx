import { type CSSProperties, type ReactElement } from "react";
import { Progress, Stack, type StyleProp, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { GenerationJob } from "@picteus/ws-client";

import { formatJobProgressMessage } from "../generationJobFormatting.ts";


type GenerationJobProgressPropsType =
  {
    readonly job: GenerationJob;
    readonly maxWidth?: StyleProp<CSSProperties["maxWidth"]>;
  };

export default function GenerationJobProgress({
  job,
  maxWidth
}: GenerationJobProgressPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const hasDeterminateProgress = job.progress?.percentage !== undefined;

  return (
    <Stack gap={4} maw={maxWidth}>
      <Text size="xs" c="dimmed" lineClamp={1}>
        {formatJobProgressMessage(job, t)}
      </Text>
      <Progress
        size="sm"
        radius="xl"
        value={hasDeterminateProgress === true ? job.progress!.percentage! : 100}
        striped={hasDeterminateProgress === false}
        animated
      />
    </Stack>
  );
}
