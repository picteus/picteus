import { type MouseEvent, type ReactNode } from "react";
import { ActionIcon, Stack, Text, Tooltip } from "@mantine/core";

import { useImageCommand } from "app/hooks";
import { ImageCommandActionIconPropsType } from "./types.ts";


export default function ImageCommandActionIcon({
  image,
  command,
  viewMode,
  renderUnavailable = false,
  withTooltip = true,
  loading,
  disabled,
  children,
  size,
  onClick,
  ...others
}: ImageCommandActionIconPropsType): ReactNode
{
  const { command: resolvedCommand, execute, isLoading, isAvailable } = useImageCommand({ image, command, viewMode });
  if (!resolvedCommand || (!isAvailable && !renderUnavailable))
  {
    return null;
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>): void
  {
    if (onClick)
    {
      onClick(event);
    }
    if (!event.defaultPrevented)
    {
      void execute();
    }
  }

  const actionIconElement = (
    <ActionIcon
      onClick={handleClick}
      loading={loading ?? isLoading}
      disabled={disabled ?? !isAvailable}
      size={size}
      {...others}
    >
      {children ?? resolvedCommand.icon(size)}
    </ActionIcon>
  );

  if (withTooltip === false)
  {
    return actionIconElement;
  }

  const tooltipLabel: ReactNode = (
    resolvedCommand.kind === "extension"
    && resolvedCommand.subLabel !== undefined
    && resolvedCommand.subLabel.length > 0
  )
    ? (
      <Stack gap={2}>
        <Text size="xs" fw={600} lh={1.2}>
          {resolvedCommand.label}
        </Text>
        <Text size="xs" lh={1.2} opacity={0.75}>
          {resolvedCommand.subLabel}
        </Text>
      </Stack>
    )
    : resolvedCommand.label;

  return (
    <Tooltip label={tooltipLabel} withArrow position="bottom">
      {actionIconElement}
    </Tooltip>
  );
}
