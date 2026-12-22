import { type ReactElement } from "react";
import { Menu } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { CommandEntity, SearchFilter } from "@picteus/ws-client";

import { useExtensionCommandRunner, useExtensionCommands, useRunCapabilities } from "app/hooks";

import { computeIcon, MenuItemEntry } from "../ActionEntry/ActionEntry.tsx";
import CommandIcon from "../CommandIcon/CommandIcon.tsx";


const COMMAND_ENTITIES = [ CommandEntity.Images ];

type SearchFilterCommandMenuItemsPropsType = {
  readonly filter: SearchFilter;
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
