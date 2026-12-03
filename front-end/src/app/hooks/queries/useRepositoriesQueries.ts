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
  ExtensionIdImageEmbeddingName,
  ExtensionImageFeatureName,
  ExtensionImageTag,
  Repository,
  RepositoryActivity,
  RepositoryApiRepositoryCreateRequest,
  RepositoryApiRepositorySetModeRequest,
  RepositoryApiRepositoryUpdateRequest,
  RepositoryMode,
  SearchImageSummaryResult,
  SearchOriginNature,
  SearchSortingProperty
} from "@picteus/ws-client";

import { ImageService, RepositoriesService } from "app/services";
import { queryKeys } from "app/query";


const POLLING_INTERVAL_MILLISECONDS = 20_000;

export function useRepositories(): UseQueryResult<Repository[], Error>
{
  return useQuery(
    {
      queryKey: queryKeys.repositories.list,
      queryFn: (): Promise<Repository[]> =>
      {
        return RepositoriesService.fetchAll();
      }
    }
  );
}

export interface UseRepositoryOptionsType
{

  readonly enabled?: boolean;

}

export function useRepository(
  repositoryId?: string,
  options?: UseRepositoryOptionsType
): UseQueryResult<Repository, Error>
{
  const queryClient = useQueryClient();
  const isEnabled = options?.enabled ?? true;

  return useQuery(
    {
      queryKey: queryKeys.repositories.detail(repositoryId ?? ""),
      queryFn: (): Promise<Repository> => RepositoriesService.get({ id: repositoryId! }),
      enabled: isEnabled,
      initialData: (): Repository | undefined => repositoryId ? queryClient.getQueryData<Repository[]>(queryKeys.repositories.list)?.find(repository => repository.id === repositoryId) : undefined
    }
  );
}

function fetchRepositorySummaries(repositoryId: string, count: number): Promise<SearchImageSummaryResult>
{
  return ImageService.searchSummaries(
    {
      filter: {
        origin: { kind: SearchOriginNature.Repositories, ids: [ repositoryId ] },
        sorting: { property: SearchSortingProperty.UpdateDate, isAscending: false }
      },
      range: { take: count }
    }
  );
}

export function useRepositorySummaries(repositoryId: string, count: number, isEnabled = true): UseQueryResult<SearchImageSummaryResult, Error>
{
  const queryClient = useQueryClient();
  const cachedRepository = queryClient.getQueryData<Repository[]>(queryKeys.repositories.list)?.find(repository => repository.id === repositoryId) ?? queryClient.getQueryData<Repository>(queryKeys.repositories.detail(repositoryId));

  return useQuery(
    {
      queryKey: queryKeys.repositories.summaries(repositoryId, count),
      queryFn: (): Promise<SearchImageSummaryResult> => fetchRepositorySummaries(repositoryId, count),
      enabled: isEnabled && cachedRepository?.mode !== RepositoryMode.Disabled
    }
  );
}

export function useRepositoriesImageCounts(repositories: Repository[]): Record<string, number>
{
  const take = 1;
  const results = useQueries(
    {
      queries: repositories.map((repository) => ({
        queryKey: queryKeys.repositories.summaries(repository.id, take),
        queryFn: (): Promise<SearchImageSummaryResult> => fetchRepositorySummaries(repository.id, take),
        enabled: repository.mode !== RepositoryMode.Disabled
      }))
    }
  );

  return useMemo(
    () =>
    {
      const counts: Record<string, number> = {};
      repositories.forEach((repository, index) =>
      {
        if (repository.mode === RepositoryMode.Disabled)
        {
          return;
        }
        const totalCount = results[index]?.data?.totalCount;
        if (totalCount !== undefined)
        {
          counts[repository.id] = totalCount;
        }
      });
      return counts;
    },
    [ repositories, results ]
  );
}

export function useRepositoryActivities(): UseQueryResult<RepositoryActivity[], Error>
{
  return useQuery(
    {
      queryKey: queryKeys.repositories.activities,
      queryFn: (): Promise<RepositoryActivity[]> =>
      {
        return RepositoriesService.getActivities();
      },
      refetchInterval: POLLING_INTERVAL_MILLISECONDS,
      refetchIntervalInBackground: false
    }
  );
}

export function useTags(): UseQueryResult<ExtensionImageTag[], Error>
{
  return useQuery(
    {
      queryKey: queryKeys.repositories.tags,
      queryFn: (): Promise<ExtensionImageTag[]> =>
      {
        return RepositoriesService.getTags();
      },
      refetchInterval: POLLING_INTERVAL_MILLISECONDS,
      refetchIntervalInBackground: false
    }
  );
}

export function useFeatureNames(): UseQueryResult<ExtensionImageFeatureName[], Error>
{
  return useQuery(
    {
      queryKey: queryKeys.repositories.features,
      queryFn: (): Promise<ExtensionImageFeatureName[]> =>
      {
        return RepositoriesService.getFeatureNames();
      },
      refetchInterval: POLLING_INTERVAL_MILLISECONDS,
      refetchIntervalInBackground: false
    }
  );
}

export function useEmbeddingsNames(): UseQueryResult<ExtensionIdImageEmbeddingName[], Error>
{
  return useQuery(
    {
      queryKey: queryKeys.repositories.embeddings,
      queryFn: (): Promise<ExtensionIdImageEmbeddingName[]> =>
      {
        return RepositoriesService.getEmbeddingsNames();
      },
      refetchInterval: POLLING_INTERVAL_MILLISECONDS,
      refetchIntervalInBackground: false
    }
  );
}

function upsertRepositoryInCache(queryClient: QueryClient, repository: Repository): void
{
  // We update the cached repository list immediately so the UI reflects the change without waiting for a refetch
  queryClient.setQueryData<Repository[]>(
    queryKeys.repositories.list,
    previousRepositories =>
    {
      if (previousRepositories === undefined)
      {
        return [ repository ];
      }
      if (previousRepositories.some(existingRepository => existingRepository.id === repository.id) === true)
      {
        return previousRepositories.map(existingRepository => existingRepository.id === repository.id ? repository : existingRepository);
      }
      return [ ...previousRepositories, repository ];
    }
  );
  queryClient.setQueryData<Repository>(queryKeys.repositories.detail(repository.id), repository);
}

export function useAddRepositoryMutation(): UseMutationResult<Repository, Error, RepositoryApiRepositoryCreateRequest>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (parameters: RepositoryApiRepositoryCreateRequest): Promise<Repository> =>
      {
        return RepositoriesService.add(parameters);
      },
      onSuccess: (createdRepository: Repository): void =>
      {
        upsertRepositoryInCache(queryClient, createdRepository);
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.list });
      }
    }
  );
}

export function useUpdateRepositoryMutation(): UseMutationResult<Repository, Error, RepositoryApiRepositoryUpdateRequest>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (parameters: RepositoryApiRepositoryUpdateRequest): Promise<Repository> =>
      {
        return RepositoriesService.update(parameters);
      },
      onSuccess: (updatedRepository: Repository): void =>
      {
        upsertRepositoryInCache(queryClient, updatedRepository);
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.list });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.detail(updatedRepository.id) });
      }
    }
  );
}

export function useDeleteRepositoryMutation(): UseMutationResult<void, Error, string>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (parameters: string): Promise<void> =>
      {
        return RepositoriesService.delete({ id: parameters });
      },
      onSuccess: (_data, parameters): void =>
      {
        queryClient.setQueryData<Repository[]>(
          queryKeys.repositories.list,
          previousRepositories => previousRepositories?.filter(existingRepository => existingRepository.id !== parameters)
        );
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.list });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.activities });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.tags });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.features });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.embeddings });
        queryClient.removeQueries({ queryKey: queryKeys.repositories.detail(parameters) });
        queryClient.removeQueries({ queryKey: queryKeys.repositories.repositorySummaries(parameters) });
      }
    }
  );
}

export function useSetRepositoryModeMutation(): UseMutationResult<Repository, Error, RepositoryApiRepositorySetModeRequest>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (parameters: RepositoryApiRepositorySetModeRequest): Promise<Repository> =>
      {
        return RepositoriesService.setMode(parameters);
      },
      onSuccess: (updatedRepository: Repository, parameters): void =>
      {
        upsertRepositoryInCache(queryClient, updatedRepository);
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.list });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.detail(parameters.id) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.repositorySummaries(parameters.id) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.activities });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.tags });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.features });
        void queryClient.invalidateQueries({ queryKey: queryKeys.repositories.embeddings });
        void queryClient.invalidateQueries({ queryKey: queryKeys.images.all });
      }
    }
  );
}
