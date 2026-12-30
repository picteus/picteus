import { type ReactElement, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Badge, Box, Button, Center, Flex, Group, Loader, Stack, UnstyledButton } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { InfiniteData, useInfiniteQuery, useQueries } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { ImageSummary, SearchFilter, SearchImageSummaryResult } from "@picteus/ws-client";

import { useModalContext } from "app/context";
import { queryKeys } from "app/query";
import { ImageService } from "app/services";
import Common from "../../../Common/Common.ts";
import EmptyStateBox from "../../../EmptyStateBox/EmptyStateBox.tsx";
import FlexScrollArea from "../../../FlexScrollArea/FlexScrollArea.tsx";
import ImageThumbnail from "../../../ImageThumbnail/ImageThumbnail.tsx";
import {
  buildPickerConstraintsKey,
  buildSearchFilterWithConstraints,
  type ImagePickerConstraintsType,
  isMaximumSelectionReached,
  isSingleImageSelection,
  resolveEmptyStateForConstraints
} from "../../ImagePickerUtils.ts";
import ImagePickerGrid from "../ImagePickerGrid/ImagePickerGrid.tsx";
import PickerOverlayPanel from "../PickerOverlayPanel/PickerOverlayPanel.tsx";

import style from "./GroupedImagesPickerTab.module.scss";


const GROUP_PREVIEW_COUNT = 4;
const GROUP_IMAGES_PAGE_SIZE = 40;
const MOSAIC_SINGLE_THUMB_EDGE = 384;
const MOSAIC_GRID_THUMB_EDGE = 200;

interface GroupPreviewCardPropsType<TItem>
{

  readonly item: TItem;
  readonly previewItems: readonly ImageSummary[];
  readonly label: ReactNode;
  readonly onSelectItem: (item: TItem) => void;

}

function GroupPreviewCard<TItem>({
  item,
  previewItems,
  label,
  onSelectItem
}: GroupPreviewCardPropsType<TItem>): ReactElement
{
  const mosaicModifierClass = previewItems.length === 1
    ? ` ${style.groupMosaicSingle}`
    : (previewItems.length === 2 ? ` ${style.groupMosaicPair}` : "");
  const thumbRequestEdge = previewItems.length === 1 ? MOSAIC_SINGLE_THUMB_EDGE : MOSAIC_GRID_THUMB_EDGE;

  return (
    <UnstyledButton
      p={6}
      pb={8}
      ta="left"
      className={style.groupCard}
      onClick={() => onSelectItem(item)}
    >
      <Stack gap="xs">
        <Box w="100%" bdrs="md" className={`${style.groupMosaic}${mosaicModifierClass}`}>
          {previewItems.slice(0, GROUP_PREVIEW_COUNT).map(previewItem => (
            <ImageThumbnail
              key={previewItem.id}
              imageOrUrl={previewItem}
              edge="100%"
              requestEdge={thumbRequestEdge}
              fit="cover"
              radius={0}
              loading="lazy"
            />
          ))}
        </Box>
        <Box px={2} w="100%">
          {label}
        </Box>
      </Stack>
    </UnstyledButton>
  );
}

interface GroupedImagesPickerTabPropsType<TItem, TItemId extends string | number = string | number>
{

  readonly isActive: boolean;
  readonly items: readonly TItem[];
  readonly isItemsLoading: boolean;
  readonly getItemId: (item: TItem) => TItemId;
  readonly getItemSearchFilter: (item: TItem) => SearchFilter | undefined;
  readonly renderCardLabel: (item: TItem) => ReactNode;
  readonly renderActivePill: (item: TItem) => ReactNode;
  readonly renderToolbar?: (nonEmptyItems: readonly TItem[]) => ReactNode;
  readonly filterAndSortItems?: (
    items: readonly TItem[],
    imageCounts: Readonly<Record<TItemId, number>>
  ) => readonly TItem[];
  readonly hasActiveFilter?: boolean;
  readonly onClearFilter?: () => void;
  readonly noMatchingItemsTitle?: string;
  readonly noMatchingItemsDescription?: string;
  readonly clearFilterLabel?: string;
  readonly backButtonLabel: string;
  readonly previewQueryScope: string;
  readonly imagesQueryScope: string;
  readonly emptyStateScope: "collection" | "repository";
  readonly noItemsTitle: string;
  readonly noItemsDescription: string;
  readonly emptyItemTitle: string;
  readonly emptyItemDescription: string;
  readonly selectedIds: readonly string[];
  readonly constraints?: ImagePickerConstraintsType;
  readonly onToggle: (imageId: string) => void;
  readonly onSelectMany: (imageIds: readonly string[]) => void;

}

export default function GroupedImagesPickerTab<TItem, TItemId extends string | number = string | number>({
  isActive,
  items,
  isItemsLoading,
  getItemId,
  getItemSearchFilter,
  renderCardLabel,
  renderActivePill,
  renderToolbar,
  filterAndSortItems,
  hasActiveFilter = false,
  onClearFilter,
  noMatchingItemsTitle,
  noMatchingItemsDescription,
  clearFilterLabel,
  backButtonLabel,
  previewQueryScope,
  imagesQueryScope,
  emptyStateScope,
  noItemsTitle,
  noItemsDescription,
  emptyItemTitle,
  emptyItemDescription,
  selectedIds,
  constraints,
  onToggle,
  onSelectMany
}: GroupedImagesPickerTabPropsType<TItem, TItemId>): ReactElement
{
  const [ t ] = useTranslation();
  const modalContext = useModalContext();
  const setCloseGuard = modalContext?.setCloseGuard;
  const [ activeItem, setActiveItem ] = useState<TItem | null>(null);
  const groupViewportRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const countRange = constraints?.countRange;
  const isSingle = isSingleImageSelection(countRange);
  const isMaximumReached = isMaximumSelectionReached(countRange, selectedIds.length);
  const maximumCount = countRange?.maximum;
  const constraintsKey = buildPickerConstraintsKey(constraints);
  const libraryConstraintEmptyState = resolveEmptyStateForConstraints(constraints, "library", t);
  const itemConstraintEmptyState = resolveEmptyStateForConstraints(constraints, emptyStateScope, t);

  useEffect(() =>
  {
    if (setCloseGuard === undefined || isActive === false || activeItem === null)
    {
      return;
    }

    setCloseGuard((): void =>
    {
      setActiveItem(null);
    });

    return (): void =>
    {
      setCloseGuard(undefined);
    };
  }, [ setCloseGuard, isActive, activeItem ]);

  const previewQueries = useQueries({
    queries: items.map(item => ({
      queryKey: queryKeys.images.pickerSummaries(previewQueryScope, `${getItemId(item)}|${constraintsKey}`),
      queryFn: (): Promise<SearchImageSummaryResult> =>
      {
        return ImageService.searchSummaries({
          filter: buildSearchFilterWithConstraints(getItemSearchFilter(item), constraints),
          range: { take: GROUP_PREVIEW_COUNT }
        });
      }
    }))
  });

  const isAnyPreviewPending = items.length > 0 && previewQueries.some(query => query.isPending === true);

  const nonEmptyEntries = items
    .map((item, index) => ({
      item,
      previewItems: previewQueries[index]?.data?.items ?? [],
      totalCount: previewQueries[index]?.data?.totalCount ?? 0
    }))
    .filter(({ previewItems }) => previewItems.length > 0);

  const nonEmptyBaseItems = nonEmptyEntries.map(({ item }) => item);
  const previewItemsById = new Map<TItemId, readonly ImageSummary[]>(
    nonEmptyEntries.map(({ item, previewItems }) => [ getItemId(item), previewItems ])
  );
  const imageCounts = Object.fromEntries(
    nonEmptyEntries.map(({ item, totalCount }) => [ getItemId(item), totalCount ])
  ) as Readonly<Record<TItemId, number>>;

  const displayedItems = filterAndSortItems !== undefined
    ? filterAndSortItems(nonEmptyBaseItems, imageCounts)
    : nonEmptyBaseItems;

  const isShowingToolbar =
    isItemsLoading === false &&
    isAnyPreviewPending === false &&
    nonEmptyEntries.length > 0 &&
    renderToolbar !== undefined;

  const activeItemId = activeItem !== null ? getItemId(activeItem) : undefined;

  const {
    data: groupImagesPages,
    isLoading: isGroupImagesLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage
  } = useInfiniteQuery<
    SearchImageSummaryResult,
    Error,
    InfiniteData<SearchImageSummaryResult>,
    ReturnType<typeof queryKeys.images.pickerSummaries>,
    number
  >({
    queryKey: queryKeys.images.pickerSummaries(
      imagesQueryScope,
      `${activeItemId ?? "none"}|${constraintsKey}`
    ),
    initialPageParam: 0,
    queryFn: ({ pageParam }): Promise<SearchImageSummaryResult> =>
    {
      return ImageService.searchSummaries({
        filter: buildSearchFilterWithConstraints(
          activeItem !== null ? getItemSearchFilter(activeItem) : undefined,
          constraints
        ),
        range: { skip: pageParam, take: GROUP_IMAGES_PAGE_SIZE }
      });
    },
    getNextPageParam: (lastPage, allPages): number | undefined =>
    {
      const loadedCount = allPages.reduce((sum, page) => sum + page.items.length, 0);
      if (lastPage.items.length === 0 || loadedCount >= lastPage.totalCount)
      {
        return undefined;
      }
      return loadedCount;
    },
    enabled: activeItem !== null
  });

  const groupImages = useMemo<ImageSummary[]>(() =>
  {
    const seenIds = new Set<string>();
    const result: ImageSummary[] = [];
    for (const page of groupImagesPages?.pages ?? [])
    {
      for (const image of page.items)
      {
        if (seenIds.has(image.id) === false)
        {
          seenIds.add(image.id);
          result.push(image);
        }
      }
    }
    return result;
  }, [ groupImagesPages ]);

  const activeItemTotalCount = groupImagesPages?.pages[0]?.totalCount ?? groupImages.length;
  const canSelectAllInGroup =
    isSingle === false &&
    isMaximumReached === false &&
    activeItemTotalCount > 0 &&
    activeItemTotalCount <= GROUP_IMAGES_PAGE_SIZE &&
    (maximumCount === undefined || activeItemTotalCount <= maximumCount);

  useEffect(() =>
  {
    if (activeItem === null || hasNextPage !== true)
    {
      return;
    }
    const sentinel = loadMoreSentinelRef.current;
    const viewport = groupViewportRef.current;
    if (sentinel === null || viewport === null)
    {
      return;
    }

    const observer = new IntersectionObserver(
      entries =>
      {
        if (entries.some(entry => entry.isIntersecting === true) && isFetchingNextPage === false)
        {
          void fetchNextPage();
        }
      },
      {
        root: viewport,
        rootMargin: "200px 0px"
      }
    );

    observer.observe(sentinel);
    return (): void => observer.disconnect();
  }, [ activeItem, hasNextPage, isFetchingNextPage, fetchNextPage, groupImages.length ]);

  const isShowingActiveItem = activeItem !== null;

  return (
    <Box pos="relative" flex={1} mih={0}>
      <PickerOverlayPanel isHidden={isShowingActiveItem}>
        {isShowingToolbar === true && (
          <Box pt="md" pb="sm" flex="0 0 auto">
            {renderToolbar(nonEmptyBaseItems)}
          </Box>
        )}
        <FlexScrollArea offsetScrollbars="present" isContentFlex>
          <Flex direction="column" flex={1} w="100%" mih={0} pt={isShowingToolbar === true ? undefined : "md"}>
            {isItemsLoading === true || isAnyPreviewPending === true ? (
              <Center flex={1} mih={240}>
                <Loader size="sm"/>
              </Center>
            ) : nonEmptyEntries.length === 0 ? (
              <EmptyStateBox
                minHeight={200}
                title={items.length > 0 && libraryConstraintEmptyState !== undefined
                  ? libraryConstraintEmptyState.title
                  : noItemsTitle}
                description={items.length > 0 && libraryConstraintEmptyState !== undefined
                  ? libraryConstraintEmptyState.description
                  : noItemsDescription}
              />
            ) : displayedItems.length === 0 && hasActiveFilter === true ? (
              <EmptyStateBox
                minHeight={200}
                title={noMatchingItemsTitle}
                description={noMatchingItemsDescription}
                action={onClearFilter !== undefined ? (
                  <Button variant="default" size="xs" onClick={onClearFilter}>
                    {clearFilterLabel ?? t("catalog.filters.clearFilters")}
                  </Button>
                ) : undefined}
              />
            ) : (
              <Box className={style.groupsGrid}>
                {displayedItems.map(item => (
                  <GroupPreviewCard
                    key={getItemId(item)}
                    item={item}
                    previewItems={previewItemsById.get(getItemId(item)) ?? []}
                    label={renderCardLabel(item)}
                    onSelectItem={setActiveItem}
                  />
                ))}
              </Box>
            )}
          </Flex>
        </FlexScrollArea>
      </PickerOverlayPanel>

      {activeItem !== null && (
        <PickerOverlayPanel>
          <Group
            justify="space-between"
            align="center"
            wrap="wrap"
            pt="md"
            pb="sm"
            flex="0 0 auto"
          >
            <Group gap="xs" align="center">
              <Button
                variant="subtle"
                size="xs"
                leftSection={<IconArrowLeft size={14} stroke={Common.IconStrokeSize}/>}
                onClick={() => setActiveItem(null)}
              >
                {backButtonLabel}
              </Button>
              {renderActivePill(activeItem)}
            </Group>

            {canSelectAllInGroup === true && (
              <Button
                variant="light"
                size="xs"
                rightSection={
                  <Badge size="xs" color="blue" variant="filled">
                    {activeItemTotalCount}
                  </Badge>
                }
                onClick={() => onSelectMany(groupImages.map(image => image.id))}
              >
                {t("filters.selectAll")}
              </Button>
            )}
          </Group>

          <FlexScrollArea
            key={activeItemId}
            viewportRef={groupViewportRef}
            offsetScrollbars="present"
            isContentFlex
          >
            <Flex direction="column" flex={1} w="100%" mih={0}>
              {isGroupImagesLoading === true ? (
                <Center flex={1} mih={240}>
                  <Loader size="sm"/>
                </Center>
              ) : groupImages.length === 0 ? (
                <EmptyStateBox
                  minHeight={200}
                  title={itemConstraintEmptyState?.title ?? emptyItemTitle}
                  description={itemConstraintEmptyState?.description ?? emptyItemDescription}
                />
              ) : (
                <>
                  <ImagePickerGrid
                    images={groupImages}
                    selectedIds={selectedIds}
                    countRange={countRange}
                    onToggle={onToggle}
                  />
                  {hasNextPage === true && (
                    <Box ref={loadMoreSentinelRef} h={1}/>
                  )}
                  {isFetchingNextPage === true && (
                    <Center py="sm">
                      <Loader size="xs"/>
                    </Center>
                  )}
                </>
              )}
            </Flex>
          </FlexScrollArea>
        </PickerOverlayPanel>
      )}
    </Box>
  );
}
