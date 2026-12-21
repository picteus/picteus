import React, { ReactElement, useEffect, useMemo, useRef, useState } from "react";
import { Group as ResizableGroup, Layout, Panel, Separator } from "react-resizable-panels";
import { useTranslation } from "react-i18next";

import { Image } from "@picteus/ws-client";

import { ChannelEnum, ImageOrSummary, ViewMode } from "types";
import { ToastService } from "utils";
import { useSocketEvent, useSocketEvents } from "app/context";
import { useImageNavigation } from "app/hooks";
import { EventService, StorageService } from "app/services";
import { ImageData, ImagePanelCustomizeDrawer, ImageTop, ImageVisual } from "./components";
import { ImagePanelCustomizationProvider } from "./context/ImagePanelCustomizationContext.tsx";

import style from "./ImageDetail.module.scss";


type ImageDetailPropsType =
  {
    readonly image: ImageOrSummary;
    readonly images: ImageOrSummary[];
    readonly viewMode: ViewMode;
    readonly onClose?: () => void;
  };

export default function ImageDetail({
  image,
  images,
  viewMode,
  onClose
}: ImageDetailPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const navigation = useImageNavigation({
    selectedImage: "metadata" in image ? image as Image : undefined,
    initialTargetImageId: image.id,
    images,
    viewMode
  });
  const [ panelSizes, setPanelSizes ] = useState<number[]>(StorageService.getVisualizerPanelSizes());

  const onCloseRef = useRef<(() => void) | undefined>(onClose);
  const translateRef = useRef(t);

  useEffect(() =>
  {
    onCloseRef.current = onClose;
  }, [ onClose ]);

  useEffect(() =>
  {
    translateRef.current = t;
  }, [ t ]);

  const imageEventChannels = useMemo(() =>
  {
    return [
      ChannelEnum.IMAGE_UPDATED,
      ChannelEnum.IMAGE_TAGS_UPDATED,
      ChannelEnum.IMAGE_FEATURES_UPDATED,
      ChannelEnum.IMAGE_DELETED
    ] as const;
  }, []);

  useSocketEvents(imageEventChannels, (event) =>
  {
    const imageId = EventService.computeEventEntityId<string>(event);
    if (imageId === undefined)
    {
      return;
    }

    if (event.channel === ChannelEnum.IMAGE_DELETED)
    {
      if (navigation.removeImage(imageId) === 0)
      {
        onCloseRef.current?.();
      }
    }
    else if (navigation.containsImage(imageId) === true)
    {
      navigation.refreshImage(imageId, { onError: ToastService.apiCallError });
    }
  });

  useSocketEvent(ChannelEnum.REPOSITORY_MODE_DISABLED, (event) =>
  {
    const repositoryId = EventService.computeEventEntityId<string>(event);
    if (repositoryId !== undefined)
    {
      const remainingCount = navigation.removeImagesByRepositoryId(repositoryId, () =>
      {
        onCloseRef.current?.();
      });
      if (remainingCount === 0)
      {
        onCloseRef.current?.();
      }
    }
  });

  const imageId = image.id;

  useEffect(() =>
  {
    // We load by image id rather than reacting to the image prop reference so delayed parent refetches
    // (such as TanStack Query cache invalidations) or callback changes cannot overwrite newer socket updates.
    navigation.loadSelectedImage(imageId, {
      onError: (): void =>
      {
        onCloseRef.current?.();
        ToastService.warning(translateRef.current("message.notFoundImage"));
      }
    });
  }, [ imageId, navigation.loadSelectedImage ]);

  function handleOnLayoutChanged(layout: Layout): void
  {
    const size = Object.values(layout);
    StorageService.setVisualizerPanelSizes(size);
    setPanelSizes(size);
  }

  const imageData = navigation.selectedImage as Image;
  const currentImageId = imageData?.id;

  useEffect(() =>
  {
    if (currentImageId)
    {
      const timeoutHandler = setTimeout(() =>
      {
        StorageService.addRecentImageId(currentImageId);
      }, 1_000);

      return () =>
      {
        clearTimeout(timeoutHandler);
      };
    }
  }, [ currentImageId ]);

  return (
    <ResizableGroup orientation="horizontal" onLayoutChanged={handleOnLayoutChanged}>
      <Panel id="left" defaultSize={`${panelSizes[0]}%`} minSize="40%" className={style.left}>
        {imageData && <ImageVisual image={imageData} withNavigation={navigation}/>}
      </Panel>
      <Separator className={style.paneSeparator}>
        <div className={style.paneSeparatorHandle}/>
      </Separator>
      <Panel id="right" defaultSize={`${panelSizes[1]}%`} minSize="25%" className={style.right}>
        {imageData && (
          <ImagePanelCustomizationProvider image={imageData}>
            <div className={style.rightTop}>
              <ImageTop image={imageData} viewMode={viewMode} onClose={onClose}/>
            </div>
            <div className={style.rightBottom}>
              <ImageData image={imageData} viewMode={viewMode}/>
            </div>
            <ImagePanelCustomizeDrawer/>
          </ImagePanelCustomizationProvider>
        )}
      </Panel>
    </ResizableGroup>
  );
}
