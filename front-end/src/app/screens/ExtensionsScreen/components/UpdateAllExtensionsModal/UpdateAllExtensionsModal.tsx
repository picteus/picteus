import { Fragment, type ReactElement } from "react";
import { Button, Divider, Flex, Paper, ScrollArea, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { useModalContext } from "app/context";
import { type MarketplaceUpdateTargetType, useModalSubmit } from "app/hooks";
import { ExtensionIcon, IconTile, ModalActions, ModalError } from "app/components";


const MAX_LIST_HEIGHT = 280;
const ICON_TILE_SIZE = 28;

type UpdateAllExtensionsModalPropsType =
  {
    readonly targets: readonly MarketplaceUpdateTargetType[];
    readonly onConfirmUpdate: () => Promise<void>;
  };

export default function UpdateAllExtensionsModal({
  targets,
  onConfirmUpdate
}: UpdateAllExtensionsModalPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const modalContext = useModalContext();

  const {
    isSubmitting,
    submitError,
    clearSubmitError,
    handleSubmit
  } = useModalSubmit<[]>(async (): Promise<void> =>
  {
    await onConfirmUpdate();
    modalContext?.closeModal(true);
  });

  return (
    <Stack gap="md">
      <Paper withBorder radius="md">
        <ScrollArea.Autosize mah={MAX_LIST_HEIGHT}>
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
