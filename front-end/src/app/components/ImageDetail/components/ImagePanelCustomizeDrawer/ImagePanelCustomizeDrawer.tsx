import { ReactElement, useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  CloseButton,
  Divider,
  Group,
  Kbd,
  ScrollArea,
  SegmentedControl,
  Stack,
  Text
} from "@mantine/core";
import { IconRestore } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Common, Drawer } from "app/components";
import {
  ImagePanelCustomizableCommandType,
  ImagePanelCustomizationDraftType,
  ImagePanelCustomizationTabType,
  MAX_VISIBLE_PANEL_COMMANDS,
  sortByOrder,
  useImagePanelCustomizationContext
} from "../../context/ImagePanelCustomizationContext.tsx";
import { defaultOrderSectionIds } from "../ImageData/ImageDataComputer.ts";
import { cloneSectionExtensionMap, mergeReorderedIds } from "./reorderItems.ts";
import { CustomizeCardDraftItemType, CustomizeCardsTab, CustomizeCommandsTab } from "./components";


export default function ImagePanelCustomizeDrawer(): ReactElement
{
  const [ t ] = useTranslation();
  const {
    sections,
    sectionsOrder,
    hiddenSectionIds,
    sectionExtensionsOrder,
    sectionHiddenExtensions,
    commandsOrder,
    defaultExtensionCommands,
    applyCustomization,
    isDrawerOpened,
    activeTab,
    closeDrawer
  } = useImagePanelCustomizationContext();

  const [ currentTab, setCurrentTab ] = useState<ImagePanelCustomizationTabType>(activeTab);
  const [ draftCommandsOrder, setDraftCommandsOrder ] = useState<string[]>([ ...commandsOrder ]);
  const [ draftSectionsOrder, setDraftSectionsOrder ] = useState<string[]>([ ...sectionsOrder ]);
  const [ draftHiddenSectionIds, setDraftHiddenSectionIds ] = useState<string[]>([ ...hiddenSectionIds ]);
  const [ draftSectionExtensionsOrder, setDraftSectionExtensionsOrder ] = useState<Record<string, string[]>>({});
  const [ draftSectionHiddenExtensions, setDraftSectionHiddenExtensions ] = useState<Record<string, string[]>>({});

  useEffect(() =>
  {
    if (isDrawerOpened === true)
    {
      setCurrentTab(activeTab);
      setDraftCommandsOrder([ ...commandsOrder ]);
      setDraftSectionsOrder([ ...sectionsOrder ]);
      setDraftHiddenSectionIds([ ...hiddenSectionIds ]);

      setDraftSectionExtensionsOrder(cloneSectionExtensionMap(sectionExtensionsOrder));
      setDraftSectionHiddenExtensions(cloneSectionExtensionMap(sectionHiddenExtensions));
    }
  }, [
    isDrawerOpened,
    activeTab,
    commandsOrder,
    sectionsOrder,
    hiddenSectionIds,
    sectionExtensionsOrder,
    sectionHiddenExtensions
  ]);

  const draftCommands = useMemo<ImagePanelCustomizableCommandType[]>(() =>
  {
    return sortByOrder(defaultExtensionCommands, command => command.id, draftCommandsOrder);
  }, [ defaultExtensionCommands, draftCommandsOrder ]);

  const draftCards = useMemo<CustomizeCardDraftItemType[]>(() =>
  {
    const orderedSections = sortByOrder(sections, section => section.id, draftSectionsOrder);
    return orderedSections.map(section =>
    {
      const savedExtensionOrder = draftSectionExtensionsOrder[section.id] ?? [];
      const hiddenExtensionIds = draftSectionHiddenExtensions[section.id] ?? [];
      const orderedExtensions = sortByOrder(
        section.extensions,
        extension => extension.extensionId,
        savedExtensionOrder
      );

      return {
        id: section.id,
        label: section.label,
        isVisible: draftHiddenSectionIds.includes(section.id) === false,
        hasExtensions: section.hasExtensions,
        extensions: orderedExtensions.map(extension => ({
          extensionId: extension.extensionId,
          extensionName: extension.extensionName,
          isPresentOnImage: extension.isPresentOnImage,
          isVisible: hiddenExtensionIds.includes(extension.extensionId) === false
        }))
      };
    });
  }, [
    sections,
    draftSectionsOrder,
    draftHiddenSectionIds,
    draftSectionExtensionsOrder,
    draftSectionHiddenExtensions
  ]);

  function handleReorderCommands(reorderedCommandIds: string[]): void
  {
    setDraftCommandsOrder(previous => mergeReorderedIds(reorderedCommandIds, previous));
  }

  function handleReorderCards(reorderedSectionIds: string[]): void
  {
    setDraftSectionsOrder(previous => mergeReorderedIds(reorderedSectionIds, previous));
  }

  function handleToggleCardVisibility(sectionId: string): void
  {
    setDraftHiddenSectionIds(previous =>
      previous.includes(sectionId)
        ? previous.filter(id => id !== sectionId)
        : [ ...previous, sectionId ]
    );
  }

  function handleReorderCardExtensions(sectionId: string, reorderedExtensionIds: string[]): void
  {
    setDraftSectionExtensionsOrder(previous => ({
      ...previous,
      [sectionId]: mergeReorderedIds(reorderedExtensionIds, previous[sectionId] ?? [])
    }));
  }

  function handleToggleCardExtensionVisibility(sectionId: string, extensionId: string): void
  {
    setDraftSectionHiddenExtensions(previous =>
    {
      const existingHidden = previous[sectionId] ?? [];
      const updatedHidden = existingHidden.includes(extensionId)
        ? existingHidden.filter(id => id !== extensionId)
        : [ ...existingHidden, extensionId ];
      return {
        ...previous,
        [sectionId]: updatedHidden
      };
    });
  }

  function handleResetActiveTab(): void
  {
    if (currentTab === "commands")
    {
      setDraftCommandsOrder([]);
    }
    else
    {
      setDraftSectionsOrder([ ...defaultOrderSectionIds ]);
      setDraftHiddenSectionIds([]);
      setDraftSectionExtensionsOrder({});
      setDraftSectionHiddenExtensions({});
    }
  }

  function handleDone(): void
  {
    const draft: ImagePanelCustomizationDraftType =
      {
        commandsOrder: draftCommandsOrder,
        sectionsOrder: draftSectionsOrder,
        hiddenSectionIds: draftHiddenSectionIds,
        sectionExtensionsOrder: draftSectionExtensionsOrder,
        sectionHiddenExtensions: draftSectionHiddenExtensions
      };
    applyCustomization(draft);
    closeDrawer();
  }

  return (
    <Drawer
      opened={isDrawerOpened}
      onClose={closeDrawer}
      size={460}
      zIndex={200}
      isFlush={true}
    >
      <Group justify="space-between" align="flex-start" wrap="nowrap" px="md" py="sm">
        <Stack gap={2} flex={1} miw={0}>
          <Text fw={600} size="md">
            {t("imageDetail.settings.title")}
          </Text>
          <Text size="xs" c="dimmed">
            {t("imageDetail.settings.description")}
          </Text>
        </Stack>
        <Group gap="xs" align="center" wrap="nowrap" flex="0 0 auto">
          <Kbd size="xs" fw={400}>
            {t("keyShortcuts.escape").toLowerCase()}
          </Kbd>
          <CloseButton size="sm" variant="subtle" onClick={closeDrawer}/>
        </Group>
      </Group>
      <Divider/>

      <Stack gap="xs" px="md" pt="sm" pb="xs">
        <SegmentedControl
          fullWidth
          size="xs"
          radius="sm"
          value={currentTab}
          onChange={value =>
          {
            setCurrentTab(value as ImagePanelCustomizationTabType);
          }}
          data={[
            { value: "commands", label: t("imageDetail.settings.commandsTab") },
            { value: "cards", label: t("imageDetail.settings.cardsTab") }
          ]}
        />
        <Text size="xs" c="dimmed">
          {currentTab === "commands"
            ? t("imageDetail.settings.commandsDescription", { count: MAX_VISIBLE_PANEL_COMMANDS })
            : t("imageDetail.settings.cardsDescription")}
        </Text>
      </Stack>

      <ScrollArea flex={1} type="auto" px="sm" pb="sm">
        <Box py={4}>
          {currentTab === "commands" ? (
            <CustomizeCommandsTab
              commands={draftCommands}
              onReorderCommands={handleReorderCommands}
            />
          ) : (
            <CustomizeCardsTab
              cards={draftCards}
              onReorderCards={handleReorderCards}
              onToggleCardVisibility={handleToggleCardVisibility}
              onReorderCardExtensions={handleReorderCardExtensions}
              onToggleCardExtensionVisibility={handleToggleCardExtensionVisibility}
            />
          )}
        </Box>
      </ScrollArea>

      <Box flex="0 0 auto" bg="var(--mantine-color-body)">
        <Divider/>
        <Group justify="space-between" align="center" px="md" py="sm">
          <Button
            variant="subtle"
            color="gray"
            size="xs"
            leftSection={<IconRestore size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
            onClick={handleResetActiveTab}
          >
            {t("imageDetail.settings.resetToDefault")}
          </Button>
          <Button onClick={handleDone}>
            {t("imageDetail.settings.done")}
          </Button>
        </Group>
      </Box>
    </Drawer>
  );
}
