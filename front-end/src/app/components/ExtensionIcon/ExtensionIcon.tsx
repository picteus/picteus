import { type ReactElement } from "react";
import { Box, Group, Text, Tooltip } from "@mantine/core";

import { Extension, MarketplaceExtension } from "@picteus/ws-client";

import { IconSizeType } from "types";
import { useExtensions } from "app/hooks";
import { ExtensionsService } from "app/services";
import PlatedIcon from "./PlatedIcon.tsx";


type ExtensionIconPropsType = {
  readonly idOrExtension: string | Extension | MarketplaceExtension;
  readonly size: IconSizeType;
  readonly url?: string;
  readonly withTooltip?: boolean;
  readonly withText?: boolean;
};

function computeExtensionId(idOrExtension: string | Extension | MarketplaceExtension): string
{
  if (typeof idOrExtension === "string")
  {
    return idOrExtension;
  }
  return idOrExtension.manifest.id;
}

function isMarketplaceOnlyExtension(
  idOrExtension: string | Extension | MarketplaceExtension
): idOrExtension is MarketplaceExtension
{
  return typeof idOrExtension === "object" && "manifest" in idOrExtension && "state" in idOrExtension === false;
}

function resolveImageSource(
  idOrExtension: string | Extension | MarketplaceExtension,
  url: string | undefined
): string | undefined
{
  if (url !== undefined)
  {
    return url;
  }
  if (isMarketplaceOnlyExtension(idOrExtension) === true)
  {
    return idOrExtension.icon;
  }
  return ExtensionsService.getIconURL(computeExtensionId(idOrExtension));
}

export default function ExtensionIcon({
  idOrExtension,
  size,
  url,
  withTooltip = false,
  withText = false
}: ExtensionIconPropsType): ReactElement
{
  const { data: extensions = [] } = useExtensions();

  const extensionId = computeExtensionId(idOrExtension);
  const extensionName = typeof idOrExtension === "object" && "manifest" in idOrExtension
    ? idOrExtension.manifest.name
    : (extensions.find(candidate => candidate.manifest.id === extensionId)?.manifest.name ?? extensionId);

  const imageSrc = resolveImageSource(idOrExtension, url);
  const visualElement = (
    <PlatedIcon
      imageSrc={imageSrc}
      size={size}
      fallbackLabel={extensionName}
      fallbackColorKey={extensionId}
    />
  );

  const wrappedVisual = withTooltip === true ? (
    <Tooltip label={extensionName}>
      <Box display="inline-flex">
        {visualElement}
      </Box>
    </Tooltip>
  ) : (
    visualElement
  );

  if (withText === true)
  {
    return (
      <Group gap={4} wrap="nowrap" display="inline-flex" align="center">
        {wrappedVisual}
        <Text span inherit>{extensionName}</Text>
      </Group>
    );
  }

  return wrappedVisual;
}
