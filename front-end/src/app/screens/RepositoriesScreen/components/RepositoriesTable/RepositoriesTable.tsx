import { type ReactElement, useMemo } from "react";
import { Flex, Table, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { Repository, RepositoryActivity, RepositoryMode } from "@picteus/ws-client";

import { RepositoriesSortCriterionType } from "types";
import {
  FormatedDate,
  OverlayActionAnchor,
  RepositoryIdentity,
  SortableTableHeader,
  StandardTable,
  TableHeaderCell,
  VIEW_IMAGES_ROW_CLASS,
  ViewImagesAction
} from "app/components";

import { RepositoryMenu, RepositoryPreviews, RepositoryStatusPill } from "..";
import { type RepositoryCardActionsType } from "../RepositoryCard/RepositoryCard.tsx";


type RepositoriesTablePropsType = RepositoryCardActionsType & {
  readonly repositories: readonly Repository[];
  readonly imageCounts: Readonly<Record<string, number>>;
  readonly activities: ReadonlyMap<string, RepositoryActivity>;
  readonly sortCriterion: RepositoriesSortCriterionType;
  readonly isSortAscending: boolean;
  readonly onSort: (criterion: RepositoriesSortCriterionType) => void;
};

export default function RepositoriesTable({
  repositories,
  imageCounts,
  activities,
  sortCriterion,
  isSortAscending,
  onSort,
  onOpen,
  onViewImages,
  onViewInExplore,
  onOpenInNewWindow,
  onUploadImages,
  onEdit,
  onDeleted
}: RepositoriesTablePropsType): ReactElement
{
  const [ t ] = useTranslation();

  const renderedRows = useMemo(
    () => repositories.map(repository =>
    {
      const isDisabled = repository.mode === RepositoryMode.Disabled;
      return (
        <Table.Tr
          key={repository.id}
          className={VIEW_IMAGES_ROW_CLASS}
          onClick={() => onOpen(repository)}
        >
          <Table.Td>
            <RepositoryIdentity repository={repository}/>
          </Table.Td>
          <Table.Td>
            <RepositoryPreviews repositoryId={repository.id} count={3} edge={40}/>
          </Table.Td>
          <Table.Td>
            <Text size="sm" truncate>
              {imageCounts[repository.id] ?? ""}
            </Text>
          </Table.Td>
          <Table.Td>
            <Text size="sm" truncate><FormatedDate timestamp={repository.creationDate}/></Text>
          </Table.Td>
          <Table.Td>
            <RepositoryStatusPill repository={repository} activity={activities.get(repository.id)}/>
          </Table.Td>
          <Table.Td onClick={event => event.stopPropagation()}>
            <Flex justify="flex-end" align="center">
              <OverlayActionAnchor
                actions={isDisabled === false && repository.available === true && (
                  <ViewImagesAction
                    onViewImages={() => onViewImages(repository)}
                    onViewInExplore={() => onViewInExplore(repository)}
                  />
                )}
              >
                <RepositoryMenu
                  repository={repository}
                  imageCount={imageCounts[repository.id]}
                  onViewImages={() => onViewImages(repository)}
                  onViewInExplore={() => onViewInExplore(repository)}
                  onOpenInNewWindow={() => onOpenInNewWindow(repository)}
                  onUploadImages={onUploadImages}
                  onEdit={onEdit}
                  onDeleted={onDeleted}
                />
              </OverlayActionAnchor>
            </Flex>
          </Table.Td>
        </Table.Tr>
      );
    }),
    [ repositories, imageCounts, activities, onOpen, onViewImages, onViewInExplore, onOpenInNewWindow, onUploadImages, onEdit, onDeleted ]
  );

  return (
    <StandardTable
      isScrollable={false}
      layout="fixed"
      header={(
        <>
          <SortableTableHeader
            criterion="name"
            label={t("field.name")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
          />
          <TableHeaderCell w={176}>{t("catalog.recentImages")}</TableHeaderCell>
          <SortableTableHeader
            criterion="imageCount"
            label={t("field.images")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            w={100}
          />
          <SortableTableHeader
            criterion="createdOn"
            label={t("field.createdOn")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            w={160}
          />
          <SortableTableHeader
            criterion="status"
            label={t("field.status")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            w={136}
          />
          <TableHeaderCell w={52}/>
        </>
      )}
    >
      {renderedRows}
    </StandardTable>
  );
}
