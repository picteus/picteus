import { type ReactElement, useCallback, useMemo } from "react";
import { Badge, Group, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { type Repository, RepositoryMode } from "@picteus/ws-client";

import { type RepositoriesOriginFilterType, type RepositoriesSortCriterionType } from "types";
import { useRepositories } from "app/hooks";
import { RepositoriesService } from "app/services";
import RepositoriesToolbar from "../../../RepositoriesToolbar/RepositoriesToolbar.tsx";
import RepositoryIcon from "../../../RepositoryIcon/RepositoryIcon.tsx";
import { buildRepositorySearchFilter, type ImagePickerConstraintsType } from "../../ImagePickerUtils.ts";
import useGroupedPickerToolbarState from "../../useGroupedPickerToolbarState.ts";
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
  const {
    searchText,
    setSearchText,
    segmentFilter: originFilter,
    setSegmentFilter: setOriginFilter,
    sortCriterion,
    isSortAscending,
    handleSortCriterionChange,
    handleSortDirectionToggle,
    handleClearFilter,
    hasActiveFilter
  } = useGroupedPickerToolbarState<RepositoriesOriginFilterType, RepositoriesSortCriterionType>({
    defaultSegment: "all",
    defaultSortCriterion: "name",
    getDefaultAscending: RepositoriesService.isDefaultSortAscending
  });

  const eligibleRepositories = useMemo<Repository[]>(
    () => repositories.filter(repository => repository.mode !== RepositoryMode.Disabled && repository.available === true),
    [ repositories ]
  );

  const filterAndSortItems = useCallback((
    nonEmptyRepositories: readonly Repository[],
    imageCounts: Readonly<Record<string, number>>
  ): readonly Repository[] =>
  {
    const normalizedSearch = searchText.trim().toLowerCase();
    return nonEmptyRepositories
      .filter(repository =>
        RepositoriesService.matchesOrigin(repository, originFilter) === true
        && RepositoriesService.matchesSearch(repository, normalizedSearch) === true
      )
      .sort((first, second) =>
        RepositoriesService.compareRepositories(first, second, sortCriterion, isSortAscending, imageCounts)
      );
  }, [ isSortAscending, originFilter, searchText, sortCriterion ]);

  const renderToolbar = useCallback((nonEmptyRepositories: readonly Repository[]): ReactElement =>
  {
    const originCounts = RepositoriesService.computeOriginCounts(nonEmptyRepositories);
    return (
      <RepositoriesToolbar
        searchText={searchText}
        onSearchTextChange={setSearchText}
        originFilter={originFilter}
        onOriginFilterChange={setOriginFilter}
        originCounts={originCounts}
        withStatusSort={false}
        sortCriterion={sortCriterion}
        isSortAscending={isSortAscending}
        onSortCriterionChange={handleSortCriterionChange}
        onSortDirectionToggle={handleSortDirectionToggle}
        size="xs"
      />
    );
  }, [
    handleSortCriterionChange,
    handleSortDirectionToggle,
    isSortAscending,
    originFilter,
    searchText,
    setOriginFilter,
    setSearchText,
    sortCriterion
  ]);

  return (
    <GroupedImagesPickerTab<Repository, string>
      isActive={isActive}
      items={eligibleRepositories}
      isItemsLoading={isRepositoriesLoading}
      getItemId={repository => repository.id}
      getItemSearchFilter={repository => buildRepositorySearchFilter(repository.id)}
      renderCardLabel={repository => <RepositoryPickerLabel repository={repository}/>}
      renderActivePill={repository => <RepositoryPickerLabel repository={repository} variant="pill"/>}
      renderToolbar={renderToolbar}
      filterAndSortItems={filterAndSortItems}
      hasActiveFilter={hasActiveFilter}
      onClearFilter={handleClearFilter}
      noMatchingItemsTitle={t("repositoryScreen.emptyFiltered.title")}
      noMatchingItemsDescription={t("repositoryScreen.emptyFiltered.description")}
      clearFilterLabel={t("catalog.filters.clearFilters")}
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
