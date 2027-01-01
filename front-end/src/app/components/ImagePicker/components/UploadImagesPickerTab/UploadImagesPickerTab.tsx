import { type ReactElement, useCallback, useState } from "react";
import { Box, Center, Group, Loader, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type Image } from "@picteus/ws-client";

import { useUploadDestinationRepository, useUploadImagesToRepository } from "app/hooks";
import { RepositoriesService } from "app/services";

import EmptyStateBox from "../../../EmptyStateBox/EmptyStateBox.tsx";
import ImageUploadDropzone from "../../../ImageUploadDropzone/ImageUploadDropzone.tsx";
import RepositorySelect from "../../../RepositorySelect/RepositorySelect.tsx";
import {
  type ImagePickerConstraintsType,
  isMaximumSelectionReached,
  isSingleImageSelection
} from "../../ImagePickerUtils.ts";
import ImagePickerGrid from "../ImagePickerGrid/ImagePickerGrid.tsx";


type UploadImagesPickerTabPropsType =
  {
    readonly selectedIds: readonly string[];
    readonly constraints?: ImagePickerConstraintsType;
    readonly onToggle: (imageId: string) => void;
    readonly onSelectMany: (imageIds: readonly string[]) => void;
  };

export default function UploadImagesPickerTab({
  selectedIds,
  constraints,
  onToggle,
  onSelectMany
}: UploadImagesPickerTabPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const {
    eligibleRepositories,
    isLoading: isRepositoriesLoading,
    effectiveRepositoryId,
    handleRepositoryChange
  } = useUploadDestinationRepository();
  const {
    isUploading,
    completedCount,
    totalCount,
    errors: uploadErrors,
    uploadFiles,
    clearErrors: clearUploadErrors
  } = useUploadImagesToRepository();

  const [ uploadedImages, setUploadedImages ] = useState<Image[]>([]);

  const countRange = constraints?.countRange;
  const isSingle = isSingleImageSelection(countRange);
  const isMaximumReached = isMaximumSelectionReached(countRange, selectedIds.length);
  const remainingSlots = isSingle === false && countRange?.maximum !== undefined
    ? Math.max(0, countRange.maximum - selectedIds.length)
    : undefined;
  const maximumFiles = isSingle === true ? 1 : remainingSlots;

  const handleDropFiles = useCallback((files: readonly File[]): void =>
  {
    if (effectiveRepositoryId === null || isUploading === true || isMaximumReached === true)
    {
      return;
    }

    const filesToUpload = maximumFiles !== undefined ? files.slice(0, maximumFiles) : files;
    if (filesToUpload.length === 0)
    {
      return;
    }

    void uploadFiles(effectiveRepositoryId, filesToUpload, uploadedImage =>
    {
      setUploadedImages(previousImages => [ uploadedImage, ...previousImages ]);
      if (isSingle === true)
      {
        onToggle(uploadedImage.id);
      }
      else
      {
        onSelectMany([ uploadedImage.id ]);
      }
    });
  }, [
    effectiveRepositoryId,
    isMaximumReached,
    isSingle,
    isUploading,
    maximumFiles,
    onSelectMany,
    onToggle,
    uploadFiles
  ]);

  if (isRepositoriesLoading === true)
  {
    return (
      <Center flex={1} mih={240}>
        <Loader size="sm"/>
      </Center>
    );
  }

  if (eligibleRepositories.length === 0)
  {
    return (
      <EmptyStateBox
        minHeight={200}
        title={t("imageUpload.noRepositoriesTitle")}
        description={t("imageUpload.noRepositoriesDescription")}
      />
    );
  }

  return (
    <Stack gap="md">
      <Group align="flex-end" gap="md" wrap="wrap">
        <Box miw={240} maw={320} flex="1 1 260px">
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
        <Text size="xs" c="dimmed" flex="1 1 220px" pb={6}>
          {t("imageUpload.savedImmediatelyHint")}
        </Text>
      </Group>

      <ImageUploadDropzone
        acceptedFormats={constraints?.acceptedFormats}
        isSingle={isSingle}
        maximumFiles={maximumFiles}
        isDisabled={effectiveRepositoryId === null}
        isUploading={isUploading}
        isMaximumReached={isMaximumReached}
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
          <ImagePickerGrid
            images={uploadedImages}
            selectedIds={selectedIds}
            countRange={countRange}
            onToggle={onToggle}
          />
        </Stack>
      )}
    </Stack>
  );
}
