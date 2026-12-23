import { type ReactElement } from "react";
import { Stack, Title } from "@mantine/core";

import { type Collection, type ImageSummary } from "@picteus/ws-client";

import { CollectionIdentity } from "app/components";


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
      <CollectionIdentity
        collection={collection}
        previewImages={previewImages}
        imageCount={imageCount}
      />
    </Stack>
  );
}
