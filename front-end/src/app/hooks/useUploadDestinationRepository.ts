import { useCallback, useMemo, useState } from "react";

import { type Repository } from "@picteus/ws-client";

import { RepositoriesService, StorageService } from "app/services";

import { useRepositories } from "./queries";


type UseUploadDestinationRepositoryResultType =
  {
    readonly eligibleRepositories: readonly Repository[];
    readonly isLoading: boolean;
    readonly effectiveRepositoryId: string | null;
    readonly handleRepositoryChange: (repositoryId: string | null) => void;
  };

export default function useUploadDestinationRepository(
  lockedRepository?: Repository
): UseUploadDestinationRepositoryResultType
{
  const { data: repositories = [], isLoading } = useRepositories();
  const [ selectedRepositoryId, setSelectedRepositoryId ] = useState<string | null>(
    () => lockedRepository?.id ?? StorageService.getLastUploadRepositoryId()
  );

  const eligibleRepositories = useMemo<Repository[]>(
    () => repositories
      .filter(RepositoriesService.isOperableUserRepository)
      .sort((firstRepository, secondRepository) => firstRepository.name.localeCompare(secondRepository.name)),
    [ repositories ]
  );

  const effectiveRepositoryId = useMemo<string | null>(() =>
  {
    if (lockedRepository !== undefined)
    {
      return lockedRepository.id;
    }
    if (selectedRepositoryId !== null && eligibleRepositories.some(repository => repository.id === selectedRepositoryId) === true)
    {
      return selectedRepositoryId;
    }
    if (eligibleRepositories.length > 0)
    {
      return eligibleRepositories[0].id;
    }
    return null;
  }, [ eligibleRepositories, lockedRepository, selectedRepositoryId ]);

  const handleRepositoryChange = useCallback((repositoryId: string | null): void =>
  {
    setSelectedRepositoryId(repositoryId);
    StorageService.setLastUploadRepositoryId(repositoryId);
  }, []);

  return {
    eligibleRepositories,
    isLoading,
    effectiveRepositoryId,
    handleRepositoryChange
  };
}
