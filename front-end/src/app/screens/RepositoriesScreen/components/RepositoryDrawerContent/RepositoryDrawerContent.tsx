import { type ReactElement, useMemo } from "react";
import { Button, CopyButton, Flex, Stack, Text } from "@mantine/core";
import { IconAppWindow } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Repository, RepositoryActivity, RepositoryMode } from "@picteus/ws-client";

import { removeFilePrefixFromUrl } from "utils";
import { useOpenExplorer } from "app/hooks";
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

type RepositoryDrawerContentPropsType = {
  readonly repository: Repository;
  readonly activity?: RepositoryActivity;
  readonly imageCount?: number;
  readonly onViewImages?: () => void;
  readonly onViewInExplore?: () => void;
  readonly onOpenInNewWindow?: () => void;
};

export default function RepositoryDrawerContent({
  repository,
  activity,
  imageCount,
  onViewImages,
  onViewInExplore,
  onOpenInNewWindow
}: RepositoryDrawerContentPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const openExplorer = useOpenExplorer();

  const isDisabled = repository.mode === RepositoryMode.Disabled;
  const isKnownEmpty = imageCount === 0;
  const path = removeFilePrefixFromUrl(repository.url) ?? repository.url;
  const hasActions = onViewImages !== undefined
    || onViewInExplore !== undefined
    || (REPOSITORY_OPEN_IN_NEW_WINDOW_ENABLED && onOpenInNewWindow !== undefined);
  const repositoryFilter = useMemo(
    () => RepositoriesService.createSearchFilter(repository.id),
    [ repository.id ]
  );

  return (
    <CatalogDetailDrawerContent
      statusRow={(
        <Flex gap="xs" align="center">
          <RepositoryStatusPill repository={repository} activity={activity}/>
          {!isDisabled && imageCount !== undefined && (
            <Text size="sm" c="dimmed">{t("repositoryScreen.imagesCount", { count: imageCount })}</Text>
          )}
        </Flex>
      )}
      actions={hasActions === true ? (
        <>
          {onViewImages !== undefined && onViewInExplore !== undefined && (
            <CatalogDrawerImageActions
              isDisabled={isDisabled}
              onViewImages={onViewImages}
              onViewInExplore={onViewInExplore}
            />
          )}
          {REPOSITORY_OPEN_IN_NEW_WINDOW_ENABLED && onOpenInNewWindow !== undefined && (
            <Button
              disabled={isDisabled}
              variant="default"
              leftSection={<IconAppWindow size={16} stroke={Common.IconStrokeSize}/>}
              onClick={onOpenInNewWindow}
            >
              {t("repositoryScreen.drawer.openInNewWindow")}
            </Button>
          )}
          <SearchFilterCommandButton
            filter={repositoryFilter}
            imageCount={imageCount}
            isDisabled={isDisabled || isKnownEmpty}
          />
        </>
      ) : undefined}
      recentImagesAction={!isDisabled && onViewImages !== undefined && imageCount !== undefined ? (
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
          <ActionLink onClick={() => void openExplorer(path)}>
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
