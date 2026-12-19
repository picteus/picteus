import { ReactElement } from "react";
import { Box, Center, Tooltip, UnstyledButton } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";

import { ImageSummary } from "@picteus/ws-client";

import ImageThumbnail from "../../../ImageThumbnail/ImageThumbnail.tsx";
import {
  type ImagePickerCountRangeType,
  isMaximumSelectionReached,
  isSingleImageSelection
} from "../../ImagePickerUtils.ts";
import style from "./ImagePickerGrid.module.scss";


type ImagePickerGridPropsType = {
  readonly images: readonly ImageSummary[];
  readonly selectedIds: readonly string[];
  readonly countRange?: ImagePickerCountRangeType;
  readonly onToggle: (imageId: string) => void;
};

const THUMBNAIL_REQUEST_EDGE = 284;

export default function ImagePickerGrid({
  images,
  selectedIds,
  countRange,
  onToggle
}: ImagePickerGridPropsType): ReactElement
{
  const selectedSet = new Set(selectedIds);
  const isSingle = isSingleImageSelection(countRange);
  const isMaximumReached = isMaximumSelectionReached(countRange, selectedIds.length);

  return (
    <Box
      className={style.imageGrid}
      role={isSingle === true ? "radiogroup" : "group"}
    >
      {images.map(image =>
      {
        const isSelected = selectedSet.has(image.id);
        const isDisabled = isSelected === false && isMaximumReached === true;
        return (
          <Tooltip key={image.id} label={image.name} openDelay={400}>
            <UnstyledButton
              pos="relative"
              display="block"
              w="100%"
              p={0}
              bdrs="sm"
              bg="var(--mantine-color-default)"
              opacity={isDisabled === true ? 0.45 : undefined}
              disabled={isDisabled}
              className={`${style.imageTile}${isSelected === true ? ` ${style.imageTileSelected}` : ""}${isDisabled === true ? ` ${style.imageTileDisabled}` : ""}`}
              aria-pressed={isSelected}
              onClick={() => onToggle(image.id)}
            >
              <ImageThumbnail
                imageOrUrl={image}
                edge="100%"
                requestEdge={THUMBNAIL_REQUEST_EDGE}
                fit="cover"
                radius={0}
                loading="lazy"
              />
              <Center
                pos="absolute"
                top={8}
                left={8}
                w={22}
                h={22}
                bdrs="xl"
                c="white"
                bg={isSelected === true ? "blue" : undefined}
                className={`${style.checkIndicator}${isSelected === true ? ` ${style.checkIndicatorSelected}` : ""}`}
                aria-hidden="true"
              >
                {isSelected === true && <IconCheck size={14} stroke={2.5}/>}
              </Center>
            </UnstyledButton>
          </Tooltip>
        );
      })}
    </Box>
  );
}
