import { type MouseEvent, type ReactElement } from "react";
import { Badge, Box, Flex, type MantineRadius, Tooltip, UnstyledButton } from "@mantine/core";

import { ImageSummary } from "@picteus/ws-client";

import ImageThumbnail from "../ImageThumbnail/ImageThumbnail.tsx";


const TOOLTIP_OPEN_DELAY_IN_MILLISECONDS = 400;
const OVERLAPPING_BADGE_MARGIN_LEFT = 6;
const OVERLAPPING_BORDER = "2px solid var(--mantine-color-body)";

type ImageThumbnailStripPropsType = {
  readonly images: readonly ImageSummary[];
  readonly edge: number;
  readonly gap: number;
  readonly fit?: "contain" | "cover";
  readonly radius?: MantineRadius;
  readonly wrap?: boolean;
  readonly withBorder?: boolean;
  readonly maxVisible?: number;
  readonly onImageClick?: (image: ImageSummary, index: number) => void;
  readonly tooltip?: string;
};

export default function ImageThumbnailStrip({
  images,
  edge,
  gap,
  fit = "contain",
  radius,
  wrap = false,
  withBorder,
  maxVisible,
  onImageClick,
  tooltip
}: ImageThumbnailStripPropsType): ReactElement
{
  const isOverlapping = gap < 0;
  const visibleImages = maxVisible !== undefined ? images.slice(0, Math.max(0, maxVisible)) : images;
  const overflowCount = Math.max(0, images.length - visibleImages.length);

  function renderThumbnailImage(image: ImageSummary): ReactElement
  {
    if (isOverlapping === true)
    {
      return (
        <ImageThumbnail
          imageOrUrl={image}
          edge="100%"
          requestEdge={edge * 2}
          fit={fit}
          radius={0}
        />
      );
    }

    return (
      <ImageThumbnail
        imageOrUrl={image}
        edge={edge}
        fit={fit}
        radius={radius}
        withBorder={withBorder}
      />
    );
  }

  function renderThumbnail(image: ImageSummary, index: number): ReactElement
  {
    if (onImageClick === undefined && isOverlapping === false)
    {
      return (
        <ImageThumbnail
          key={image.id}
          imageOrUrl={image}
          edge={edge}
          fit={fit}
          radius={radius}
          withBorder={withBorder}
        />
      );
    }

    const overlappingMarginLeft = isOverlapping === true && index > 0 ? gap : undefined;
    const thumbnailImage = renderThumbnailImage(image);

    if (onImageClick === undefined)
    {
      return (
        <Box
          key={image.id}
          w={edge}
          h={edge}
          flex="0 0 auto"
          ml={overlappingMarginLeft}
          bd={OVERLAPPING_BORDER}
          bdrs={radius}
          style={{ overflow: "hidden" }}
        >
          {thumbnailImage}
        </Box>
      );
    }

    const clickableThumbnail = (
      <UnstyledButton
        key={image.id}
        type="button"
        display="inline-flex"
        flex="0 0 auto"
        w={isOverlapping === true ? edge : undefined}
        h={isOverlapping === true ? edge : undefined}
        ml={overlappingMarginLeft}
        bd={isOverlapping === true ? OVERLAPPING_BORDER : undefined}
        bdrs={isOverlapping === true ? radius : undefined}
        style={isOverlapping === true ? { cursor: "pointer", overflow: "hidden" } : { cursor: "pointer" }}
        onClick={(event: MouseEvent<HTMLButtonElement>) =>
        {
          event.stopPropagation();
          onImageClick(image, index);
        }}
      >
        {thumbnailImage}
      </UnstyledButton>
    );

    if (tooltip !== undefined)
    {
      return (
        <Tooltip key={image.id} label={tooltip} openDelay={TOOLTIP_OPEN_DELAY_IN_MILLISECONDS}>
          {clickableThumbnail}
        </Tooltip>
      );
    }

    return clickableThumbnail;
  }

  return (
    <Flex
      align="center"
      gap={isOverlapping === true ? 0 : gap}
      wrap={wrap === true ? "wrap" : "nowrap"}
    >
      {visibleImages.map((image, index) => renderThumbnail(image, index))}
      {overflowCount > 0 && (
        <Badge
          variant="light"
          color="gray"
          size="sm"
          radius="sm"
          flex="0 0 auto"
          ml={isOverlapping === true ? OVERLAPPING_BADGE_MARGIN_LEFT : undefined}
        >
          {`+${overflowCount}`}
        </Badge>
      )}
    </Flex>
  );
}
