import { type ReactElement, useCallback, useState } from "react";
import { Box, Button, SimpleGrid, Stack, Text, Tooltip } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type Image, type Repository } from "@picteus/ws-client";

import { useModalContext } from "app/context";
import { useUploadDestinationRepository, useUploadImagesToRepository } from "app/hooks";
import { RepositoriesService } from "app/services";
import EmptyStateBox from "../EmptyStateBox/EmptyStateBox.tsx";
import ImageThumbnail from "../ImageThumbnail/ImageThumbnail.tsx";
import ImageUploadDropzone from "../ImageUploadDropzone/ImageUploadDropzone.tsx";
import ModalActions from "../ModalActions/ModalActions.tsx";
import RepositorySelect from "../RepositorySelect/RepositorySelect.tsx";


const UPLOADED_THUMBNAIL_EDGE = 96;

type UploadImagesModalPropsType =
  {
    readonly repository?: Repository;
  };

export default function UploadImagesModal({
  repository
}: UploadImagesModalPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const modalContext = useModalContext();
  const {
    eligibleRepositories,
    effectiveRepositoryId,
    handleRepositoryChange
  } = useUploadDestinationRepository(repository);
  const {
    isUploading,
    completedCount,
    totalCount,
    errors: uploadErrors,
    uploadFiles,
    clearErrors: clearUploadErrors
  } = useUploadImagesToRepository();

  const [ uploadedImages, setUploadedImages ] = useState<Image[]>([]);

  const handleDropFiles = useCallback((files: readonly File[]): void =>
  {
    if (effectiveRepositoryId === null || isUploading === true)
    {
      return;
    }
    void uploadFiles(effectiveRepositoryId, files, uploadedImage =>
    {
      setUploadedImages(previousImages => [ uploadedImage, ...previousImages ]);
    });
  }, [ effectiveRepositoryId, isUploading, uploadFiles ]);

  return (
    <Stack gap="md">
      {repository === undefined && eligibleRepositories.length === 0 ? (
        <EmptyStateBox
          minHeight={200}
          title={t("imageUpload.noRepositoriesTitle")}
          description={t("imageUpload.noRepositoriesDescription")}
        />
      ) : (
        <>
          {repository === undefined && (
            <Box maw={360}>
              <RepositorySelect
                label={t("imageUpload.repositoryLabel")}
                placeholder={t("imageUpload.repositoryPlaceholder")}
                filter={RepositoriesService.isOperableUserRepository}
                clearable={false}
                disabled={isUploading}
                value={effectiveRepositoryId}
                onChange={handleRepositoryChange}
              />
            </Box>
          )}

          <ImageUploadDropzone
            isDisabled={effectiveRepositoryId === null}
            isUploading={isUploading}
            completedCount={completedCount}
            totalCount={totalCount}
            uploadErrors={uploadErrors}
            onClearUploadErrors={clearUploadErrors}
            onDropFiles={handleDropFiles}
          />

          {uploadedImages.length > 0 && (
            <Stack gap="xs">
              <Text size="xs" fw={500} c="dimmed">
                {t("imageUpload.uploadedSectionTitle", { count: uploadedImages.length })}
              </Text>
              <SimpleGrid minColWidth={UPLOADED_THUMBNAIL_EDGE} spacing="xs" verticalSpacing="xs">
                {uploadedImages.map(image => (
                  <Tooltip key={image.id} label={image.name} openDelay={300}>
                    <Box>
                      <ImageThumbnail
                        imageOrUrl={image}
                        edge={UPLOADED_THUMBNAIL_EDGE}
                        fit="cover"
                        radius="sm"
                      />
                    </Box>
                  </Tooltip>
                ))}
              </SimpleGrid>
            </Stack>
          )}
        </>
      )}

      <ModalActions withCancelButton={false} isBusy={isUploading}>
        <Button
          disabled={isUploading}
          onClick={() => modalContext?.closeModal(uploadedImages.length > 0)}
        >
          {t("button.close")}
        </Button>
      </ModalActions>
    </Stack>
  );
}
