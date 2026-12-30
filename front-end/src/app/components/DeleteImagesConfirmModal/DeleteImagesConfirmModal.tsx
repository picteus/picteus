import { Fragment, type ReactElement, useMemo, useState } from "react";
import { Button, Checkbox, Divider, Paper, ScrollArea, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type ImageOrSummary } from "types";
import { useModalContext } from "app/context";
import { MAXIMUM_ASSESSED_DELETE_IMAGES, useImagesReferences, useModalSubmit } from "app/hooks";
import { StorageService } from "app/services";
import { MODAL_LIST_MAX_HEIGHT } from "../FloatingDropdown/FloatingDropdown.ts";
import ModalActions from "../ModalActions/ModalActions.tsx";
import ModalError from "../ModalError/ModalError.tsx";
import { DeleteImageReferenceRow } from "./components";


type DeleteImagesConfirmModalPropsType =
  {
    readonly images: readonly ImageOrSummary[];
    readonly onConfirmDelete: (shouldDeleteFile: boolean) => Promise<void>;
  };

export default function DeleteImagesConfirmModal({
  images,
  onConfirmDelete
}: DeleteImagesConfirmModalPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const modalContext = useModalContext();
  const [ shouldDeleteFile, setShouldDeleteFile ] = useState<boolean>(
    () => StorageService.getImageDeleteShouldDeleteFile()
  );

  const imageIds = useMemo<string[]>(
    () => images.map(image => image.id),
    [ images ]
  );
  const selectedImageIdSet = useMemo<ReadonlySet<string>>(
    () => new Set<string>(imageIds),
    [ imageIds ]
  );
  const assessedImages = useMemo<readonly ImageOrSummary[]>(
    () => images.slice(0, MAXIMUM_ASSESSED_DELETE_IMAGES),
    [ images ]
  );
  const unassessedCount = Math.max(0, images.length - MAXIMUM_ASSESSED_DELETE_IMAGES);
  const isSingleImage = images.length === 1;
  const assessments = useImagesReferences(imageIds);

  const {
    isSubmitting,
    submitError,
    clearSubmitError,
    handleSubmit
  } = useModalSubmit<[]>(async (): Promise<void> =>
  {
    StorageService.setImageDeleteShouldDeleteFile(shouldDeleteFile);
    await onConfirmDelete(shouldDeleteFile);
    modalContext?.closeModal(true);
  });

  return (
    <Stack gap="md" miw={0}>
      <Paper withBorder radius="md" miw={0} style={{ overflow: "hidden" }}>
        <ScrollArea.Autosize
          mah={MODAL_LIST_MAX_HEIGHT}
          type="auto"
          scrollbars="y"
          offsetScrollbars="present"
          styles={{
            content: {
              display: "block",
              width: "100%",
              minWidth: 0
            }
          }}
        >
          {assessedImages.map((image, index) => (
            <Fragment key={image.id}>
              {index > 0 && <Divider/>}
              <DeleteImageReferenceRow
                image={image}
                assessment={assessments[index]}
                selectedImageIdSet={selectedImageIdSet}
                isExpandedByDefault={isSingleImage}
              />
            </Fragment>
          ))}
          {unassessedCount > 0 && (
            <Fragment>
              <Divider/>
              <Text size="xs" c="dimmed" px="sm" py="xs">
                {t("commands.deleteImagesModal.overflowNotice", {
                  count: unassessedCount,
                  limit: MAXIMUM_ASSESSED_DELETE_IMAGES
                })}
              </Text>
            </Fragment>
          )}
        </ScrollArea.Autosize>
      </Paper>

      <Text size="sm" c="dimmed">
        {t("commands.deleteImagesModal.consequences", { count: images.length })}
      </Text>

      <Checkbox
        checked={shouldDeleteFile}
        disabled={isSubmitting}
        label={t("commands.deleteImagesModal.shouldDeleteFile", { count: images.length })}
        onChange={event => setShouldDeleteFile(event.currentTarget.checked)}
      />

      <ModalError
        error={submitError}
        title={t("commands.deleteImagesModal.error", { count: images.length })}
        onClose={clearSubmitError}
      />

      <ModalActions isBusy={isSubmitting}>
        <Button
          color="red"
          loading={isSubmitting}
          disabled={isSubmitting}
          onClick={() => void handleSubmit()}
        >
          {t("button.delete")}
        </Button>
      </ModalActions>
    </Stack>
  );
}
