import { useMemo } from "react";
import {
  QueryClient,
  useMutation,
  UseMutationResult,
  useQueries,
  useQuery,
  useQueryClient,
  UseQueryResult
} from "@tanstack/react-query";
import {
  CreateGenerationJob,
  GenerationJob,
  GenerationJobCountsParameters,
  GenerationJobCountsResult,
  GenerationJobSearchParameters,
  GenerationJobSearchResult
} from "@picteus/ws-client";

import { GenerationService } from "app/services";
import { queryKeys } from "app/query";


function computeQueryKeySuffix(parameters?: GenerationJobSearchParameters | GenerationJobCountsParameters): string
{
  if (parameters === undefined)
  {
    return "default";
  }
  return JSON.stringify(parameters);
}

export function useGenerationJobs(
  parameters?: GenerationJobSearchParameters
): UseQueryResult<GenerationJobSearchResult, Error>
{
  const filterKey = computeQueryKeySuffix(parameters);
  return useQuery(
    {
      queryKey: queryKeys.generations.search(filterKey),
      queryFn: (): Promise<GenerationJobSearchResult> =>
      {
        return GenerationService.search(parameters);
      },
      placeholderData: previousData => previousData
    }
  );
}

export function useGenerationJobCounts(
  parameters?: GenerationJobCountsParameters
): UseQueryResult<GenerationJobCountsResult, Error>
{
  const filterKey = computeQueryKeySuffix(parameters);
  return useQuery(
    {
      queryKey: queryKeys.generations.count(filterKey),
      queryFn: (): Promise<GenerationJobCountsResult> =>
      {
        return GenerationService.counts(parameters);
      },
      placeholderData: previousData => previousData
    }
  );
}

export function useGenerationJob(jobId?: string): UseQueryResult<GenerationJob, Error>
{
  return useQuery(
    {
      queryKey: queryKeys.generations.detail(jobId ?? ""),
      queryFn: (): Promise<GenerationJob> =>
      {
        return GenerationService.get(jobId!);
      },
      enabled: jobId !== undefined && jobId.length > 0
    }
  );
}

export const MAX_PREVIEWED_REFERENCE_JOBS = 5;

type UseGenerationJobsByIdsResultType =
  {
    readonly jobs: readonly GenerationJob[];
    readonly isLoading: boolean;
  };

export function useGenerationJobsByIds(
  jobIds: readonly string[],
  isEnabled = true
): UseGenerationJobsByIdsResultType
{
  const targetJobIds = useMemo<string[]>(
    () => (isEnabled === true ? jobIds.slice(0, MAX_PREVIEWED_REFERENCE_JOBS) : []),
    [ isEnabled, jobIds ]
  );

  const queryResults = useQueries(
    {
      queries: targetJobIds.map(jobId => ({
        queryKey: queryKeys.generations.detail(jobId),
        queryFn: (): Promise<GenerationJob> => GenerationService.get(jobId),
        enabled: jobId.length > 0,
        retry: false
      }))
    }
  );

  return useMemo<UseGenerationJobsByIdsResultType>(
    () =>
    {
      const jobs: GenerationJob[] = [];
      let isLoading = false;
      for (const result of queryResults)
      {
        if (result.isLoading === true)
        {
          isLoading = true;
        }
        if (result.data !== undefined)
        {
          jobs.push(result.data);
        }
      }
      return { jobs, isLoading };
    },
    [ queryResults ]
  );
}

function invalidateGenerationQueries(queryClient: QueryClient): void
{
  void queryClient.invalidateQueries({ queryKey: queryKeys.generations.searches });
  void queryClient.invalidateQueries({ queryKey: queryKeys.generations.counts });
}

export function useCreateGenerationJobMutation(): UseMutationResult<GenerationJob, Error, CreateGenerationJob>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (createGenerationJob: CreateGenerationJob): Promise<GenerationJob> =>
      {
        return GenerationService.create(createGenerationJob);
      },
      onSuccess: (createdJob: GenerationJob): void =>
      {
        queryClient.setQueryData(queryKeys.generations.detail(createdJob.id), createdJob);
        invalidateGenerationQueries(queryClient);
      }
    }
  );
}

export function useCancelGenerationJobMutation(): UseMutationResult<GenerationJob, Error, string>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (jobId: string): Promise<GenerationJob> =>
      {
        return GenerationService.cancel(jobId);
      },
      onSuccess: (updatedJob: GenerationJob): void =>
      {
        queryClient.setQueryData(queryKeys.generations.detail(updatedJob.id), updatedJob);
        invalidateGenerationQueries(queryClient);
      }
    }
  );
}

export function useRetryGenerationJobMutation(): UseMutationResult<GenerationJob, Error, string>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (jobId: string): Promise<GenerationJob> =>
      {
        return GenerationService.retry(jobId);
      },
      onSuccess: (retriedJob: GenerationJob): void =>
      {
        queryClient.setQueryData(queryKeys.generations.detail(retriedJob.id), retriedJob);
        invalidateGenerationQueries(queryClient);
      }
    }
  );
}

export function useDeleteGenerationJobMutation(): UseMutationResult<void, Error, string>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (jobId: string): Promise<void> =>
      {
        return GenerationService.delete(jobId);
      },
      onSuccess: (_data, jobId: string): void =>
      {
        queryClient.removeQueries({ queryKey: queryKeys.generations.detail(jobId) });
        invalidateGenerationQueries(queryClient);
      }
    }
  );
}
