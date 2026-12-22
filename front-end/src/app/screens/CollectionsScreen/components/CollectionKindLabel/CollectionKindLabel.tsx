import { ReactElement } from "react";
import { Group, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { Collection } from "@picteus/ws-client";

import { CollectionService } from "app/services";
import { CollectionIcon } from "app/components";


type CollectionKindLabelPropsType = {
  readonly collection: Collection;
};

export default function CollectionKindLabel({ collection }: CollectionKindLabelPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const isManual = CollectionService.isManual(collection);

  return (
    <Group gap={4} wrap="nowrap">
      <CollectionIcon collection={collection} size={14}/>
      <Text size="xs" fw={500} c="dimmed">
        {t(isManual === true ? "collectionsScreen.kind.manual" : "collectionsScreen.kind.smart")}
      </Text>
    </Group>
  );
}
