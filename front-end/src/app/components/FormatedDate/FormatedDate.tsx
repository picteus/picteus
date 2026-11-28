import { ReactElement, useEffect, useState } from "react";
import { Group } from "@mantine/core";
import { IconClock } from "@tabler/icons-react";

import { formatAbsoluteDate, formatDate, FormatDateOptionsType } from "utils";
import Common from "../Common/Common.ts";


const RELATIVE_REFRESH_INTERVAL_IN_MILLISECONDS = 30_000;

type FormatedDatePropsType =
  {
    readonly timestamp: number;
    readonly options?: FormatDateOptionsType;
    readonly withIcon?: boolean;
  };

export default function FormatedDate({ timestamp, options, withIcon = false }: FormatedDatePropsType): ReactElement
{
  const isRelativeMode = options?.mode === "relative";
  const [ , setTick ] = useState<number>(0);

  useEffect(() =>
  {
    if (isRelativeMode === false)
    {
      return undefined;
    }
    const intervalId = window.setInterval(() =>
    {
      setTick(previous => previous + 1);
    }, RELATIVE_REFRESH_INTERVAL_IN_MILLISECONDS);
    return () => window.clearInterval(intervalId);
  }, [ isRelativeMode ]);

  const absoluteDate = formatAbsoluteDate(timestamp);
  const formattedDate = formatDate(timestamp, options);

  if (withIcon === true)
  {
    return (
      <Group component="span" display="inline-flex" gap={4} align="center" wrap="nowrap" title={absoluteDate}>
        <IconClock size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
        <span>{formattedDate}</span>
      </Group>
    );
  }

  return (
    <span title={absoluteDate}>
      {formattedDate}
    </span>
  );
}
