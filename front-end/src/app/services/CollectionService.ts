import { Collection, CollectionApi, SearchFilter, SearchOriginNature, SearchSortingProperty } from "@picteus/ws-client";

import { type CollectionKindCountsType, CollectionKindType, CollectionsSortCriterionType } from "types";


const collectionApi = new CollectionApi();

async function fetchAll(): Promise<Collection[]>
{
  return await collectionApi.collectionList();
}

async function get(id: number): Promise<Collection>
{
  return collectionApi.collectionGet({ id });
}

async function create(name: string, searchFilter: SearchFilter, comment?: string): Promise<Collection>
{
  return collectionApi.collectionCreate({
    name,
    searchFilter,
    comment: comment === "" ? undefined : comment
  });
}

async function update(id: number, name?: string, searchFilter?: SearchFilter, comment?: string): Promise<Collection>
{
  return collectionApi.collectionUpdate({
    id,
    name,
    searchFilter,
    comment: comment === "" ? undefined : comment
  });
}

async function deleteCollection(id: number): Promise<void>
{
  await collectionApi.collectionDelete({ id });
}

function isManual(collection: Collection): boolean
{
  return collection.filter.origin?.kind === SearchOriginNature.Images;
}

function getKind(collection: Collection): CollectionKindType
{
  return isManual(collection) === true ? "manual" : "smart";
}

function isEmptyManual(collection: Collection): boolean
{
  return collection.filter.origin?.kind === SearchOriginNature.Images && collection.filter.origin.ids.length === 0;
}

function createEmptyManualFilter(): SearchFilter
{
  return {
    origin: {
      kind: SearchOriginNature.Images,
      ids: []
    },
    sorting: {
      property: SearchSortingProperty.ModificationDate,
      isAscending: false
    }
  };
}

function computeDuplicateName(sourceName: string, existingNames: readonly string[]): string
{
  const normalizedExistingNames = new Set(existingNames.map(existingName => existingName.trim().toLowerCase()));
  const baseName = `${sourceName.trim()} copy`;
  if (normalizedExistingNames.has(baseName.toLowerCase()) === false)
  {
    return baseName;
  }

  let copyIndex = 2;
  while (normalizedExistingNames.has(`${baseName} ${copyIndex}`.toLowerCase()) === true)
  {
    copyIndex += 1;
  }
  return `${baseName} ${copyIndex}`;
}

function computeKindCounts(collections: readonly Collection[]): CollectionKindCountsType
{
  let smart = 0;
  let manual = 0;
  for (const collection of collections)
  {
    if (isManual(collection) === true)
    {
      manual += 1;
    }
    else
    {
      smart += 1;
    }
  }
  return {
    all: collections.length,
    smart,
    manual
  };
}

function matchesSearch(collection: Collection, normalizedSearch: string): boolean
{
  if (normalizedSearch.length === 0)
  {
    return true;
  }
  return collection.name.toLowerCase().includes(normalizedSearch) === true
    || (collection.comment ?? "").toLowerCase().includes(normalizedSearch) === true;
}

function isDefaultSortAscending(criterion: CollectionsSortCriterionType): boolean
{
  return criterion === "name" || criterion === "kind";
}

function compareCollections(
  first: Collection,
  second: Collection,
  criterion: CollectionsSortCriterionType,
  isAscending: boolean,
  imageCounts: Readonly<Record<number, number>>
): number
{
  const direction = isAscending === true ? 1 : -1;
  switch (criterion)
  {
    case "name":
      return direction * first.name.localeCompare(second.name);
    case "kind":
    {
      const firstRank = isManual(first) === true ? 1 : 0;
      const secondRank = isManual(second) === true ? 1 : 0;
      if (firstRank !== secondRank)
      {
        return direction * (firstRank - secondRank);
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
    case "createdOn":
    {
      const delta = first.creationDate - second.creationDate;
      if (delta !== 0)
      {
        return direction * delta;
      }
      return first.name.localeCompare(second.name);
    }
  }
}

export default {
  fetchAll,
  get,
  create,
  update,
  delete: deleteCollection,
  isManual,
  getKind,
  isEmptyManual,
  createEmptyManualFilter,
  computeDuplicateName,
  computeKindCounts,
  matchesSearch,
  isDefaultSortAscending,
  compareCollections
};
