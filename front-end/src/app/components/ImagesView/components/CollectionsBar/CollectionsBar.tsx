import { type ReactElement, useMemo, useState } from "react";
import {
  Box,
  Button,
  Center,
  CheckIcon,
  Combobox,
  Group,
  Loader,
  Menu,
  ScrollArea,
  Tooltip,
  useCombobox
} from "@mantine/core";
import {
  IconChevronDown,
  IconDeviceFloppy,
  IconLibraryPhoto,
  IconPlayerPlayFilled,
  IconPlus,
  IconSearch
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { type Collection as PicteusCollection, type SearchFilter, SearchOriginNature } from "@picteus/ws-client";

import { ToastService } from "utils";
import { useActionModalContext } from "app/context";
import { useCollections, useCollectionsSummaries, useUpdateCollectionMutation } from "app/hooks";
import { CollectionService, FiltersService } from "app/services";
import {
  AddOrUpdateCollection,
  CollectionIdentity,
  CollectionLabel,
  Common,
  EntityIcons,
  SearchFilterCommandMenuItems
} from "app/components";


const COLLECTION_BUTTON_WIDTH = 240;
const COLLECTION_DROPDOWN_WIDTH = 320;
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
  const [ isDropdownOpened, setIsDropdownOpened ] = useState<boolean>(false);
  const [ searchText, setSearchText ] = useState<string>("");

  const combobox = useCombobox({
    onDropdownClose: (): void =>
    {
      setIsDropdownOpened(false);
      combobox.resetSelectedOption();
      setSearchText("");
    },
    onDropdownOpen: (): void =>
    {
      setIsDropdownOpened(true);
      combobox.focusSearchInput();
    }
  });

  const { summariesById } = useCollectionsSummaries(isDropdownOpened === true ? collections : []);

  const filteredCollections = useMemo<readonly PicteusCollection[]>(() =>
  {
    const normalizedSearch = searchText.trim().toLowerCase();
    return collections.filter(collection => CollectionService.matchesSearch(collection, normalizedSearch) === true);
  }, [ collections, searchText ]);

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

  function handleOptionSubmit(selectedValue: string): void
  {
    const collectionId = Number.parseInt(selectedValue, 10);
    const matchingCollection = collections.find(candidate => candidate.id === collectionId);
    if (matchingCollection !== undefined)
    {
      onSelectCollection(matchingCollection);
    }
    combobox.closeDropdown();
  }

  const hasCollections = collections.length > 0;

  return (
    <Button.Group>
      <Combobox
        store={combobox}
        width={COLLECTION_DROPDOWN_WIDTH}
        position="bottom-start"
        shadow="md"
        withinPortal={true}
        disabled={hasCollections === false}
        onOptionSubmit={handleOptionSubmit}
      >
        <Combobox.Target>
          <Button
            variant="default"
            w={COLLECTION_BUTTON_WIDTH}
            leftSection={selectedCollection === undefined ? <IconLibraryPhoto size={Common.IconXSmallSize}/> : undefined}
            rightSection={<IconChevronDown size={Common.IconXSmallSize}/>}
            disabled={hasCollections === false}
            onClick={() => combobox.toggleDropdown()}
          >
            {selectedCollection !== undefined
              ? <CollectionLabel collection={selectedCollection}/>
              : t("field.collections")}
          </Button>
        </Combobox.Target>
        <Combobox.Dropdown>
          <Combobox.Search
            value={searchText}
            onChange={event => setSearchText(event.currentTarget.value)}
            leftSection={<IconSearch size={Common.IconXSmallSize}/>}
            placeholder={t("catalog.searchNamesAndComments")}
          />
          <Combobox.Options>
            <ScrollArea.Autosize mah={DROPDOWN_MAX_HEIGHT} type="scroll">
              {isLoading === true && (
                <Box p="sm">
                  <Center>
                    <Loader size="sm"/>
                  </Center>
                </Box>
              )}
              {isLoading === false && filteredCollections.length === 0 && (
                <Combobox.Empty>{t("filters.noMatching")}</Combobox.Empty>
              )}
              {isLoading === false && filteredCollections.map(collection =>
              {
                const summary = summariesById.get(collection.id);
                const isSelected = selectedCollection?.id === collection.id;
                return (
                  <Combobox.Option
                    key={collection.id}
                    value={collection.id.toString()}
                    active={isSelected}
                  >
                    <Group gap="xs" wrap="nowrap" miw={0}>
                      <CollectionIdentity
                        collection={collection}
                        previewImages={summary?.items}
                        isLoadingPreviews={summary?.isLoading === true}
                        imageCount={summary?.totalCount}
                        description={collection.comment}
                        size="sm"
                      />
                      {isSelected === true && (
                        <CheckIcon className={Combobox.classes.optionsDropdownCheckIcon}/>
                      )}
                    </Group>
                  </Combobox.Option>
                );
              })}
            </ScrollArea.Autosize>
          </Combobox.Options>
        </Combobox.Dropdown>
      </Combobox>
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
