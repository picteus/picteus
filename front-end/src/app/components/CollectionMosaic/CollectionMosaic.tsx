import { type ReactElement } from "react";
import { Box, Center, Skeleton, Text } from "@mantine/core";
import { IconPhotoOff } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ImageSummary } from "@picteus/ws-client";

import Common from "../Common/Common.ts";
import ImageThumbnail from "../ImageThumbnail/ImageThumbnail.tsx";

import style from "./CollectionMosaic.module.scss";


const MOSAIC_SLOT_INDICES = [ 0, 1, 2, 3 ] as const;
const CARD_THUMB_REQUEST_EDGE = 220;
const DEFAULT_MINI_MOSAIC_EDGE = 38;

type CollectionMosaicPropsType = {
  readonly images: readonly ImageSummary[];
  readonly isLoading: boolean;
  readonly variant: "card" | "mini";
  readonly miniEdge?: number;
};

export default function CollectionMosaic({
  images,
  isLoading,
  variant,
  miniEdge = DEFAULT_MINI_MOSAIC_EDGE
}: CollectionMosaicPropsType): ReactElement
{
  const [ t ] = useTranslation();

  function renderMosaicGrid(className: string, requestEdge: number, edge?: number): ReactElement
  {
    return (
      <Box className={className} w={edge} h={edge}>
        {MOSAIC_SLOT_INDICES.map(slotIndex =>
        {
          const image = images[slotIndex];
          if (image === undefined)
          {
            return <Box key={slotIndex} className={style.emptySlot}/>;
          }
          return (
            <ImageThumbnail
              key={image.id}
              imageOrUrl={image}
              edge="100%"
              requestEdge={requestEdge}
              fit="cover"
              radius={0}
              loading="lazy"
            />
          );
        })}
      </Box>
    );
  }

  if (variant === "mini")
  {
    if (isLoading === true)
    {
      return <Skeleton w={miniEdge} h={miniEdge} radius="xs" flex="0 0 auto"/>;
    }

    if (images.length === 0)
    {
      return (
        <Center
          w={miniEdge}
          h={miniEdge}
          flex="0 0 auto"
          bdrs="xs"
          bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
        >
          <IconPhotoOff size={16} stroke={Common.IconStrokeSize} color="var(--mantine-color-dimmed)"/>
        </Center>
      );
    }

    return renderMosaicGrid(style.miniMosaic, miniEdge * 2, miniEdge);
  }

  if (isLoading === true)
  {
    return (
      <Box className={style.cardMosaic}>
        {MOSAIC_SLOT_INDICES.map(slotIndex => (
          <Skeleton key={slotIndex} w="100%" h="100%" radius={0}/>
        ))}
      </Box>
    );
  }

  if (images.length === 0)
  {
    return (
      <Box className={style.cardMosaic}>
        {MOSAIC_SLOT_INDICES.map(slotIndex => (
          <Box key={slotIndex} className={style.emptySlot}/>
        ))}
        <Box className={style.emptyOverlay}>
          <Text size="xs" c="dimmed">
            {t("collectionsScreen.emptyMosaic")}
          </Text>
        </Box>
      </Box>
    );
  }

  return renderMosaicGrid(style.cardMosaic, CARD_THUMB_REQUEST_EDGE);
}
