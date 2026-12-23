import { type ReactElement } from "react";
import { Button, Menu, ScrollArea } from "@mantine/core";
import { IconChevronDown, IconPlayerPlay } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { CommandEntity, type SearchFilter } from "@picteus/ws-client";

import { useExtensionCommandRunner, useExtensionCommands, useRunCapabilities } from "app/hooks";

import { computeIcon, MenuItemEntry } from "../ActionEntry/ActionEntry.tsx";
import CommandIcon from "../CommandIcon/CommandIcon.tsx";
import Common from "../Common/Common.ts";
import {
  DEFAULT_FLOATING_HEIGHT_MIDDLEWARES,
  FLOATING_DROPDOWN_MAX_HEIGHT
} from "../FloatingDropdown/FloatingDropdown.ts";


const COMMAND_ENTITIES = [ CommandEntity.Images ];
const SUBMENU_MAX_HEIGHT = "60vh";
const SUBMENU_CLOSE_DELAY_MS = 150;
const BUTTON_PLAY_ICON_SIZE = 14;

type SearchFilterCommandMenuItemsPropsType = {
  readonly filter: SearchFilter;
};

type SearchFilterCommandSubMenuPropsType = {
  readonly filter: SearchFilter;
  readonly isDisabled?: boolean;
};

type SearchFilterCommandButtonPropsType = {
  readonly filter: SearchFilter;
  readonly imageCount?: number;
  readonly isDisabled?: boolean;
};

export default function SearchFilterCommandMenuItems({
  filter
}: SearchFilterCommandMenuItemsPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const commandRunner = useExtensionCommandRunner();
  const extensionsImageCommands = useExtensionCommands(COMMAND_ENTITIES);
  const { searchRunCapabilities } = useRunCapabilities();

  return (
    <>
      <Menu.Label>{t("commands.coreFeatures")}</Menu.Label>
      <MenuItemEntry
        icon={computeIcon("synchronize")}
        label={t("commands.synchronize")}
        subLabel={t("commands.allExtensionsDetails")}
        onClick={() => searchRunCapabilities({ filter })}
      />
      {extensionsImageCommands !== undefined && extensionsImageCommands.length > 0 && (
        <>
          <Menu.Label>{t("commands.extensionsCommands")}</Menu.Label>
          {extensionsImageCommands.map(extensionCommand =>
          {
            const manifest = extensionCommand.extension.manifest;
            const command = extensionCommand.command;
            return (
              <MenuItemEntry
                key={`${manifest.id}-${command.id}`}
                extensionId={manifest.id}
                icon={<CommandIcon extensionId={manifest.id} command={command} size="xs"/>}
                label={command.label}
                subLabel={manifest.name}
                onClick={() => void commandRunner(manifest.id, command, filter)}
              />
            );
          })}
        </>
      )}
    </>
  );
}

export function SearchFilterCommandSubMenu({
  filter,
  isDisabled = false
}: SearchFilterCommandSubMenuPropsType): ReactElement
{
  const [ t ] = useTranslation();

  return (
    <Menu.Sub closeDelay={SUBMENU_CLOSE_DELAY_MS}>
      <Menu.Sub.Target>
        <Menu.Sub.Item
          disabled={isDisabled}
          leftSection={<IconPlayerPlay size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        >
          {t("catalog.runCommand")}
        </Menu.Sub.Item>
      </Menu.Sub.Target>
      <Menu.Sub.Dropdown>
        <ScrollArea.Autosize mah={SUBMENU_MAX_HEIGHT}>
          <SearchFilterCommandMenuItems filter={filter}/>
        </ScrollArea.Autosize>
      </Menu.Sub.Dropdown>
    </Menu.Sub>
  );
}

export function SearchFilterCommandButton({
  filter,
  imageCount,
  isDisabled = false
}: SearchFilterCommandButtonPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const label = imageCount !== undefined
    ? t("catalog.runCommandOnImages", { count: imageCount })
    : t("catalog.runCommand");

  return (
    <Menu shadow="md" width="target" position="bottom" withinPortal middlewares={DEFAULT_FLOATING_HEIGHT_MIDDLEWARES}>
      <Menu.Target>
        <Button
          fullWidth
          variant="default"
          disabled={isDisabled}
          leftSection={<IconPlayerPlay size={BUTTON_PLAY_ICON_SIZE} stroke={Common.IconStrokeSize}/>}
          rightSection={<IconChevronDown size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        >
          {label}
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <ScrollArea.Autosize mah={FLOATING_DROPDOWN_MAX_HEIGHT}>
          <SearchFilterCommandMenuItems filter={filter}/>
        </ScrollArea.Autosize>
      </Menu.Dropdown>
    </Menu>
  );
}
