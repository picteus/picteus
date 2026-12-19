import { ReactElement, useMemo } from "react";
import { Center, Loader, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { SearchImageSummaryResult } from "@picteus/ws-client";

import { useImageSummariesByIds } from "app/hooks";
import { queryKeys } from "app/query";
import { ImageService, StorageService } from "app/services";
import {
  buildLibraryNewestFirstSearchFilter,
  buildPickerConstraintsKey,
  type ImagePickerConstraintsType,
  isSingleImageSelection,
  resolveEmptyStateForConstraints
} from "../../ImagePickerUtils.ts";
import EmptyStateBox from "../../../EmptyStateBox/EmptyStateBox.tsx";
import ImagePickerGrid from "../ImagePickerGrid/ImagePickerGrid.tsx";


type RecentImagesPickerTabPropsType = {
  readonly selectedIds: readonly string[];
  readonly constraints?: ImagePickerConstraintsType;
  readonly onToggle: (imageId: string) => void;
};

const LIBRARY_FALLBACK_LIMIT = 60;

export default function RecentImagesPickerTab({
  selectedIds,
  constraints,
  onToggle
}: RecentImagesPickerTabPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const recentIds = useMemo<string[]>(() => StorageService.getRecentImageIds(), []);
  const withTags = constraints?.withTags;
  const acceptedFormats = constraints?.acceptedFormats;
  const constraintsKey = buildPickerConstraintsKey(constraints);
  const isSingle = isSingleImageSelection(constraints?.countRange);

  const { summaries: orderedRecentImages, isLoading: isRecentLoading } = useImageSummariesByIds(recentIds, {
    scope: "recent",
    withTags,
    acceptedFormats
  });

  const shouldUseFallback = recentIds.length === 0 || (isRecentLoading === false && orderedRecentImages.length === 0);

  const { data: libraryResult, isLoading: isLibraryLoading } = useQuery<SearchImageSummaryResult, Error>({
    queryKey: queryKeys.images.pickerSummaries("libraryNewest", constraintsKey),
    queryFn: (): Promise<SearchImageSummaryResult> =>
    {
      return ImageService.searchSummaries({
        filter: buildLibraryNewestFirstSearchFilter(constraints),
        range: { take: LIBRARY_FALLBACK_LIMIT }
      });
    },
    enabled: shouldUseFallback
  });

  if (isRecentLoading === true || (shouldUseFallback === true && isLibraryLoading === true))
  {
    return (
      <Center flex={1} mih={240}>
        <Loader size="sm"/>
      </Center>
    );
  }

  const displayedImages = shouldUseFallback === true
    ? (libraryResult?.items ?? [])
    : orderedRecentImages;

  if (displayedImages.length === 0)
  {
    const constraintEmptyState = resolveEmptyStateForConstraints(constraints, "library", t);
    return (
      <EmptyStateBox
        minHeight={200}
        title={constraintEmptyState?.title ?? t("imagePicker.emptyLibraryTitle")}
        description={constraintEmptyState?.description ?? t("imagePicker.emptyLibraryDescription")}
      />
    );
  }

  const caption = shouldUseFallback === true
    ? t("imagePicker.recentFallbackCaption")
    : (isSingle === true
      ? t("imagePicker.recentCaptionSingle")
      : t("imagePicker.recentCaptionMultiple"));

  return (
    <Stack gap="sm">
      <Text size="xs" c="dimmed">
        {caption}
      </Text>
      <ImagePickerGrid
        images={displayedImages}
        selectedIds={selectedIds}
        countRange={constraints?.countRange}
        onToggle={onToggle}
      />
    </Stack>
  );
}
