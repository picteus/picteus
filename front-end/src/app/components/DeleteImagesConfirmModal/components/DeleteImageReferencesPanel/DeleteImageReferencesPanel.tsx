import { type ReactElement, useMemo } from "react";
import { Box, Flex, Loader, Stack, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { MAX_PREVIEWED_REFERENCE_JOBS, useGenerationJobsByIds, useImageSummariesByIds } from "app/hooks";
import GenerationJobIdentity from "../../../GenerationJobIdentity/GenerationJobIdentity.tsx";
import ImageIdentity from "../../../ImageIdentity/ImageIdentity.tsx";


const MAX_PREVIEWED_REFERENCE_IMAGES = 5;
const EMPTY_IDS: readonly string[] = [];

type DeleteImageReferencesPanelPropsType =
  {
    readonly derivedImageIds: readonly string[];
    readonly childImageCount: number;
    readonly generationJobIds: readonly string[];
    readonly isExpanded: boolean;
  };

export default function DeleteImageReferencesPanel({
  derivedImageIds,
  childImageCount,
  generationJobIds,
  isExpanded
}: DeleteImageReferencesPanelPropsType): ReactElement
{
  const [ t ] = useTranslation();

  const fetchedDerivedImageIds = useMemo<readonly string[]>(
    () => (isExpanded === true ? derivedImageIds.slice(0, MAX_PREVIEWED_REFERENCE_IMAGES) : EMPTY_IDS),
    [ derivedImageIds, isExpanded ]
  );

  const {
    summaries: derivedSummaries,
    isLoading: isLoadingDerivedImages
  } = useImageSummariesByIds(fetchedDerivedImageIds, {
    scope: "deleteImagesReferences"
  });

  const {
    jobs: referencedJobs,
    isLoading: isLoadingJobs
  } = useGenerationJobsByIds(generationJobIds, isExpanded);

  const overflowImageCount = Math.max(0, derivedImageIds.length - MAX_PREVIEWED_REFERENCE_IMAGES);
  const overflowJobCount = Math.max(0, generationJobIds.length - MAX_PREVIEWED_REFERENCE_JOBS);

  return (
    <Box
      miw={0}
      px="sm"
      py="xs"
      bg="light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-6))"
    >
      <Stack gap="sm" miw={0}>
        {derivedImageIds.length > 0 && (
          <Stack gap={6} miw={0}>
            <Stack gap={2}>
              <Text size="xs" fw={500} c="dimmed">
                {t("commands.deleteImagesModal.tooltip.derivedImages", { count: derivedImageIds.length })}
              </Text>
              {childImageCount > 0 && (
                <Text size="xs" c="dimmed">
                  {t("commands.deleteImagesModal.tooltip.parentLinkCleared")}
                </Text>
              )}
            </Stack>
            {isLoadingDerivedImages === true ? (
              <Flex align="center" gap="xs">
                <Loader size="xs"/>
              </Flex>
            ) : derivedSummaries.length > 0 ? (
              <Stack gap={6} miw={0}>
                {derivedSummaries.map(derivedImage => (
                  <ImageIdentity
                    key={derivedImage.id}
                    image={derivedImage}
                    size="sm"
                    withNameTooltip={true}
                  />
                ))}
                {overflowImageCount > 0 && (
                  <Text size="xs" c="dimmed">
                    {t("commands.deleteImagesModal.moreDerivedImages", { count: overflowImageCount })}
                  </Text>
                )}
              </Stack>
            ) : null}
          </Stack>
        )}

        {generationJobIds.length > 0 && (
          <Stack gap={6} miw={0}>
            <Text size="xs" fw={500} c="dimmed">
              {t("commands.deleteImagesModal.tooltip.generationJobs", { count: generationJobIds.length })}
            </Text>
            {isLoadingJobs === true && referencedJobs.length === 0 ? (
              <Flex align="center" gap="xs">
                <Loader size="xs"/>
              </Flex>
            ) : (
              <Stack gap={6} miw={0}>
                {referencedJobs.map(job => (
                  <GenerationJobIdentity
                    key={job.id}
                    job={job}
                    size="sm"
                    withModality={true}
                    withDate={true}
                    withStatus={true}
                  />
                ))}
                {overflowJobCount > 0 && (
                  <Text size="xs" c="dimmed">
                    {t("commands.deleteImagesModal.moreGenerationJobs", { count: overflowJobCount })}
                  </Text>
                )}
              </Stack>
            )}
          </Stack>
        )}
      </Stack>
    </Box>
  );
}
