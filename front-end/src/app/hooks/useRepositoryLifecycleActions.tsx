import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import { type Repository, RepositoryMode } from "@picteus/ws-client";

import { ToastService } from "utils";
import { RepositoriesService } from "app/services";
import RepositoryModalTitle from "app/components/RepositoryModalTitle/RepositoryModalTitle.tsx";

import { useDeleteRepositoryMutation, useSetRepositoryModeMutation } from "./queries";
import useConfirmAction from "./useConfirmAction.tsx";


export type UseRepositoryLifecycleActionsResultType =
  {
    readonly synchronizeRepository: (repository: Repository) => void;
    readonly enableRepository: (repository: Repository) => void;
    readonly disableRepository: (repository: Repository) => void;
    readonly watchRepository: (repository: Repository) => void;
    readonly stopWatchingRepository: (repository: Repository) => void;
    readonly deleteRepository: (repository: Repository, onAfterDelete?: () => void) => void;
  };

export default function useRepositoryLifecycleActions(): UseRepositoryLifecycleActionsResultType
{
  const [ t ] = useTranslation();
  const confirmAction = useConfirmAction();
  const { mutateAsync: setRepositoryModeAsync } = useSetRepositoryModeMutation();
  const { mutateAsync: deleteRepositoryAsync } = useDeleteRepositoryMutation();

  const confirmRepositoryAction = useCallback((
    repository: Repository,
    titleKey: string,
    messageKey: string,
    consequencesKey: string,
    onConfirm: () => Promise<void>
  ): void =>
  {
    confirmAction({
      onConfirm: () => void onConfirm(),
      options: {
        title: (
          <RepositoryModalTitle
            repository={repository}
            title={t(titleKey)}
          />
        ),
        message: t(messageKey, {
          name: repository.name
        }),
        content: t(consequencesKey)
      }
    });
  }, [ confirmAction, t ]);

  const setRepositoryMode = useCallback(async (
    repositoryId: string,
    mode: RepositoryMode,
    successKey: string
  ): Promise<void> =>
  {
    try
    {
      await setRepositoryModeAsync({ id: repositoryId, mode });
      ToastService.success(t(successKey));
    }
    catch (error)
    {
      ToastService.apiCallI18nError(error, "repositoryScreen.errorMode");
    }
  }, [ setRepositoryModeAsync, t ]);

  const synchronizeRepository = useCallback((repository: Repository): void =>
  {
    confirmRepositoryAction(
      repository,
      "repositoryScreen.confirmSynchronizeTitle",
      "repositoryScreen.confirmSynchronizeMessage",
      "repositoryScreen.confirmSynchronizeConsequences",
      async (): Promise<void> =>
      {
        await RepositoriesService.synchronize({ id: repository.id });
      }
    );
  }, [ confirmRepositoryAction ]);

  const enableRepository = useCallback((repository: Repository): void =>
  {
    confirmRepositoryAction(
      repository,
      "repositoryScreen.confirmEnableTitle",
      "repositoryScreen.confirmEnableMessage",
      "repositoryScreen.confirmEnableConsequences",
      () => setRepositoryMode(repository.id, RepositoryMode.Enabled, "repositoryScreen.successEnable")
    );
  }, [ confirmRepositoryAction, setRepositoryMode ]);

  const disableRepository = useCallback((repository: Repository): void =>
  {
    confirmRepositoryAction(
      repository,
      "repositoryScreen.confirmDisableTitle",
      "repositoryScreen.confirmDisableMessage",
      "repositoryScreen.confirmDisableConsequences",
      () => setRepositoryMode(repository.id, RepositoryMode.Disabled, "repositoryScreen.successDisable")
    );
  }, [ confirmRepositoryAction, setRepositoryMode ]);

  const watchRepository = useCallback((repository: Repository): void =>
  {
    confirmRepositoryAction(
      repository,
      "repositoryScreen.confirmWatchTitle",
      "repositoryScreen.confirmWatchMessage",
      "repositoryScreen.confirmWatchConsequences",
      () => setRepositoryMode(repository.id, RepositoryMode.Watching, "repositoryScreen.successWatch")
    );
  }, [ confirmRepositoryAction, setRepositoryMode ]);

  const stopWatchingRepository = useCallback((repository: Repository): void =>
  {
    confirmRepositoryAction(
      repository,
      "repositoryScreen.confirmStopWatchingTitle",
      "repositoryScreen.confirmStopWatchingMessage",
      "repositoryScreen.confirmStopWatchingConsequences",
      () => setRepositoryMode(repository.id, RepositoryMode.Enabled, "repositoryScreen.successStopWatching")
    );
  }, [ confirmRepositoryAction, setRepositoryMode ]);

  const deleteRepository = useCallback((repository: Repository, onAfterDelete?: () => void): void =>
  {
    confirmRepositoryAction(
      repository,
      "repositoryScreen.confirmDeleteTitle",
      "repositoryScreen.confirmDeleteMessage",
      "repositoryScreen.confirmDeleteConsequences",
      async (): Promise<void> =>
      {
        try
        {
          await deleteRepositoryAsync(repository.id);
          ToastService.success(t("repositoryScreen.successRemove"));
          onAfterDelete?.();
        }
        catch (error)
        {
          ToastService.apiCallI18nError(error, "repositoryScreen.errorRemove");
        }
      }
    );
  }, [ confirmRepositoryAction, deleteRepositoryAsync, t ]);

  return {
    synchronizeRepository,
    enableRepository,
    disableRepository,
    watchRepository,
    stopWatchingRepository,
    deleteRepository
  };
}
