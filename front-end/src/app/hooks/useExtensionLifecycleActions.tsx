import { Dispatch, SetStateAction, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { Extension, ExtensionState, Manifest } from "@picteus/ws-client";

import { ToastService } from "utils";
import { useActionModalContext } from "app/context";
import { ExtensionsService } from "app/services";
import {
  Common,
  EntityIcons,
  ExtensionLifecycleConfirmModal,
  ExtensionModalTitle,
  InstallOrUpdateExtension,
  MarketplaceUpdateModal
} from "app/components";
import useConfirmAction from "./useConfirmAction.tsx";
import { runExtensionSynchronization } from "./useSynchronizeExtension.tsx";
import {
  useChangeExtensionStateMutation,
  useInstallMarketplaceExtensionMutation,
  useMarketplaceExtensions,
  useUninstallExtensionMutation,
  useUpdateMarketplaceExtensionMutation
} from "./queries";


function addIdToSet(previous: Set<string>, id: string): Set<string>
{
  const next = new Set(previous);
  next.add(id);
  return next;
}

function removeIdFromSet(previous: Set<string>, id: string): Set<string>
{
  const next = new Set(previous);
  next.delete(id);
  return next;
}

async function runTracked(
  setIds: Dispatch<SetStateAction<Set<string>>>,
  id: string,
  task: () => Promise<void>
): Promise<void>
{
  setIds(previous => addIdToSet(previous, id));
  try
  {
    await task();
  }
  finally
  {
    setIds(previous => removeIdFromSet(previous, id));
  }
}

export type OpenInstallOrUpdateModalOptionsType =
  {
    readonly onSuccess?: (extension: Extension) => void;
  };

export type MarketplaceUpdateTargetType =
  {
    readonly extension: Extension;
    readonly targetVersion: string;
  };

export type UseExtensionLifecycleActionsResultType =
  {
    readonly installingIds: ReadonlySet<string>;
    readonly updatingIds: ReadonlySet<string>;
    readonly togglingIds: ReadonlySet<string>;
    readonly uninstallingIds: ReadonlySet<string>;
    readonly installMarketplaceExtension: (manifest: Manifest) => void;
    readonly toggleExtensionState: (extension: Extension) => void;
    readonly updateMarketplaceExtension: (extension: Extension, targetVersion: string) => void;
    readonly updateMarketplaceExtensions: (
      targets: readonly MarketplaceUpdateTargetType[],
      shouldSynchronize?: boolean
    ) => Promise<void>;
    readonly openInstallOrUpdateModal: (extension?: Extension, options?: OpenInstallOrUpdateModalOptionsType) => void;
    readonly uninstallExtension: (extension: Extension, onAfterUninstall?: () => void) => void;
  };

export default function useExtensionLifecycleActions(): UseExtensionLifecycleActionsResultType
{
  const [ t ] = useTranslation();
  const confirmAction = useConfirmAction();
  const { addModal } = useActionModalContext();

  const { data: marketplaceExtensions = [] } = useMarketplaceExtensions();
  const { mutateAsync: installMarketplaceMutateAsync } = useInstallMarketplaceExtensionMutation();
  const { mutateAsync: updateMarketplaceMutateAsync } = useUpdateMarketplaceExtensionMutation();
  const { mutateAsync: changeStateMutateAsync } = useChangeExtensionStateMutation();
  const { mutateAsync: uninstallMutateAsync } = useUninstallExtensionMutation();

  const [ installingIds, setInstallingIds ] = useState<Set<string>>(() => new Set());
  const [ updatingIds, setUpdatingIds ] = useState<Set<string>>(() => new Set());
  const [ togglingIds, setTogglingIds ] = useState<Set<string>>(() => new Set());
  const [ uninstallingIds, setUninstallingIds ] = useState<Set<string>>(() => new Set());

  const installMarketplaceExtension = useCallback((manifest: Manifest): void =>
  {
    const marketplaceExtension = marketplaceExtensions.find(candidate => candidate.manifest.id === manifest.id);
    const showSynchronizeOption = ExtensionsService.hasSynchronizableCapabilities(manifest);
    addModal({
      title: (
        <ExtensionModalTitle
          extension={marketplaceExtension ?? manifest}
          title={t("extension.confirmInstallTitle")}
        />
      ),
      size: "s",
      body: (
        <ExtensionLifecycleConfirmModal
          message={t("extension.confirmInstallMessage", { name: manifest.name })}
          consequences={t("extension.confirmInstallConsequences")}
          confirmLabel={t("button.install")}
          showSynchronizeOption={showSynchronizeOption}
          errorTitle={t("extension.errorInstall")}
          onConfirm={async (shouldSynchronize: boolean): Promise<void> =>
          {
            await runTracked(setInstallingIds, manifest.id, async () =>
            {
              await installMarketplaceMutateAsync({ id: manifest.id, state: ExtensionState.Enabled });
              ToastService.success(t("extension.successInstall"));
              if (shouldSynchronize === true)
              {
                await runExtensionSynchronization(manifest.id, manifest.name);
              }
            });
          }}
        />
      )
    });
  }, [ addModal, installMarketplaceMutateAsync, marketplaceExtensions, t ]);

  const toggleExtensionState = useCallback((extension: Extension): void =>
  {
    const id = extension.manifest.id;
    const isCurrentlyEnabled = extension.state === ExtensionState.Enabled;
    const targetState = isCurrentlyEnabled === true ? ExtensionState.Paused : ExtensionState.Enabled;
    const showSynchronizeOption =
      isCurrentlyEnabled === false && ExtensionsService.hasSynchronizableCapabilities(extension) === true;

    addModal({
      title: (
        <ExtensionModalTitle
          extension={extension}
          title={t(isCurrentlyEnabled === true ? "extension.confirmPauseTitle" : "extension.confirmEnableTitle")}
        />
      ),
      size: "s",
      body: (
        <ExtensionLifecycleConfirmModal
          message={t(
            isCurrentlyEnabled === true ? "extension.confirmPauseMessage" : "extension.confirmEnableMessage",
            { name: extension.manifest.name }
          )}
          consequences={t(
            isCurrentlyEnabled === true ? "extension.confirmPauseConsequences" : "extension.confirmEnableConsequences"
          )}
          confirmLabel={t(isCurrentlyEnabled === true ? "extension.pause" : "extension.enable")}
          confirmColor={isCurrentlyEnabled === true ? "orange" : "blue"}
          showSynchronizeOption={showSynchronizeOption}
          errorTitle={t("extension.errorToggleStatus")}
          onConfirm={async (shouldSynchronize: boolean): Promise<void> =>
          {
            await runTracked(setTogglingIds, id, async () =>
            {
              await changeStateMutateAsync({
                id,
                state: targetState
              });
              if (shouldSynchronize === true && targetState === ExtensionState.Enabled)
              {
                await runExtensionSynchronization(id, extension.manifest.name);
              }
            });
          }}
        />
      )
    });
  }, [ addModal, changeStateMutateAsync, t ]);

  const updateMarketplaceExtension = useCallback((extension: Extension, targetVersion: string): void =>
  {
    const id = extension.manifest.id;
    addModal({
      title: (
        <ExtensionModalTitle
          extension={extension}
          title={t("extension.confirmUpdateTitle")}
        />
      ),
      subtitle: t("marketplaceUpdateModal.subtitle"),
      size: "s",
      body: (
        <MarketplaceUpdateModal
          extension={extension}
          targetVersion={targetVersion}
          onConfirmUpdate={async (shouldSynchronize: boolean): Promise<void> =>
          {
            await runTracked(setUpdatingIds, id, async () =>
            {
              const updatedExtension = await updateMarketplaceMutateAsync({ id });
              ToastService.success(t("extension.successUpdate", { version: targetVersion }));
              if (shouldSynchronize === true && ExtensionsService.isSynchronizable(updatedExtension) === true)
              {
                await runExtensionSynchronization(id, updatedExtension.manifest.name);
              }
            });
          }}
        />
      )
    });
  }, [ addModal, updateMarketplaceMutateAsync, t ]);

  const updateMarketplaceExtensions = useCallback(async (
    targets: readonly MarketplaceUpdateTargetType[],
    shouldSynchronize = false
  ): Promise<void> =>
  {
    if (targets.length === 0)
    {
      return;
    }

    let succeededCount = 0;
    const failedNames: string[] = [];
    const updatedExtensionsToSynchronize: Extension[] = [];
    let firstError: unknown;

    // We update each extension sequentially so runtime dependencies and process restarts do not contend
    for (const target of targets)
    {
      const id = target.extension.manifest.id;
      await runTracked(setUpdatingIds, id, async () =>
      {
        try
        {
          const updatedExtension = await updateMarketplaceMutateAsync({ id });
          succeededCount += 1;
          if (shouldSynchronize === true && ExtensionsService.isSynchronizable(updatedExtension) === true)
          {
            updatedExtensionsToSynchronize.push(updatedExtension);
          }
        }
        catch (error)
        {
          if (firstError === undefined)
          {
            firstError = error;
          }
          failedNames.push(target.extension.manifest.name);
        }
      });
    }

    if (failedNames.length === 0)
    {
      ToastService.success(t("updateAllExtensionsModal.success", { count: succeededCount }));
    }
    else if (succeededCount === 0)
    {
      throw firstError;
    }
    else
    {
      ToastService.failure(t("updateAllExtensionsModal.partialFailure", {
        succeeded: succeededCount,
        total: targets.length,
        failedNames: failedNames.join(", ")
      }));
    }

    for (const updatedExtension of updatedExtensionsToSynchronize)
    {
      await runExtensionSynchronization(updatedExtension.manifest.id, updatedExtension.manifest.name);
    }
  }, [ updateMarketplaceMutateAsync, t ]);

  const openInstallOrUpdateModal = useCallback((
    extension?: Extension,
    options?: OpenInstallOrUpdateModalOptionsType
  ): void =>
  {
    const ExtensionModalIcon = EntityIcons.extension;
    addModal({
      title: extension !== undefined
        ? (
          <ExtensionModalTitle
            extension={extension}
            title={t("extension.confirmUpdateTitle")}
          />
        )
        : t("installExtensionModal.title"),
      subtitle: extension !== undefined
        ? t("updateExtensionModal.subtitle", { name: extension.manifest.name })
        : t("installExtensionModal.subtitle"),
      icon: extension !== undefined
        ? undefined
        : { icon: <ExtensionModalIcon stroke={Common.IconStrokeSize}/> },
      size: "m",
      body: (
        <InstallOrUpdateExtension
          extension={extension}
          onSuccess={(installedOrUpdatedExtension: Extension) =>
          {
            ToastService.success(
              t(extension !== undefined ? "updateExtensionModal.successAdd" : "installExtensionModal.successAdd")
            );
            options?.onSuccess?.(installedOrUpdatedExtension);
          }}
        />
      )
    });
  }, [ addModal, t ]);

  const uninstallExtension = useCallback((extension: Extension, onAfterUninstall?: () => void): void =>
  {
    confirmAction({
      options: {
        title: (
          <ExtensionModalTitle
            extension={extension}
            title={t("extension.confirmDeleteTitle")}
          />
        ),
        message: t("extension.confirmDeleteMessage", {
          name: extension.manifest.name
        }),
        content: t("extension.confirmDeleteConsequences")
      },
      onConfirm: async (): Promise<void> =>
      {
        const id = extension.manifest.id;
        await runTracked(setUninstallingIds, id, async () =>
        {
          try
          {
            await uninstallMutateAsync(id);
            ToastService.success(t("extension.successUninstall"));
            onAfterUninstall?.();
          }
          catch (error)
          {
            ToastService.apiCallI18nError(error, "extension.errorUninstall");
          }
        });
      }
    });
  }, [ confirmAction, uninstallMutateAsync, t ]);

  return {
    installingIds,
    updatingIds,
    togglingIds,
    uninstallingIds,
    installMarketplaceExtension,
    toggleExtensionState,
    updateMarketplaceExtension,
    updateMarketplaceExtensions,
    openInstallOrUpdateModal,
    uninstallExtension
  };
}
