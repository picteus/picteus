import React, { ReactElement, ReactNode, useEffect, useRef, useState } from "react";
import { ActionIcon, Box, Center, Divider, Flex, Group, Slider, Stack, Text } from "@mantine/core";
import { useResizeObserver } from "@mantine/hooks";
import { IconArrowLeft, IconArrowRight } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Image, ImageDimensions as PicteusImageDimensions, ImageResizeRender } from "@picteus/ws-client";

import { WithNavigationType } from "types";
import { ImageService } from "app/services";
import { ImageCommand, ImageErrorPlaceholder, ImageSelectCheckbox, OverlayIndicator } from "app/components";
import { useImageCommands, useImageDateChanged, useKey } from "app/hooks";

import style from "./ImageVisual.module.scss";


type TopBarPropsType = {
  image: Image;
  zoom: number;
  onZoomChange: (zoom: number) => void;
};

function TopBar({ image, zoom, onZoomChange }: TopBarPropsType): ReactNode
{
  const { getCommand } = useImageCommands({ image });
  const generateCommand = getCommand("generate");
  const remixCommand = getCommand("remix");
  const closestImagesCommand = getCommand("closestImages");
  const pinCommand = getCommand("pin");
  const openCommand = getCommand("open");
  const copyCommand = getCommand("copy");
  const downloadCommand = getCommand("download");
  const synchronizeCommand = getCommand("synchronize");
  const deleteCommand = getCommand("delete");
  const size = "xs";

  return (
    <Group justify="space-between" align="center" pt="xs" pb="xs" pl="md" pr="xs">
      <Group gap={10} align="center" style={{ visibility: "hidden" }}>
        <Text size="xs" fw={500} c="dimmed" w={32} ta="right">
          {`${zoom}%`}
        </Text>
        <Slider
          size="xs"
          w={120}
          min={10}
          max={Math.max(200, zoom)}
          value={zoom}
          onChange={onZoomChange}
          label={(_value: number): string =>
          {
            return null;
          }}
        />
      </Group>
      <Group gap="xs" align="center">
        <ImageCommand.ActionIcon
          image={image}
          command={generateCommand}
          variant="subtle"
          color="gray"
          size={size}
        />
        <ImageCommand.ActionIcon
          image={image}
          command={remixCommand}
          variant="subtle"
          color="gray"
          size={size}
        />
        <ImageCommand.ActionIcon
          image={image}
          command={closestImagesCommand}
          variant="subtle"
          color="gray"
          size={size}
        />
        <ImageCommand.ActionIcon
          image={image}
          command={pinCommand}
          variant="subtle"
          color="gray"
          size={size}
        />
        <ImageCommand.ActionIcon
          image={image}
          command={openCommand}
          variant="subtle"
          color="gray"
          size={size}
        />
        <ImageCommand.ActionIcon
          image={image}
          command={copyCommand}
          variant="subtle"
          color="gray"
          size={size}
        />
        <ImageCommand.ActionIcon
          image={image}
          command={downloadCommand}
          variant="subtle"
          color="gray"
          size={size}
        />
        <ImageCommand.ActionIcon
          image={image}
          command={synchronizeCommand}
          variant="subtle"
          color="gray"
          size={size}
        />
        <Divider orientation="vertical" h={18} my="auto"/>
        <ImageCommand.ActionIcon
          image={image}
          command={deleteCommand}
          variant="subtle"
          color="red"
          size={size}
        />
      </Group>
    </Group>
  );
}

type NavigationArrowPropsType = {
  direction: "previous" | "next";
  isVisible: boolean;
  onClick: () => void;
};

function NavigationArrow({ direction, isVisible, onClick }: NavigationArrowPropsType): ReactElement
{
  const isPrevious = direction === "previous";

  return (
    <ActionIcon
      flex="0 0 auto"
      size="xl"
      ml={isPrevious === true ? "sm" : undefined}
      mr={isPrevious === false ? "sm" : undefined}
      style={isVisible === true ? undefined : { visibility: "hidden" }}
      disabled={isVisible === false}
      variant="default"
      onClick={onClick}
    >
      {isPrevious === true ? <IconArrowLeft/> : <IconArrowRight/>}
    </ActionIcon>
  );
}

type ImageVisualPropsType = {
  image: Image;
  withNavigation: WithNavigationType;
};

export default function ImageVisual({ image, withNavigation }: ImageVisualPropsType): ReactNode
{
  const resizeRender: ImageResizeRender = "inbox";
  const [ t ] = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [ imageWrapperRef, imageWrapperRectangle ] = useResizeObserver();
  const imageRef = useRef<HTMLImageElement>(null);
  const [ placeholder, setPlaceholder ] = useState<boolean>(true);
  const [ imageWrapperDimensions, setImageWrapperDimensions ] = useState<PicteusImageDimensions | undefined>();
  const [ imageExpectedDimensions, setImageExpectedDimensions ] = useState<PicteusImageDimensions | undefined>();
  const [ imageSrc, setImageSrc ] = useState<string | undefined>();
  const [ scalingRatio, setScalingRatio ] = useState<string | undefined>();
  const [ zoom, setZoom ] = useState<number>(77);
  const [ error, setError ] = useState<string | undefined>();
  const { hasChanged: hasImageDateChanged } = useImageDateChanged(image);

  useEffect(() =>
  {
    const newImageWrapperDimensions = {
      width: Math.round(imageWrapperRectangle.width),
      height: Math.round(imageWrapperRectangle.height)
    };
    setImageWrapperDimensions(newImageWrapperDimensions);
    if (image !== undefined && (imageWrapperRectangle.width > 0 || imageWrapperRectangle.height > 0))
    {
      const newImageExpectedDimensions = ImageService.computeImageDimensions(image.dimensions, {
        width: imageWrapperRectangle.width,
        height: imageWrapperRectangle.height
      }, resizeRender);
      setImageExpectedDimensions(newImageExpectedDimensions);
      const computedRatio = Math.round((newImageExpectedDimensions.width / image.dimensions.width) * 100);
      setScalingRatio(computedRatio.toString());
      setZoom(computedRatio);
      const url = ImageService.getImageSrc(image.uri, newImageWrapperDimensions.width, newImageWrapperDimensions.height, resizeRender);
      const imageDate = image.fileDates?.modificationDate ?? image.modificationDate;
      setImageSrc((imageDate && hasImageDateChanged) ? `${url}&t=${imageDate}` : url);
    }
  }, [ imageWrapperRectangle, hasImageDateChanged, image ]);

  useEffect(() =>
  {
    const imageElement = imageRef.current;
    if (imageElement !== null && imageElement.complete === true && imageElement.naturalWidth !== 0)
    {
      setPlaceholder(false);
      setError(undefined);
    }
    else
    {
      setPlaceholder(true);
      setError(undefined);
    }
  }, [ imageSrc ]);

  useKey("ArrowLeft", withNavigation.onPrevious, {
    isEnabled: withNavigation.hasPrevious === true,
    modifier: "none",
    scopeRef: containerRef,
    shouldIgnoreInteractiveTargets: true
  });

  useKey("ArrowRight", withNavigation.onNext, {
    isEnabled: withNavigation.hasNext === true,
    modifier: "none",
    scopeRef: containerRef,
    shouldIgnoreInteractiveTargets: true
  });

  return (
    <Stack
      ref={containerRef}
      h="100%"
      gap={0}
      bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-8))"
    >
      <TopBar
        image={image}
        zoom={zoom}
        onZoomChange={setZoom}
      />
      <Divider/>
      <Flex
        flex={1}
        mih={0}
        data-close="close"
        align="center"
        justify="space-between"
        gap="sm"
        py={15}
      >
        <NavigationArrow
          direction="previous"
          isVisible={withNavigation.hasPrevious === true}
          onClick={withNavigation.onPrevious}
        />
        <Box ref={imageWrapperRef} flex={1} miw={0} h="100%" pos="relative">
          {imageExpectedDimensions && imageWrapperDimensions && imageWrapperDimensions.width > 0 && imageWrapperDimensions.height > 0 && (
            <Center h="100%" w="100%">
              <Box
                pos="relative"
                w={imageExpectedDimensions.width}
                h={imageExpectedDimensions.height}
              >
                <img
                  ref={imageRef}
                  className={placeholder === false ? style.loaded : style.notLoaded}
                  onLoad={() =>
                  {
                    setPlaceholder(false);
                    setError(undefined);
                  }}
                  onError={() =>
                  {
                    return setError(t("errors.imageDetail"));
                  }}
                  src={imageSrc}
                  alt={image.name}
                  width={imageExpectedDimensions.width}
                  height={imageExpectedDimensions.height}
                  style={{ display: "block", width: "100%", height: "100%" }}
                />
                {placeholder === false && (
                  <Box pos="absolute" top={14} left={14}>
                    <ImageSelectCheckbox
                      image={image}
                      isCompact={false}
                      withTooltip={true}
                    />
                  </Box>
                )}
              </Box>
            </Center>
          )}
          {placeholder === true && (
            error !== undefined ? (
              <Box pos="absolute" inset={0}>
                <ImageErrorPlaceholder
                  size="lg"
                  title={t("errors.imageTitle")}
                  description={error}
                />
                <Box pos="absolute" top={14} left={14}>
                  <ImageSelectCheckbox
                    image={image}
                    isCompact={false}
                    withTooltip={true}
                  />
                </Box>
              </Box>
            ) : (
              <Box className={style.placeholder}/>
            )
          )}
          {scalingRatio !== undefined && error === undefined && (
            <Box pos="absolute" top={10} right={10}>
              <OverlayIndicator text={`${scalingRatio}%`}/>
            </Box>
          )}
        </Box>
        <NavigationArrow
          direction="next"
          isVisible={withNavigation.hasNext === true}
          onClick={withNavigation.onNext}
        />
      </Flex>
    </Stack>
  );
}
