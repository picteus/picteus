import { type ReactElement, useState } from "react";
import { Box, Button, Center, Loader, Menu, ScrollArea, Tooltip } from "@mantine/core";
import {
  IconChevronDown,
  IconDeviceFloppy,
  IconLibraryPhoto,
  IconPlayerPlayFilled,
  IconPlus
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { type Collection as PicteusCollection, type SearchFilter, SearchOriginNature } from "@picteus/ws-client";

import { ToastService } from "utils";
import { useActionModalContext } from "app/context";
import { useCollections, useUpdateCollectionMutation } from "app/hooks";
import { FiltersService } from "app/services";
import {
  AddOrUpdateCollection,
  CollectionLabel,
  Common,
  EntityIcons,
  SearchFilterCommandMenuItems
} from "app/components";


const COLLECTION_BUTTON_WIDTH = 240;
const DROPDOWN_MAX_HEIGHT = "75vh";

type CollectionsBarPropsType = {
  readonly selectedCollection: PicteusCollection | undefined;
  readonly searchFilter: SearchFilter | undefined;
  readonly onSelectCollection: (collection: PicteusCollection) => void;
};

export default function CollectionsBar({
  selectedCollection,
  searchFilter,
  onSelectCollection
}: CollectionsBarPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { addModal } = useActionModalContext();
  const { data: collections = [], isLoading } = useCollections();
  const updateCollectionMutation = useUpdateCollectionMutation();
  const [ isMenuOpened, setIsMenuOpened ] = useState<boolean>(false);

  const isManualFilter = searchFilter?.origin?.kind === SearchOriginNature.Images;
  const isSaveDisabled =
    selectedCollection === undefined
    || searchFilter === undefined
    || isManualFilter === true
    || FiltersService.areFiltersEqual(selectedCollection.filter, searchFilter) === true;

  function handleOnSaveCurrent(): void
  {
    const CollectionModalIcon = EntityIcons.collection;
    addModal({
      title: t(isManualFilter === true ? "addOrUpdateCollectionModal.addTitle" : "addOrUpdateCollectionModal.addSmartTitle"),
      icon: { icon: <CollectionModalIcon stroke={Common.IconStrokeSize}/> },
      size: "s",
      body: (
        <AddOrUpdateCollection
          searchFilter={searchFilter!}
          onSuccess={onSelectCollection}
        />
      )
    });
  }

  async function handleOnUpdateCurrent(): Promise<void>
  {
    if (selectedCollection === undefined)
    {
      return;
    }

    let updatedCollection: PicteusCollection;
    try
    {
      updatedCollection = await updateCollectionMutation.mutateAsync({
        id: selectedCollection.id,
        name: selectedCollection.name,
        searchFilter,
        comment: selectedCollection.comment
      });
    }
    catch (error)
    {
      ToastService.apiCallError(error);
      return;
    }

    ToastService.success(t("addOrUpdateCollectionModal.successUpdate"));
    onSelectCollection(updatedCollection);
  }

  const hasCollections = collections.length > 0;

  return (
    <Button.Group>
      <Menu
        shadow="md"
        width={COLLECTION_BUTTON_WIDTH}
        position="bottom"
        trigger="click-hover"
        opened={isMenuOpened}
        onChange={setIsMenuOpened}
        disabled={hasCollections === false}
        styles={{ itemLabel: { minWidth: 0 } }}
      >
        <Menu.Target>
          <Button
            variant="default"
            w={COLLECTION_BUTTON_WIDTH}
            leftSection={selectedCollection === undefined ? <IconLibraryPhoto size={Common.IconXSmallSize}/> : undefined}
            rightSection={<IconChevronDown size={Common.IconXSmallSize}/>}
            disabled={hasCollections === false}
          >
            {selectedCollection !== undefined
              ? <CollectionLabel collection={selectedCollection}/>
              : t("field.collections")}
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          <ScrollArea.Autosize mah={DROPDOWN_MAX_HEIGHT}>
            {isLoading === true && <Box p="sm"><Center><Loader size="sm"/></Center></Box>}
            {isLoading === false && collections.map(collection => (
              <Menu.Item
                key={collection.id}
                onClick={() => onSelectCollection(collection)}
              >
                <CollectionLabel collection={collection}/>
              </Menu.Item>
            ))}
          </ScrollArea.Autosize>
        </Menu.Dropdown>
      </Menu>
      <Menu shadow="md" width={160} position="bottom" trigger="click-hover" withinPortal={true}>
        <Menu.Target>
          <Button
            variant="default"
            px="xs"
            disabled={searchFilter === undefined}
          >
            <IconPlayerPlayFilled size={Common.IconXSmallSize}/>
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          <ScrollArea.Autosize mah={DROPDOWN_MAX_HEIGHT}>
            {searchFilter !== undefined && (
              <SearchFilterCommandMenuItems filter={searchFilter}/>
            )}
          </ScrollArea.Autosize>
        </Menu.Dropdown>
      </Menu>
      {selectedCollection !== undefined && (
        <Tooltip label={t("button.save", { name: selectedCollection.name })}>
          <Button
            variant="default"
            px="xs"
            disabled={isSaveDisabled || updateCollectionMutation.isPending}
            loading={updateCollectionMutation.isPending}
            onClick={() => void handleOnUpdateCurrent()}
          >
            <IconDeviceFloppy size={Common.IconXSmallSize}/>
          </Button>
        </Tooltip>
      )}
      <Tooltip label={t("button.add")}>
        <Button variant="default" px="xs" disabled={searchFilter === undefined} onClick={handleOnSaveCurrent}>
          <IconPlus size={Common.IconXSmallSize}/>
        </Button>
      </Tooltip>
    </Button.Group>
  );
}
