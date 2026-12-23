import {
  ExtensionIdImageEmbeddingName,
  ExtensionImageFeatureName,
  ExtensionImageTag,
  Repository,
  RepositoryActivity,
  RepositoryActivityKind,
  RepositoryApi,
  RepositoryApiRepositoryCreateRequest,
  RepositoryApiRepositoryDeleteRequest,
  RepositoryApiRepositoryGetRequest,
  RepositoryApiRepositorySetModeRequest,
  RepositoryApiRepositorySynchronizeRequest,
  RepositoryApiRepositoryUpdateRequest,
  RepositoryMode,
  RepositoryState,
  type SearchFilter,
  SearchOriginNature
} from "@picteus/ws-client";

import { type RepositoryFilterableStatusType } from "types";


const repositoryApi = new RepositoryApi();

async function fetchAll(): Promise<Repository[]>
{
  return await repositoryApi.repositoryList();
}

async function get(parameters: RepositoryApiRepositoryGetRequest): Promise<Repository>
{
  return repositoryApi.repositoryGet(parameters);
}

async function add(parameters: RepositoryApiRepositoryCreateRequest): Promise<Repository>
{
  return repositoryApi.repositoryCreate(parameters);
}

async function update(parameters: RepositoryApiRepositoryUpdateRequest): Promise<Repository>
{
  return repositoryApi.repositoryUpdate(parameters);
}

async function deleteRepository(parameters: RepositoryApiRepositoryDeleteRequest): Promise<void>
{
  await repositoryApi.repositoryDelete(parameters);
}

async function synchronize(parameters: RepositoryApiRepositorySynchronizeRequest): Promise<void>
{
  return repositoryApi.repositorySynchronize(parameters);
}

async function setMode(parameters: RepositoryApiRepositorySetModeRequest): Promise<Repository>
{
  return repositoryApi.repositorySetMode(parameters);
}

async function getActivities(): Promise<RepositoryActivity[]>
{
  return repositoryApi.repositoryActivities();
}

async function getFeatureNames(): Promise<ExtensionImageFeatureName[]>
{
  return repositoryApi.repositoryGetFeatureNames();
}

async function getTags(): Promise<ExtensionImageTag[]>
{
  return repositoryApi.repositoryGetTags();
}

async function getEmbeddingsNames(): Promise<ExtensionIdImageEmbeddingName[]>
{
  return repositoryApi.repositoryGetEmbeddingsNames();
}

export type RepositoryDerivedStatusType = "unavailable" | "indexing" | "watching" | "ready" | "disabled";

const filterableRepositoryStatuses: readonly RepositoryFilterableStatusType[] = [
  "ready",
  "indexing",
  "disabled",
  "unavailable"
];

const STATUS_SORT_ORDER: Readonly<Record<RepositoryDerivedStatusType, number>> = {
  unavailable: 0,
  indexing: 1,
  watching: 2,
  ready: 3,
  disabled: 4
} as const;

function deriveStatus(
  repository: Repository,
  activity: RepositoryActivity | undefined
): RepositoryDerivedStatusType
{
  if (repository.available === false)
  {
    return "unavailable";
  }
  if (repository.mode === RepositoryMode.Disabled)
  {
    return "disabled";
  }
  if (repository.state === RepositoryState.Indexing || activity?.kind === RepositoryActivityKind.Synchronizing)
  {
    return "indexing";
  }
  if (isWatching(repository, activity) === true)
  {
    return "watching";
  }
  return "ready";
}

function deriveFilterableStatus(
  repository: Repository,
  activity: RepositoryActivity | undefined
): RepositoryFilterableStatusType
{
  const status = deriveStatus(repository, activity);
  return status === "watching" ? "ready" : status;
}

function isWatching(
  repository: Repository,
  activity: RepositoryActivity | undefined
): boolean
{
  return repository.mode === RepositoryMode.Watching || activity?.kind === RepositoryActivityKind.Watching;
}

function getStatusSortRank(
  repository: Repository,
  activity: RepositoryActivity | undefined
): number
{
  return STATUS_SORT_ORDER[deriveStatus(repository, activity)];
}

function isFromExtension(repository: Repository): boolean
{
  return repository.extensionId !== undefined;
}

function matchesSearch(repository: Repository, normalizedSearch: string): boolean
{
  if (normalizedSearch.length === 0)
  {
    return true;
  }
  return repository.name.toLowerCase().includes(normalizedSearch) === true
    || (repository.comment ?? "").toLowerCase().includes(normalizedSearch) === true
    || repository.url.toLowerCase().includes(normalizedSearch) === true;
}

function createSearchFilter(repositoryId: string): SearchFilter
{
  return {
    origin: {
      kind: SearchOriginNature.Repositories,
      ids: [ repositoryId ]
    }
  };
}

export default {
  fetchAll,
  get,
  add,
  update,
  delete: deleteRepository,
  synchronize,
  setMode,
  getActivities,
  getFeatureNames,
  getTags,
  getEmbeddingsNames,
  filterableRepositoryStatuses,
  deriveStatus,
  deriveFilterableStatus,
  isWatching,
  getStatusSortRank,
  isFromExtension,
  matchesSearch,
  createSearchFilter
};
