import { ReactElement } from "react";
import { Menu } from "@mantine/core";
import {
  IconAppWindow,
  IconEdit,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconPlayerPause,
  IconPlayerPlay,
  IconReload,
  IconTrash
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { Repository, RepositoryMode, RepositoryState } from "@picteus/ws-client";

import { removeFilePrefixFromUrl } from "utils";
import { useOpenExplorer, useRepositoryLifecycleActions } from "app/hooks";
import { Common, EntityIcons, OverflowMenu } from "app/components";

import { REPOSITORY_OPEN_IN_NEW_WINDOW_ENABLED } from "../../RepositoriesConstants.ts";


interface RepositoryMenuType
{
  repository: Repository;

  onEdit?: (repository: Repository) => void;

  onViewImages?: () => void;

  onOpenInNewWindow?: () => void;

  onDeleted: () => void;
}

export default function RepositoryMenu({
  repository,
  onEdit,
  onViewImages,
  onOpenInNewWindow,
  onDeleted
}: RepositoryMenuType): ReactElement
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
  const isWatching = repository.mode === RepositoryMode.Watching;
  const isIndexing = repository.state === RepositoryState.Indexing;
  const canSynchronize = !isDisabled && repository.available === true && !isIndexing;

  const ImageIcon = EntityIcons.image;

  return (
    <OverflowMenu width={220}>
      {onViewImages !== undefined && (
        <Menu.Item
          disabled={isDisabled}
          leftSection={<ImageIcon size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={onViewImages}
        >
          {t("repositoryScreen.drawer.viewImages")}
        </Menu.Item>
      )}
      {REPOSITORY_OPEN_IN_NEW_WINDOW_ENABLED && onOpenInNewWindow !== undefined && (
        <Menu.Item
          disabled={isDisabled}
          leftSection={<IconAppWindow size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={onOpenInNewWindow}
        >
          {t("repositoryScreen.drawer.openInNewWindow")}
        </Menu.Item>
      )}
      <Menu.Item
        leftSection={<IconExternalLink size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => void openExplorer(removeFilePrefixFromUrl(repository.url) ?? repository.url)}
      >
        {t("button.externalLinkOpen")}
      </Menu.Item>
      {onEdit && (
        <Menu.Item
          leftSection={<IconEdit size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={() => onEdit(repository)}
        >
          {t("button.edit")}
        </Menu.Item>
      )}
      <Menu.Item
        disabled={!canSynchronize}
        leftSection={<IconReload size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => synchronizeRepository(repository)}
      >
        {t("button.synchronize")}
      </Menu.Item>
      {isDisabled ? (
        <Menu.Item
          leftSection={<IconPlayerPlay size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={() => enableRepository(repository)}
        >
          {t("repositoryScreen.menu.enable")}
        </Menu.Item>
      ) : (
        <Menu.Item
          leftSection={<IconPlayerPause size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
          onClick={() => disableRepository(repository)}
        >
          {t("repositoryScreen.menu.disable")}
        </Menu.Item>
      )}
      <Menu.Item
        leftSection={isWatching === true ?
          <IconEyeOff size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/> :
          <IconEye size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
        onClick={() => isWatching === true ? stopWatchingRepository(repository) : watchRepository(repository)}
      >
        {isWatching === true ? t("repositoryScreen.menu.stopWatching") : t("repositoryScreen.menu.watch")}
      </Menu.Item>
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
