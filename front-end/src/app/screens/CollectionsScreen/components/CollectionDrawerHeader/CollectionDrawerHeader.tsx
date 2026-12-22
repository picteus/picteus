import { type ReactElement } from "react";
import { Flex, Stack, Text } from "@mantine/core";

import { Collection } from "@picteus/ws-client";

import { CollectionIcon, IconTile } from "app/components";

import CollectionMenu, { type CollectionMenuActionsType } from "../CollectionMenu/CollectionMenu.tsx";
import CollectionSubtitle from "../CollectionSubtitle/CollectionSubtitle.tsx";


const DRAWER_ICON_TILE_EDGE = 40;
const DRAWER_KIND_ICON_SIZE = 20;

type CollectionDrawerHeaderPropsType = CollectionMenuActionsType & {
  readonly collection: Collection;
  readonly imageCount: number | undefined;
};

export default function CollectionDrawerHeader({
  collection,
  imageCount,
  onViewInExplore,
  onRename,
  onDuplicate,
  onEmpty,
  onDelete
}: CollectionDrawerHeaderPropsType): ReactElement
{
  return (
    <Flex gap="sm" align="center" wrap="nowrap" miw={0} flex={1}>
      <IconTile
        size={DRAWER_ICON_TILE_EDGE}
        isBordered={false}
        bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
      >
        <CollectionIcon collection={collection} size={DRAWER_KIND_ICON_SIZE}/>
      </IconTile>
      <Stack gap={2} flex={1} miw={0}>
        <Text size="lg" fw={700} truncate="end">
          {collection.name}
        </Text>
        <CollectionSubtitle collection={collection} imageCount={imageCount}/>
      </Stack>
      <CollectionMenu
        collection={collection}
        imageCount={imageCount}
        onViewInExplore={onViewInExplore}
        onRename={onRename}
        onDuplicate={onDuplicate}
        onEmpty={onEmpty}
        onDelete={onDelete}
      />
    </Flex>
  );
}
