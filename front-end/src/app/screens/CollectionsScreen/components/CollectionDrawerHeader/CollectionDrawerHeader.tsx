import { type ReactElement } from "react";

import { Collection } from "@picteus/ws-client";

import { CatalogDetailDrawerHeader, CollectionIcon, CollectionSubtitle } from "app/components";

import CollectionMenu, { type CollectionMenuActionsType } from "../CollectionMenu/CollectionMenu.tsx";


const DRAWER_KIND_ICON_SIZE = 20;

type CollectionDrawerHeaderPropsType = CollectionMenuActionsType & {
  readonly collection: Collection;
  readonly imageCount: number | undefined;
};

export default function CollectionDrawerHeader({
  collection,
  imageCount,
  onViewImages,
  onViewInExplore,
  onRename,
  onDuplicate,
  onEmpty,
  onDelete
}: CollectionDrawerHeaderPropsType): ReactElement
{
  return (
    <CatalogDetailDrawerHeader
      icon={<CollectionIcon collection={collection} size={DRAWER_KIND_ICON_SIZE}/>}
      title={collection.name}
      subtitle={<CollectionSubtitle collection={collection} imageCount={imageCount}/>}
      actions={(
        <CollectionMenu
          collection={collection}
          imageCount={imageCount}
          onViewImages={onViewImages}
          onViewInExplore={onViewInExplore}
          onRename={onRename}
          onDuplicate={onDuplicate}
          onEmpty={onEmpty}
          onDelete={onDelete}
        />
      )}
    />
  );
}
