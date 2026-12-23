import { type FormEvent, type ReactElement, useMemo, useState } from "react";
import { Box, Button, Flex } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { Collection, SearchOriginNature, SearchSortingProperty } from "@picteus/ws-client";

import { ToastService } from "utils";
import { useCollections, useUpdateCollectionMutation } from "app/hooks";
import { CollectionService } from "app/services";
import { CollectionSelect } from "app/components";


type AddToCollectionPropsType = {
  readonly imageIds: readonly string[];
  readonly onSuccess: () => void;
  readonly onClose: () => void;
};

export default function AddToCollection({
  imageIds,
  onSuccess,
  onClose
}: AddToCollectionPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { data: allCollections = [] } = useCollections();
  const updateCollectionMutation = useUpdateCollectionMutation();
  const [ selectedId, setSelectedId ] = useState<string | null>(null);

  const collections = useMemo<Collection[]>(
    () => allCollections.filter(collection => CollectionService.isManual(collection) === true),
    [ allCollections ]
  );

  async function handleOnSubmit(event: FormEvent): Promise<void>
  {
    event.preventDefault();
    if (selectedId === null)
    {
      return;
    }

    const parsedId = Number.parseInt(selectedId, 10);
    const collection = collections.find(collectionItem => collectionItem.id === parsedId);
    if (collection === undefined)
    {
      return;
    }

    const existingIds = collection.filter?.origin?.kind === SearchOriginNature.Images && collection.filter.origin.ids
      ? collection.filter.origin.ids
      : [];
    const newIds = Array.from(new Set([ ...existingIds, ...imageIds ]));
    const newSearchFilter = {
      ...(collection.filter || { sorting: { property: SearchSortingProperty.ModificationDate, isAscending: false } }),
      origin: {
        kind: SearchOriginNature.Images,
        ids: newIds
      }
    };

    try
    {
      await updateCollectionMutation.mutateAsync({
        id: collection.id,
        name: collection.name,
        searchFilter: newSearchFilter,
        comment: collection.comment
      });
      ToastService.success();
      onSuccess();
      onClose();
    }
    catch (error)
    {
      ToastService.failureAndMessage(error);
    }
  }

  const isPending = updateCollectionMutation.isPending;

  return (
    <Flex align="flex-end" gap={5}>
      <Box flex={1}>
        <CollectionSelect
          collections={collections}
          label={t("filters.collection")}
          disabled={false}
          value={selectedId}
          comboboxProps={{ withinPortal: false, position: "top" }}
          onChange={value => setSelectedId(value)}
        />
      </Box>
      <Button variant="default" onClick={onClose} disabled={isPending}>
        {t("button.cancel")}
      </Button>
      <Button onClick={handleOnSubmit} loading={isPending} disabled={selectedId === null}>
        {t("button.apply")}
      </Button>
    </Flex>
  );
}
