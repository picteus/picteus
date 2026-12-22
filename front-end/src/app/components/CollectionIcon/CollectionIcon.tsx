import { type ReactElement } from "react";
import { IconFilterBolt, IconPhotoCheck } from "@tabler/icons-react";

import { Collection } from "@picteus/ws-client";

import { CollectionKindType } from "types";
import { CollectionService } from "app/services";

import Common from "../Common/Common.ts";


type CollectionIconPropsType = (
  | { readonly collection: Collection; readonly kind?: never }
  | { readonly collection?: never; readonly kind: CollectionKindType }
) & {
  readonly size?: number;
  readonly color?: string;
};

export default function CollectionIcon({
  collection,
  kind,
  size = 14,
  color = "var(--mantine-color-dimmed)"
}: CollectionIconPropsType): ReactElement
{
  const isManual = collection !== undefined ? CollectionService.isManual(collection) : kind === "manual";
  const Icon = isManual === true ? IconPhotoCheck : IconFilterBolt;

  return (
    <Icon
      size={size}
      stroke={Common.IconStrokeSize}
      color={color}
      style={{ flexShrink: 0 }}
    />
  );
}
