import { useCallback } from "react";
import i18n from "i18next";

import { Extension } from "@picteus/ws-client";

import { ToastService } from "utils";
import { ExtensionsService } from "app/services";


export default function useAssessExtension(): (extension: Extension) => void
{
  return useCallback((extension: Extension): void =>
  {
    void assessExtension(extension);
  }, []);
}

async function assessExtension(extension: Extension): Promise<void>
{
  try 
  {
    ToastService.progress(i18n.t("extension.assessing", { name: extension.manifest.name }));
    await ExtensionsService.assess({ id: extension.manifest.id });
  }
  catch (error)
  {
    ToastService.apiCallError(error);
  }
}
