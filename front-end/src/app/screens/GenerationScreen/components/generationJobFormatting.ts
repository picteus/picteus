import { type TFunction } from "i18next";

import { Extension, GenerationJob, GenerationJobStatus, GenerationJobUsage, ImageSummary } from "@picteus/ws-client";

import { GenerationsSortCriterionType, GenerationsStatusScopeType } from "types";
import { GenerationService } from "app/services";


const MILLISECONDS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;

export type GenerationJobActionHandlersType =
  {
    readonly onRerun: (job: GenerationJob) => void;
    readonly onOpenInDesk: (job: GenerationJob, outputSummaries: readonly ImageSummary[]) => void;
    readonly onCancel: (jobId: string) => void;
    readonly onRetry: (jobId: string) => void;
    readonly onDelete: (job: GenerationJob) => void;
  };

export type GenerationJobEntryPropsType = GenerationJobActionHandlersType &
  {
    readonly job: GenerationJob;
    readonly extension?: Extension;
    readonly extensionName: string;
    readonly outputSummaries: readonly ImageSummary[];
    readonly hasGenerationModels: boolean;
    readonly onOpenImageDetail: (image: ImageSummary, images: readonly ImageSummary[]) => void;
  };

export type GenerationJobsCollectionPropsType = GenerationJobActionHandlersType &
  {
    readonly jobs: readonly GenerationJob[];
    readonly extensionsById: ReadonlyMap<string, Extension>;
    readonly outputSummariesById: ReadonlyMap<string, ImageSummary>;
    readonly hasGenerationModels: boolean;
    readonly onOpenImageDetail: (image: ImageSummary, images: readonly ImageSummary[]) => void;
  };

const JOB_STATUS_SORT_ORDER: Readonly<Record<GenerationJobStatus, number>> = {
  [GenerationJobStatus.Running]: 0,
  [GenerationJobStatus.Polling]: 1,
  [GenerationJobStatus.Queued]: 2,
  [GenerationJobStatus.Cancelling]: 3,
  [GenerationJobStatus.Completed]: 4,
  [GenerationJobStatus.Failed]: 5,
  [GenerationJobStatus.Cancelled]: 6
};

export function formatDuration(durationMilliseconds: number, translate: TFunction): string
{
  const totalSeconds = durationMilliseconds / MILLISECONDS_PER_SECOND;
  if (totalSeconds < SECONDS_PER_MINUTE)
  {
    return translate("generation.catalog.usageDurationSeconds", {
      seconds: totalSeconds.toFixed(1)
    });
  }

  const roundedSeconds = Math.round(totalSeconds);
  const minutes = Math.floor(roundedSeconds / SECONDS_PER_MINUTE);
  const seconds = roundedSeconds % SECONDS_PER_MINUTE;
  return translate("generation.catalog.usageDurationMinutes", { minutes, seconds });
}

export function formatSpendMetrics(
  usage: GenerationJobUsage | undefined,
  translate: TFunction
): string[]
{
  if (usage === undefined)
  {
    return [];
  }

  const metrics: string[] = [];
  if (usage.cost !== undefined)
  {
    metrics.push(
      translate("generation.catalog.usageCost", {
        cost: usage.cost,
        currency: usage.currency ?? ""
      }).trim()
    );
  }
  if (usage.credits !== undefined)
  {
    metrics.push(translate("generation.catalog.usageCredits", { credits: usage.credits }));
  }
  if (usage.inputTokens !== undefined || usage.outputTokens !== undefined)
  {
    metrics.push(
      translate("generation.catalog.usageTokens", {
        input: usage.inputTokens ?? 0,
        output: usage.outputTokens ?? 0
      })
    );
  }
  return metrics;
}

export function formatUsageMetrics(
  usage: GenerationJobUsage | undefined,
  translate: TFunction
): string[]
{
  if (usage === undefined)
  {
    return [];
  }

  const metrics: string[] = [];
  if (usage.durationMilliseconds !== undefined)
  {
    metrics.push(formatDuration(usage.durationMilliseconds, translate));
  }
  return [ ...metrics, ...formatSpendMetrics(usage, translate) ];
}

export function formatJobProgressMessage(job: GenerationJob, translate: TFunction): string
{
  if (job.progress?.message !== undefined && job.progress.message.length > 0)
  {
    return job.progress.message;
  }
  return translate("generation.stage.inProgressFallback");
}

export function formatJobErrorSummary(job: GenerationJob, translate: TFunction): string
{
  if (job.error?.message !== undefined && job.error.message.length > 0)
  {
    return job.error.message;
  }
  if (job.error !== undefined)
  {
    return translate(GenerationService.getErrorCodeTranslationKey(job.error.code));
  }
  return translate("generation.status.failed");
}

export function resolveExtensionDisplayName(
  extensionId: string,
  extensionsById: ReadonlyMap<string, Extension>
): string
{
  return extensionsById.get(extensionId)?.manifest.name ?? extensionId;
}

export function resolveJobOutputSummaries(
  job: GenerationJob,
  summariesById: ReadonlyMap<string, ImageSummary>
): ImageSummary[]
{
  if (job.status !== GenerationJobStatus.Completed)
  {
    return [];
  }

  const summaries: ImageSummary[] = [];
  for (const imageId of GenerationService.extractOutputImageIds(job))
  {
    const summary = summariesById.get(imageId);
    if (summary !== undefined)
    {
      summaries.push(summary);
    }
  }
  return summaries;
}

export function matchesGenerationStatusScope(
  job: GenerationJob,
  statusScope: GenerationsStatusScopeType
): boolean
{
  switch (statusScope)
  {
    case "all":
      return true;
    case "active":
      return GenerationService.isActiveJobStatus(job.status);
    case "completed":
      return job.status === GenerationJobStatus.Completed;
    case "failed":
      return job.status === GenerationJobStatus.Failed;
    case "cancelled":
      return job.status === GenerationJobStatus.Cancelled;
  }
}

export function matchesGenerationSearch(
  job: GenerationJob,
  normalizedQuery: string,
  extensionsById: ReadonlyMap<string, Extension>
): boolean
{
  if (normalizedQuery.length === 0)
  {
    return true;
  }

  const extensionName = resolveExtensionDisplayName(job.extensionId, extensionsById);
  return job.aiModelName.toLowerCase().includes(normalizedQuery) === true
    || job.aiModelTechnicalId.toLowerCase().includes(normalizedQuery) === true
    || extensionName.toLowerCase().includes(normalizedQuery) === true
    || (job.prompt?.toLowerCase().includes(normalizedQuery) ?? false);
}

export function compareGenerationJobs(
  firstJob: GenerationJob,
  secondJob: GenerationJob,
  sortCriterion: GenerationsSortCriterionType,
  isSortAscending: boolean
): number
{
  const direction = isSortAscending === true ? 1 : -1;

  switch (sortCriterion)
  {
    case "createdOn":
      return direction * (firstJob.creationDate - secondJob.creationDate);

    case "model":
    {
      const nameComparison = firstJob.aiModelName.localeCompare(secondJob.aiModelName);
      if (nameComparison !== 0)
      {
        return direction * nameComparison;
      }
      return secondJob.creationDate - firstJob.creationDate;
    }

    case "duration":
    {
      const firstDuration = firstJob.usage?.durationMilliseconds;
      const secondDuration = secondJob.usage?.durationMilliseconds;
      if (firstDuration === undefined && secondDuration === undefined)
      {
        return secondJob.creationDate - firstJob.creationDate;
      }
      if (firstDuration === undefined)
      {
        return 1;
      }
      if (secondDuration === undefined)
      {
        return -1;
      }
      if (firstDuration !== secondDuration)
      {
        return direction * (firstDuration - secondDuration);
      }
      return secondJob.creationDate - firstJob.creationDate;
    }

    case "status":
    {
      const statusComparison = (JOB_STATUS_SORT_ORDER[firstJob.status] ?? Number.MAX_SAFE_INTEGER)
        - (JOB_STATUS_SORT_ORDER[secondJob.status] ?? Number.MAX_SAFE_INTEGER);
      if (statusComparison !== 0)
      {
        return direction * statusComparison;
      }
      return secondJob.creationDate - firstJob.creationDate;
    }
  }
}
