import React, { ReactElement } from "react";
import { Box, Divider, Group, Stack, Text } from "@mantine/core";
import { IconGripVertical } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { CommandIcon, ExtensionIcon } from "app/components";
import {
  ImagePanelCustomizableCommandType,
  MAX_VISIBLE_PANEL_COMMANDS
} from "../../../../context/ImagePanelCustomizationContext.tsx";
import useDragReorder from "../../useDragReorder.ts";
import NotOnThisImageBadge from "../NotOnThisImageBadge/NotOnThisImageBadge.tsx";

import style from "../../ImagePanelCustomizeDrawer.module.scss";


type CustomizeCommandsTabPropsType =
  {
    readonly commands: readonly ImagePanelCustomizableCommandType[];
    readonly onReorderCommands: (reorderedCommandIds: string[]) => void;
  };

export default function CustomizeCommandsTab({
  commands,
  onReorderCommands
}: CustomizeCommandsTabPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const dragReorder = useDragReorder<ImagePanelCustomizableCommandType>(reordered =>
  {
    onReorderCommands(reordered.map(command => command.id));
  });

  function renderCommandRow(command: ImagePanelCustomizableCommandType, globalIndex: number): ReactElement
  {
    const isDragging = dragReorder.draggedIndex === globalIndex;
    const isDragOver = dragReorder.dragOverIndex === globalIndex && isDragging === false;
    const rowClasses = [
      style.draggableRow,
      isDragging ? style.dragging : "",
      isDragOver ? style.dragOver : ""
    ].filter(Boolean).join(" ");

    return (
      <Group
        key={command.id}
        gap="xs"
        px={6}
        py={6}
        wrap="nowrap"
        align="center"
        draggable
        className={rowClasses}
        onDragStart={event =>
        {
          dragReorder.handleDragStart(event, globalIndex);
        }}
        onDragOver={event =>
        {
          dragReorder.handleDragOver(event, globalIndex);
        }}
        onDragLeave={dragReorder.handleDragLeave}
        onDrop={event =>
        {
          dragReorder.handleDrop(event, globalIndex, commands);
        }}
        onDragEnd={dragReorder.handleDragEnd}
      >
        <Box className={style.gripIcon}>
          <IconGripVertical size={14}/>
        </Box>
        <Group
          align="center"
          flex="0 0 auto"
          className={command.isAvailableOnImage ? undefined : style.dimmedItem}
        >
          <CommandIcon extensionId={command.extensionId} command={command.command} size="xs"/>
        </Group>
        <Text
          size="sm"
          truncate="end"
          flex={1}
          miw={0}
          c={command.isAvailableOnImage ? undefined : "dimmed"}
        >
          {command.label}
        </Text>
        {command.isAvailableOnImage === false && <NotOnThisImageBadge/>}
        <Group
          gap={4}
          align="center"
          wrap="nowrap"
          flex="0 0 auto"
          className={command.isAvailableOnImage ? undefined : style.dimmedItem}
        >
          <ExtensionIcon idOrExtension={command.extensionId} size="xs"/>
          <Text size="xs" c="dimmed" truncate="end" maw={140}>
            {command.extensionName}
          </Text>
        </Group>
      </Group>
    );
  }

  if (commands.length === 0)
  {
    return (
      <Text size="xs" c="dimmed" ta="center" py="lg">
        {t("imageDetail.noCommandsFound")}
      </Text>
    );
  }

  const panelCommands = commands.slice(0, MAX_VISIBLE_PANEL_COMMANDS);
  const moreCommands = commands.slice(MAX_VISIBLE_PANEL_COMMANDS);

  return (
    <Stack gap={2}>
      <Text size="xs" fw={600} c="dimmed" px={6} py={4}>
        {t("imageDetail.settings.onThePanel")}
      </Text>
      {panelCommands.map((command, index) => renderCommandRow(command, index))}

      {moreCommands.length > 0 && (
        <>
          <Divider my="xs"/>
          <Text size="xs" fw={600} c="dimmed" px={6} py={4}>
            {t("imageDetail.settings.moreCommands")}
          </Text>
          {moreCommands.map((command, localIndex) =>
            renderCommandRow(command, MAX_VISIBLE_PANEL_COMMANDS + localIndex)
          )}
        </>
      )}
    </Stack>
  );
}
