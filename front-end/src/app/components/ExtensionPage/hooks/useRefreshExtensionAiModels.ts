import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { ExtensionAiModel } from "@picteus/ws-client";

import { useDeclareExtensionAiModelsMutation } from "app/hooks";
import { ErrorService } from "app/services";


export type AiModelsRefreshStatusType =
  | { readonly state: "idle" }
  | { readonly state: "refreshing" }
  | { readonly state: "completed"; readonly newCount: number }
  | { readonly state: "error"; readonly reason: string };

type UseRefreshExtensionAiModelsOptionsType =
  {
    readonly extensionId: string;
    readonly currentModels: readonly ExtensionAiModel[];
    readonly filterDeclaredModels?: (models: readonly ExtensionAiModel[]) => ExtensionAiModel[];
    readonly isReady: boolean;
    readonly hasUnsavedChanges?: boolean;
  };

type UseRefreshExtensionAiModelsResultType =
  {
    readonly refreshStatus: AiModelsRefreshStatusType;
    readonly lastRefreshedAt: number | undefined;
    readonly newModelIds: ReadonlySet<string>;
    readonly isRefreshing: boolean;
    readonly isDeclareDisabled: boolean;
    readonly declareDisabledTooltip: string | undefined;
    readonly handleDeclareAiModels: () => Promise<void>;
  };

export default function useRefreshExtensionAiModels({
  extensionId,
  currentModels,
  filterDeclaredModels,
  isReady,
  hasUnsavedChanges = false
}: UseRefreshExtensionAiModelsOptionsType): UseRefreshExtensionAiModelsResultType
{
  const [ t ] = useTranslation();
  const declareAiModelsMutation = useDeclareExtensionAiModelsMutation();

  const [ refreshStatus, setRefreshStatus ] = useState<AiModelsRefreshStatusType>({ state: "idle" });
  const [ lastRefreshedAt, setLastRefreshedAt ] = useState<number | undefined>(undefined);
  const [ newModelIds, setNewModelIds ] = useState<ReadonlySet<string>>(() => new Set<string>());

  useEffect(() =>
  {
    setRefreshStatus({ state: "idle" });
    setLastRefreshedAt(undefined);
    setNewModelIds(new Set<string>());
  }, [ extensionId ]);

  const handleDeclareAiModels = useCallback(async (): Promise<void> =>
  {
    const previousIds = new Set<string>(currentModels.map(model => model.technicalId));
    setRefreshStatus({ state: "refreshing" });
    try
    {
      const rawDeclaredModels = await declareAiModelsMutation.mutateAsync({ id: extensionId });
      const declaredModels = Array.isArray(rawDeclaredModels) === true ? rawDeclaredModels : [];
      const relevantModels = filterDeclaredModels !== undefined
        ? filterDeclaredModels(declaredModels)
        : declaredModels;
      const discoveredIds = new Set<string>();
      for (const model of relevantModels)
      {
        if (previousIds.has(model.technicalId) === false)
        {
          discoveredIds.add(model.technicalId);
        }
      }
      setNewModelIds(discoveredIds);
      setLastRefreshedAt(Date.now());
      setRefreshStatus({ state: "completed", newCount: discoveredIds.size });
    }
    catch (error)
    {
      const reason = await ErrorService.extractErrorReason(error);
      setRefreshStatus({
        state: "error",
        reason: reason.length > 0 ? reason : t("extensionPage.aiModels.declareError")
      });
    }
  }, [ currentModels, declareAiModelsMutation, extensionId, filterDeclaredModels, t ]);

  const isRefreshing = refreshStatus.state === "refreshing";
  const isDeclareDisabled = isReady === false || hasUnsavedChanges === true || isRefreshing === true;
  const declareDisabledTooltip = isReady === false
    ? t("extensionPage.aiModels.declareDisabledDisconnected")
    : (hasUnsavedChanges === true ? t("extensionPage.aiModels.declareDisabledUnsaved") : undefined);

  return {
    refreshStatus,
    lastRefreshedAt,
    newModelIds,
    isRefreshing,
    isDeclareDisabled,
    declareDisabledTooltip,
    handleDeclareAiModels
  };
}
