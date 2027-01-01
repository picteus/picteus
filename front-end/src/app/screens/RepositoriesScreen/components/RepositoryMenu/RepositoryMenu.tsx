import { type ReactElement, useMemo } from "react";
import { Menu } from "@mantine/core";
import {
  IconAppWindow,
  IconEdit,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconPhotoSearch,
  IconPlayerPause,
  IconPlayerPlay,
  IconReload,
  IconTrash,
  IconUpload
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Repository, RepositoryMode, RepositoryState } from "@picteus/ws-client";

import { removeFilePrefixFromUrl } from "utils";
import { useOpenExplorer, useRepositoryLifecycleActions } from "app/hooks";
import { RepositoriesService } from "app/services";
import { Common, EntityIcons, OverflowMenu, SearchFilterCommandSubMenu } from "app/components";

import { REPOSITORY_OPEN_IN_NEW_WINDOW_ENABLED } from "../../RepositoriesConstants.ts";


type RepositoryMenuPropsType = {
  readonly repository: Repository;
  readonly imageCount?: number;
  readonly onEdit?: (repository: Repository) => void;
  readonly onUploadImages?: (repository: Repository) => void;
  readonly onViewImages?: () => void;
  readonly onViewInExplore?: () => void;
  readonly onOpenInNewWindow?: () => void;
  readonly onDeleted: () => void;
};

export default function RepositoryMenu({
  repository,
  imageCount,
  onEdit,
  onUploadImages,
  onViewImages,
  onViewInExplore,
  onOpenInNewWindow,
  onDeleted
}: RepositoryMenuPropsType): ReactElement
{
  const [ t ] = useTranslation();
  const {
    synchronizeRepository,
    enableRepository,
    disableRepository,
    watchRepository,
    stopWatchingRepository,
    deleteRepository
  } = useRepositoryLifecycleActions();
  const openExplorer = useOpenExplorer();

  const isDisabled = repository.mode === RepositoryMode.Disabled;
  const isUnavailable = repository.available === false;
  const isFromExtension = RepositoriesService.isFromExtension(repository) === true;
  const areActionsDisabled = isDisabled === true || isUnavailable === true;
  const isWatching = repository.mode === RepositoryMode.Watching;
  const isIndexing = repository.state === RepositoryState.Indexing;
  const canSynchronize = areActionsDisabled === false && isIndexing === false;
  const isKnownEmpty = imageCount === 0;
  const repositoryFilter = useMemo(
    () => RepositoriesService.createSearchFilter(repository.id),
    [ repository.id ]
  );

  const ImageIcon = EntityIcons.image;

  return (
    <OverflowMenu width={220}>
      {onViewImages !== undefined && (
        <Menu.Item
          disabled={areActionsDisabled}
          leftSection={<ImageIcon size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={onViewImages}
        >
          {t("catalog.viewImages")}
        </Menu.Item>
      )}
      {onViewInExplore !== undefined && (
        <Menu.Item
          disabled={areActionsDisabled}
          leftSection={<IconPhotoSearch size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={onViewInExplore}
        >
          {t("catalog.viewInExplore")}
        </Menu.Item>
      )}
      {REPOSITORY_OPEN_IN_NEW_WINDOW_ENABLED && onOpenInNewWindow !== undefined && (
        <Menu.Item
          disabled={areActionsDisabled}
          leftSection={<IconAppWindow size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={onOpenInNewWindow}
        >
          {t("repositoryScreen.drawer.openInNewWindow")}
        </Menu.Item>
      )}
      {isFromExtension === false && onUploadImages !== undefined && (
        <Menu.Item
          disabled={areActionsDisabled}
          leftSection={<IconUpload size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={() => onUploadImages(repository)}
        >
          {t("repositoryScreen.uploadImages")}
        </Menu.Item>
      )}
      <SearchFilterCommandSubMenu
        filter={repositoryFilter}
        isDisabled={areActionsDisabled === true || isKnownEmpty === true}
      />
      <Menu.Item
        disabled={isUnavailable}
        leftSection={<IconExternalLink size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => void openExplorer(removeFilePrefixFromUrl(repository.url) ?? repository.url)}
      >
        {t("button.externalLinkOpen")}
      </Menu.Item>
      <Menu.Item
        disabled={canSynchronize === false}
        leftSection={<IconReload size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => synchronizeRepository(repository)}
      >
        {t("button.synchronize")}
      </Menu.Item>
      {onEdit !== undefined && (
        <>
          <Menu.Divider/>
          <Menu.Item
            leftSection={<IconEdit size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
            onClick={() => onEdit(repository)}
          >
            {t("button.edit")}
          </Menu.Item>
        </>
      )}
      <Menu.Divider/>
      {isDisabled ? (
        <Menu.Item
          disabled={isUnavailable}
          leftSection={<IconPlayerPlay size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={() => enableRepository(repository)}
        >
          {t("repositoryScreen.menu.enable")}
        </Menu.Item>
      ) : (
        <Menu.Item
          disabled={isUnavailable}
          leftSection={<IconPlayerPause size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={() => disableRepository(repository)}
        >
          {t("repositoryScreen.menu.disable")}
        </Menu.Item>
      )}
      <Menu.Item
        disabled={areActionsDisabled}
        leftSection={isWatching === true ?
          <IconEyeOff size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/> :
          <IconEye size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => isWatching === true ? stopWatchingRepository(repository) : watchRepository(repository)}
      >
        {isWatching === true ? t("repositoryScreen.menu.stopWatching") : t("repositoryScreen.menu.watch")}
      </Menu.Item>
      <Menu.Divider/>
      <Menu.Item
        color="red"
        leftSection={<IconTrash size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => deleteRepository(repository, onDeleted)}
      >
        {t("button.delete")}
      </Menu.Item>
    </OverflowMenu>
  );
}
