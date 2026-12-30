import { useQueryClient } from "@tanstack/react-query";

import { Image } from "@picteus/ws-client";

import { ChannelEnum, EventInformationType } from "types";
import { EventService } from "app/services";
import { useBatchedSocketEvents } from "app/context";

import { queryKeys } from "./queryKeys.ts";


const SOCKET_CACHE_SYNC_INTERVAL_MILLISECONDS = 350;

type QueryKeyType = readonly unknown[];

function isPrefixQueryKey(prefixKey: QueryKeyType, candidateKey: QueryKeyType): boolean
{
  if (prefixKey.length > candidateKey.length)
  {
    return false;
  }
  for (let index = 0; index < prefixKey.length; index++)
  {
    if (prefixKey[index] !== candidateKey[index])
    {
      return false;
    }
  }
  return true;
}

function pruneRedundantQueryKeys(queryKeysMap: Map<string, QueryKeyType>): QueryKeyType[]
{
  // We keep only the shortest prefix keys because TanStack Query matches all descendant keys under a prefix
  const sortedKeys = [ ...queryKeysMap.values() ].sort((key1, key2) => key1.length - key2.length);
  const minimalKeys: QueryKeyType[] = [];
  for (const candidateKey of sortedKeys)
  {
    const isCovered = minimalKeys.some(existingKey => isPrefixQueryKey(existingKey, candidateKey) === true);
    if (isCovered === false)
    {
      minimalKeys.push(candidateKey);
    }
  }
  return minimalKeys;
}

export function SocketCacheSync(): null
{
  const queryClient = useQueryClient();

  useBatchedSocketEvents((events: readonly EventInformationType[]) =>
  {
    const keysToInvalidate = new Map<string, QueryKeyType>();
    const keysToRemove = new Map<string, QueryKeyType>();

    function queueInvalidate(queryKey: QueryKeyType): void
    {
      const serializedKey = JSON.stringify(queryKey);
      keysToRemove.delete(serializedKey);
      keysToInvalidate.set(serializedKey, queryKey);
    }

    function queueRemove(queryKey: QueryKeyType): void
    {
      const serializedKey = JSON.stringify(queryKey);
      keysToInvalidate.delete(serializedKey);
      keysToRemove.set(serializedKey, queryKey);
    }

    for (const event of events)
    {
      const channel = event.channel;

      if (channel === ChannelEnum.IMAGE_CREATED)
      {
        queueInvalidate(queryKeys.images.hasAny);
        queueInvalidate(queryKeys.images.allPickerSummaries);
        queueInvalidate(queryKeys.images.allCommandSummaries);
        queueInvalidate(queryKeys.collections.allSummaries);
      }
      else if (channel === ChannelEnum.IMAGE_UPDATED)
      {
        const imageId = EventService.computeEventEntityId<string>(event);
        if (imageId)
        {
          queueInvalidate(queryKeys.images.detail(imageId));
        }
        queueInvalidate(queryKeys.images.allPickerSummaries);
        queueInvalidate(queryKeys.images.allCommandSummaries);
        queueInvalidate(queryKeys.collections.allSummaries);
      }
      else if (channel === ChannelEnum.IMAGE_DELETED)
      {
        const imageId = EventService.computeEventEntityId<string>(event);
        const cachedRepositoryId = imageId ? queryClient.getQueryData<Image>(queryKeys.images.detail(imageId))?.repositoryId : undefined;
        const summariesKey = cachedRepositoryId !== undefined
          ? queryKeys.repositories.repositorySummaries(cachedRepositoryId)
          : queryKeys.repositories.allSummaries;
        queueInvalidate(summariesKey);
        queueInvalidate(queryKeys.images.all);
        queueInvalidate(queryKeys.collections.allSummaries);
      }
      else if (channel === ChannelEnum.IMAGE_TAGS_UPDATED)
      {
        const imageId = EventService.computeEventEntityId<string>(event);
        if (imageId)
        {
          queueInvalidate(queryKeys.images.detail(imageId));
        }
        queueInvalidate(queryKeys.repositories.tags);
        queueInvalidate(queryKeys.collections.allSummaries);
      }
      else if (channel === ChannelEnum.IMAGE_FEATURES_UPDATED)
      {
        const imageId = EventService.computeEventEntityId<string>(event);
        if (imageId)
        {
          queueInvalidate(queryKeys.images.detail(imageId));
        }
        queueInvalidate(queryKeys.repositories.features);
        queueInvalidate(queryKeys.collections.allSummaries);
      }
      else if (channel === ChannelEnum.IMAGE_EMBEDDINGS_UPDATED)
      {
        const imageId = EventService.computeEventEntityId<string>(event);
        if (imageId)
        {
          queueInvalidate(queryKeys.images.allEmbeddings(imageId));
        }
        queueInvalidate(queryKeys.repositories.embeddings);
      }

      if (channel.startsWith(ChannelEnum.COLLECTION_PREFIX) || channel === ChannelEnum.IMAGE_DELETED)
      {
        queueInvalidate(queryKeys.collections.list);
        if (channel.startsWith(ChannelEnum.COLLECTION_PREFIX))
        {
          const collectionId = EventService.computeEventEntityId<number>(event);
          if (collectionId !== undefined)
          {
            if (channel === ChannelEnum.COLLECTION_DELETED)
            {
              queueRemove(queryKeys.collections.detail(collectionId));
              queueRemove(queryKeys.collections.collectionSummaries(collectionId));
            }
            else
            {
              queueInvalidate(queryKeys.collections.detail(collectionId));
              queueInvalidate(queryKeys.collections.collectionSummaries(collectionId));
            }
          }
        }
      }
      else if (channel.startsWith(ChannelEnum.REPOSITORY_PREFIX))
      {
        const repositoryId = EventService.computeEventEntityId<string>(event);
        const isModeEvent = channel.startsWith(ChannelEnum.REPOSITORY_MODE_PREFIX);
        const isAvailabilityEvent = channel === ChannelEnum.REPOSITORY_AVAILABLE_TRUE || channel === ChannelEnum.REPOSITORY_AVAILABLE_FALSE;
        const isDeletedEvent = channel === ChannelEnum.REPOSITORY_DELETED;
        const isWatchEvent = channel === ChannelEnum.REPOSITORY_WATCH_STARTED || channel === ChannelEnum.REPOSITORY_WATCH_STOPPED;
        const isActivityEvent = channel === ChannelEnum.REPOSITORY_SYNCHRONIZE_STARTED
          || channel === ChannelEnum.REPOSITORY_SYNCHRONIZE_STOPPED
          || isWatchEvent === true
          || isModeEvent === true
          || isAvailabilityEvent === true
          || isDeletedEvent === true;
        const isContentChangedEvent = channel === ChannelEnum.REPOSITORY_SYNCHRONIZE_STOPPED
          || isModeEvent === true
          || isAvailabilityEvent === true
          || isDeletedEvent === true;
        const isVisibilityChangedEvent = isModeEvent === true || isAvailabilityEvent === true || isDeletedEvent === true;

        if (isWatchEvent === false)
        {
          queueInvalidate(queryKeys.repositories.list);
          if (repositoryId)
          {
            if (isDeletedEvent === true)
            {
              queueRemove(queryKeys.repositories.detail(repositoryId));
              queueRemove(queryKeys.repositories.repositorySummaries(repositoryId));
            }
            else
            {
              queueInvalidate(queryKeys.repositories.detail(repositoryId));
            }
          }
        }
        if (isActivityEvent === true)
        {
          queueInvalidate(queryKeys.repositories.activities);
        }
        if (isContentChangedEvent === true)
        {
          if (isDeletedEvent === false)
          {
            const summariesKey = repositoryId
              ? queryKeys.repositories.repositorySummaries(repositoryId)
              : queryKeys.repositories.allSummaries;
            queueInvalidate(summariesKey);
          }
          queueInvalidate(queryKeys.repositories.tags);
          queueInvalidate(queryKeys.repositories.features);
          queueInvalidate(queryKeys.repositories.embeddings);
          queueInvalidate(queryKeys.collections.allSummaries);
        }
        if (isVisibilityChangedEvent === true)
        {
          queueInvalidate(queryKeys.images.all);
        }
      }
      else if (channel.startsWith(ChannelEnum.EXTENSION_PREFIX))
      {
        const isLifecycleEvent = channel === ChannelEnum.EXTENSION_INSTALLED || channel === ChannelEnum.EXTENSION_UPDATED || channel === ChannelEnum.EXTENSION_UNINSTALLED || channel === ChannelEnum.EXTENSION_STATE_STARTED || channel === ChannelEnum.EXTENSION_STATE_STOPPED;
        const isActivityEvent = channel === ChannelEnum.EXTENSION_STATE_STARTED || channel === ChannelEnum.EXTENSION_STATE_STOPPED || channel === ChannelEnum.EXTENSION_PROCESS_STARTED || channel === ChannelEnum.EXTENSION_PROCESS_STOPPED || channel === ChannelEnum.EXTENSION_CONNECTION_STARTED || channel === ChannelEnum.EXTENSION_CONNECTION_STOPPED || channel === ChannelEnum.EXTENSION_ERROR;

        if (isLifecycleEvent === true)
        {
          const extensionId = EventService.computeEventEntityId<string>(event);
          if (extensionId)
          {
            if (channel === ChannelEnum.EXTENSION_UNINSTALLED)
            {
              queueRemove(queryKeys.extensions.detail(extensionId));
              queueRemove(queryKeys.extensions.settings(extensionId));
              queueRemove(queryKeys.extensions.instructions(extensionId));
            }
            else
            {
              queueInvalidate(queryKeys.extensions.detail(extensionId));
            }
          }
          queueInvalidate(queryKeys.extensions.list);
          queueInvalidate(queryKeys.extensions.aiModels);
          queueInvalidate(queryKeys.extensions.reports);
        }
        if (isActivityEvent === true)
        {
          queueInvalidate(queryKeys.extensions.activities);
        }
        if (channel === ChannelEnum.EXTENSION_REPORT)
        {
          queueInvalidate(queryKeys.extensions.reports);
        }
        if (channel === ChannelEnum.EXTENSION_AI_MODELS)
        {
          const extensionId = EventService.computeEventEntityId<string>(event);
          queueInvalidate(queryKeys.extensions.aiModels);
          if (extensionId)
          {
            queueInvalidate(queryKeys.extensions.instructions(extensionId));
          }
        }
      }
      else if (channel.startsWith(ChannelEnum.GENERATION_PREFIX))
      {
        const jobId = EventService.computeEventEntityId<string>(event);
        queueInvalidate(queryKeys.generations.searches);
        queueInvalidate(queryKeys.generations.counts);
        if (jobId)
        {
          if (channel === ChannelEnum.GENERATION_DELETED)
          {
            queueRemove(queryKeys.generations.detail(jobId));
          }
          else
          {
            queueInvalidate(queryKeys.generations.detail(jobId));
          }
        }
      }
    }

    // We remove deleted entity entries before running invalidations so broad prefixes do not refetch removed queries
    for (const queryKey of pruneRedundantQueryKeys(keysToRemove))
    {
      queryClient.removeQueries({ queryKey });
    }
    for (const queryKey of pruneRedundantQueryKeys(keysToInvalidate))
    {
      void queryClient.invalidateQueries({ queryKey });
    }
  }, SOCKET_CACHE_SYNC_INTERVAL_MILLISECONDS);

  return null;
}
