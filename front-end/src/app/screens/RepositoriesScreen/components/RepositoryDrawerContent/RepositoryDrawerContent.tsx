import { type ReactElement, useMemo } from "react";
import { Alert, Button, CopyButton, Flex, Paper, Stack, Switch, Text } from "@mantine/core";
import { IconAppWindow, IconFolderExclamation, IconRadar2, IconUpload } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Repository, RepositoryActivity, RepositoryMode } from "@picteus/ws-client";

import { removeFilePrefixFromUrl, shortenPath } from "utils";
import { useOpenExplorer, useRepositoryLifecycleActions } from "app/hooks";
import { RepositoriesService } from "app/services";
import {
  ActionLink,
  CatalogDetailDrawerContent,
  CatalogDrawerImageActions,
  Common,
  NoValue,
  SearchFilterCommandButton
} from "app/components";

import { REPOSITORY_OPEN_IN_NEW_WINDOW_ENABLED } from "../../RepositoriesConstants.ts";
import { RepositoryPreviews, RepositoryStatusPill } from "..";


const DRAWER_PREVIEWS_COUNT = 6;
const DRAWER_PREVIEW_EDGE = 138;
const CARD_ICON_SIZE = 18;

type RepositoryDrawerContentPropsType = {
  readonly repository: Repository;
  readonly activity?: RepositoryActivity;
  readonly imageCount?: number;
  readonly onViewImages?: () => void;
  readonly onViewInExplore?: () => void;
  readonly onOpenInNewWindow?: () => void;
  readonly onUploadImages?: () => void;
};

export default function RepositoryDrawerContent({
  repository,
  activity,
  imageCount,
  onViewImages,
  onViewInExplore,
  onOpenInNewWindow,
  onUploadImages
}: RepositoryDrawerContentPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const openExplorer = useOpenExplorer();
  const { watchRepository, stopWatchingRepository } = useRepositoryLifecycleActions();

  const isDisabled = repository.mode === RepositoryMode.Disabled;
  const isUnavailable = repository.available === false;
  const isFromExtension = RepositoriesService.isFromExtension(repository) === true;
  const isWatching = repository.mode === RepositoryMode.Watching;
  const isActivelyWatching = isWatching === true && isUnavailable === false;
  const areActionsDisabled = isDisabled === true || isUnavailable === true;
  const isKnownEmpty = imageCount === 0;
  const canUploadImages = isFromExtension === false && onUploadImages !== undefined;
  const path = removeFilePrefixFromUrl(repository.url) ?? repository.url;
  const displayPath = shortenPath(path);
  const hasActions = onViewImages !== undefined
    || onViewInExplore !== undefined
    || canUploadImages === true
    || (REPOSITORY_OPEN_IN_NEW_WINDOW_ENABLED && onOpenInNewWindow !== undefined);
  const repositoryFilter = useMemo(
    () => RepositoriesService.createSearchFilter(repository.id),
    [ repository.id ]
  );

  function handleToggleWatch(isChecked: boolean): void
  {
    if (isChecked === true)
    {
      watchRepository(repository);
    }
    else
    {
      stopWatchingRepository(repository);
    }
  }

  const watchDescriptionKey = isUnavailable === true
    ? "repositoryScreen.drawer.watchFolderUnavailable"
    : (isDisabled === true
      ? "repositoryScreen.drawer.watchFolderDisabled"
      : "repositoryScreen.drawer.watchFolderDescription");

  return (
    <CatalogDetailDrawerContent
      statusRow={(
        <Flex gap="xs" align="center">
          <RepositoryStatusPill repository={repository} activity={activity}/>
          {isDisabled === false && imageCount !== undefined && (
            <Text size="sm" c="dimmed">{t("repositoryScreen.imagesCount", { count: imageCount })}</Text>
          )}
        </Flex>
      )}
      beforeActions={(
        <>
          {isUnavailable === true && (
            <Alert
              color="orange"
              variant="light"
              radius="sm"
              title={t("repositoryScreen.drawer.folderNotFoundTitle")}
              icon={<IconFolderExclamation size={CARD_ICON_SIZE} stroke={Common.IconStrokeSize}/>}
            >
              <Text size="xs">
                {t("repositoryScreen.drawer.folderNotFoundDescription", { path: displayPath })}
              </Text>
            </Alert>
          )}
          <Paper withBorder radius="sm" px="sm" py={10}>
            <Flex align="center" gap="sm" wrap="nowrap">
              <IconRadar2
                size={CARD_ICON_SIZE}
                stroke={Common.IconStrokeSize}
                color={isActivelyWatching === true ? "var(--mantine-color-blue-filled)" : "var(--mantine-color-dimmed)"}
                style={{ flexShrink: 0 }}
              />
              <Stack gap={2} flex={1} miw={0}>
                <Text size="sm" fw={500} c={areActionsDisabled === true ? "dimmed" : undefined}>
                  {t("repositoryScreen.drawer.watchFolderTitle")}
                </Text>
                <Text size="xs" c="dimmed">
                  {t(watchDescriptionKey)}
                </Text>
              </Stack>
              <Switch
                checked={isActivelyWatching}
                disabled={areActionsDisabled}
                onChange={event => handleToggleWatch(event.currentTarget.checked)}
              />
            </Flex>
          </Paper>
        </>
      )}
      actions={hasActions === true ? (
        <>
          {onViewImages !== undefined && onViewInExplore !== undefined && (
            <CatalogDrawerImageActions
              isDisabled={areActionsDisabled}
              onViewImages={onViewImages}
              onViewInExplore={onViewInExplore}
            />
          )}
          {REPOSITORY_OPEN_IN_NEW_WINDOW_ENABLED && onOpenInNewWindow !== undefined && (
            <Button
              disabled={areActionsDisabled}
              variant="default"
              leftSection={<IconAppWindow size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
              onClick={onOpenInNewWindow}
            >
              {t("repositoryScreen.drawer.openInNewWindow")}
            </Button>
          )}
          {canUploadImages === true && (
            <Button
              disabled={areActionsDisabled}
              variant="default"
              leftSection={<IconUpload size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
              onClick={onUploadImages}
            >
              {t("repositoryScreen.uploadImages")}
            </Button>
          )}
          <SearchFilterCommandButton
            filter={repositoryFilter}
            imageCount={imageCount}
            isDisabled={areActionsDisabled === true || isKnownEmpty === true}
          />
        </>
      ) : undefined}
      recentImagesAction={areActionsDisabled === false && onViewImages !== undefined && imageCount !== undefined ? (
        <ActionLink size="xs" onClick={onViewImages}>
          {t("repositoryScreen.drawer.viewAll", { number: imageCount })}
        </ActionLink>
      ) : undefined}
      recentImages={(
        <RepositoryPreviews repositoryId={repository.id} count={DRAWER_PREVIEWS_COUNT} edge={DRAWER_PREVIEW_EDGE}/>
      )}
      metadata={{
        id: repository.id,
        creationDate: repository.creationDate,
        modificationDate: repository.modificationDate
      }}
    >
      <Stack gap={6}>
        <Text size="xs" fw={500} c="dimmed">{t("repositoryScreen.drawer.folder")}</Text>
        <Text size="sm">{path}</Text>
        <Flex gap="md" align="center">
          <ActionLink disabled={isUnavailable} onClick={() => void openExplorer(path)}>
            {t("repositoryScreen.drawer.showInFinder")}
          </ActionLink>
          <CopyButton value={path} timeout={1200}>
            {({ copy }) => (
              <ActionLink onClick={copy}>
                {t("repositoryScreen.drawer.copyPath")}
              </ActionLink>
            )}
          </CopyButton>
        </Flex>
      </Stack>
      <Stack gap={6}>
        <Text size="xs" fw={500} c="dimmed">{t("field.comment")}</Text>
        {repository.comment ? <Text size="sm">{repository.comment}</Text> : <NoValue/>}
      </Stack>
    </CatalogDetailDrawerContent>
  );
}
