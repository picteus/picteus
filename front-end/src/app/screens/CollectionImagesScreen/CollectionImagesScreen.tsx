import { type ReactElement, useCallback, useMemo } from "react";
import { Box, Button, Flex, Stack, Text } from "@mantine/core";
import { IconPhotoSearch } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { type Collection } from "@picteus/ws-client";

import { type ViewTabDataType } from "types";
import { useCollection, useCollectionSummaries } from "app/hooks";
import {
  CollectionIcon,
  CollectionSubtitle,
  Common,
  EmptyResults,
  IconTile,
  ImagesView,
  LoadingView
} from "app/components";

import variables from "assets/style/variablesExport.module.scss";


const HEADER_ICON_TILE_EDGE = 40;
const HEADER_KIND_ICON_SIZE = 20;

type CollectionImagesScreenPropsType = {
  readonly collectionId: number;
  readonly onOpenInExplore: (collection: Collection) => void;
};

export default function CollectionImagesScreen({
  collectionId,
  onOpenInExplore
}: CollectionImagesScreenPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { data: collection, isLoading } = useCollection(collectionId);
  const { totalCount } = useCollectionSummaries(collection, 1);

  const viewData = useMemo<ViewTabDataType>(() => ({
    mode: "masonry",
    filterOrCollectionId: { collectionId }
  }), [ collectionId ]);

  const computeEmptyResults = useCallback((): ReactElement<typeof EmptyResults> =>
  {
    return (
      <EmptyResults
        icon={IconPhotoSearch}
        title={t("emptyImages.title")}
        description={t("emptyImages.description")}
      />
    );
  }, [ t ]);

  return (
    <Flex direction="column" h="100%">
      <Box px={variables.contentPaddingHorizontal} pt="lg" pb="md">
        <LoadingView visible={isLoading}>
          {collection !== undefined && (
            <Flex gap="sm" align="center" justify="space-between" wrap="nowrap" miw={0}>
              <Flex gap="sm" align="center" wrap="nowrap" miw={0} flex={1}>
                <IconTile
                  size={HEADER_ICON_TILE_EDGE}
                  isBordered={false}
                  bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
                >
                  <CollectionIcon collection={collection} size={HEADER_KIND_ICON_SIZE}/>
                </IconTile>
                <Stack gap={2} flex={1} miw={0}>
                  <Text size="sm" fw={500} truncate="end">
                    {collection.name}
                  </Text>
                  <CollectionSubtitle collection={collection} imageCount={totalCount}/>
                </Stack>
              </Flex>
              <Button
                variant="default"
                size="xs"
                leftSection={<IconPhotoSearch size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
                onClick={() => onOpenInExplore(collection)}
              >
                {t("catalog.viewInExplore")}
              </Button>
            </Flex>
          )}
        </LoadingView>
      </Box>
      <Box flex={1} mih={0}>
        <ImagesView
          viewData={viewData}
          isDefault={false}
          withCollectionsBar={false}
          onEmptyResults={computeEmptyResults}
        />
      </Box>
    </Flex>
  );
}
