import { ReactElement } from "react";
import { Menu, ScrollArea } from "@mantine/core";
import { IconCopy, IconEraser, IconPencil, IconPhotoSearch, IconPlayerPlay, IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Collection } from "@picteus/ws-client";

import { CollectionService } from "app/services";
import { Common, OverflowMenu, SearchFilterCommandMenuItems } from "app/components";


const MENU_WIDTH = 250;
const SUBMENU_MAX_HEIGHT = "60vh";

export type CollectionMenuActionsType = {
  readonly onViewInExplore: (collection: Collection) => void;
  readonly onRename: (collection: Collection) => void;
  readonly onDuplicate: (collection: Collection) => void;
  readonly onEmpty: (collection: Collection) => void;
  readonly onDelete: (collection: Collection) => void;
};

type CollectionMenuPropsType = CollectionMenuActionsType & {
  readonly collection: Collection;
  readonly imageCount: number | undefined;
};

export default function CollectionMenu({
  collection,
  imageCount,
  onViewInExplore,
  onRename,
  onDuplicate,
  onEmpty,
  onDelete
}: CollectionMenuPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const isManual = CollectionService.isManual(collection);
  const isKnownEmpty = imageCount === 0;

  return (
    <OverflowMenu width={MENU_WIDTH}>
      <Menu.Item
        leftSection={<IconPhotoSearch size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => onViewInExplore(collection)}
      >
        {t("collectionsScreen.menu.viewInExplore")}
      </Menu.Item>
      <Menu.Sub closeDelay={150}>
        <Menu.Sub.Target>
          <Menu.Sub.Item
            disabled={isKnownEmpty}
            leftSection={<IconPlayerPlay size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          >
            {t("collectionsScreen.menu.runCommand")}
          </Menu.Sub.Item>
        </Menu.Sub.Target>
        <Menu.Sub.Dropdown>
          <ScrollArea.Autosize mah={SUBMENU_MAX_HEIGHT}>
            <SearchFilterCommandMenuItems filter={collection.filter}/>
          </ScrollArea.Autosize>
        </Menu.Sub.Dropdown>
      </Menu.Sub>
      <Menu.Divider/>
      <Menu.Item
        leftSection={<IconPencil size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => onRename(collection)}
      >
        {t("collectionsScreen.menu.rename")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconCopy size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => onDuplicate(collection)}
      >
        {t("collectionsScreen.menu.duplicate")}
      </Menu.Item>
      <Menu.Divider/>
      {isManual === true && (
        <Menu.Item
          disabled={isKnownEmpty}
          leftSection={<IconEraser size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={() => onEmpty(collection)}
        >
          {t("collectionsScreen.menu.empty")}
        </Menu.Item>
      )}
      <Menu.Item
        color="red"
        leftSection={<IconTrash size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => onDelete(collection)}
      >
        {t("collectionsScreen.menu.delete")}
      </Menu.Item>
    </OverflowMenu>
  );
}
