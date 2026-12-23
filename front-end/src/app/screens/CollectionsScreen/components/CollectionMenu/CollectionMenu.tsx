import { type ReactElement } from "react";
import { Menu } from "@mantine/core";
import { IconCopy, IconEraser, IconPencil, IconPhotoSearch, IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Collection } from "@picteus/ws-client";

import { CollectionService } from "app/services";
import { Common, EntityIcons, OverflowMenu, SearchFilterCommandSubMenu } from "app/components";


const MENU_WIDTH = 250;

export type CollectionMenuActionsType = {
  readonly onViewImages: (collection: Collection) => void;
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
  onViewImages,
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
  const ImageIcon = EntityIcons.image;

  return (
    <OverflowMenu width={MENU_WIDTH}>
      <Menu.Item
        leftSection={<ImageIcon size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => onViewImages(collection)}
      >
        {t("catalog.viewImages")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconPhotoSearch size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => onViewInExplore(collection)}
      >
        {t("catalog.viewInExplore")}
      </Menu.Item>
      <SearchFilterCommandSubMenu filter={collection.filter} isDisabled={isKnownEmpty}/>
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
