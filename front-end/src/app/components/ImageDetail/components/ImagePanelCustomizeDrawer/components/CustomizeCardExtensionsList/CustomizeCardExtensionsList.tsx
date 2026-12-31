import { ReactElement } from "react";
import { ActionIcon, Group, Stack, Switch, Text, Tooltip } from "@mantine/core";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ExtensionIcon } from "app/components";
import { reorderItems } from "../../reorderItems.ts";
import useDragReorder from "../../useDragReorder.ts";
import DragHandle, { DIMMED_ITEM_OPACITY, DRAGGING_ITEM_OPACITY } from "../DragHandle/DragHandle.tsx";
import NotOnThisImageBadge from "../NotOnThisImageBadge/NotOnThisImageBadge.tsx";
import type { CustomizeCardExtensionDraftItemType } from "../CustomizeCardsTab/CustomizeCardsTab.tsx";

import style from "../../ImagePanelCustomizeDrawer.module.scss";


type CustomizeCardExtensionsListPropsType =
  {
    readonly sectionId: string;
    readonly extensions: readonly CustomizeCardExtensionDraftItemType[];
    readonly onReorderExtensions: (sectionId: string, reorderedExtensionIds: string[]) => void;
    readonly onToggleExtensionVisibility: (sectionId: string, extensionId: string) => void;
  };

export default function CustomizeCardExtensionsList({
  sectionId,
  extensions,
  onReorderExtensions,
  onToggleExtensionVisibility
}: CustomizeCardExtensionsListPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const dragReorder = useDragReorder<CustomizeCardExtensionDraftItemType>(
    reordered =>
    {
      onReorderExtensions(sectionId, reordered.map(item => item.extensionId));
    },
    true
  );

  function handleMoveExtension(fromIndex: number, toIndex: number): void
  {
    const reordered = reorderItems(extensions, fromIndex, toIndex);
    onReorderExtensions(sectionId, reordered.map(item => item.extensionId));
  }

  return (
    <Stack gap={2} pl={28} pr={4} pt={4} pb={6}>
      {extensions.map((extension, extensionIndex) =>
      {
        const isDragging = dragReorder.draggedIndex === extensionIndex;
        const isDragOver = dragReorder.dragOverIndex === extensionIndex && isDragging === false;
        const rowClasses = isDragOver === true
          ? `${style.extensionRow} ${style.dragOver}`
          : style.extensionRow;
        const isDimmed = extension.isPresentOnImage === false || extension.isVisible === false;

        return (
          <Group
            key={extension.extensionId}
            gap={6}
            px={4}
            py={4}
            wrap="nowrap"
            align="center"
            opacity={isDragging === true ? DRAGGING_ITEM_OPACITY : undefined}
            draggable
            className={rowClasses}
            onDragStart={event =>
            {
              dragReorder.handleDragStart(event, extensionIndex);
            }}
            onDragOver={event =>
            {
              dragReorder.handleDragOver(event, extensionIndex);
            }}
            onDragLeave={dragReorder.handleDragLeave}
            onDrop={event =>
            {
              dragReorder.handleDrop(event, extensionIndex, extensions);
            }}
            onDragEnd={dragReorder.handleDragEnd}
          >
            <DragHandle/>
            <Group
              gap={6}
              align="center"
              wrap="nowrap"
              flex={1}
              miw={0}
              opacity={isDimmed === true ? DIMMED_ITEM_OPACITY : undefined}
            >
              <ExtensionIcon idOrExtension={extension.extensionId} size="xs"/>
              <Text size="xs" c="dimmed" truncate="end">
                {extension.extensionName}
              </Text>
            </Group>
            <Group gap={2} wrap="nowrap" className={style.extensionMoveActions}>
              <Tooltip label={t("imageDetail.settings.moveUp")} position="top" withArrow>
                <ActionIcon
                  variant="default"
                  size={20}
                  radius="xs"
                  disabled={extensionIndex === 0}
                  onClick={() =>
                  {
                    handleMoveExtension(extensionIndex, extensionIndex - 1);
                  }}
                >
                  <IconChevronUp size={12}/>
                </ActionIcon>
              </Tooltip>
              <Tooltip label={t("imageDetail.settings.moveDown")} position="top" withArrow>
                <ActionIcon
                  variant="default"
                  size={20}
                  radius="xs"
                  disabled={extensionIndex === extensions.length - 1}
                  onClick={() =>
                  {
                    handleMoveExtension(extensionIndex, extensionIndex + 1);
                  }}
                >
                  <IconChevronDown size={12}/>
                </ActionIcon>
              </Tooltip>
            </Group>
            {extension.isPresentOnImage === false && <NotOnThisImageBadge/>}
            <Switch
              size="xs"
              color="blue"
              checked={extension.isVisible}
              onChange={() =>
              {
                onToggleExtensionVisibility(sectionId, extension.extensionId);
              }}
            />
          </Group>
        );
      })}
      <Text size="xs" c="dimmed" pt={4}>
        {t("imageDetail.settings.cardExtensionsHint")}
      </Text>
    </Stack>
  );
}
