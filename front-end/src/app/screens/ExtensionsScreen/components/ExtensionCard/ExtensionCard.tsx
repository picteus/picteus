import { ReactElement } from "react";
import { Badge, Box, Flex, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { Extension, Manifest } from "@picteus/ws-client";

import { UnifiedExtensionItemType } from "app/services";
import { ExtensionIdentity, ExtensionStatusPill, InteractiveCard } from "app/components";
import ExtensionActions from "../ExtensionActions/ExtensionActions.tsx";


type ExtensionCardPropsType = {
  readonly item: UnifiedExtensionItemType;
  readonly isToggling: boolean;
  readonly isInstalling: boolean;
  readonly isUpdating: boolean;
  readonly isUninstalling: boolean;
  readonly onOpen: (item: UnifiedExtensionItemType) => void;
  readonly onToggleState: (extension: Extension) => void;
  readonly onInstall: (manifest: Manifest) => void;
  readonly onMarketplaceUpdate: (extension: Extension, targetVersion: string) => void;
  readonly onManualUpdate: (extension: Extension) => void;
  readonly onSettings: (extension: Extension) => void;
  readonly onAssess: (extension: Extension) => void;
  readonly onSynchronize: (extension: Extension) => void;
  readonly onUninstall: (extension: Extension) => void;
};

export default function ExtensionCard({
  item,
  isToggling,
  isInstalling,
  isUpdating,
  isUninstalling,
  onOpen,
  onToggleState,
  onInstall,
  onMarketplaceUpdate,
  onManualUpdate,
  onSettings,
  onAssess,
  onSynchronize,
  onUninstall
}: ExtensionCardPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const extension = item.extension;
  const isBusy = isToggling === true || isInstalling === true || isUpdating === true || isUninstalling === true;

  return (
    <InteractiveCard p="md" h="100%" onClick={() => onOpen(item)}>
      <Flex direction="column" justify="space-between" gap="md" h="100%">
        <Stack gap="sm">
          <Flex justify="space-between" align="flex-start" gap="sm">
            <ExtensionIdentity extension={item.extension ?? item.marketplaceExtension ?? item.manifest}/>
            <ExtensionActions
              item={item}
              isBusy={isBusy}
              isInstalling={isInstalling}
              stopPropagation
              onToggleState={onToggleState}
              onInstall={onInstall}
              onMarketplaceUpdate={onMarketplaceUpdate}
              onManualUpdate={onManualUpdate}
              onSettings={onSettings}
              onAssess={onAssess}
              onSynchronize={onSynchronize}
              onUninstall={onUninstall}
            />
          </Flex>
          <Text
            size="sm"
            c="dimmed"
            lineClamp={3}
            mih="calc(3 * 1em * var(--mantine-line-height-sm))"
          >
            {item.manifest.description}
          </Text>
        </Stack>
        <Flex justify="space-between" align="flex-end" gap="xs" wrap="nowrap">
          <Flex gap={6} wrap="wrap" miw={0} flex={1}>
            {item.manifest.categories.map(category => (
              <Badge key={category} variant="light" color="gray" size="xs">
                {t(`extension.categories.${category}`)}
              </Badge>
            ))}
          </Flex>
          <Box flex="0 0 auto">
            <ExtensionStatusPill
              status={item.status}
              diagnostics={item.diagnostics}
              availableUpdateVersion={item.availableUpdateVersion}
              onUpdateClick={extension !== undefined && item.availableUpdateVersion !== undefined
                ? () => onMarketplaceUpdate(extension, item.availableUpdateVersion!)
                : undefined}
            />
          </Box>
        </Flex>
      </Flex>
    </InteractiveCard>
  );
}
