import { ReactElement, useState } from "react";
import { ActionIcon, Box, Collapse, Group, Stack, Switch, Text } from "@mantine/core";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import useDragReorder from "../../useDragReorder.ts";
import CustomizeCardExtensionsList from "../CustomizeCardExtensionsList/CustomizeCardExtensionsList.tsx";
import DragHandle, { DRAGGING_ITEM_OPACITY } from "../DragHandle/DragHandle.tsx";

import style from "../../ImagePanelCustomizeDrawer.module.scss";


export type CustomizeCardExtensionDraftItemType =
  {
    readonly extensionId: string;
    readonly extensionName: string;
    readonly isPresentOnImage: boolean;
    readonly isVisible: boolean;
  };

export type CustomizeCardDraftItemType =
  {
    readonly id: string;
    readonly label: string;
    readonly isVisible: boolean;
    readonly hasExtensions: boolean;
    readonly extensions: readonly CustomizeCardExtensionDraftItemType[];
  };

type CustomizeCardsTabPropsType =
  {
    readonly cards: readonly CustomizeCardDraftItemType[];
    readonly onReorderCards: (reorderedSectionIds: string[]) => void;
    readonly onToggleCardVisibility: (sectionId: string) => void;
    readonly onReorderCardExtensions: (sectionId: string, reorderedExtensionIds: string[]) => void;
    readonly onToggleCardExtensionVisibility: (sectionId: string, extensionId: string) => void;
  };

export default function CustomizeCardsTab({
  cards,
  onReorderCards,
  onToggleCardVisibility,
  onReorderCardExtensions,
  onToggleCardExtensionVisibility
}: CustomizeCardsTabPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const [ expandedSectionIds, setExpandedSectionIds ] = useState<string[]>([]);
  const dragReorder = useDragReorder<CustomizeCardDraftItemType>(reordered =>
  {
    onReorderCards(reordered.map(card => card.id));
  });

  function toggleExpanded(sectionId: string): void
  {
    setExpandedSectionIds(previous =>
      previous.includes(sectionId)
        ? previous.filter(id => id !== sectionId)
        : [ ...previous, sectionId ]
    );
  }

  return (
    <Stack gap={2}>
      <Text size="xs" fw={600} c="dimmed" px={6} py={4}>
        {t("imageDetail.settings.cardsDragToReorder")}
      </Text>
      {cards.map((card, cardIndex) =>
      {
        const isExpanded = card.hasExtensions && expandedSectionIds.includes(card.id);
        const hiddenExtensionsCount = card.extensions.filter(extension => extension.isVisible === false).length;
        const isDraggingCard = dragReorder.draggedIndex === cardIndex;
        const isDragOverCard = dragReorder.dragOverIndex === cardIndex && isDraggingCard === false;
        const cardRowClasses = isDragOverCard === true
          ? `${style.draggableRow} ${style.dragOver}`
          : style.draggableRow;

        return (
          <Box key={card.id}>
            <Group
              gap="xs"
              px={6}
              py={6}
              wrap="nowrap"
              align="center"
              bg={isExpanded === true && isDragOverCard === false ? "var(--mantine-color-default-hover)" : undefined}
              opacity={isDraggingCard === true ? DRAGGING_ITEM_OPACITY : undefined}
              draggable
              className={cardRowClasses}
              onClick={() =>
              {
                if (card.hasExtensions === true)
                {
                  toggleExpanded(card.id);
                }
              }}
              onDragStart={event =>
              {
                dragReorder.handleDragStart(event, cardIndex);
              }}
              onDragOver={event =>
              {
                dragReorder.handleDragOver(event, cardIndex);
              }}
              onDragLeave={dragReorder.handleDragLeave}
              onDrop={event =>
              {
                dragReorder.handleDrop(event, cardIndex, cards);
              }}
              onDragEnd={dragReorder.handleDragEnd}
            >
              <DragHandle/>
              <Text
                size="sm"
                flex={1}
                miw={0}
                truncate="end"
                c={card.isVisible ? undefined : "dimmed"}
              >
                {card.label}
              </Text>
              {card.hasExtensions === true && hiddenExtensionsCount > 0 && (
                <Text size="xs" c="dimmed" flex="0 0 auto">
                  {t("imageDetail.settings.hiddenExtensionsCount", { count: hiddenExtensionsCount })}
                </Text>
              )}
              {card.hasExtensions === true && (
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="xs"
                  onClick={event =>
                  {
                    event.stopPropagation();
                    toggleExpanded(card.id);
                  }}
                >
                  {isExpanded ? <IconChevronDown size={14}/> : <IconChevronRight size={14}/>}
                </ActionIcon>
              )}
              <Box
                onClick={event =>
                {
                  event.stopPropagation();
                }}
              >
                <Switch
                  size="xs"
                  color="blue"
                  checked={card.isVisible}
                  onChange={() =>
                  {
                    onToggleCardVisibility(card.id);
                  }}
                />
              </Box>
            </Group>

            {card.hasExtensions === true && (
              <Collapse expanded={isExpanded}>
                <CustomizeCardExtensionsList
                  sectionId={card.id}
                  extensions={card.extensions}
                  onReorderExtensions={onReorderCardExtensions}
                  onToggleExtensionVisibility={onToggleCardExtensionVisibility}
                />
              </Collapse>
            )}
          </Box>
        );
      })}
    </Stack>
  );
}
