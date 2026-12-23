import { type ReactElement } from "react";
import { Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type Collection } from "@picteus/ws-client";

import { CollectionService } from "app/services";

import DotSeparated from "../DotSeparated/DotSeparated.tsx";


type CollectionSubtitlePropsType = {
  readonly collection: Collection;
  readonly imageCount: number | undefined;
};

export default function CollectionSubtitle({
  collection,
  imageCount
}: CollectionSubtitlePropsType): ReactElement
{
  const [ t ] = useTranslation();
  const isManual = CollectionService.isManual(collection);
  const kindLabel = t(isManual === true ? "collectionsScreen.kind.manualFull" : "collectionsScreen.kind.smartFull");

  if (imageCount !== undefined)
  {
    return (
      <DotSeparated size="xs">
        <Text size="xs" c="dimmed">{kindLabel}</Text>
        <Text size="xs" c="dimmed">{t("collectionsScreen.imagesCount", { count: imageCount })}</Text>
      </DotSeparated>
    );
  }

  return (
    <Text size="xs" c="dimmed">{kindLabel}</Text>
  );
}
