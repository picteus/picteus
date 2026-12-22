import { type ReactElement } from "react";
import { Box, Flex, Stack, Text, Title } from "@mantine/core";

import { type Collection, type ImageSummary } from "@picteus/ws-client";

import CollectionMosaic from "../CollectionMosaic/CollectionMosaic.tsx";
import CollectionSubtitle from "../CollectionSubtitle/CollectionSubtitle.tsx";


const MODAL_IDENTITY_MOSAIC_EDGE = 40;

type CollectionModalTitlePropsType = {
  readonly collection: Collection;
  readonly title: string;
  readonly previewImages?: readonly ImageSummary[];
  readonly imageCount?: number;
};

export default function CollectionModalTitle({
  collection,
  title,
  previewImages = [],
  imageCount
}: CollectionModalTitlePropsType): ReactElement
{
  return (
    <Stack gap="xs" w="100%" miw={0}>
      <Title order={3}>{title}</Title>
      <Flex gap="sm" align="center" wrap="nowrap" miw={0}>
        <CollectionMosaic
          images={previewImages}
          isLoading={false}
          variant="mini"
          miniEdge={MODAL_IDENTITY_MOSAIC_EDGE}
        />
        <Box flex={1} miw={0}>
          <Text size="sm" fw={500} truncate="end">
            {collection.name}
          </Text>
          <CollectionSubtitle collection={collection} imageCount={imageCount}/>
        </Box>
      </Flex>
    </Stack>
  );
}
