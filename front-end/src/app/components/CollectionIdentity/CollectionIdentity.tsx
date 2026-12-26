import { type ReactElement } from "react";
import { Box, Flex, Text } from "@mantine/core";

import { type Collection, type ImageSummary } from "@picteus/ws-client";

import Common from "../Common/Common.ts";
import CollectionMosaic from "../CollectionMosaic/CollectionMosaic.tsx";
import CollectionSubtitle from "../CollectionSubtitle/CollectionSubtitle.tsx";


const COMPACT_MOSAIC_EDGE = Common.IconMediumSize;
const REGULAR_MOSAIC_EDGE = Common.IconLargeSize;

type CollectionIdentityPropsType = {
  readonly collection: Collection;
  readonly previewImages?: readonly ImageSummary[];
  readonly isLoadingPreviews?: boolean;
  readonly imageCount?: number;
  readonly description?: string;
  readonly size?: "sm" | "md";
};

export default function CollectionIdentity({
  collection,
  previewImages = [],
  isLoadingPreviews = false,
  imageCount,
  description,
  size = "md"
}: CollectionIdentityPropsType): ReactElement
{
  const isCompact = size === "sm";

  return (
    <Flex
      gap={isCompact === true ? "xs" : "sm"}
      align="center"
      wrap="nowrap"
      miw={0}
      flex={1}
    >
      <CollectionMosaic
        images={previewImages}
        isLoading={isLoadingPreviews}
        variant="mini"
        miniEdge={isCompact === true ? COMPACT_MOSAIC_EDGE : REGULAR_MOSAIC_EDGE}
      />
      <Box flex={1} miw={0}>
        <Text size="sm" fw={500} truncate="end">
          {collection.name}
        </Text>
        <CollectionSubtitle collection={collection} imageCount={imageCount}/>
        {description !== undefined && description.trim().length > 0 && (
          <Text size="xs" c="dimmed" truncate="end">
            {description}
          </Text>
        )}
      </Box>
    </Flex>
  );
}
