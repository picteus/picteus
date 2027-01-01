import { type ReactElement, useMemo } from "react";
import { SimpleGrid } from "@mantine/core";

import { Repository, RepositoryActivity } from "@picteus/ws-client";

import RepositoryCard, { type RepositoryCardActionsType } from "../RepositoryCard/RepositoryCard.tsx";


type RepositoriesGridPropsType = RepositoryCardActionsType & {
  readonly repositories: readonly Repository[];
  readonly imageCounts: Readonly<Record<string, number>>;
  readonly activities: ReadonlyMap<string, RepositoryActivity>;
};

export default function RepositoriesGrid({
  repositories,
  imageCounts,
  activities,
  onOpen,
  onViewImages,
  onViewInExplore,
  onOpenInNewWindow,
  onUploadImages,
  onEdit,
  onDeleted
}: RepositoriesGridPropsType): ReactElement
{
  const renderedCards = useMemo(
    () => repositories.map((repository) => (
      <RepositoryCard
        key={repository.id}
        repository={repository}
        imageCount={imageCounts[repository.id]}
        activity={activities.get(repository.id)}
        onOpen={onOpen}
        onViewImages={onViewImages}
        onViewInExplore={onViewInExplore}
        onOpenInNewWindow={onOpenInNewWindow}
        onUploadImages={onUploadImages}
        onEdit={onEdit}
        onDeleted={onDeleted}
      />
    )),
    [ repositories, imageCounts, activities, onOpen, onViewImages, onViewInExplore, onOpenInNewWindow, onUploadImages, onEdit, onDeleted ]
  );

  return (
    <SimpleGrid minColWidth={248} spacing="md" verticalSpacing="md">
      {renderedCards}
    </SimpleGrid>
  );
}
