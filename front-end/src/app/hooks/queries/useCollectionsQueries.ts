import { useMemo } from "react";
import {
  useMutation,
  UseMutationResult,
  useQueries,
  useQuery,
  useQueryClient,
  UseQueryResult
} from "@tanstack/react-query";
import {
  Collection,
  ImageSummary,
  SearchFilter,
  SearchImageSummaryResult,
  SearchSortingProperty
} from "@picteus/ws-client";

import { CollectionService, ImageService } from "app/services";
import { queryKeys } from "app/query";


const DEFAULT_COLLECTION_DRAWER_PREVIEW_COUNT = 6;
const DEFAULT_COLLECTION_CARD_PREVIEW_COUNT = 4;

export type CollectionSummaryStateType = {
  readonly items: readonly ImageSummary[];
  readonly totalCount: number | undefined;
  readonly isLoading: boolean;
};

export type CollectionsSummariesResultType = {
  readonly summariesById: ReadonlyMap<number, CollectionSummaryStateType>;
  readonly imageCounts: Readonly<Record<number, number>>;
};

function fetchCollectionSummaries(collection: Collection, previewCount: number): Promise<SearchImageSummaryResult>
{
  return ImageService.searchSummaries(
    {
      filter: {
        ...collection.filter,
        sorting: { property: SearchSortingProperty.ModificationDate, isAscending: false }
      },
      range: { take: previewCount }
    }
  );
}

export function useCollections(): UseQueryResult<Collection[], Error>
{
  return useQuery(
    {
      queryKey: queryKeys.collections.list,
      queryFn: (): Promise<Collection[]> =>
      {
        return CollectionService.fetchAll();
      }
    }
  );
}

export function useCollection(collectionId?: number): UseQueryResult<Collection, Error>
{
  return useQuery(
    {
      queryKey: queryKeys.collections.detail(collectionId ?? 0),
      queryFn: (): Promise<Collection> =>
      {
        return CollectionService.get(collectionId!);
      },
      enabled: collectionId !== undefined
    }
  );
}

export function useCollectionSummaries(
  collection: Collection | undefined,
  previewCount = DEFAULT_COLLECTION_DRAWER_PREVIEW_COUNT
): CollectionSummaryStateType
{
  const isEmptyManual = collection !== undefined && CollectionService.isEmptyManual(collection) === true;
  const query = useQuery(
    {
      queryKey: queryKeys.collections.summaries(collection?.id ?? 0, previewCount),
      queryFn: (): Promise<SearchImageSummaryResult> => fetchCollectionSummaries(collection!, previewCount),
      enabled: collection !== undefined && isEmptyManual === false
    }
  );

  return useMemo<CollectionSummaryStateType>(() =>
  {
    if (isEmptyManual === true)
    {
      return { items: [], totalCount: 0, isLoading: false };
    }
    return {
      items: query.data?.items ?? [],
      totalCount: query.data?.totalCount,
      isLoading: query.isLoading === true
    };
  }, [ isEmptyManual, query.data, query.isLoading ]);
}

export function useCollectionsSummaries(
  collections: readonly Collection[],
  previewCount = DEFAULT_COLLECTION_CARD_PREVIEW_COUNT
): CollectionsSummariesResultType
{
  const results = useQueries(
    {
      queries: collections.map(collection => ({
        queryKey: queryKeys.collections.summaries(collection.id, previewCount),
        queryFn: (): Promise<SearchImageSummaryResult> => fetchCollectionSummaries(collection, previewCount),
        enabled: CollectionService.isEmptyManual(collection) === false
      }))
    }
  );

  return useMemo<CollectionsSummariesResultType>(
    () =>
    {
      const summariesById = new Map<number, CollectionSummaryStateType>();
      const imageCounts: Record<number, number> = {};

      collections.forEach((collection, index) =>
      {
        if (CollectionService.isEmptyManual(collection) === true)
        {
          summariesById.set(collection.id, { items: [], totalCount: 0, isLoading: false });
          imageCounts[collection.id] = 0;
          return;
        }

        const queryResult = results[index];
        const totalCount = queryResult?.data?.totalCount;
        summariesById.set(collection.id, {
          items: queryResult?.data?.items ?? [],
          totalCount,
          isLoading: queryResult?.isLoading === true
        });
        if (totalCount !== undefined)
        {
          imageCounts[collection.id] = totalCount;
        }
      });

      return { summariesById, imageCounts };
    },
    [ collections, results ]
  );
}

export function useCreateCollectionMutation(): UseMutationResult<Collection, Error, {
  name: string;
  searchFilter: SearchFilter;
  comment?: string
}>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: ({ name, searchFilter, comment }): Promise<Collection> =>
      {
        return CollectionService.create(name, searchFilter, comment);
      },
      onSuccess: (createdCollection: Collection): void =>
      {
        queryClient.setQueryData(queryKeys.collections.detail(createdCollection.id), createdCollection);
        void queryClient.invalidateQueries({ queryKey: queryKeys.collections.list });
      }
    }
  );
}

export function useUpdateCollectionMutation(): UseMutationResult<Collection, Error, {
  id: number;
  name?: string;
  searchFilter?: SearchFilter;
  comment?: string
}>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: ({ id, name, searchFilter, comment }): Promise<Collection> =>
      {
        return CollectionService.update(id, name, searchFilter, comment);
      },
      onSuccess: (updatedCollection: Collection): void =>
      {
        queryClient.setQueryData(queryKeys.collections.detail(updatedCollection.id), updatedCollection);
        void queryClient.invalidateQueries({ queryKey: queryKeys.collections.list });
        void queryClient.invalidateQueries({ queryKey: queryKeys.collections.collectionSummaries(updatedCollection.id) });
      }
    }
  );
}

export function useDeleteCollectionMutation(): UseMutationResult<void, Error, number>
{
  const queryClient = useQueryClient();

  return useMutation(
    {
      mutationFn: (collectionId: number): Promise<void> =>
      {
        return CollectionService.delete(collectionId);
      },
      onSuccess: (_data, collectionId): void =>
      {
        void queryClient.invalidateQueries({ queryKey: queryKeys.collections.list });
        queryClient.removeQueries({ queryKey: queryKeys.collections.detail(collectionId) });
        queryClient.removeQueries({ queryKey: queryKeys.collections.collectionSummaries(collectionId) });
      }
    }
  );
}
