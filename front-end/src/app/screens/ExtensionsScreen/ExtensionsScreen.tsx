import { ReactElement, useCallback, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Stack } from "@mantine/core";
import { IconPuzzle } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import {
  Extension,
  ExtensionActivity as ApiExtensionActivity,
  ExtensionCategory,
  ExtensionDiagnostic,
  ExtensionState,
  MarketplaceExtension
} from "@picteus/ws-client";

import {
  ContentIconType,
  ExtensionFilterableStatusType,
  ExtensionsInstallScopeType,
  ExtensionsSortCriterionType,
  ExtensionsViewSettingsType
} from "types";
import { ToastService } from "utils";
import { useActionModalContext } from "app/context";
import {
  MarketplaceUpdateTargetType,
  useAssessExtension,
  useCatalogViewSettings,
  useExtensionActivities,
  useExtensionLifecycleActions,
  useExtensionReports,
  useExtensions,
  useMarketplaceExtensions,
  useSynchronizeExtension
} from "app/hooks";
import { ExtensionsService, StorageService, UnifiedExtensionItemType } from "app/services";
import {
  CatalogScreenLayout,
  Common,
  EmptyResults,
  EntityIcons,
  ExtensionPage,
  ExtensionPageTabType,
  ExtensionSettingsModal,
  OpenExtensionNavigationStateType,
  StackableScreen,
  useStackNavigator
} from "app/components";
import {
  CreateExtensionModal,
  ExtensionsActiveFiltersBar,
  ExtensionsGrid,
  ExtensionsHeader,
  ExtensionsScopeCountsType,
  ExtensionsTable,
  ExtensionsToolbar,
  ExtensionsUpdatesStrip,
  UpdateAllExtensionsModal
} from "./components";


function resolveExtensionBreadcrumbIcon(
  extensionId: string,
  item: UnifiedExtensionItemType | undefined
): ContentIconType
{
  if (item?.isInstalled === true)
  {
    return { url: ExtensionsService.getIconURL(extensionId) };
  }
  if (item?.marketplaceExtension?.icon !== undefined)
  {
    return { url: item.marketplaceExtension.icon };
  }
  return { icon: EntityIcons.extension };
}

export default function ExtensionsScreen(): ReactElement
{
  return (
    <StackableScreen screen="extensions">
      <ExtensionsScreenContent/>
    </StackableScreen>
  );
}

function ExtensionsScreenContent(): ReactElement
{
  const [ t ] = useTranslation();
  const {
    data: extensions = [],
    isLoading,
    refetch: refetchExtensions
  } = useExtensions();
  const {
    data: marketplaceExtensions = [],
    isLoading: isMarketplaceLoading,
    isError: isMarketplaceError,
    error: marketplaceError,
    refetch: refetchMarketplace
  } = useMarketplaceExtensions();
  const { data: activities = [], refetch: refetchActivities } = useExtensionActivities();
  const { data: reports = [], refetch: refetchReports } = useExtensionReports();

  const {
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
  } = useExtensionLifecycleActions();
  const assessExtension = useAssessExtension();
  const synchronizeExtension = useSynchronizeExtension();
  const { addModal } = useActionModalContext();
  const stackNavigator = useStackNavigator();

  const {
    viewSettings,
    updateSettings,
    setViewMode,
    setSortCriterion,
    toggleSortDirection,
    handleHeaderSort
  } = useCatalogViewSettings<ExtensionsViewSettingsType, ExtensionsSortCriterionType>({
    load: StorageService.getExtensionsViewSettings,
    save: StorageService.setExtensionsViewSettings
  });

  const setInstallScope = useCallback((installScope: ExtensionsInstallScopeType): void =>
  {
    updateSettings(previous => ({ ...previous, installScope }));
  }, [ updateSettings ]);

  const setSearchText = useCallback((searchText: string): void =>
  {
    updateSettings(previous => ({ ...previous, searchText }));
  }, [ updateSettings ]);

  useEffect(() =>
  {
    if (marketplaceError)
    {
      ToastService.failureAndMessage(marketplaceError, t("extensionsScreen.errorLoading"));
    }
  }, [ marketplaceError, t ]);

  const refetchAll = useCallback((): void =>
  {
    void refetchExtensions();
    void refetchMarketplace();
    void refetchActivities();
    void refetchReports();
  }, [ refetchExtensions, refetchMarketplace, refetchActivities, refetchReports ]);

  const activitiesById = useMemo<Map<string, ApiExtensionActivity>>(
    () => new Map(activities.map(activity => [ activity.id, activity ])),
    [ activities ]
  );

  const perExtensionIdDiagnosticsMap = useMemo<Map<string, ExtensionDiagnostic[]>>(() =>
  {
    const grouped = new Map<string, ExtensionDiagnostic[]>();
    for (const report of reports)
    {
      if (report.diagnostics.length > 0)
      {
        grouped.set(report.extensionId, report.diagnostics);
      }
    }
    return grouped;
  }, [ reports ]);

  const allItems = useMemo<UnifiedExtensionItemType[]>(() =>
  {
    const availableMarketplace = isMarketplaceError === true ? [] : marketplaceExtensions;
    const marketplaceById = new Map<string, MarketplaceExtension>(
      availableMarketplace.map(marketplaceExtension => [ marketplaceExtension.manifest.id, marketplaceExtension ])
    );
    const installedIds = new Set<string>();
    const items: UnifiedExtensionItemType[] = [];

    for (const extension of extensions)
    {
      const id = extension.manifest.id;
      installedIds.add(id);
      const marketplaceExtension = marketplaceById.get(id);
      const activity = activitiesById.get(id);
      items.push({
        id,
        manifest: extension.manifest,
        extension,
        marketplaceExtension,
        activity,
        diagnostics: perExtensionIdDiagnosticsMap.get(id),
        isInstalled: true,
        status: ExtensionsService.deriveStatus(extension, activity, installingIds.has(id), updatingIds.has(id)),
        availableUpdateVersion: ExtensionsService.findMarketplaceUpdateVersion(extension, marketplaceExtension)
      });
    }

    for (const marketplaceExtension of availableMarketplace)
    {
      const id = marketplaceExtension.manifest.id;
      if (installedIds.has(id) === true)
      {
        continue;
      }
      items.push({
        id,
        manifest: marketplaceExtension.manifest,
        marketplaceExtension,
        isInstalled: false,
        status: ExtensionsService.deriveStatus(undefined, undefined, installingIds.has(id), updatingIds.has(id))
      });
    }

    return items;
  }, [
    extensions,
    marketplaceExtensions,
    isMarketplaceError,
    activitiesById,
    perExtensionIdDiagnosticsMap,
    installingIds,
    updatingIds
  ]);

  const scopeCounts = useMemo<ExtensionsScopeCountsType>(() =>
  {
    let installed = 0;
    let notInstalled = 0;
    for (const item of allItems)
    {
      if (item.isInstalled === true)
      {
        installed += 1;
      }
      else
      {
        notInstalled += 1;
      }
    }
    return {
      installed,
      notInstalled,
      all: allItems.length
    };
  }, [ allItems ]);

  const scopedItems = useMemo<UnifiedExtensionItemType[]>(() =>
  {
    if (viewSettings.installScope === "installed")
    {
      return allItems.filter(item => item.isInstalled === true);
    }
    if (viewSettings.installScope === "notInstalled")
    {
      return allItems.filter(item => item.isInstalled === false);
    }
    return allItems;
  }, [ allItems, viewSettings.installScope ]);

  const scopedSearchItems = useMemo<UnifiedExtensionItemType[]>(() =>
  {
    const normalizedSearch = viewSettings.searchText.trim().toLowerCase();
    if (normalizedSearch.length === 0)
    {
      return scopedItems;
    }
    return scopedItems.filter(item => ExtensionsService.matchesSearch(item.manifest, normalizedSearch));
  }, [ scopedItems, viewSettings.searchText ]);

  const effectiveStatuses = useMemo<ExtensionFilterableStatusType[]>(
    () => (viewSettings.installScope === "notInstalled" ? [] : viewSettings.selectedStatuses),
    [ viewSettings.installScope, viewSettings.selectedStatuses ]
  );

  const effectiveFilteringUpdatesOnly = viewSettings.installScope !== "notInstalled" && viewSettings.isFilteringUpdatesOnly === true;

  const categoryCounts = useMemo<Record<ExtensionCategory, number>>(() =>
  {
    const counts = {} as Record<ExtensionCategory, number>;
    for (const category of ExtensionsService.allExtensionCategories)
    {
      counts[category] = 0;
    }
    const statusAndUpdateFilteredItems = scopedSearchItems.filter(item =>
    {
      if (effectiveFilteringUpdatesOnly === true && item.availableUpdateVersion === undefined)
      {
        return false;
      }
      return effectiveStatuses.length === 0 || effectiveStatuses.includes(item.status as ExtensionFilterableStatusType);
    });

    for (const item of statusAndUpdateFilteredItems)
    {
      for (const category of item.manifest.categories)
      {
        if (counts[category] !== undefined)
        {
          counts[category] += 1;
        }
      }
    }
    return counts;
  }, [ scopedSearchItems, effectiveStatuses, effectiveFilteringUpdatesOnly ]);

  const statusCounts = useMemo<Record<ExtensionFilterableStatusType, number>>(() =>
  {
    const counts: Record<ExtensionFilterableStatusType, number> = {
      running: 0,
      starting: 0,
      paused: 0,
      error: 0
    };
    const categoryAndUpdateFilteredItems = scopedSearchItems.filter(item =>
    {
      if (effectiveFilteringUpdatesOnly === true && item.availableUpdateVersion === undefined)
      {
        return false;
      }
      return viewSettings.selectedCategories.length === 0
        || item.manifest.categories.some(category => viewSettings.selectedCategories.includes(category));
    });

    for (const item of categoryAndUpdateFilteredItems)
    {
      if (ExtensionsService.filterableExtensionStatuses.includes(item.status as ExtensionFilterableStatusType))
      {
        counts[item.status as ExtensionFilterableStatusType] += 1;
      }
    }
    return counts;
  }, [ scopedSearchItems, viewSettings.selectedCategories, effectiveFilteringUpdatesOnly ]);

  const updatesAvailableCount = useMemo<number>(() =>
  {
    let count = 0;
    for (const item of scopedSearchItems)
    {
      if (item.availableUpdateVersion === undefined)
      {
        continue;
      }
      if (viewSettings.selectedCategories.length > 0 &&
        item.manifest.categories.some(category => viewSettings.selectedCategories.includes(category)) === false)
      {
        continue;
      }
      if (effectiveStatuses.length > 0 &&
        effectiveStatuses.includes(item.status as ExtensionFilterableStatusType) === false)
      {
        continue;
      }
      count += 1;
    }
    return count;
  }, [ scopedSearchItems, viewSettings.selectedCategories, effectiveStatuses ]);

  const updatableTargets = useMemo<MarketplaceUpdateTargetType[]>(() =>
  {
    return allItems
      .filter((item): item is UnifiedExtensionItemType & {
        readonly extension: Extension;
        readonly availableUpdateVersion: string;
      } => item.extension !== undefined && item.availableUpdateVersion !== undefined)
      .map(item => ({
        extension: item.extension,
        targetVersion: item.availableUpdateVersion
      }))
      .sort((firstTarget, secondTarget) =>
        firstTarget.extension.manifest.name.localeCompare(secondTarget.extension.manifest.name)
      );
  }, [ allItems ]);

  const isUpdatingAnyTarget = useMemo<boolean>(
    () => updatableTargets.some(target => updatingIds.has(target.extension.manifest.id)),
    [ updatableTargets, updatingIds ]
  );

  const visibleItems = useMemo<UnifiedExtensionItemType[]>(() =>
  {
    const filtered = scopedSearchItems.filter(item =>
    {
      if (effectiveFilteringUpdatesOnly === true && item.availableUpdateVersion === undefined)
      {
        return false;
      }
      if (viewSettings.selectedCategories.length > 0 &&
        item.manifest.categories.some(category => viewSettings.selectedCategories.includes(category)) === false)
      {
        return false;
      }
      return !(effectiveStatuses.length > 0 && effectiveStatuses.includes(item.status as ExtensionFilterableStatusType) === false);
    });

    return [ ...filtered ].sort((firstItem, secondItem) =>
      ExtensionsService.compareItems(firstItem, secondItem, viewSettings.sortCriterion, viewSettings.isSortAscending)
    );
  }, [
    scopedSearchItems,
    effectiveFilteringUpdatesOnly,
    viewSettings.selectedCategories,
    effectiveStatuses,
    viewSettings.sortCriterion,
    viewSettings.isSortAscending
  ]);

  const handleToggleCategory = useCallback((category: ExtensionCategory): void =>
  {
    updateSettings(previous => ({
      ...previous,
      selectedCategories: previous.selectedCategories.includes(category)
        ? previous.selectedCategories.filter(existing => existing !== category)
        : [ ...previous.selectedCategories, category ]
    }));
  }, [ updateSettings ]);

  const handleToggleStatus = useCallback((status: ExtensionFilterableStatusType): void =>
  {
    updateSettings(previous => ({
      ...previous,
      selectedStatuses: previous.selectedStatuses.includes(status)
        ? previous.selectedStatuses.filter(existing => existing !== status)
        : [ ...previous.selectedStatuses, status ]
    }));
  }, [ updateSettings ]);

  const handleToggleUpdatesOnlyFilter = useCallback((): void =>
  {
    updateSettings(previous => ({
      ...previous,
      isFilteringUpdatesOnly: previous.isFilteringUpdatesOnly === false
    }));
  }, [ updateSettings ]);

  const handleToggleUpdatesStripFilter = useCallback((): void =>
  {
    const shouldEnable = effectiveFilteringUpdatesOnly === false;
    updateSettings(previous => ({
      ...previous,
      isFilteringUpdatesOnly: shouldEnable,
      installScope: shouldEnable === true && previous.installScope === "notInstalled"
        ? "installed"
        : previous.installScope
    }));
  }, [ effectiveFilteringUpdatesOnly, updateSettings ]);

  const handleClearFilters = useCallback((): void =>
  {
    updateSettings(previous => ({
      ...previous,
      selectedCategories: [],
      selectedStatuses: [],
      isFilteringUpdatesOnly: false
    }));
  }, [ updateSettings ]);

  const handleClearAllFiltersAndSearch = useCallback((): void =>
  {
    updateSettings(previous => ({
      ...previous,
      searchText: "",
      selectedCategories: [],
      selectedStatuses: [],
      isFilteringUpdatesOnly: false
    }));
  }, [ updateSettings ]);

  const pushStackedExtension = useCallback((
    extensionId: string,
    title: string,
    icon: ContentIconType,
    initialTab: ExtensionPageTabType = "overview",
    initialMarketplaceExtension?: MarketplaceExtension
  ): void =>
  {
    stackNavigator.push({
      id: `extension-${extensionId}-${initialTab}`,
      title,
      icon,
      body: (
        <ExtensionPage
          extensionId={extensionId}
          initialTab={initialTab}
          initialMarketplaceExtension={initialMarketplaceExtension}
        />
      )
    });
  }, [ stackNavigator ]);

  const handleOpenConfiguration = useCallback((extension: Extension): void =>
  {
    if (ExtensionsService.hasSettings(extension) === false)
    {
      pushStackedExtension(
        extension.manifest.id,
        extension.manifest.name,
        { url: ExtensionsService.getIconURL(extension.manifest.id) },
        "aiModels"
      );
      return;
    }
    if (extension.state !== ExtensionState.Enabled)
    {
      return;
    }

    addModal({
      title: t("extensionSettingsModal.title", { name: extension.manifest.name }),
      icon: { url: ExtensionsService.getIconURL(extension.manifest.id) },
      size: "m",
      body: (
        <ExtensionSettingsModal
          extension={extension}
          onSuccess={refetchAll}
          onOpenFullPage={() =>
          {
            pushStackedExtension(
              extension.manifest.id,
              extension.manifest.name,
              { url: ExtensionsService.getIconURL(extension.manifest.id) },
              "settings"
            );
          }}
        />
      )
    });
  }, [ addModal, pushStackedExtension, refetchAll, t ]);

  const handleOpenInstallOrUpdateModal = useCallback((extension?: Extension): void =>
  {
    openInstallOrUpdateModal(extension, {
      onSuccess: (extensionItem: Extension) =>
      {
        if (extensionItem.state === ExtensionState.Enabled && ExtensionsService.hasSettings(extensionItem) === true)
        {
          handleOpenConfiguration(extensionItem);
        }
      }
    });
  }, [ handleOpenConfiguration, openInstallOrUpdateModal ]);

  const handleOpenExtension = useCallback((item: UnifiedExtensionItemType): void =>
  {
    const icon = resolveExtensionBreadcrumbIcon(item.id, item);

    pushStackedExtension(item.id, item.manifest.name, icon, "overview", item.marketplaceExtension);
  }, [ pushStackedExtension ]);

  const location = useLocation();
  const navigate = useNavigate();
  const handledNavigationTimestampRef = useRef<number | undefined>(undefined);

  useEffect(() =>
  {
    const navigationState = location.state as OpenExtensionNavigationStateType | null;
    const targetExtensionId = navigationState?.openExtensionId;
    if (targetExtensionId === undefined || targetExtensionId.length === 0)
    {
      return;
    }
    const requestKey = navigationState?.requestTimestamp ?? 0;
    if (handledNavigationTimestampRef.current === requestKey && requestKey !== 0)
    {
      return;
    }

    const matchedItem = allItems.find(item => item.id === targetExtensionId);
    if (matchedItem === undefined && (isLoading === true || isMarketplaceLoading === true))
    {
      return;
    }

    handledNavigationTimestampRef.current = requestKey;
    const title = matchedItem?.manifest.name ?? targetExtensionId;
    const icon = resolveExtensionBreadcrumbIcon(targetExtensionId, matchedItem);

    pushStackedExtension(
      targetExtensionId,
      title,
      icon,
      navigationState?.initialTab ?? "overview",
      matchedItem?.marketplaceExtension
    );
    navigate(location.pathname, { replace: true, state: null });
  }, [ location.pathname, location.state, allItems, isLoading, isMarketplaceLoading, pushStackedExtension, navigate ]);

  const handleOpenCreateExtensionModal = useCallback((): void =>
  {
    const ExtensionModalIcon = EntityIcons.extension;
    addModal({
      title: t("createExtensionModal.title"),
      icon: {
        icon: <ExtensionModalIcon stroke={Common.IconStrokeSize}/>
      },
      size: "m",
      body: (
        <CreateExtensionModal
          onSuccess={(createdExtension: Extension) =>
          {
            pushStackedExtension(
              createdExtension.manifest.id,
              createdExtension.manifest.name,
              { url: ExtensionsService.getIconURL(createdExtension.manifest.id) }
            );
          }}
        />
      )
    });
  }, [ addModal, pushStackedExtension, t ]);

  const handleOpenUpdateAllModal = useCallback((): void =>
  {
    if (updatableTargets.length === 0)
    {
      return;
    }

    addModal({
      title: t("updateAllExtensionsModal.title", { count: updatableTargets.length }),
      size: "s",
      body: (
        <UpdateAllExtensionsModal
          targets={updatableTargets}
          onConfirmUpdate={() => updateMarketplaceExtensions(updatableTargets)}
        />
      )
    });
  }, [ addModal, t, updatableTargets, updateMarketplaceExtensions ]);

  const isInitialLoading = isLoading === true || isMarketplaceLoading === true;
  const hasActiveFiltersOrSearch =
    viewSettings.searchText.trim().length > 0
    || viewSettings.selectedCategories.length > 0
    || effectiveStatuses.length > 0
    || effectiveFilteringUpdatesOnly === true;

  return (
    <CatalogScreenLayout
      header={(
        <ExtensionsHeader
          extensionsCount={scopeCounts.installed}
          onCreateExtension={handleOpenCreateExtensionModal}
          onInstallExtension={() => handleOpenInstallOrUpdateModal()}
        />
      )}
      toolbar={(
        <Stack gap="xs">
          <ExtensionsToolbar
            searchText={viewSettings.searchText}
            onSearchTextChange={setSearchText}
            installScope={viewSettings.installScope}
            onInstallScopeChange={setInstallScope}
            scopeCounts={scopeCounts}
            selectedCategories={viewSettings.selectedCategories}
            selectedStatuses={viewSettings.selectedStatuses}
            isFilteringUpdatesOnly={viewSettings.isFilteringUpdatesOnly}
            categoryCounts={categoryCounts}
            statusCounts={statusCounts}
            updatesAvailableCount={updatesAvailableCount}
            onToggleCategory={handleToggleCategory}
            onToggleStatus={handleToggleStatus}
            onToggleUpdatesOnly={handleToggleUpdatesOnlyFilter}
            onClearFilters={handleClearFilters}
            viewMode={viewSettings.viewMode}
            onViewModeChange={setViewMode}
            sortCriterion={viewSettings.sortCriterion}
            isSortAscending={viewSettings.isSortAscending}
            onSortCriterionChange={setSortCriterion}
            onSortDirectionToggle={toggleSortDirection}
          />
          <ExtensionsUpdatesStrip
            updatesCount={updatableTargets.length}
            isUpdating={isUpdatingAnyTarget}
            onToggleUpdatesFilter={handleToggleUpdatesStripFilter}
            onUpdateAll={handleOpenUpdateAllModal}
          />
          <ExtensionsActiveFiltersBar
            installScope={viewSettings.installScope}
            selectedCategories={viewSettings.selectedCategories}
            selectedStatuses={viewSettings.selectedStatuses}
            isFilteringUpdatesOnly={viewSettings.isFilteringUpdatesOnly}
            shownCount={visibleItems.length}
            totalCount={scopedItems.length}
            onClearCategories={() => updateSettings(previous => ({ ...previous, selectedCategories: [] }))}
            onClearStatuses={() => updateSettings(previous => ({ ...previous, selectedStatuses: [] }))}
            onClearUpdatesOnly={() => updateSettings(previous => ({ ...previous, isFilteringUpdatesOnly: false }))}
            onClearAllFilters={handleClearFilters}
          />
        </Stack>
      )}
      isLoading={isInitialLoading}
      totalCount={allItems.length}
      visibleCount={visibleItems.length}
      hasActiveFilters={hasActiveFiltersOrSearch}
      emptyIcon={IconPuzzle}
      emptyState={{
        title: t("emptyExtensions.title"),
        description: t("emptyExtensions.description"),
        buttonText: t("emptyExtensions.buttonText"),
        buttonAction: () => handleOpenInstallOrUpdateModal()
      }}
      filteredEmptyState={{
        title: t("extensionsScreen.emptyFiltered.title"),
        description: t("extensionsScreen.emptyFiltered.description"),
        clearButtonText: t("catalog.filters.clearFilters"),
        onClear: handleClearAllFiltersAndSearch
      }}
      emptyScopeFallback={
        viewSettings.installScope === "installed" && scopeCounts.installed === 0 ? (
          <EmptyResults
            icon={IconPuzzle}
            isSmall={true}
            title={t("emptyExtensions.title")}
            description={t("emptyExtensions.description")}
            buttonText={t("emptyExtensions.buttonText")}
            buttonAction={() => handleOpenInstallOrUpdateModal()}
          />
        ) : undefined
      }
      hasStickyHeader={viewSettings.viewMode === "list"}
    >
      {viewSettings.viewMode === "cards" ? (
        <ExtensionsGrid
          items={visibleItems}
          togglingIds={togglingIds}
          installingIds={installingIds}
          updatingIds={updatingIds}
          uninstallingIds={uninstallingIds}
          onOpen={handleOpenExtension}
          onToggleState={extension => void toggleExtensionState(extension)}
          onInstall={installMarketplaceExtension}
          onMarketplaceUpdate={updateMarketplaceExtension}
          onManualUpdate={handleOpenInstallOrUpdateModal}
          onSettings={handleOpenConfiguration}
          onAssess={assessExtension}
          onSynchronize={synchronizeExtension}
          onUninstall={uninstallExtension}
        />
      ) : (
        <ExtensionsTable
          items={visibleItems}
          sortCriterion={viewSettings.sortCriterion}
          isSortAscending={viewSettings.isSortAscending}
          togglingIds={togglingIds}
          installingIds={installingIds}
          updatingIds={updatingIds}
          uninstallingIds={uninstallingIds}
          onSort={handleHeaderSort}
          onOpen={handleOpenExtension}
          onToggleState={extension => void toggleExtensionState(extension)}
          onInstall={installMarketplaceExtension}
          onMarketplaceUpdate={updateMarketplaceExtension}
          onManualUpdate={handleOpenInstallOrUpdateModal}
          onSettings={handleOpenConfiguration}
          onAssess={assessExtension}
          onSynchronize={synchronizeExtension}
          onUninstall={uninstallExtension}
        />
      )}
    </CatalogScreenLayout>
  );
}
