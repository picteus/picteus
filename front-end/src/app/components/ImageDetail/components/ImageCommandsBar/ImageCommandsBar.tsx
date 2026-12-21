import React, { ReactElement, useMemo } from "react";
import { ActionIcon, Box, Group, Stack, Text, Tooltip } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { IconDots } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ImageSummary } from "@picteus/ws-client";

import { ImageCommandType, ViewMode } from "types";
import { useImageCommands } from "app/hooks";
import { Common, ImageCommand } from "app/components";
import {
  MAX_VISIBLE_PANEL_COMMANDS,
  useImagePanelCustomizationContext
} from "../../context/ImagePanelCustomizationContext.tsx";


type ImageCommandsBarPropsType =
  {
    readonly image: ImageSummary;
    readonly viewMode?: ViewMode;
  };

const COMMAND_BUTTON_SIZE = "md";
const COMMAND_BUTTON_EDGE = Common.IconFromStringToNumberSize(COMMAND_BUTTON_SIZE);
const COMMAND_BUTTON_GAP = 8;

export default function ImageCommandsBar({ image, viewMode }: ImageCommandsBarPropsType): ReactElement | null
{
  const [ t ] = useTranslation();
  const { extensionCommands } = useImageCommands({ image, viewMode });
  const { sortImageCommands, openDrawer } = useImagePanelCustomizationContext();
  const { ref, width } = useElementSize();

  const orderedCommands = useMemo<ImageCommandType[]>(
    () => sortImageCommands(extensionCommands),
    [ extensionCommands, sortImageCommands ]
  );

  const visibleCommands = useMemo<ImageCommandType[]>(() =>
    {
      if (orderedCommands.length === 0)
      {
        return [];
      }
      if (width === 0)
      {
        const initialCount = Math.min(MAX_VISIBLE_PANEL_COMMANDS, orderedCommands.length);
        return orderedCommands.slice(0, initialCount);
      }

      const availableWidthForVisible = width - COMMAND_BUTTON_EDGE - COMMAND_BUTTON_GAP;
      const fitCount = Math.floor((availableWidthForVisible + COMMAND_BUTTON_GAP) / (COMMAND_BUTTON_EDGE + COMMAND_BUTTON_GAP));
      const visibleCount = Math.min(MAX_VISIBLE_PANEL_COMMANDS, Math.max(0, fitCount));
      return orderedCommands.slice(0, visibleCount);
    },
    [ orderedCommands, width ]
  );

  if (orderedCommands.length === 0)
  {
    return null;
  }

  return (
    <Stack gap="sm" w="100%">
      <Text size="xs" c="dimmed" fw={500}>
        {t("imageDetail.commands")}
      </Text>
      <Box ref={ref} w="100%">
        <Group justify="space-between" align="center" wrap="nowrap" w="100%">
          <Group gap={COMMAND_BUTTON_GAP} align="center" wrap="nowrap">
            {visibleCommands.map(
              (command: ImageCommandType) => (
                <ImageCommand.ActionIcon
                  key={command.id}
                  image={image}
                  command={command}
                  viewMode={viewMode}
                  size={COMMAND_BUTTON_SIZE}
                  radius="xs"
                  variant="default"
                />
              )
            )}
          </Group>
          <Tooltip
            label={t("imageDetail.settings.customizeCommands")}
            withArrow
            position="left"
          >
            <ActionIcon
              variant="default"
              size={32}
              radius="md"
              onClick={() =>
              {
                openDrawer("commands");
              }}
            >
              <IconDots size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
            </ActionIcon>
          </Tooltip>
        </Group>
      </Box>
    </Stack>
  );
}
