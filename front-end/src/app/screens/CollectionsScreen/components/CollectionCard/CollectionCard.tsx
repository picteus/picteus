import { ReactElement } from "react";
import { Box, Flex, Skeleton, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { Collection } from "@picteus/ws-client";

import { CollectionSummaryStateType } from "app/hooks";
import { DotSeparated, InteractiveCard, VIEW_IMAGES_HOVER_CLASS, ViewImagesAction } from "app/components";

import CollectionKindLabel from "../CollectionKindLabel/CollectionKindLabel.tsx";
import CollectionMenu, { type CollectionMenuActionsType } from "../CollectionMenu/CollectionMenu.tsx";
import CollectionMosaic from "../CollectionMosaic/CollectionMosaic.tsx";


type CollectionCardPropsType = CollectionMenuActionsType & {
  readonly collection: Collection;
  readonly summary: CollectionSummaryStateType | undefined;
  readonly onOpen: (collection: Collection) => void;
};

export default function CollectionCard({
  collection,
  summary,
  onOpen,
  onViewImages,
  onViewInExplore,
  onRename,
  onDuplicate,
  onEmpty,
  onDelete
}: CollectionCardPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const isLoading = summary?.isLoading === true;
  const previewImages = summary?.items ?? [];
  const imageCount = summary?.totalCount;

  return (
    <Box className={VIEW_IMAGES_HOVER_CLASS}>
      <InteractiveCard p={12} onClick={() => onOpen(collection)}>
        <Flex direction="column" gap={10}>
          <Box pos="relative">
            <CollectionMosaic images={previewImages} isLoading={isLoading} variant="card"/>
            <ViewImagesAction
              onViewImages={() => onViewImages(collection)}
              onViewInExplore={() => onViewInExplore(collection)}
              placement="corner"
            />
          </Box>
          <Flex justify="space-between" align="center" gap="xs" miw={0}>
            <Text size="sm" fw={600} truncate="end" flex={1} miw={0}>
              {collection.name}
            </Text>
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
          </Flex>
          <DotSeparated size="xs">
            <CollectionKindLabel collection={collection}/>
            {isLoading === true || imageCount === undefined ? (
              <Skeleton w={64} h={14} radius="xl"/>
            ) : (
              <Text size="xs" c="dimmed">
                {t("collectionsScreen.imagesCount", { count: imageCount })}
              </Text>
            )}
          </DotSeparated>
        </Flex>
      </InteractiveCard>
    </Box>
  );
}
