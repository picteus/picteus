import { ReactElement } from "react";
import {
  Box,
  Button,
  Center,
  Menu,
  ScrollArea,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  UnstyledButton
} from "@mantine/core";
import { IconChevronDown, IconPhotoSearch, IconPlayerPlay } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Collection, ImageSummary } from "@picteus/ws-client";

import { useCollectionSummaries, useImageDetailModal } from "app/hooks";
import { CollectionService } from "app/services";
import { CatalogDetailDrawerContent, Common, ImageThumbnail, SearchFilterCommandMenuItems } from "app/components";

import CollectionSavedFilters from "../CollectionSavedFilters/CollectionSavedFilters.tsx";

import style from "./CollectionDrawerContent.module.scss";


const DRAWER_PREVIEWS_COUNT = 6;
const DRAWER_THUMB_REQUEST_EDGE = 292;
const DRAWER_SKELETON_INDICES = [ 0, 1, 2, 3, 4, 5 ] as const;
const COMMAND_DROPDOWN_MAX_HEIGHT = "55vh";

type CollectionDrawerContentPropsType = {
  readonly collection: Collection;
  readonly fallbackImageCount: number | undefined;
  readonly onViewInExplore: (collection: Collection) => void;
};

export default function CollectionDrawerContent({
  collection,
  fallbackImageCount,
  onViewInExplore
}: CollectionDrawerContentPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const openImageDetailModal = useImageDetailModal();
  const { items: recentImages, totalCount, isLoading } = useCollectionSummaries(collection, DRAWER_PREVIEWS_COUNT);

  const resolvedCount = totalCount ?? fallbackImageCount;
  const isManual = CollectionService.isManual(collection);
  const isKnownEmpty = resolvedCount === 0;

  function handleOpenImageDetail(image: ImageSummary): void
  {
    openImageDetailModal({
      image,
      images: [ ...recentImages ]
    });
  }

  function renderRecentImages(): ReactElement
  {
    if (isLoading === true)
    {
      return (
        <SimpleGrid cols={3} spacing={6} verticalSpacing={6}>
          {DRAWER_SKELETON_INDICES.map(index => (
            <Skeleton key={index} radius="sm" className={style.previewSkeleton}/>
          ))}
        </SimpleGrid>
      );
    }

    if (recentImages.length === 0)
    {
      return (
        <Center
          h={110}
          px="xs"
          bg="light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-6))"
          bdrs="sm"
          ta="center"
        >
          <Text size="xs" c="dimmed">
            {t("collectionsScreen.emptyMosaic")}
          </Text>
        </Center>
      );
    }

    return (
      <SimpleGrid cols={3} spacing={6} verticalSpacing={6}>
        {recentImages.map(image => (
          <UnstyledButton
            key={image.id}
            type="button"
            w="100%"
            bdrs="sm"
            className={style.previewTile}
            onClick={() => handleOpenImageDetail(image)}
          >
            <Box w="100%" h="100%">
              <ImageThumbnail
                imageOrUrl={image}
                edge="100%"
                requestEdge={DRAWER_THUMB_REQUEST_EDGE}
                fit="cover"
                radius={0}
                loading="lazy"
              />
            </Box>
          </UnstyledButton>
        ))}
      </SimpleGrid>
    );
  }

  const runCommandLabel = resolvedCount !== undefined
    ? t("collectionsScreen.drawer.runCommandOnImages", { count: resolvedCount })
    : t("collectionsScreen.drawer.runCommandGeneric");

  return (
    <CatalogDetailDrawerContent
      actions={(
        <>
          <Button
            fullWidth
            leftSection={<IconPhotoSearch size={18} stroke={Common.IconStrokeSize}/>}
            onClick={() => onViewInExplore(collection)}
          >
            {t("collectionsScreen.menu.viewInExplore")}
          </Button>
          <Menu shadow="md" width="target" position="bottom" withinPortal>
            <Menu.Target>
              <Button
                fullWidth
                variant="default"
                disabled={isKnownEmpty}
                leftSection={<IconPlayerPlay size={14} stroke={Common.IconStrokeSize}/>}
                rightSection={<IconChevronDown size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
              >
                {runCommandLabel}
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              <ScrollArea.Autosize mah={COMMAND_DROPDOWN_MAX_HEIGHT}>
                <SearchFilterCommandMenuItems filter={collection.filter}/>
              </ScrollArea.Autosize>
            </Menu.Dropdown>
          </Menu>
        </>
      )}
      recentImages={renderRecentImages()}
      metadata={{
        id: collection.id.toString(),
        creationDate: collection.creationDate,
        modificationDate: collection.modificationDate
      }}
    >
      {isManual === true ? (
        <Stack gap={6}>
          <Text size="sm" fw={600}>
            {t("collectionsScreen.drawer.pickedByYouTitle")}
          </Text>
          <Text size="sm" c="dimmed">
            {t("collectionsScreen.drawer.pickedByYouDescription")}
          </Text>
        </Stack>
      ) : (
        <CollectionSavedFilters collection={collection}/>
      )}

      {collection.comment !== undefined && collection.comment.trim().length > 0 && (
        <Stack gap={6}>
          <Text size="sm" fw={600}>
            {t("field.comment")}
          </Text>
          <Text size="sm">
            {collection.comment}
          </Text>
        </Stack>
      )}
    </CatalogDetailDrawerContent>
  );
}
