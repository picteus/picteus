import { ReactElement } from "react";
import { useTranslation } from "react-i18next";

import { Repository, RepositoryActivity } from "@picteus/ws-client";

import { RepositoriesService, type RepositoryDerivedStatusType } from "app/services";
import { StatusPill } from "app/components";


export const REPOSITORY_STATUS_COLORS: Readonly<Record<RepositoryDerivedStatusType, string>> = {
  unavailable: "orange",
  disabled: "gray",
  indexing: "yellow",
  watching: "blue",
  ready: "green"
} as const;

type RepositoryStatusPillPropsType = {
  readonly repository: Repository;
  readonly activity: RepositoryActivity | undefined;
};

export default function RepositoryStatusPill({ repository, activity }: RepositoryStatusPillPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const status = RepositoriesService.deriveStatus(repository, activity);

  return (
    <StatusPill
      label={t(`repositoryScreen.status.${status}`)}
      color={REPOSITORY_STATUS_COLORS[status]}
    />
  );
}
