import { type ReactElement, useMemo, useState } from "react";
import { Box, Collapse, Divider, Flex, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { type ImageOrSummary } from "types";
import { type ImageReferencesAssessmentType } from "app/hooks";
import Common from "../../../Common/Common.ts";
import ImageIdentity from "../../../ImageIdentity/ImageIdentity.tsx";
import StatusPill from "../../../StatusPill/StatusPill.tsx";
import DeleteImageReferencesPanel from "../DeleteImageReferencesPanel/DeleteImageReferencesPanel.tsx";


const TOOLTIP_MAX_WIDTH = 300;
const CHEVRON_ICON_SIZE = 14;

type DeleteImageReferenceRowPropsType =
  {
    readonly image: ImageOrSummary;
    readonly assessment: ImageReferencesAssessmentType | undefined;
    readonly selectedImageIdSet: ReadonlySet<string>;
    readonly isExpandedByDefault: boolean;
  };

type ResolvedReferenceDetailsType =
  {
    readonly derivedImageIds: readonly string[];
    readonly childImageCount: number;
    readonly generationJobIds: readonly string[];
    readonly hasReferences: boolean;
  };

type ReferenceStatusBadgeType =
  {
    readonly label: string;
    readonly color: string;
    readonly isLoading?: boolean;
    readonly tooltipLines: readonly string[];
  };

export default function DeleteImageReferenceRow({
  image,
  assessment,
  selectedImageIdSet,
  isExpandedByDefault
}: DeleteImageReferenceRowPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const [ isExpanded, setIsExpanded ] = useState<boolean>(isExpandedByDefault);

  const referenceDetails = useMemo<ResolvedReferenceDetailsType>(() =>
  {
    if (assessment === undefined || assessment.isLoading === true || assessment.isError === true || assessment.references === undefined)
    {
      return {
        derivedImageIds: [],
        childImageCount: 0,
        generationJobIds: [],
        hasReferences: false
      };
    }

    const externalChildImageIds = assessment.references.childImageIds.filter(
      childImageId => selectedImageIdSet.has(childImageId) === false
    );
    const externalRecipeReferencingImageIds = assessment.references.recipeReferencingImageIds.filter(
      referencingImageId => selectedImageIdSet.has(referencingImageId) === false
    );
    const derivedImageIds = Array.from(
      new Set<string>(
        [
          ...externalChildImageIds,
          ...externalRecipeReferencingImageIds
        ]
      )
    );
    const generationJobIds = assessment.references.generationJobIds;

    return {
      derivedImageIds,
      childImageCount: externalChildImageIds.length,
      generationJobIds,
      hasReferences: derivedImageIds.length > 0 || generationJobIds.length > 0
    };
  }, [ assessment, selectedImageIdSet ]);

  function computeStatusBadge(): ReferenceStatusBadgeType
  {
    if (assessment === undefined || assessment.isLoading === true)
    {
      return {
        label: t("commands.deleteImagesModal.status.checking"),
        color: "gray",
        isLoading: true,
        tooltipLines: []
      };
    }

    if (assessment.isError === true || assessment.references === undefined)
    {
      return {
        label: t("commands.deleteImagesModal.status.unavailable"),
        color: "gray",
        tooltipLines: []
      };
    }

    if (referenceDetails.hasReferences === false)
    {
      return {
        label: t("commands.deleteImagesModal.status.noReferences"),
        color: "green",
        tooltipLines: []
      };
    }

    const tooltipLines: string[] = [];
    if (referenceDetails.derivedImageIds.length > 0)
    {
      tooltipLines.push(t("commands.deleteImagesModal.tooltip.derivedImages", { count: referenceDetails.derivedImageIds.length }));
    }
    if (referenceDetails.childImageCount > 0)
    {
      tooltipLines.push(t("commands.deleteImagesModal.tooltip.parentLinkCleared"));
    }
    if (referenceDetails.generationJobIds.length > 0)
    {
      tooltipLines.push(t("commands.deleteImagesModal.tooltip.generationJobs", { count: referenceDetails.generationJobIds.length }));
    }

    return {
      label: t("commands.deleteImagesModal.status.referenced"),
      color: "orange",
      tooltipLines
    };
  }

  const statusBadge = computeStatusBadge();
  const isPanelVisible = referenceDetails.hasReferences === true && isExpanded === true;
  const ChevronIcon = isPanelVisible === true ? IconChevronDown : IconChevronRight;

  const statusIndicator = referenceDetails.hasReferences === true ? (
    <Flex align="center" gap={4} flex="0 0 auto">
      <StatusPill
        label={statusBadge.label}
        color={statusBadge.color}
      />
      <ChevronIcon size={CHEVRON_ICON_SIZE} stroke={Common.IconStrokeSize}/>
    </Flex>
  ) : (
    <Box flex="0 0 auto">
      <StatusPill
        label={statusBadge.label}
        color={statusBadge.color}
        isLoading={statusBadge.isLoading}
      />
    </Box>
  );

  const rowContent = (
    <Flex align="center" justify="space-between" gap="sm" px="sm" py="xs" miw={0}>
      <ImageIdentity image={image} size="sm" withNameTooltip={true}/>
      {statusBadge.tooltipLines.length > 0 ? (
        <Tooltip
          disabled={isPanelVisible === true}
          multiline={true}
          maw={TOOLTIP_MAX_WIDTH}
          withArrow={true}
          label={
            <Stack gap={2}>
              {statusBadge.tooltipLines.map((line, lineIndex) => (
                <Text key={lineIndex} size="xs">
                  {line}
                </Text>
              ))}
            </Stack>
          }
        >
          {statusIndicator}
        </Tooltip>
      ) : (
        statusIndicator
      )}
    </Flex>
  );

  return (
    <Box miw={0}>
      {referenceDetails.hasReferences === true ? (
        <UnstyledButton
          type="button"
          w="100%"
          ta="left"
          display="block"
          onClick={() => setIsExpanded(previous => !previous)}
        >
          {rowContent}
        </UnstyledButton>
      ) : (
        rowContent
      )}
      {referenceDetails.hasReferences === true && (
        <Collapse expanded={isPanelVisible}>
          <Divider/>
          <DeleteImageReferencesPanel
            derivedImageIds={referenceDetails.derivedImageIds}
            childImageCount={referenceDetails.childImageCount}
            generationJobIds={referenceDetails.generationJobIds}
            isExpanded={isPanelVisible}
          />
        </Collapse>
      )}
    </Box>
  );
}
