import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { type Image, ResponseError } from "@picteus/ws-client";

import { queryKeys } from "app/query";
import { RepositoriesService, StorageService } from "app/services";


export type UploadImageErrorType =
  {
    readonly fileName: string;
    readonly message: string;
  };

type UseUploadImagesToRepositoryResultType =
  {
    readonly isUploading: boolean;
    readonly completedCount: number;
    readonly totalCount: number;
    readonly errors: readonly UploadImageErrorType[];
    readonly uploadFiles: (
      repositoryId: string,
      files: readonly File[],
      onImageUploaded?: (image: Image) => void
    ) => Promise<Image[]>;
    readonly clearErrors: () => void;
  };

const ILLEGAL_FILE_NAME_CHARACTERS_REGEX = /[<>:,?"*|/\\]+/g;

function extractNameWithoutExtension(fileName: string): string | undefined
{
  const lastDotIndex = fileName.lastIndexOf(".");
  const rawStem = lastDotIndex > 0 ? fileName.slice(0, lastDotIndex) : fileName;
  const sanitizedStem = rawStem.replace(ILLEGAL_FILE_NAME_CHARACTERS_REGEX, "_").trim();
  return sanitizedStem.length > 0 ? sanitizedStem : undefined;
}

async function extractUploadErrorMessage(error: unknown): Promise<string>
{
  if (error instanceof ResponseError)
  {
    try
    {
      const payload = await error.response.json() as { readonly message?: unknown };
      if (typeof payload?.message === "string" && payload.message.length > 0)
      {
        return payload.message;
      }
    }
    catch
    {
      // Falls through to the generic error message when the response body is not JSON.
    }
  }
  if (error instanceof Error && error.message.length > 0)
  {
    return error.message;
  }
  return String(error);
}

export default function useUploadImagesToRepository(): UseUploadImagesToRepositoryResultType
{
  const queryClient = useQueryClient();
  const [ isUploading, setIsUploading ] = useState<boolean>(false);
  const [ completedCount, setCompletedCount ] = useState<number>(0);
  const [ totalCount, setTotalCount ] = useState<number>(0);
  const [ errors, setErrors ] = useState<UploadImageErrorType[]>([]);

  const clearErrors = useCallback((): void =>
  {
    setErrors([]);
  }, []);

  const uploadFiles = useCallback(async (
    repositoryId: string,
    files: readonly File[],
    onImageUploaded?: (image: Image) => void
  ): Promise<Image[]> =>
  {
    if (files.length === 0)
    {
      return [];
    }

    setIsUploading(true);
    setCompletedCount(0);
    setTotalCount(files.length);
    setErrors([]);

    const uploadedImages: Image[] = [];
    const batchErrors: UploadImageErrorType[] = [];

    try
    {
      for (let index = 0; index < files.length; index++)
      {
        const file = files[index];
        try
        {
          const uploadedImage = await RepositoriesService.storeImage({
            repositoryId,
            file,
            nameWithoutExtension: extractNameWithoutExtension(file.name)
          });
          StorageService.addRecentImageId(uploadedImage.id);
          uploadedImages.push(uploadedImage);
          onImageUploaded?.(uploadedImage);
        }
        catch (error: unknown)
        {
          batchErrors.push({
            fileName: file.name,
            message: await extractUploadErrorMessage(error)
          });
        }
        setCompletedCount(index + 1);
      }

      if (batchErrors.length > 0)
      {
        setErrors(batchErrors);
      }

      if (uploadedImages.length > 0)
      {
        void queryClient.invalidateQueries({ queryKey: queryKeys.images.all });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.repositorySummaries(repositoryId) });
      }
    }
    finally
    {
      setIsUploading(false);
    }

    return uploadedImages;
  }, [ queryClient ]);

  return {
    isUploading,
    completedCount,
    totalCount,
    errors,
    uploadFiles,
    clearErrors
  };
}
