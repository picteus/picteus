import { type ReactElement } from "react";
import { Box, Flex, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type Extension, type Manifest, type MarketplaceExtension } from "@picteus/ws-client";

import { ExtensionsService } from "app/services";
import { EntityIcons } from "../AppIcons/AppIcons.ts";
import Common from "../Common/Common.ts";
import ExtensionIcon from "../ExtensionIcon/ExtensionIcon.tsx";
import IconTile from "../IconTile/IconTile.tsx";


type ExtensionIdentityPropsType = {
  readonly extension: Extension | MarketplaceExtension | Manifest;
  readonly subtitle?: string;
  readonly size?: "sm" | "md";
};

export default function ExtensionIdentity({
  extension,
  subtitle,
  size = "md"
}: ExtensionIdentityPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const isManifestOnly = "manifest" in extension === false;
  const manifest = isManifestOnly === true ? extension : extension.manifest;
  const resolvedSubtitle = subtitle ?? ExtensionsService.formatExtensionSubtitle(manifest, t);
  const isCompact = size === "sm";
  const plateSize = isCompact === true ? "md" : "lg";
  const tileSize = isCompact === true ? Common.IconMediumSize : Common.IconLargeSize;
  const fallbackIconSize = isCompact === true ? "xs" : "sm";
  const ExtensionFallbackIcon = EntityIcons.extension;

  return (
    <Flex
      gap={isCompact === true ? "xs" : "sm"}
      align="center"
      wrap="nowrap"
      miw={0}
      flex={1}
    >
      {isManifestOnly === true ? (
        <IconTile
          size={tileSize}
          isBordered={false}
          bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
        >
          <ExtensionFallbackIcon
            size={Common.IconFromStringToNumberSize(fallbackIconSize)}
            stroke={Common.IconStrokeSize}
          />
        </IconTile>
      ) : (
        <ExtensionIcon idOrExtension={extension} size={plateSize}/>
      )}
      <Box flex={1} miw={0}>
        <Text size="sm" fw={500} truncate>{manifest.name}</Text>
        <Text size="xs" c="dimmed" truncate>{resolvedSubtitle}</Text>
      </Box>
    </Flex>
  );
}
