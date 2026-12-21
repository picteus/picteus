import React, { ReactElement, useMemo } from "react";
import { Box, Divider, Flex, Stack, Tooltip } from "@mantine/core";

import { useExtensions } from "app/hooks";
import { ExtensionBadge, ExtensionIcon } from "app/components";
import { useImagePanelCustomizationContext } from "../../../../context/ImagePanelCustomizationContext.tsx";
import ImageDataCard from "../ImageDataCard/ImageDataCard.tsx";


type ExtensionGroupedCardPropsType<T> =
  {
    readonly sectionId: string;
    readonly title: string;
    readonly items: readonly T[];
    readonly getExtensionId: (item: T) => string;
    readonly showExtensionBadge: boolean;
    readonly isOpened: boolean;
    readonly onToggle: () => void;
    readonly onHide: () => void;
    readonly renderSection: (hasSingleExtension: boolean, extensionId: string, items: readonly T[], index: number) => ReactElement;
  };

export default function ExtensionGroupedCard<T>({
  sectionId,
  title,
  items,
  getExtensionId,
  showExtensionBadge,
  isOpened,
  onToggle,
  onHide,
  renderSection
}: ExtensionGroupedCardPropsType<T>): ReactElement | null
{
  const { data: extensions = [] } = useExtensions();
  const { sortAndFilterSectionExtensions } = useImagePanelCustomizationContext();

  const resolvedEntries = useMemo((): readonly (readonly [ string, readonly T[] ])[] =>
    {
      if (items === undefined || items.length === 0)
      {
        return [];
      }

      const map = new Map<string, T[]>();
      for (const item of items)
      {
        const extensionId = getExtensionId(item);
        let extensionItems = map.get(extensionId);
        if (extensionItems === undefined)
        {
          extensionItems = [];
          map.set(extensionId, extensionItems);
        }
        extensionItems.push(item);
      }

      return sortAndFilterSectionExtensions(sectionId, Array.from(map.entries()));
    },
    [ items, getExtensionId, sectionId, sortAndFilterSectionExtensions ]
  );

  if (resolvedEntries.length === 0)
  {
    return null;
  }

  const hasSingleExtension = resolvedEntries.length === 1;
  const singleExtensionId = hasSingleExtension ? resolvedEntries[0][0] : undefined;
  const singleExtension = singleExtensionId ? extensions.find((anExtension) => anExtension.manifest.id === singleExtensionId) : undefined;

  return (
    <ImageDataCard
      icon={hasSingleExtension && singleExtensionId ? (
        <Tooltip label={singleExtension?.manifest.name} position="top" withArrow>
          <Box style={{ display: "inline-flex" }}>
            <ExtensionIcon idOrExtension={singleExtensionId} size="xs"/>
          </Box>
        </Tooltip>
      ) : undefined}
      title={title}
      count={hasSingleExtension === false ? resolvedEntries.length : undefined}
      isOpened={isOpened}
      onToggle={onToggle}
      onHide={onHide}
    >
      <Stack gap="md">
        {resolvedEntries.map(([ extensionId, extensionItems ], index) =>
          {
            return (
              <Box key={`${extensionId}-${index}`}>
                {hasSingleExtension === false && (
                  <>
                    {index > 0 && <Divider mb="sm"/>}
                    {showExtensionBadge && <Flex align="center" gap="xs" mb="xs">
                      <ExtensionBadge idOrExtension={extensionId} size="lg" color="gray"/>
                    </Flex>}
                  </>
                )}
                {renderSection(hasSingleExtension, extensionId, extensionItems, index)}
              </Box>
            );
          }
        )}
      </Stack>
    </ImageDataCard>
  );
}
