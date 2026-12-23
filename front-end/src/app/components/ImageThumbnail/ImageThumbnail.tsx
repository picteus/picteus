import { type ReactElement, useEffect, useState } from "react";
import { Image, type MantineRadius } from "@mantine/core";

import { ImageSummary } from "@picteus/ws-client";

import { ImageService } from "app/services";
import Common from "../Common/Common.ts";
import ImageErrorPlaceholder from "../ImageErrorPlaceholder/ImageErrorPlaceholder.tsx";

import variables from "assets/style/variablesExport.module.scss";


const COMPACT_THUMBNAIL_MAX_EDGE = 48;

type CommonImageThumbnailType = {
  readonly imageOrUrl: ImageSummary | string;
  readonly fit?: "contain" | "cover";
  readonly radius?: MantineRadius;
  readonly withBorder?: boolean;
  readonly loading?: "lazy" | "eager";
};

export type ImageThumbnailType = CommonImageThumbnailType & (
  | { readonly edge: number; readonly requestEdge?: never; }
  | { readonly edge: "100%"; readonly requestEdge: number; }
);

export default function ImageThumbnail({
  imageOrUrl,
  edge,
  requestEdge,
  fit = "contain",
  radius = variables.imageRadius,
  withBorder,
  loading
}: ImageThumbnailType): ReactElement
{
  const resolvedRequestEdge = edge === "100%" ? requestEdge : edge * 2;
  const src = typeof imageOrUrl === "string"
    ? imageOrUrl
    : ImageService.getImageSrc(imageOrUrl.url, resolvedRequestEdge, resolvedRequestEdge);
  const [ hasError, setHasError ] = useState<boolean>(false);

  useEffect(() =>
  {
    setHasError(false);
  }, [ src ]);

  if (hasError === true)
  {
    const isCompact = edge !== "100%" && edge <= COMPACT_THUMBNAIL_MAX_EDGE;
    return (
      <ImageErrorPlaceholder
        size={isCompact === true ? "xs" : "sm"}
        width={edge}
        height={edge}
        radius={radius}
        withBorder={withBorder === true}
      />
    );
  }

  return (
    <Image
      w={edge}
      h={edge}
      flex={edge === "100%" ? undefined : "0 0 auto"}
      fit={fit}
      radius={radius}
      bg={fit === "cover" ? "var(--mantine-color-default)" : undefined}
      bd={withBorder === true ? Common.IconBorder : undefined}
      alt={typeof imageOrUrl === "string" ? "" : imageOrUrl.name}
      loading={loading}
      src={src}
      onError={() => setHasError(true)}
    />
  );
}
