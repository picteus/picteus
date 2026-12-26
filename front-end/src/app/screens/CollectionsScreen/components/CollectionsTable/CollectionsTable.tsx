import { ReactElement, useMemo } from "react";
import { Flex, Group, NumberFormatter, Skeleton, Stack, Table, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";

import { Collection } from "@picteus/ws-client";

import { CollectionsSortCriterionType } from "types";
import { CollectionSummaryStateType } from "app/hooks";
import {
  CollectionMosaic,
  Common,
  FormatedDate,
  ImageThumbnailStrip,
  NoValue,
  OverlayActionAnchor,
  SortableTableHeader,
  StandardTable,
  TableHeaderCell,
  VIEW_IMAGES_ROW_CLASS,
  ViewImagesAction
} from "app/components";

import CollectionKindLabel from "../CollectionKindLabel/CollectionKindLabel.tsx";
import CollectionMenu, { type CollectionMenuActionsType } from "../CollectionMenu/CollectionMenu.tsx";


const RECENT_PREVIEW_COUNT = 3;
const RECENT_PREVIEW_EDGE = 32;
const RECENT_SKELETON_INDICES = [ 0, 1, 2 ] as const;

type CollectionsTablePropsType = CollectionMenuActionsType & {
  readonly collections: readonly Collection[];
  readonly summariesById: ReadonlyMap<number, CollectionSummaryStateType>;
  readonly sortCriterion: CollectionsSortCriterionType;
  readonly isSortAscending: boolean;
  readonly onSort: (criterion: CollectionsSortCriterionType) => void;
  readonly onOpen: (collection: Collection) => void;
};

export default function CollectionsTable({
  collections,
  summariesById,
  sortCriterion,
  isSortAscending,
  onSort,
  onOpen,
  onViewImages,
  onViewInExplore,
  onRename,
  onDuplicate,
  onEmpty,
  onDelete
}: CollectionsTablePropsType): ReactElement
{
  const [ t ] = useTranslation();

  const renderedRows = useMemo(
    () => collections.map(collection =>
    {
      const summary = summariesById.get(collection.id);
      const isLoadingSummary = summary?.isLoading === true;
      const previewImages = summary?.items ?? [];
      const imageCount = summary?.totalCount;

      return (
        <Table.Tr
          key={collection.id}
          className={VIEW_IMAGES_ROW_CLASS}
          onClick={() => onOpen(collection)}
        >
          <Table.Td maw={420}>
            <Group gap="sm" wrap="nowrap" miw={0}>
              <CollectionMosaic
                images={previewImages}
                isLoading={isLoadingSummary}
                variant="mini"
                miniEdge={Common.IconLargeSize}
              />
              <Stack gap={2} miw={0} flex={1}>
                <Text size="sm" fw={600} truncate="end">
                  {collection.name}
                </Text>
                {collection.comment !== undefined && collection.comment.trim().length > 0 && (
                  <Text size="xs" c="dimmed" truncate="end">
                    {collection.comment}
                  </Text>
                )}
              </Stack>
            </Group>
          </Table.Td>
          <Table.Td>
            <CollectionKindLabel collection={collection}/>
          </Table.Td>
          <Table.Td>
            {isLoadingSummary === true ? (
              <Flex gap={4} align="center">
                {RECENT_SKELETON_INDICES.map(index => (
                  <Skeleton key={index} w={RECENT_PREVIEW_EDGE} h={RECENT_PREVIEW_EDGE} radius="sm"/>
                ))}
              </Flex>
            ) : previewImages.length === 0 ? (
              <NoValue/>
            ) : (
              <ImageThumbnailStrip
                images={previewImages.slice(0, RECENT_PREVIEW_COUNT)}
                edge={RECENT_PREVIEW_EDGE}
                gap={4}
                fit="cover"
                radius="sm"
              />
            )}
          </Table.Td>
          <Table.Td>
            <Flex justify="flex-end">
              {isLoadingSummary === true || imageCount === undefined ? (
                <Skeleton w={36} h={16} radius="xl"/>
              ) : (
                <Text size="sm" ta="right">
                  <NumberFormatter value={imageCount} thousandSeparator/>
                </Text>
              )}
            </Flex>
          </Table.Td>
          <Table.Td>
            <Text size="sm">
              <FormatedDate timestamp={collection.creationDate}/>
            </Text>
          </Table.Td>
          <Table.Td onClick={event => event.stopPropagation()}>
            <Flex justify="flex-end" align="center">
              <OverlayActionAnchor
                actions={(
                  <ViewImagesAction
                    onViewImages={() => onViewImages(collection)}
                    onViewInExplore={() => onViewInExplore(collection)}
                  />
                )}
              >
                <CollectionMenu
                  collection={collection}
                  imageCount={imageCount}
                  onViewImages={onViewImages}
                  onViewInExplore={onViewInExplore}
                  onRename={onRename}
                  onDuplicate={onDuplicate}
                  onEmpty={onEmpty}
                  onDelete={onDelete}
                />
              </OverlayActionAnchor>
            </Flex>
          </Table.Td>
        </Table.Tr>
      );
    }),
    [ collections, summariesById, onOpen, onViewImages, onViewInExplore, onRename, onDuplicate, onEmpty, onDelete ]
  );

  return (
    <StandardTable
      isScrollable={false}
      header={(
        <>
          <SortableTableHeader
            criterion="name"
            label={t("collectionsScreen.table.collection")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
          />
          <SortableTableHeader
            criterion="kind"
            label={t("collectionsScreen.kind.label")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            w={120}
          />
          <TableHeaderCell w={160}>{t("catalog.recentImages")}</TableHeaderCell>
          <SortableTableHeader
            criterion="imageCount"
            label={t("field.images")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            align="right"
            w={110}
          />
          <SortableTableHeader
            criterion="createdOn"
            label={t("field.createdOn")}
            activeCriterion={sortCriterion}
            isSortAscending={isSortAscending}
            onSort={onSort}
            w={160}
          />
          <TableHeaderCell w={52}/>
        </>
      )}
    >
      {renderedRows}
    </StandardTable>
  );
}
