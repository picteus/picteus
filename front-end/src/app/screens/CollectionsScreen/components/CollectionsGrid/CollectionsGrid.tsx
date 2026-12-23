import { ReactElement, useMemo } from "react";
import { SimpleGrid } from "@mantine/core";

import { Collection } from "@picteus/ws-client";

import { CollectionSummaryStateType } from "app/hooks";

import CollectionCard from "../CollectionCard/CollectionCard.tsx";
import { type CollectionMenuActionsType } from "../CollectionMenu/CollectionMenu.tsx";


const COLLECTION_CARD_MIN_COLUMN_WIDTH = 248;

type CollectionsGridPropsType = CollectionMenuActionsType & {
  readonly collections: readonly Collection[];
  readonly summariesById: ReadonlyMap<number, CollectionSummaryStateType>;
  readonly onOpen: (collection: Collection) => void;
};

export default function CollectionsGrid({
  collections,
  summariesById,
  onOpen,
  onViewImages,
  onViewInExplore,
  onRename,
  onDuplicate,
  onEmpty,
  onDelete
}: CollectionsGridPropsType): ReactElement
{
  const renderedCards = useMemo(
    () => collections.map(collection => (
      <CollectionCard
        key={collection.id}
        collection={collection}
        summary={summariesById.get(collection.id)}
        onOpen={onOpen}
        onViewImages={onViewImages}
        onViewInExplore={onViewInExplore}
        onRename={onRename}
        onDuplicate={onDuplicate}
        onEmpty={onEmpty}
        onDelete={onDelete}
      />
    )),
    [ collections, summariesById, onOpen, onViewImages, onViewInExplore, onRename, onDuplicate, onEmpty, onDelete ]
  );

  return (
    <SimpleGrid minColWidth={COLLECTION_CARD_MIN_COLUMN_WIDTH} spacing="md" verticalSpacing="md">
      {renderedCards}
    </SimpleGrid>
  );
}
