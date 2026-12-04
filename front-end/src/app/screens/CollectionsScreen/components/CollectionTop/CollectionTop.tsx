import { type ReactElement } from "react";
import { Flex, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { Collection } from "@picteus/ws-client";

import { ContentTitle, CopyText, DetailList, EntityIcons, NoValue } from "app/components";
import { CollectionActions } from "..";


type CollectionTopType = {
  collection: Collection;
  onEdit?: (collection: Collection) => void;
  onDeleted: () => void;
};

export default function CollectionTop({ collection, onEdit, onDeleted }: CollectionTopType): ReactElement
{
  const { t } = useTranslation();

  return (
    <>
      <ContentTitle text={collection.name} icon={{ icon: EntityIcons.collection }}/>
      <Stack gap="md" pos="relative">
        <DetailList
          orientation="vertical"
          items={[
            {
              label: t("field.id"),
              value: (
                <CopyText value={collection.id.toString()} inline={true}>
                  <Text size="xs" c="dimmed">{collection.id}</Text>
                </CopyText>
              )
            },
            {
              label: t("field.comment"),
              value: collection.comment ? <Text>{collection.comment}</Text> : <NoValue/>
            }
          ]}
        />
        <Flex gap="sm" mt="lg">
          <CollectionActions
            collection={collection}
            onEdit={onEdit}
            onDeleted={onDeleted}
          />
        </Flex>
      </Stack>
    </>
  );
}
