import { type ReactElement, useState } from "react";
import { Button, Checkbox, type MantineColor, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { useModalContext } from "app/context";
import { useModalSubmit } from "app/hooks";
import ModalActions from "../ModalActions/ModalActions.tsx";
import ModalError from "../ModalError/ModalError.tsx";


type ExtensionLifecycleConfirmModalPropsType =
  {
    readonly message: string;
    readonly consequences?: string;
    readonly confirmLabel: string;
    readonly confirmColor?: MantineColor;
    readonly showSynchronizeOption: boolean;
    readonly errorTitle: string;
    readonly onConfirm: (shouldSynchronize: boolean) => Promise<void>;
  };

export default function ExtensionLifecycleConfirmModal({
  message,
  consequences,
  confirmLabel,
  confirmColor = "blue",
  showSynchronizeOption,
  errorTitle,
  onConfirm
}: ExtensionLifecycleConfirmModalPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const modalContext = useModalContext();
  const [ shouldSynchronize, setShouldSynchronize ] = useState<boolean>(false);

  const {
    isSubmitting,
    submitError,
    clearSubmitError,
    handleSubmit
  } = useModalSubmit<[]>(async (): Promise<void> =>
  {
    await onConfirm(showSynchronizeOption === true ? shouldSynchronize : false);
    modalContext?.closeModal(true);
  });

  return (
    <Stack gap="md">
      <Stack gap="xs">
        <Text size="sm">
          {message}
        </Text>
        {consequences !== undefined && consequences.length > 0 && (
          <Text size="xs" c="dimmed">
            {consequences}
          </Text>
        )}
      </Stack>

      {showSynchronizeOption === true && (
        <Checkbox
          checked={shouldSynchronize}
          disabled={isSubmitting}
          label={t("extension.synchronizeAfterActionLabel")}
          description={t("extension.synchronizeAfterActionDescription")}
          onChange={event => setShouldSynchronize(event.currentTarget.checked)}
        />
      )}

      <ModalError
        error={submitError}
        title={errorTitle}
        onClose={clearSubmitError}
      />

      <ModalActions isBusy={isSubmitting}>
        <Button
          color={confirmColor}
          loading={isSubmitting}
          disabled={isSubmitting}
          onClick={() => void handleSubmit()}
        >
          {confirmLabel}
        </Button>
      </ModalActions>
    </Stack>
  );
}
