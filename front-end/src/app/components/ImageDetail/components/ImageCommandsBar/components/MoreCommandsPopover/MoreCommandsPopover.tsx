import { ReactElement, ReactNode, useMemo, useState } from "react";
import {
  ActionIcon,
  Box,
  Divider,
  Flex,
  Group,
  Loader,
  NavLink,
  Popover,
  ScrollArea,
  Stack,
  Text,
  Tooltip
} from "@mantine/core";
import { IconAdjustmentsHorizontal, IconDots } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ImageCommandType } from "types";
import {
  Common,
  ExtensionIcon,
  FLOATING_DROPDOWN_MAX_HEIGHT,
  SCROLL_AREA_BLOCK_CONTENT_STYLES,
  SearchInput,
  useFloatingHeightMiddlewares
} from "app/components";


const POPOVER_WIDTH = 320;
const MORE_BUTTON_SIZE = 32;

type MoreCommandsPopoverPropsType =
  {
    readonly commands: readonly ImageCommandType[];
    readonly targetContent: ReactNode;
    readonly gap: number;
    readonly onCustomizePanel: () => void;
  };

export default function MoreCommandsPopover({
  commands,
  targetContent,
  gap,
  onCustomizePanel
}: MoreCommandsPopoverPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { targetRef, middlewares } = useFloatingHeightMiddlewares();
  const [ isOpened, setIsOpened ] = useState<boolean>(false);
  const [ searchQuery, setSearchQuery ] = useState<string>("");

  const filteredCommands = useMemo<readonly ImageCommandType[]>(() =>
  {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    if (normalizedQuery.length === 0)
    {
      return commands;
    }
    return commands.filter(command =>
      command.label.toLowerCase().includes(normalizedQuery) ||
      (command.subLabel?.toLowerCase().includes(normalizedQuery) ?? false)
    );
  }, [ commands, searchQuery ]);

  function handleOpenedChange(isNextOpened: boolean): void
  {
    setIsOpened(isNextOpened);
    if (isNextOpened === false)
    {
      setSearchQuery("");
    }
  }

  function handleRunCommand(command: ImageCommandType): void
  {
    if (command.disabled === true || command.isLoading === true)
    {
      return;
    }
    handleOpenedChange(false);
    void command.execute();
  }

  function handleCustomizePanelClick(): void
  {
    handleOpenedChange(false);
    onCustomizePanel();
  }

  const hasOverflowCommands = commands.length > 0;

  const triggerRow = (
    <Group ref={targetRef} gap={gap} align="center" wrap="nowrap" w="100%">
      {targetContent}
      <Tooltip
        label={t(hasOverflowCommands === true ? "imageDetail.settings.moreCommands" : "imageDetail.settings.customizeCommands")}
        withArrow
        position="top"
        disabled={hasOverflowCommands === true && isOpened === true}
      >
        <ActionIcon
          variant="default"
          size={MORE_BUTTON_SIZE}
          radius="md"
          onClick={() =>
          {
            if (hasOverflowCommands === true)
            {
              handleOpenedChange(isOpened === false);
            }
            else
            {
              onCustomizePanel();
            }
          }}
        >
          <IconDots size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>
        </ActionIcon>
      </Tooltip>
    </Group>
  );

  if (hasOverflowCommands === false)
  {
    return triggerRow;
  }

  return (
    <Popover
      opened={isOpened}
      onChange={handleOpenedChange}
      position="bottom"
      width={POPOVER_WIDTH}
      shadow="md"
      radius="md"
      withArrow={false}
      withinPortal
      middlewares={middlewares}
    >
      <Popover.Target>
        {triggerRow}
      </Popover.Target>

      <Popover.Dropdown p={4}>
        <Flex direction="column" mah={FLOATING_DROPDOWN_MAX_HEIGHT} mih={0}>
          <Box px={4} pt={4} pb={4} flex="0 0 auto">
            <SearchInput
              size="xs"
              placeholder={t("imageDetail.settings.searchCommandsPlaceholder")}
              value={searchQuery}
              onChange={setSearchQuery}
            />
          </Box>

          <Text size="xs" fw={600} c="dimmed" px={10} pt={4} pb={4} flex="0 0 auto">
            {t("imageDetail.settings.moreCommands")}
          </Text>

          {filteredCommands.length === 0 ? (
            <Text size="xs" c="dimmed" ta="center" py="md" px="sm">
              {t("imageDetail.noCommandsFound")}
            </Text>
          ) : (
            <ScrollArea.Autosize
              flex={1}
              mih={0}
              type="auto"
              scrollbars="y"
              offsetScrollbars="present"
              styles={SCROLL_AREA_BLOCK_CONTENT_STYLES}
            >
              <Stack gap={2} miw={0}>
                {filteredCommands.map(command =>
                {
                  const isDisabled = command.disabled === true || command.isLoading === true;

                  return (
                    <NavLink
                      key={command.id}
                      bdrs="sm"
                      px={8}
                      py={6}
                      disabled={isDisabled}
                      leftSection={command.isLoading === true ? (
                        <Loader size={Common.IconXSmallSize}/>
                      ) : (
                        command.icon("xs")
                      )}
                      label={(
                        <Text size="sm" truncate="end">
                          {command.label}
                        </Text>
                      )}
                      rightSection={command.extensionId !== undefined && command.subLabel !== undefined ? (
                        <Group gap={4} align="center" wrap="nowrap">
                          <ExtensionIcon idOrExtension={command.extensionId} size="xs"/>
                          <Text size="xs" c="dimmed" truncate="end" maw={110}>
                            {command.subLabel}
                          </Text>
                        </Group>
                      ) : undefined}
                      onClick={() => handleRunCommand(command)}
                    />
                  );
                })}
              </Stack>
            </ScrollArea.Autosize>
          )}

          <Divider my={4} flex="0 0 auto"/>

          <NavLink
            bdrs="sm"
            px={10}
            py={6}
            flex="0 0 auto"
            leftSection={<IconAdjustmentsHorizontal size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
            label={(
              <Text size="sm" fw={500}>
                {t("imageDetail.settings.customizePanel")}
              </Text>
            )}
            onClick={handleCustomizePanelClick}
          />
        </Flex>
      </Popover.Dropdown>
    </Popover>
  );
}
