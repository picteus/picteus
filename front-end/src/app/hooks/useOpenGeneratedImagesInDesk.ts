import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { type TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import { GenerationJob, ImageSummary, Repository } from "@picteus/ws-client";

import { computeDeskRoute } from "utils";
import { useDeskTabsContext } from "app/context";
import { GenerationService, ImageService } from "app/services";
import { useRepositories } from "app/hooks";
import { Common } from "app/components";


const MAX_ICON_PREVIEW_IMAGES = 4;

export type OpenGeneratedImagesInDeskParametersType =
  {
    readonly job: GenerationJob;
    readonly outputImages: readonly ImageSummary[];
  };

export type OpenGeneratedImagesInDeskFunctionType = (parameters: OpenGeneratedImagesInDeskParametersType) => Promise<void>;

function formatParameterValue(value: unknown): string
{
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
  {
    return String(value);
  }
  return JSON.stringify(value);
}

function buildGenerationDetailsMarkdown(
  job: GenerationJob,
  repositories: readonly Repository[],
  translate: TFunction
): string
{
  const lines: string[] = [
    `- **${translate("generation.deskTab.detailsModel")}**: ${job.aiModelName} (\`${job.aiModelTechnicalId}\`)`,
    `- **${translate("generation.deskTab.detailsModality")}**: ${translate(GenerationService.getModalityTranslationKey(job.modality))}`
  ];

  const trimmedPrompt = job.prompt?.trim();
  if (trimmedPrompt !== undefined && trimmedPrompt.length > 0)
  {
    lines.push(`- **${translate("generation.deskTab.detailsPrompt")}**: ${trimmedPrompt}`);
  }

  lines.push(`- **${translate("generation.deskTab.detailsOutputCount")}**: ${job.outputCount}`);

  if (job.outputFormat !== undefined)
  {
    lines.push(`- **${translate("generation.deskTab.detailsOutputFormat")}**: ${job.outputFormat}`);
  }

  if (job.targetRepositoryId !== undefined)
  {
    const repository = repositories.find(candidate => candidate.id === job.targetRepositoryId);
    const repositoryLabel = repository?.name ?? job.targetRepositoryId;
    lines.push(`- **${translate("generation.deskTab.detailsTargetRepository")}**: ${repositoryLabel}`);
  }

  for (const slot of job.inputSlots ?? [])
  {
    const assetCount = slot.assets.length;
    if (assetCount > 0)
    {
      lines.push(
        `- **${translate("generation.deskTab.detailsInputSlot", { slotId: slot.slotId })}**: ${translate("generation.deskTab.detailsInputImages", { count: assetCount })}`
      );
    }
  }

  const parameterEntries = Object.entries(job.parameters ?? {}).filter(([, value]) => value !== undefined && value !== null && value !== "");
  if (parameterEntries.length > 0)
  {
    lines.push(`- **${translate("generation.deskTab.detailsParameters")}**:`);
    for (const [ key, value ] of parameterEntries)
    {
      lines.push(`  - \`${key}\`: ${formatParameterValue(value)}`);
    }
  }

  return lines.join("\n");
}

export default function useOpenGeneratedImagesInDesk(): OpenGeneratedImagesInDeskFunctionType
{
  const [ t ] = useTranslation();
  const { addTab } = useDeskTabsContext();
  const navigate = useNavigate();
  const { data: repositories = [] } = useRepositories();

  return useCallback(async ({ job, outputImages }: OpenGeneratedImagesInDeskParametersType): Promise<void> =>
  {
    if (outputImages.length === 0)
    {
      return;
    }

    const iconUrls = outputImages.slice(0, MAX_ICON_PREVIEW_IMAGES).map(image => image.url);
    const iconUrl = await ImageService.computeImageUriFromUrls(iconUrls, Common.NotificationIllustrationEdge);
    const icon = { url: iconUrl };

    const title = t("generation.deskTab.title", { count: outputImages.length });
    const subtitle = t("generation.deskTab.subtitle", { count: outputImages.length });
    const trimmedPrompt = job.prompt?.trim();
    const description = trimmedPrompt !== undefined && trimmedPrompt.length > 0 ? trimmedPrompt : "";
    const details = buildGenerationDetailsMarkdown(job, repositories, t);

    const tabId = addTab({
      extensionId: job.extensionId,
      icon,
      label: title,
      header: {
        title,
        subtitle,
        description,
        details,
        icon
      },
      content: {
        kind: "images",
        images: outputImages.map(image => ({ imageId: image.id }))
      }
    }, true);
    navigate(computeDeskRoute(tabId));
  }, [ addTab, navigate, repositories, t ]);
}
