import { Fragment, type ReactElement, useState } from "react";
import { Button, Checkbox, Divider, Flex, Paper, ScrollArea, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { useModalContext } from "app/context";
import { type MarketplaceUpdateTargetType, useModalSubmit } from "app/hooks";
import { ExtensionsService } from "app/services";
import { ExtensionIcon, IconTile, MODAL_LIST_MAX_HEIGHT, ModalActions, ModalError } from "app/components";


const ICON_TILE_SIZE = 28;

type UpdateAllExtensionsModalPropsType =
  {
    readonly targets: readonly MarketplaceUpdateTargetType[];
    readonly onConfirmUpdate: (shouldSynchronize: boolean) => Promise<void>;
  };

export default function UpdateAllExtensionsModal({
  targets,
  onConfirmUpdate
}: UpdateAllExtensionsModalPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const modalContext = useModalContext();
  const [ shouldSynchronize, setShouldSynchronize ] = useState<boolean>(false);

  const synchronizableCount = targets.filter(target =>
    ExtensionsService.isSynchronizable(target.extension) === true
  ).length;
  const showSynchronizeOption = synchronizableCount > 0;

  const {
    isSubmitting,
    submitError,
    clearSubmitError,
    handleSubmit
  } = useModalSubmit<[]>(async (): Promise<void> =>
  {
    await onConfirmUpdate(showSynchronizeOption === true ? shouldSynchronize : false);
    modalContext?.closeModal(true);
  });

  return (
    <Stack gap="md">
      <Paper withBorder radius="md">
        <ScrollArea.Autosize mah={MODAL_LIST_MAX_HEIGHT}>
          {targets.map((target, index) => (
            <Fragment key={target.extension.manifest.id}>
              {index > 0 && <Divider/>}
              <Flex align="center" justify="space-between" gap="sm" px="sm" py="xs">
                <Flex align="center" gap="sm" miw={0} flex={1}>
                  <IconTile size={ICON_TILE_SIZE} radius="sm">
                    <ExtensionIcon idOrExtension={target.extension} size="xs"/>
                  </IconTile>
                  <Text size="sm" fw={500} lineClamp={1}>
                    {target.extension.manifest.name}
                  </Text>
                </Flex>
                <Text size="sm" c="dimmed" style={{ flexShrink: 0 }}>
                  {t("updateAllExtensionsModal.versionTransition", {
                    currentVersion: target.extension.manifest.version,
                    targetVersion: target.targetVersion
                  })}
                </Text>
              </Flex>
            </Fragment>
          ))}
        </ScrollArea.Autosize>
      </Paper>

      <Text size="sm" c="dimmed">
        {t("updateAllExtensionsModal.consequences", { count: targets.length })}
      </Text>

      {showSynchronizeOption === true && (
        <Checkbox
          checked={shouldSynchronize}
          disabled={isSubmitting}
          label={t("updateAllExtensionsModal.synchronizeLabel")}
          description={
            synchronizableCount < targets.length
              ? t("updateAllExtensionsModal.synchronizeSubsetDescription", {
                count: synchronizableCount,
                total: targets.length
              })
              : t("updateAllExtensionsModal.synchronizeDescription")
          }
          onChange={event => setShouldSynchronize(event.currentTarget.checked)}
        />
      )}

      <ModalError
        error={submitError}
        title={t("updateAllExtensionsModal.error")}
        onClose={clearSubmitError}
      />

      <ModalActions isBusy={isSubmitting}>
        <Button
          color="blue"
          loading={isSubmitting}
          disabled={isSubmitting}
          onClick={() => void handleSubmit()}
        >
          {t("updateAllExtensionsModal.confirm")}
        </Button>
      </ModalActions>
    </Stack>
  );
}
