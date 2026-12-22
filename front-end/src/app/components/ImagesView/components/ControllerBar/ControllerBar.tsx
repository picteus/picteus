import React, { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Box, Flex, Tooltip } from "@mantine/core";
import { IconLayoutDashboard, IconListDetails, IconPhoto } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { Collection, SearchFilterFromJSON } from "@picteus/ws-client";

import { FilterOrCollectionId, ViewMode } from "types";
import { FiltersService } from "app/services";
import { RefreshButton } from "app/components";

import { CollectionsBar, CollectionsBarRef, FiltersBar, FiltersBarRef } from "..";

import style from "./ControllerBar.module.scss";


type ControllerBarType = {
  children?: ReactNode;
  withFilter: boolean;
  lockedRepositoryId?: string;
  withCollectionsBar: boolean;
  initialFilterOrCollectionId: FilterOrCollectionId;
  onFilterOrCollectionId: (filterOrCollectionId: FilterOrCollectionId) => void;
  withRefreshButton: boolean;
  displayRefreshAlert: boolean;
  onRefresh?: () => void;
  viewMode: ViewMode;
  onViewMode: (mode: ViewMode) => void;
};

export default function ControllerBar({
  children,
  withFilter,
  lockedRepositoryId,
  withCollectionsBar,
  initialFilterOrCollectionId,
  onFilterOrCollectionId,
  withRefreshButton,
  displayRefreshAlert,
  onRefresh,
  viewMode,
  onViewMode
}: ControllerBarType)
{
  const [ t ] = useTranslation();
  const withTable = useMemo<boolean>(() => Math.random() > 1, []);
  const [ currentCollection, setCurrentCollection ] = useState<Collection | undefined>();
  const currentCollectionRef = useRef<Collection | undefined>(currentCollection);
  currentCollectionRef.current = currentCollection;
  const externalCollectionId = "collectionId" in initialFilterOrCollectionId ? initialFilterOrCollectionId.collectionId : undefined;
  const lastEmittedRef = useRef<FilterOrCollectionId | undefined>(undefined);
  const collectionsBarRef = useRef<CollectionsBarRef>(null);
  const filtersBarRef = useRef<FiltersBarRef>(null);

  const emitFilterOrCollectionId = useCallback((value: FilterOrCollectionId): void =>
  {
    lastEmittedRef.current = value;
    onFilterOrCollectionId(value);
  }, [ onFilterOrCollectionId ]);

  useEffect(() =>
  {
    if (initialFilterOrCollectionId === lastEmittedRef.current)
    {
      return;
    }

    // We synchronize filter and collection controls when ExplorerScreen updates viewData externally (e.g. from CollectionsScreen).
    if ("filter" in initialFilterOrCollectionId)
    {
      currentCollectionRef.current = undefined;
      setCurrentCollection(undefined);
      collectionsBarRef.current?.clearCollection();
      filtersBarRef.current?.setFilter(initialFilterOrCollectionId.filter);
    }
  }, [ initialFilterOrCollectionId ]);

  const handleOnCollection = useCallback((collection: Collection | undefined) =>
  {
    currentCollectionRef.current = collection;
    setCurrentCollection(collection);
    filtersBarRef.current?.setFilter(collection ? collection.filter : FiltersService.defaultFilter);
    emitFilterOrCollectionId(collection ? { collectionId: collection.id } : { filter: FiltersService.defaultFilter });
  }, [ emitFilterOrCollectionId ]);

  const handleOnFilterOrCollectionId = useCallback((filterOrCollectionId: FilterOrCollectionId): void =>
  {
    if ("filter" in filterOrCollectionId)
    {
      const collection = currentCollectionRef.current;
      if (collection !== undefined && JSON.stringify(SearchFilterFromJSON(filterOrCollectionId.filter)) === JSON.stringify(SearchFilterFromJSON(collection.filter)))
      {
        emitFilterOrCollectionId({ collectionId: collection.id });
      }
      else
      {
        currentCollectionRef.current = undefined;
        setCurrentCollection(undefined);
        emitFilterOrCollectionId(filterOrCollectionId);
      }
    }
    else
    {
      emitFilterOrCollectionId(filterOrCollectionId);
    }
  }, [ emitFilterOrCollectionId ]);

  const handleOnClearAll = useCallback((): void =>
  {
    currentCollectionRef.current = undefined;
    setCurrentCollection(undefined);
    collectionsBarRef.current?.clearCollection();
  }, []);

  function handleOnRefresh()
  {
    if (onRefresh)
    {
      onRefresh();
    }
  }

  function renderLeft()
  {
    return <Flex flex={1} miw={0} align="end">
      {children}
      {withFilter && <Box flex={1} miw={0}>
        <FiltersBar
          ref={filtersBarRef}
          lockedRepositoryId={lockedRepositoryId}
          initialFilterOrCollectionId={initialFilterOrCollectionId}
          onFilterOrCollectionId={handleOnFilterOrCollectionId}
          onClearAll={handleOnClearAll}
        >
          {withCollectionsBar === true && (
            <CollectionsBar
              ref={collectionsBarRef}
              searchFilter={"filter" in initialFilterOrCollectionId ? initialFilterOrCollectionId.filter : currentCollection?.filter}
              initialCollectionId={externalCollectionId}
              onCollection={handleOnCollection}
            />
          )}
        </FiltersBar>
      </Box>}
    </Flex>;
  }

  function renderRight()
  {
    return <Flex ml="sm" gap="xs">
      <ActionIcon.Group>
        <Tooltip label={t("imagesScreen.masonryView")}>
          <ActionIcon size="lg" variant={viewMode === "masonry" ? "filled" : "default"}
                      onClick={() => onViewMode("masonry")}>
            <IconLayoutDashboard stroke={1.2}/>
          </ActionIcon>
        </Tooltip>
        <Tooltip label={t("imagesScreen.galleryView")}>
          <ActionIcon size="lg" variant={viewMode === "gallery" ? "filled" : "default"}
                      onClick={() => onViewMode("gallery")}>
            <IconPhoto stroke={1.2}/>
          </ActionIcon>
        </Tooltip>
        {withTable && <Tooltip label={t("imagesScreen.detailView")}>
          <ActionIcon size="lg" variant={viewMode === "table" ? "filled" : "default"}
                      onClick={() => onViewMode("table")}>
            <IconListDetails stroke={1.2}/>
          </ActionIcon>
        </Tooltip>
        }
      </ActionIcon.Group>
      {withRefreshButton && <RefreshButton
        alert={displayRefreshAlert}
        onRefresh={handleOnRefresh}
      />}
    </Flex>;
  }

  return (
    <Flex className={style.content} align="end">
      {renderLeft()}
      {renderRight()}
    </Flex>
  );
}
