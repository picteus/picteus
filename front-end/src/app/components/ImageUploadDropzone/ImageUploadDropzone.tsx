import { type ReactElement, useCallback, useMemo, useState } from "react";
import { Alert, Button, Group, Loader, Stack, Text } from "@mantine/core";
import { Dropzone, type FileRejection } from "@mantine/dropzone";
import { IconAlertCircle, IconUpload, IconX } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { ImageFormat, ImageMaximumBinaryWeightInBytes } from "@picteus/ws-client";

import { formatFileSize } from "utils";
import { type UploadImageErrorType } from "app/hooks";
import { ImageService } from "app/services";

import Common from "../Common/Common.ts";


const DROPZONE_ICON_SIZE = 28;
const MAXIMUM_IMAGE_FILE_SIZE_BYTES = Object.values(ImageMaximumBinaryWeightInBytes)[0];
const MAXIMUM_IMAGE_FILE_SIZE_LABEL = formatFileSize(MAXIMUM_IMAGE_FILE_SIZE_BYTES);
const ALL_SUPPORTED_IMAGE_FORMATS: readonly ImageFormat[] = Object.values(ImageFormat);

function computeImageMimeType(format: ImageFormat): string
{
  return `image/${format.toLowerCase()}`;
}

type ImageUploadDropzonePropsType =
  {
    readonly acceptedFormats?: readonly ImageFormat[];
    readonly isSingle?: boolean;
    readonly maximumFiles?: number;
    readonly isDisabled?: boolean;
    readonly isUploading?: boolean;
    readonly isMaximumReached?: boolean;
    readonly completedCount?: number;
    readonly totalCount?: number;
    readonly uploadErrors?: readonly UploadImageErrorType[];
    readonly onClearUploadErrors?: () => void;
    readonly onDropFiles: (files: readonly File[]) => void;
  };

export default function ImageUploadDropzone({
  acceptedFormats,
  isSingle = false,
  maximumFiles,
  isDisabled = false,
  isUploading = false,
  isMaximumReached = false,
  completedCount = 0,
  totalCount = 0,
  uploadErrors = [],
  onClearUploadErrors,
  onDropFiles
}: ImageUploadDropzonePropsType): ReactElement
{
  const [ t ] = useTranslation();
  const [ rejectionMessage, setRejectionMessage ] = useState<string>();

  const resolvedFormats = acceptedFormats !== undefined && acceptedFormats.length > 0
    ? acceptedFormats
    : ALL_SUPPORTED_IMAGE_FORMATS;
  const acceptedMimeTypes = useMemo<string[]>(
    () => resolvedFormats.map(computeImageMimeType),
    [ resolvedFormats ]
  );
  const acceptedFormatsLabel = ImageService.formatAcceptedFormatsList(resolvedFormats) ?? "";

  const handleDrop = useCallback((files: File[]): void =>
  {
    setRejectionMessage(undefined);
    onClearUploadErrors?.();
    onDropFiles(files);
  }, [ onClearUploadErrors, onDropFiles ]);

  const handleReject = useCallback((rejections: FileRejection[]): void =>
  {
    onClearUploadErrors?.();
    const firstErrorCode = rejections[0]?.errors[0]?.code;
    if (firstErrorCode === "file-too-large")
    {
      setRejectionMessage(t("imageUpload.errorTooLarge", { maximumSize: MAXIMUM_IMAGE_FILE_SIZE_LABEL }));
      return;
    }
    if (firstErrorCode === "file-invalid-type")
    {
      setRejectionMessage(t("imageUpload.errorInvalidType", { formats: acceptedFormatsLabel }));
      return;
    }
    if (firstErrorCode === "too-many-files")
    {
      setRejectionMessage(t("imageUpload.errorTooManyFiles", { maximum: maximumFiles ?? 1 }));
      return;
    }
    setRejectionMessage(t("imageUpload.errorRejectedGeneric"));
  }, [ acceptedFormatsLabel, maximumFiles, onClearUploadErrors, t ]);

  const isEffectiveDisabled = isDisabled === true || isUploading === true || isMaximumReached === true;

  return (
    <Stack gap="md">
      <Dropzone
        radius="md"
        p="lg"
        accept={acceptedMimeTypes}
        maxSize={MAXIMUM_IMAGE_FILE_SIZE_BYTES}
        multiple={isSingle === false}
        maxFiles={maximumFiles}
        disabled={isEffectiveDisabled}
        loading={isUploading}
        onDrop={handleDrop}
        onReject={handleReject}
      >
        <Stack align="center" justify="center" gap="xs" style={{ pointerEvents: "none" }}>
          <Dropzone.Accept>
            <IconUpload size={DROPZONE_ICON_SIZE} stroke={Common.IconStrokeSize} color="var(--mantine-color-blue-6)"/>
          </Dropzone.Accept>
          <Dropzone.Reject>
            <IconX size={DROPZONE_ICON_SIZE} stroke={Common.IconStrokeSize} color="var(--mantine-color-red-6)"/>
          </Dropzone.Reject>
          <Dropzone.Idle>
            <IconUpload size={DROPZONE_ICON_SIZE} stroke={Common.IconStrokeSize} color="var(--mantine-color-dimmed)"/>
          </Dropzone.Idle>

          <Text size="sm" fw={500} ta="center">
            {isMaximumReached === true
              ? t("imageUpload.maximumReachedTitle")
              : (isSingle === true
                ? t("imageUpload.dragAndDropSingle")
                : t("imageUpload.dragAndDropMultiple"))}
          </Text>
          {isMaximumReached === false && (
            <Button variant="default" size="xs" disabled={isEffectiveDisabled} style={{ pointerEvents: "all" }}>
              {isSingle === true
                ? t("imageUpload.selectFile")
                : t("imageUpload.selectFiles")}
            </Button>
          )}
          <Text size="xs" c="dimmed" ta="center">
            {t("imageUpload.acceptedFormatsHint", {
              formats: acceptedFormatsLabel,
              maximumSize: MAXIMUM_IMAGE_FILE_SIZE_LABEL
            })}
          </Text>
        </Stack>
      </Dropzone>

      {isUploading === true && totalCount > 0 && (
        <Group gap="xs" align="center">
          <Loader size="xs"/>
          <Text size="xs" c="dimmed">
            {t("imageUpload.uploadingProgress", {
              completed: Math.min(completedCount + 1, totalCount),
              total: totalCount
            })}
          </Text>
        </Group>
      )}

      {rejectionMessage !== undefined && (
        <Alert
          color="red"
          variant="light"
          withCloseButton
          icon={<IconAlertCircle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
          onClose={() => setRejectionMessage(undefined)}
        >
          <Text size="xs">
            {rejectionMessage}
          </Text>
        </Alert>
      )}

      {uploadErrors.length > 0 && (
        <Alert
          color="red"
          variant="light"
          withCloseButton
          title={t("imageUpload.uploadFailedTitle", { count: uploadErrors.length })}
          icon={<IconAlertCircle size={Common.IconSmallSize} stroke={Common.IconStrokeSize}/>}
          onClose={onClearUploadErrors}
        >
          <Stack gap={2}>
            {uploadErrors.map((uploadError, index) => (
              <Text key={`${uploadError.fileName}-${index}`} size="xs">
                {`${uploadError.fileName}: ${uploadError.message}`}
              </Text>
            ))}
          </Stack>
        </Alert>
      )}
    </Stack>
  );
}
