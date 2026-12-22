import { type ReactElement, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Flex } from "@mantine/core";

import { type Collection, type SearchFilter, SearchOriginNature, type SearchRange } from "@picteus/ws-client";

import {
  ChannelEnum,
  type EventInformationType,
  type FilterOrCollectionId,
  type ImageExplorerDataType,
  type ImageWithCaption,
  type ViewMode,
  type ViewTabDataType
} from "types";
import { ToastService } from "utils";
import { useSocketEvent, useSocketEvents } from "app/context";
import { useCollection, useCollections } from "app/hooks";
import { EventService, FiltersService, ImageService, StorageService } from "app/services";
import { Container, EmptyResults } from "app/components";

import { ControllerBar, ImagesContent, type ImagesContentRef } from "./components";

import style from "./ImagesView.module.scss";


const IMAGE_CHANNELS: readonly ChannelEnum[] = [
  ChannelEnum.IMAGE_CREATED,
  ChannelEnum.IMAGE_UPDATED,
  ChannelEnum.IMAGE_DELETED
];

const REPOSITORY_CHANNELS: readonly ChannelEnum[] = [
  ChannelEnum.REPOSITORY_MODE_DISABLED,
  ChannelEnum.REPOSITORY_MODE_ENABLED,
  ChannelEnum.REPOSITORY_MODE_WATCHING
];

type ImagesViewDataType = ViewTabDataType | { viewMode: ViewMode; images: ImageWithCaption[] };

type FilterSelectionStateType = {
  readonly collectionId: number | undefined;
  readonly filter: SearchFilter | undefined;
};

type ImagesViewPropsType = {
  readonly viewData: ImagesViewDataType;
  readonly isDefault: boolean;
  readonly withRefreshButton?: boolean;
  readonly lockedRepositoryId?: string;
  readonly withCollectionsBar?: boolean;
  readonly controlBarChildren?: ReactNode;
  readonly loader?: ReactNode;
  readonly onEmptyResults: () => ReactElement<typeof EmptyResults>;
};

function computeSelectionFromViewData(viewData: ImagesViewDataType): FilterSelectionStateType
{
  if ("filterOrCollectionId" in viewData)
  {
    if ("collectionId" in viewData.filterOrCollectionId)
    {
      return {
        collectionId: viewData.filterOrCollectionId.collectionId,
        filter: undefined
      };
    }
    return {
      collectionId: undefined,
      filter: viewData.filterOrCollectionId.filter
    };
  }

  return {
    collectionId: undefined,
    filter: {
      origin: {
        kind: SearchOriginNature.Images,
        ids: viewData.images.map(image => image.id)
      }
    }
  };
}

export default function ImagesView({
  viewData,
  isDefault,
  withRefreshButton,
  lockedRepositoryId,
  withCollectionsBar,
  controlBarChildren,
  loader,
  onEmptyResults
}: ImagesViewPropsType): ReactElement
{
  const imagesContentRef = useRef<ImagesContentRef>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const isFirstRenderRef = useRef<boolean>(true);

  const [ selection, setSelection ] = useState<FilterSelectionStateType>(() => computeSelectionFromViewData(viewData));
  const [ viewMode, setViewMode ] = useState<ViewMode>("mode" in viewData ? viewData.mode : viewData.viewMode);
  const [ displayRefreshAlert, setDisplayRefreshAlert ] = useState<boolean>(false);

  const images = "images" in viewData ? viewData.images : undefined;
  const hasFilterOrCollectionId = "filterOrCollectionId" in viewData;
  const autoReloadImagesViews = useMemo<boolean>(() => StorageService.getAutoReloadImagesViews(), []);
  const { data: collections = [] } = useCollections();
  const { data: fetchedCollection } = useCollection(selection.collectionId);

  const selectedCollection = useMemo<Collection | undefined>(
    () => selection.collectionId !== undefined
      ? (collections.find(collection => collection.id === selection.collectionId) ?? fetchedCollection)
      : undefined,
    [ collections, fetchedCollection, selection.collectionId ]
  );

  const activeFilter = selection.filter ?? selectedCollection?.filter;

  const queryTarget = useMemo<FilterOrCollectionId>(() =>
  {
    if (
      selection.collectionId !== undefined
      && (selection.filter === undefined || (selectedCollection !== undefined && FiltersService.areFiltersEqual(selection.filter, selectedCollection.filter)))
    )
    {
      return { collectionId: selection.collectionId };
    }
    return { filter: activeFilter ?? FiltersService.defaultFilter };
  }, [ activeFilter, selectedCollection, selection.collectionId, selection.filter ]);

  const persistIfDefault = useCallback((nextMode: ViewMode, nextFilterOrCollectionId: FilterOrCollectionId): void =>
  {
    if (isDefault === true)
    {
      StorageService.setMainViewTabData({
        mode: nextMode,
        filterOrCollectionId: nextFilterOrCollectionId
      });
    }
  }, [ isDefault ]);

  const handleOnRefresh = useCallback((): void =>
  {
    imagesContentRef.current?.refresh();
    setDisplayRefreshAlert(false);
  }, []);

  useEffect(() =>
  {
    setSelection(computeSelectionFromViewData(viewData));

    if ("mode" in viewData)
    {
      setViewMode(viewData.mode);
    }
    else
    {
      setViewMode(viewData.viewMode);
    }

    if (isFirstRenderRef.current === true)
    {
      isFirstRenderRef.current = false;
    }
    else
    {
      handleOnRefresh();
    }
  }, [ viewData, handleOnRefresh ]);

  useSocketEvent(ChannelEnum.COLLECTION_DELETED, event =>
  {
    const deletedCollectionId = EventService.computeEventEntityId<number>(event);
    if (deletedCollectionId !== undefined && deletedCollectionId === selection.collectionId)
    {
      setSelection({ collectionId: undefined, filter: FiltersService.defaultFilter });
      persistIfDefault(viewMode, { filter: FiltersService.defaultFilter });
    }
  });

  const onFetchData = useCallback((searchRange: SearchRange): Promise<ImageExplorerDataType> =>
  {
    if (images !== undefined)
    {
      return Promise.resolve({ total: images.length, images });
    }
    return ImageService.searchImages({
      filter: "filter" in queryTarget ? queryTarget.filter : undefined,
      collectionId: "collectionId" in queryTarget ? queryTarget.collectionId : undefined,
      range: {
        take: searchRange.take,
        skip: searchRange.skip
      }
    }).then(result =>
    {
      return Promise.resolve<ImageExplorerDataType>({
        total: result.totalCount,
        images: result.items
      });
    }).catch(error =>
    {
      ToastService.apiCallError(error, "Can't fetch images");
      return Promise.resolve<ImageExplorerDataType>({
        total: 0,
        images: []
      });
    });
  }, [ queryTarget, images ]);

  useSocketEvents(IMAGE_CHANNELS, (event: EventInformationType): void =>
  {
    if (autoReloadImagesViews === false)
    {
      setDisplayRefreshAlert(true);
      return;
    }

    if (imagesContentRef.current === null)
    {
      return;
    }

    const imageId = EventService.computeEventEntityId<string>(event);
    if (event.channel === ChannelEnum.IMAGE_DELETED)
    {
      if (imageId !== undefined)
      {
        imagesContentRef.current.onImageDeleted(imageId);
      }
    }
    else if (event.channel === ChannelEnum.IMAGE_UPDATED)
    {
      if (imageId !== undefined)
      {
        imagesContentRef.current.onImageUpdated(imageId);
      }
    }
    else if (hasFilterOrCollectionId === true)
    {
      handleOnRefresh();
    }
  });

  useSocketEvents(REPOSITORY_CHANNELS, (): void =>
  {
    handleOnRefresh();
  });

  const handleSelectCollection = useCallback((collection: Collection): void =>
  {
    setSelection({ collectionId: collection.id, filter: undefined });
    persistIfDefault(viewMode, { collectionId: collection.id });
  }, [ persistIfDefault, viewMode ]);

  const handleFilterChange = useCallback((nextFilter: SearchFilter): void =>
  {
    if (selectedCollection !== undefined && FiltersService.areFiltersEqual(nextFilter, selectedCollection.filter) === true)
    {
      setSelection({ collectionId: selectedCollection.id, filter: undefined });
      persistIfDefault(viewMode, { collectionId: selectedCollection.id });
      return;
    }

    setSelection(previous => ({ collectionId: previous.collectionId, filter: nextFilter }));
    persistIfDefault(viewMode, { filter: nextFilter });
  }, [ persistIfDefault, selectedCollection, viewMode ]);

  const handleClearAll = useCallback((): void =>
  {
    const clearedFilter: SearchFilter = lockedRepositoryId !== undefined
      ? {
        ...FiltersService.defaultFilter,
        origin: { kind: SearchOriginNature.Repositories, ids: [ lockedRepositoryId ] }
      }
      : FiltersService.defaultFilter;
    setSelection({ collectionId: undefined, filter: clearedFilter });
    persistIfDefault(viewMode, { filter: clearedFilter });
  }, [ lockedRepositoryId, persistIfDefault, viewMode ]);

  const handleOnViewMode = useCallback((updatedViewMode: ViewMode): void =>
  {
    setViewMode(updatedViewMode);
    persistIfDefault(updatedViewMode, queryTarget);
    handleOnRefresh();
  }, [ handleOnRefresh, persistIfDefault, queryTarget ]);

  return (
    <Flex ref={containerRef} direction="column" className={style.container}>
      <ControllerBar
        children={controlBarChildren}
        withFilter={isDefault || lockedRepositoryId !== undefined}
        lockedRepositoryId={lockedRepositoryId}
        withCollectionsBar={withCollectionsBar ?? true}
        selectedCollection={selectedCollection}
        filter={activeFilter}
        onSelectCollection={handleSelectCollection}
        onFilterChange={handleFilterChange}
        onClearAll={handleClearAll}
        withRefreshButton={withRefreshButton === undefined ? hasFilterOrCollectionId : withRefreshButton}
        displayRefreshAlert={displayRefreshAlert}
        onRefresh={handleOnRefresh}
        viewMode={viewMode}
        onViewMode={handleOnViewMode}
      />
      <div ref={contentRef} className={style.content}>
        <div ref={scrollRootRef} className={style.scrolling}>
          <Container>
            {loader ? loader : (
              <ImagesContent
                ref={imagesContentRef}
                viewMode={viewMode}
                containerRef={containerRef}
                contentRef={contentRef}
                scrollRootRef={scrollRootRef}
                onEmptyResults={onEmptyResults}
                onFetchData={onFetchData}
              />
            )}
          </Container>
        </div>
      </div>
    </Flex>
  );
}
