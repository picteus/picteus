import { type ReactElement, useMemo } from "react";
import { Badge, Group, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type Repository, RepositoryMode } from "@picteus/ws-client";

import { useRepositories } from "app/hooks";
import RepositoryIcon from "../../../RepositoryIcon/RepositoryIcon.tsx";
import { buildRepositorySearchFilter, type ImagePickerConstraintsType } from "../../ImagePickerUtils.ts";
import GroupedImagesPickerTab from "../GroupedImagesPickerTab/GroupedImagesPickerTab.tsx";


interface RepositoryPickerLabelPropsType
{

  readonly repository: Repository;
  readonly variant?: "plain" | "pill";

}

function RepositoryPickerLabel({
  repository,
  variant = "plain"
}: RepositoryPickerLabelPropsType): ReactElement
{
  if (variant === "pill")
  {
    return (
      <Badge
        variant="default"
        size="md"
        bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
        tt="none"
        pl={6}
        pr={7}
        leftSection={<RepositoryIcon repository={repository} size="xs"/>}
      >
        {repository.name}
      </Badge>
    );
  }

  return (
    <Group gap={6} wrap="nowrap" miw={0}>
      <RepositoryIcon repository={repository} size="xs"/>
      <Text size="sm" fw={500} truncate="end">
        {repository.name}
      </Text>
    </Group>
  );
}

interface RepositoriesPickerTabPropsType
{

  readonly isActive: boolean;
  readonly selectedIds: readonly string[];
  readonly constraints?: ImagePickerConstraintsType;
  readonly onToggle: (imageId: string) => void;
  readonly onSelectMany: (imageIds: readonly string[]) => void;

}

export default function RepositoriesPickerTab({
  isActive,
  selectedIds,
  constraints,
  onToggle,
  onSelectMany
}: RepositoriesPickerTabPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const { data: repositories = [], isLoading: isRepositoriesLoading } = useRepositories();

  const visibleRepositories = useMemo<Repository[]>(() =>
  {
    return repositories
      .filter(repository => repository.mode !== RepositoryMode.Disabled && repository.available === true)
      .sort((first, second) => first.name.localeCompare(second.name));
  }, [ repositories ]);

  return (
    <GroupedImagesPickerTab<Repository>
      isActive={isActive}
      items={visibleRepositories}
      isItemsLoading={isRepositoriesLoading}
      getItemId={repository => repository.id}
      getItemSearchFilter={repository => buildRepositorySearchFilter(repository.id)}
      renderCardLabel={repository => <RepositoryPickerLabel repository={repository}/>}
      renderActivePill={repository => <RepositoryPickerLabel repository={repository} variant="pill"/>}
      backButtonLabel={t("field.repositories")}
      previewQueryScope="repositoryPreview"
      imagesQueryScope="repositoryImages"
      emptyStateScope="repository"
      noItemsTitle={t("imagePicker.noRepositoriesTitle")}
      noItemsDescription={t("imagePicker.noRepositoriesDescription")}
      emptyItemTitle={t("imagePicker.emptyRepositoryTitle")}
      emptyItemDescription={t("imagePicker.emptyRepositoryDescription")}
      selectedIds={selectedIds}
      constraints={constraints}
      onToggle={onToggle}
      onSelectMany={onSelectMany}
    />
  );
}
