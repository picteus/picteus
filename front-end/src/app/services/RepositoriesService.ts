import {
  ExtensionIdImageEmbeddingName,
  ExtensionImageFeatureName,
  ExtensionImageTag,
  type FileNameCollisionStrategy,
  type Image,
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

import {
  type RepositoriesOriginFilterType,
  type RepositoriesSortCriterionType,
  type RepositoryFilterableStatusType,
  type RepositoryOriginCountsType
} from "types";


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

type StoreRepositoryImageParametersType =
  {
    readonly repositoryId: string;
    readonly file: File;
    readonly nameWithoutExtension?: string;
    readonly relativeDirectoryPath?: string;
    readonly collisionStrategy?: FileNameCollisionStrategy;
  };

async function storeImage({
  repositoryId,
  file,
  nameWithoutExtension,
  relativeDirectoryPath,
  collisionStrategy
}: StoreRepositoryImageParametersType): Promise<Image>
{
  const initOverrides = file.type.length > 0
    ? { headers: { "Content-Type": file.type } }
    : undefined;
  return await repositoryApi.repositoryStoreImage(
    {
      id: repositoryId,
      body: file,
      nameWithoutExtension,
      relativeDirectoryPath,
      collisionStrategy
    },
    initOverrides
  );
}

function isOperableUserRepository(repository: Repository): boolean
{
  return repository.available === true
    && repository.mode !== RepositoryMode.Disabled
    && isFromExtension(repository) === false;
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

function matchesOrigin(repository: Repository, originFilter: RepositoriesOriginFilterType): boolean
{
  if (originFilter === "user")
  {
    return isFromExtension(repository) === false;
  }
  if (originFilter === "extensions")
  {
    return isFromExtension(repository) === true;
  }
  return true;
}

function isDefaultSortAscending(criterion: RepositoriesSortCriterionType): boolean
{
  return criterion === "name" || criterion === "status";
}

function computeOriginCounts(repositories: readonly Repository[]): RepositoryOriginCountsType
{
  let user = 0;
  let extensions = 0;
  for (const repository of repositories)
  {
    if (isFromExtension(repository) === true)
    {
      extensions += 1;
    }
    else
    {
      user += 1;
    }
  }
  return {
    all: repositories.length,
    user,
    extensions
  };
}

function compareRepositories(
  first: Repository,
  second: Repository,
  criterion: RepositoriesSortCriterionType,
  isAscending: boolean,
  imageCounts: Readonly<Record<string, number>>,
  activitiesByRepositoryId?: ReadonlyMap<string, RepositoryActivity>
): number
{
  const direction = isAscending === true ? 1 : -1;
  switch (criterion)
  {
    case "name":
      return direction * first.name.localeCompare(second.name);
    case "createdOn":
    {
      const delta = first.creationDate - second.creationDate;
      if (delta !== 0)
      {
        return direction * delta;
      }
      return first.name.localeCompare(second.name);
    }
    case "imageCount":
    {
      const delta = (imageCounts[first.id] ?? -1) - (imageCounts[second.id] ?? -1);
      if (delta !== 0)
      {
        return direction * delta;
      }
      return first.name.localeCompare(second.name);
    }
    case "status":
    {
      const statusDelta =
        getStatusSortRank(first, activitiesByRepositoryId?.get(first.id))
        - getStatusSortRank(second, activitiesByRepositoryId?.get(second.id));
      if (statusDelta !== 0)
      {
        return direction * statusDelta;
      }
      return first.name.localeCompare(second.name);
    }
  }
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
  storeImage,
  filterableRepositoryStatuses,
  deriveStatus,
  deriveFilterableStatus,
  isWatching,
  getStatusSortRank,
  isOperableUserRepository,
  isFromExtension,
  matchesOrigin,
  matchesSearch,
  computeOriginCounts,
  isDefaultSortAscending,
  compareRepositories,
  createSearchFilter
};
