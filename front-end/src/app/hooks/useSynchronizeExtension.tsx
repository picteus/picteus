import React, { useCallback } from "react";
import i18n from "i18next";

import { Extension } from "@picteus/ws-client";

import { ToastService } from "utils";
import { useActionModalContext } from "app/context";
import { ExtensionsService } from "app/services";
import { ExtensionModalTitle, SynchronizeExtensionConfirm } from "app/components";


export default function useSynchronizeExtension(): (extension: Extension) => void
{
  const { addModal, removeModal } = useActionModalContext();

  return useCallback((extension: Extension): void =>
  {
    const id = addModal({
      title: (
        <ExtensionModalTitle
          extension={extension}
          title={i18n.t("synchronizeExtensionModal.title")}
        />
      ),
      size: "s",
      body: <SynchronizeExtensionConfirm
        extension={extension}
        onConfirm={() =>
        {
          void synchronizeExtension(extension);
          removeModal(id);
        }}
      />
    });
  }, [ addModal, removeModal ]);
}

export async function runExtensionSynchronization(id: string, name: string): Promise<void>
{
  try
  {
    ToastService.progress(i18n.t("extension.synchronizing", { name }));
    await ExtensionsService.synchronize({ id });
  }
  catch (error)
  {
    ToastService.apiCallError(error);
  }
}

async function synchronizeExtension(extension: Extension): Promise<void>
{
  await runExtensionSynchronization(extension.manifest.id, extension.manifest.name);
}
