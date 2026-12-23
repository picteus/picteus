import { type ReactElement, useCallback } from "react";
import { Box, Loader, Tooltip } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { ImageItemMode, ImageOrSummary, ViewMode } from "types";
import { useImage, useImageDetailModal } from "app/hooks";
import { Common, ImageErrorPlaceholder, ImageItem } from "app/components";


const SHOW_LABEL_MIN_EDGE = 100;

type ImageItemWrapperPropsType =
  {
    readonly idOrImage: string | ImageOrSummary;
    readonly edge?: number;
    readonly viewMode: ViewMode;
  };

export default function ImageItemWrapper({
  idOrImage,
  edge = Common.ImageThumbnailEdge,
  viewMode
}: ImageItemWrapperPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const isImageId = typeof idOrImage === "string";
  const {
    data: fetchedImage,
    isError,
    isLoading
  } = useImage(isImageId ? idOrImage : undefined, { enabled: isImageId });
  const openImageDetailModal = useImageDetailModal();
  const image = isImageId ? fetchedImage : idOrImage;

  const handleOnClick = useCallback((selectedImage: ImageOrSummary): void =>
  {
    openImageDetailModal({
      image: selectedImage,
      viewMode
    });
  }, [ openImageDetailModal, viewMode ]);

  if (isImageId === true && isError === true)
  {
    const isLargeEdge = edge >= SHOW_LABEL_MIN_EDGE;
    return (
      <Tooltip label={t("errors.imageNotAvailable")} disabled={isLargeEdge}>
        <Box w={edge} h={edge}>
          <ImageErrorPlaceholder
            size={isLargeEdge === true ? "sm" : "xs"}
            title={isLargeEdge === true ? t("errors.imageNotAvailable") : undefined}
          />
        </Box>
      </Tooltip>
    );
  }

  return (isImageId === true && isLoading === true) || image === undefined
    ? <Loader size={edge}/>
    : <ImageItem image={image} width={edge} height={edge} mode={ImageItemMode.PASSIVE} viewMode={viewMode} onClick={handleOnClick}/>;
}
