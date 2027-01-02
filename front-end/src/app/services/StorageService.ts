import { ManifestCapabilityId, SearchFilter } from "@picteus/ws-client";

import {
  ActionCenterUsageDataType,
  CollectionsViewSettingsType,
  DeskTabType,
  ExtensionsViewSettingsType,
  FolderTypes,
  GenerationsViewSettingsType,
  RepositoriesViewSettingsType,
  ViewTabDataType
} from "types";


export const prefix = "picteus_";

export const StorageKeys =
  {
    ACTIONS_CENTER_USAGE: "actionsCenterUsage",
    ACTIVITY_LOGS_BATCH_SIZE: "activityLogsBatchSize",
    AUTO_RELOAD_IMAGES_VIEWS: "autoReloadImagesViews",
    CLOSEST_IMAGES_EMBEDDING_NAME: "closestImagesEmbeddingName",
    CLOSEST_IMAGES_RESULTS_COUNT: "closestImagesResultsCount",
    COLLECTIONS_VIEW_SETTINGS: "collectionsViewSettings",
    COLOR_SCHEME: "colorScheme",
    COMMANDS_DO_NOT_ASK_AGAIN: "commandsDoNotAskAgain",
    COMMANDS_PARAMETERS: "commandsParameters",
    DESK_ACTIVE_TAB: "deskActiveTab",
    DESK_TABS: "deskTabs",
    EXTENSION_INTENT_SHOW_SHOULD_CONFIRM_REDIRECTION: "extensionIntentShowShouldConfirmRedirection",
    EXTENSIONS_VIEW_SETTINGS: "extensionsViewSettings",
    FOLDER_PICKER_LAST_LOCATION: "extensionPickerLastLocation",
    GENERATIONS_VIEW_SETTINGS: "generationsViewSettings",
    IMAGE_DELETE_SHOULD_DELETE_FILE: "imageDeleteShouldDeleteFile",
    IMAGE_DETAIL_COMMANDS_ORDER: "imageDetailCommandsOrder",
    IMAGE_DETAIL_HIDDEN_SECTIONS: "imageDetailHiddenSections",
    IMAGE_DETAIL_SECTION_EXTENSIONS_ORDER: "imageDetailSectionExtensionsOrder",
    IMAGE_DETAIL_SECTION_HIDDEN_EXTENSIONS: "imageDetailSectionHiddenExtensions",
    IMAGE_DETAIL_SECTIONS_ORDER: "imageDetailSectionsOrder",
    IMAGE_DETAIL_TRAITS: "imageDetailTraits",
    LAST_GENERATION_AI_MODEL_KEY: "lastGenerationAiModelKey",
    LAST_UPLOAD_REPOSITORY_ID: "lastUploadRepositoryId",
    MAIN_TAB: "mainTab",
    RECENT_IMAGE_IDS: "recentImageIds",
    REPOSITORIES_VIEW_SETTINGS: "repositoriesViewSettings",
    RUN_CAPABILITIES_EXCLUDED_CAPABILITY_IDS: "runCapabilitiesExcludedCapabilityIds",
    RUN_CAPABILITIES_EXCLUDED_EXTENSION_IDS: "runCapabilitiesExcludedExtensionIds",
    SELECTED_IMAGE_IDS: "selectedImagesIds",
    SELECTED_IMAGES_ACTION: "selectedImagesAction",
    TEXT_TO_IMAGES_RESULTS_COUNT: "textToImagesResultsCount",
    VERSION: "version",
    VISUALIZER_PANEL_SIZES: "visualizerPanelSizes"
  } as const;

async function upgrade(_previousVersion: string, currentVersion: string): Promise<void>
{
  if (currentVersion === "0.11.0")
  {
    setDeskTabs([]);
    setDeskActiveTab("");
  }
}

function get(key: string, defaultValue?: string): string | undefined
{
  const value = localStorage.getItem(`${prefix}${key}`);
  return value === null ? defaultValue : value;
}

function set(key: string, value: string): void
{
  localStorage.setItem(`${prefix}${key}`, value);
}

function remove(key: string): void
{
  localStorage.removeItem(`${prefix}${key}`);
}

function getNumber(key: string, defaultValue: number): number
{
  const value = get(key);
  if (value === undefined)
  {
    return defaultValue;
  }

  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? defaultValue : parsed;
}

function setNumber(key: string, value: number): void
{
  set(key, value.toString());
}

function getBoolean(key: string, isDefaultTrue = true): boolean
{
  const value = get(key);
  if (value === undefined)
  {
    return isDefaultTrue;
  }

  return value !== "false";
}

function setBoolean(key: string, isEnabled: boolean): void
{
  set(key, isEnabled.toString());
}

function getJson<ValueType>(key: string, defaultValue?: ValueType): ValueType
{
  const value = get(key);
  if (value === undefined || value === null)
  {
    return defaultValue;
  }

  try
  {
    const parsed = JSON.parse(value);
    return parsed === null ? defaultValue : (parsed as ValueType);
  }
  catch (_error)
  {
    return defaultValue;
  }
}

function setJson<ValueType>(key: string, value: ValueType): void
{
  set(key, JSON.stringify(value));
}

function getVersion(): string | undefined
{
  return get(StorageKeys.VERSION);
}

function setVersion(value: string): void
{
  set(StorageKeys.VERSION, value);
}

function getActivityLogsBatchSize(): number
{
  return getNumber(StorageKeys.ACTIVITY_LOGS_BATCH_SIZE, 20);
}

function setActivityLogsBatchSize(batchSize: number): void
{
  setNumber(StorageKeys.ACTIVITY_LOGS_BATCH_SIZE, batchSize);
}

function getVisualizerPanelSizes(): number[]
{
  return getJson<number[]>(StorageKeys.VISUALIZER_PANEL_SIZES, [ 60, 30 ]) || [ 60, 30 ];
}

function setVisualizerPanelSizes(panelSizes: number[]): void
{
  setJson(StorageKeys.VISUALIZER_PANEL_SIZES, panelSizes);
}

function getClosestImagesResultsCount(): number
{
  return getNumber(StorageKeys.CLOSEST_IMAGES_RESULTS_COUNT, 4);
}

function setClosestImagesResultsCount(count: number): void
{
  setNumber(StorageKeys.CLOSEST_IMAGES_RESULTS_COUNT, count);
}

function getClosestImagesEmbeddingName(): string | undefined
{
  return get(StorageKeys.CLOSEST_IMAGES_EMBEDDING_NAME);
}

function setClosestImagesEmbeddingName(embeddingName: string): void
{
  set(StorageKeys.CLOSEST_IMAGES_EMBEDDING_NAME, embeddingName);
}

function getTextToImagesResultsCount(): number
{
  return getNumber(StorageKeys.TEXT_TO_IMAGES_RESULTS_COUNT, 4);
}

function setTextToImagesResultsCount(count: number): void
{
  setNumber(StorageKeys.TEXT_TO_IMAGES_RESULTS_COUNT, count);
}

function getLastFolderLocation(folderType: FolderTypes): string
{
  const location = getJson<Record<string, string>>(StorageKeys.FOLDER_PICKER_LAST_LOCATION, {});
  return location?.[folderType] || "/Users";
}

function setLastFolderLocation(folderType: FolderTypes, lastLocation: string): void
{
  const location = getJson<Record<string, string>>(StorageKeys.FOLDER_PICKER_LAST_LOCATION, {});
  const updatedLocation =
    {
      ...location,
      [folderType]: lastLocation
    };
  setJson(StorageKeys.FOLDER_PICKER_LAST_LOCATION, updatedLocation);
}

function getAutoReloadImagesViews(): boolean
{
  return getBoolean(StorageKeys.AUTO_RELOAD_IMAGES_VIEWS, true);
}

function setAutoReloadImagesViews(shouldAutoReload: boolean): void
{
  setBoolean(StorageKeys.AUTO_RELOAD_IMAGES_VIEWS, shouldAutoReload);
}

function getExtensionIntentShowShouldConfirm(): boolean
{
  return getBoolean(StorageKeys.EXTENSION_INTENT_SHOW_SHOULD_CONFIRM_REDIRECTION, true);
}

function setExtensionIntentShowShouldConfirm(shouldConfirm: boolean): void
{
  setBoolean(StorageKeys.EXTENSION_INTENT_SHOW_SHOULD_CONFIRM_REDIRECTION, shouldConfirm);
}

function getMainViewTabData(defaultFilter: SearchFilter): ViewTabDataType
{
  return getJson<ViewTabDataType>(
    StorageKeys.MAIN_TAB,
    {
      mode: "masonry",
      filterOrCollectionId: { filter: defaultFilter }
    }
  );
}

function setMainViewTabData(viewTabData: ViewTabDataType): void
{
  setJson(StorageKeys.MAIN_TAB, viewTabData);
}

function getCatalogViewSettings<TSettings extends Record<string, unknown>>(
  key: string,
  defaults: TSettings
): TSettings
{
  const storedSettings = getJson<Partial<TSettings>>(key);
  const merged = { ...defaults, ...storedSettings };
  for (const field of Object.keys(defaults) as (keyof TSettings)[])
  {
    if (Array.isArray(defaults[field]) === true && Array.isArray(merged[field]) === false)
    {
      merged[field] = defaults[field];
    }
  }
  return merged;
}

const DEFAULT_COLLECTIONS_VIEW_SETTINGS: CollectionsViewSettingsType = {
  viewMode: "cards",
  sortCriterion: "name",
  isSortAscending: true,
  kindFilter: "all",
  searchText: ""
};

function getCollectionsViewSettings(): CollectionsViewSettingsType
{
  return getCatalogViewSettings(StorageKeys.COLLECTIONS_VIEW_SETTINGS, DEFAULT_COLLECTIONS_VIEW_SETTINGS);
}

function setCollectionsViewSettings(viewSettings: CollectionsViewSettingsType): void
{
  setJson(StorageKeys.COLLECTIONS_VIEW_SETTINGS, viewSettings);
}

const DEFAULT_REPOSITORIES_VIEW_SETTINGS: RepositoriesViewSettingsType = {
  viewMode: "cards",
  sortCriterion: "name",
  isSortAscending: true,
  originFilter: "all",
  searchText: "",
  selectedStatuses: [],
  isFilteringWatchingOnly: false
};

function getRepositoriesViewSettings(): RepositoriesViewSettingsType
{
  return getCatalogViewSettings(StorageKeys.REPOSITORIES_VIEW_SETTINGS, DEFAULT_REPOSITORIES_VIEW_SETTINGS);
}

function setRepositoriesViewSettings(viewSettings: RepositoriesViewSettingsType): void
{
  setJson(StorageKeys.REPOSITORIES_VIEW_SETTINGS, viewSettings);
}

const DEFAULT_EXTENSIONS_VIEW_SETTINGS: ExtensionsViewSettingsType = {
  installScope: "installed",
  viewMode: "list",
  sortCriterion: "name",
  isSortAscending: true,
  searchText: "",
  selectedCategories: [],
  selectedStatuses: [],
  isFilteringUpdatesOnly: false
};

function getExtensionsViewSettings(): ExtensionsViewSettingsType
{
  return getCatalogViewSettings(StorageKeys.EXTENSIONS_VIEW_SETTINGS, DEFAULT_EXTENSIONS_VIEW_SETTINGS);
}

function setExtensionsViewSettings(viewSettings: ExtensionsViewSettingsType): void
{
  setJson(StorageKeys.EXTENSIONS_VIEW_SETTINGS, viewSettings);
}

const DEFAULT_GENERATIONS_VIEW_SETTINGS: GenerationsViewSettingsType = {
  statusScope: "all",
  viewMode: "cards",
  sortCriterion: "createdOn",
  isSortAscending: false,
  pageSize: 20,
  selectedStatuses: [],
  selectedExtensionIds: [],
  selectedAiModelTechnicalIds: [],
  selectedModalities: []
};

function normalizeStringArraySetting<T extends string>(arrayValue: unknown, legacySingleValue: unknown): T[]
{
  if (Array.isArray(arrayValue) === true)
  {
    return arrayValue.filter((entry): entry is T => typeof entry === "string");
  }
  if (typeof legacySingleValue === "string")
  {
    return [ legacySingleValue as T ];
  }
  return [];
}

function getGenerationsViewSettings(): GenerationsViewSettingsType
{
  const stored = getCatalogViewSettings(StorageKeys.GENERATIONS_VIEW_SETTINGS, DEFAULT_GENERATIONS_VIEW_SETTINGS) as
    GenerationsViewSettingsType & {
      readonly selectedStatus?: unknown;
      readonly selectedExtensionId?: unknown;
      readonly selectedAiModelTechnicalId?: unknown;
      readonly selectedModality?: unknown;
    };

  return {
    statusScope: stored.statusScope,
    viewMode: stored.viewMode,
    sortCriterion: stored.sortCriterion,
    isSortAscending: stored.isSortAscending,
    pageSize: stored.pageSize,
    selectedStatuses: normalizeStringArraySetting(stored.selectedStatuses, stored.selectedStatus),
    selectedExtensionIds: normalizeStringArraySetting(stored.selectedExtensionIds, stored.selectedExtensionId),
    selectedAiModelTechnicalIds: normalizeStringArraySetting(stored.selectedAiModelTechnicalIds, stored.selectedAiModelTechnicalId),
    selectedModalities: normalizeStringArraySetting(stored.selectedModalities, stored.selectedModality)
  };
}

function setGenerationsViewSettings(viewSettings: GenerationsViewSettingsType): void
{
  setJson(StorageKeys.GENERATIONS_VIEW_SETTINGS, viewSettings);
}

function getDeskTabs(): DeskTabType[]
{
  return getJson<DeskTabType[]>(StorageKeys.DESK_TABS, []);
}

function setDeskTabs(tabs: DeskTabType[]): void
{
  setJson(StorageKeys.DESK_TABS, tabs);
}

function getDeskActiveTab(): string | undefined
{
  return get(StorageKeys.DESK_ACTIVE_TAB);
}

function setDeskActiveTab(activeTabId: string): void
{
  set(StorageKeys.DESK_ACTIVE_TAB, activeTabId);
}

function getImageDetailTraits(defaultValue: string[]): string[]
{
  return getJson<string[]>(StorageKeys.IMAGE_DETAIL_TRAITS, defaultValue);
}

function setImageDetailTraits(traits: string[]): void
{
  setJson(StorageKeys.IMAGE_DETAIL_TRAITS, traits);
}

function getImageDetailHiddenSections(defaultValue: string[]): string[]
{
  return getJson<string[]>(StorageKeys.IMAGE_DETAIL_HIDDEN_SECTIONS, defaultValue);
}

function setImageDetailHiddenSections(hiddenSections: string[]): void
{
  setJson(StorageKeys.IMAGE_DETAIL_HIDDEN_SECTIONS, hiddenSections);
}

function getImageDetailSectionsOrder(defaultValue: string[]): string[]
{
  return getJson<string[]>(StorageKeys.IMAGE_DETAIL_SECTIONS_ORDER, defaultValue);
}

function setImageDetailSectionsOrder(sectionsOrder: string[]): void
{
  setJson(StorageKeys.IMAGE_DETAIL_SECTIONS_ORDER, sectionsOrder);
}

function getImageDetailCommandsOrder(): string[]
{
  return getJson<string[]>(StorageKeys.IMAGE_DETAIL_COMMANDS_ORDER, []);
}

function setImageDetailCommandsOrder(commandsOrder: string[]): void
{
  setJson(StorageKeys.IMAGE_DETAIL_COMMANDS_ORDER, commandsOrder);
}

function getImageDetailSectionExtensionsOrder(): Record<string, string[]>
{
  return getJson<Record<string, string[]>>(StorageKeys.IMAGE_DETAIL_SECTION_EXTENSIONS_ORDER, {});
}

function setImageDetailSectionExtensionsOrder(sectionExtensionsOrder: Record<string, string[]>): void
{
  setJson(StorageKeys.IMAGE_DETAIL_SECTION_EXTENSIONS_ORDER, sectionExtensionsOrder);
}

function getImageDetailSectionHiddenExtensions(): Record<string, string[]>
{
  return getJson<Record<string, string[]>>(StorageKeys.IMAGE_DETAIL_SECTION_HIDDEN_EXTENSIONS, {});
}

function setImageDetailSectionHiddenExtensions(sectionHiddenExtensions: Record<string, string[]>): void
{
  setJson(StorageKeys.IMAGE_DETAIL_SECTION_HIDDEN_EXTENSIONS, sectionHiddenExtensions);
}

function getRunCapabilitiesExcludedCapabilityIds(): ManifestCapabilityId[]
{
  return getJson<ManifestCapabilityId[]>(StorageKeys.RUN_CAPABILITIES_EXCLUDED_CAPABILITY_IDS, []);
}

function setRunCapabilitiesExcludedCapabilityIds(capabilityIds: ManifestCapabilityId[]): void
{
  setJson(StorageKeys.RUN_CAPABILITIES_EXCLUDED_CAPABILITY_IDS, capabilityIds);
}

function getRunCapabilitiesExcludedExtensionIds(): string[]
{
  return getJson<string[]>(StorageKeys.RUN_CAPABILITIES_EXCLUDED_EXTENSION_IDS, []);
}

function setRunCapabilitiesExcludedExtensionIds(extensionIds: string[]): void
{
  setJson(StorageKeys.RUN_CAPABILITIES_EXCLUDED_EXTENSION_IDS, extensionIds);
}

function getSelectedImagesIds(): string[]
{
  return getJson<string[]>(StorageKeys.SELECTED_IMAGE_IDS, []);
}

function setSelectedImageIds(imageIds: string[]): void
{
  setJson(StorageKeys.SELECTED_IMAGE_IDS, imageIds);
}

function getSelectedImagesAction(): string | undefined
{
  return get(StorageKeys.SELECTED_IMAGES_ACTION);
}

function setSelectedImagesAction(action: string): void
{
  set(StorageKeys.SELECTED_IMAGES_ACTION, action);
}

function computeCommandStorageIdentifier(extensionId: string, commandId: string): string
{
  return `${extensionId}|${commandId}`;
}

function getCommandsDoNotAskAgain(): Record<string, boolean>
{
  return getJson<Record<string, boolean>>(StorageKeys.COMMANDS_DO_NOT_ASK_AGAIN, {});
}

function setCommandsDoNotAskAgain(commandsDoNotAskAgain: Record<string, boolean>): void
{
  setJson(StorageKeys.COMMANDS_DO_NOT_ASK_AGAIN, commandsDoNotAskAgain);
}

function getCommandsDoNotAskAgainCount(): number
{
  return Object.keys(getCommandsDoNotAskAgain()).length;
}

function isCommandDoNotAskAgain(extensionId: string, commandId: string): boolean
{
  const commandIdentifier = computeCommandStorageIdentifier(extensionId, commandId);
  const commandsDoNotAskAgain = getCommandsDoNotAskAgain();
  return commandsDoNotAskAgain[commandIdentifier] === true;
}

function setCommandDoNotAskAgain(extensionId: string, commandId: string, shouldDoNotAskAgain: boolean): void
{
  const commandIdentifier = computeCommandStorageIdentifier(extensionId, commandId);
  const commandsDoNotAskAgain = getCommandsDoNotAskAgain();
  if (shouldDoNotAskAgain === true)
  {
    commandsDoNotAskAgain[commandIdentifier] = true;
  }
  else
  {
    delete commandsDoNotAskAgain[commandIdentifier];
  }
  setCommandsDoNotAskAgain(commandsDoNotAskAgain);
}

function resetCommandsDoNotAskAgain(): void
{
  remove(StorageKeys.COMMANDS_DO_NOT_ASK_AGAIN);
}

function getCommandsParameters(): Record<string, Record<string, unknown>>
{
  return getJson<Record<string, Record<string, unknown>>>(StorageKeys.COMMANDS_PARAMETERS, {});
}

function setCommandsParameters(commandsParameters: Record<string, Record<string, unknown>>): void
{
  setJson(StorageKeys.COMMANDS_PARAMETERS, commandsParameters);
}

function getCommandParameters(extensionId: string, commandId: string): Record<string, unknown> | undefined
{
  const commandIdentifier = computeCommandStorageIdentifier(extensionId, commandId);
  const commandsParameters = getCommandsParameters();
  return commandsParameters[commandIdentifier];
}

function setCommandParameters(extensionId: string, commandId: string, parameters: Record<string, unknown>): void
{
  const commandIdentifier = computeCommandStorageIdentifier(extensionId, commandId);
  const commandsParameters = getCommandsParameters();
  commandsParameters[commandIdentifier] = parameters;
  setCommandsParameters(commandsParameters);
}

function getRecentImageIds(): string[]
{
  return getJson<string[]>(StorageKeys.RECENT_IMAGE_IDS, []);
}

function setRecentImageIds(imageIds: string[]): void
{
  setJson(StorageKeys.RECENT_IMAGE_IDS, imageIds);
}

function addRecentImageId(imageId: string): void
{
  const otherImageIds = getRecentImageIds().filter((id) => id !== imageId);
  setRecentImageIds([ imageId, ...[ ...new Set(otherImageIds) ] ].slice(0, 40));
}

function getLastGenerationAiModelKey(): string | null
{
  const modelKey = get(StorageKeys.LAST_GENERATION_AI_MODEL_KEY);
  return modelKey !== undefined && modelKey.length > 0 ? modelKey : null;
}

function setLastGenerationAiModelKey(modelKey: string | null): void
{
  if (modelKey === null || modelKey.length === 0)
  {
    remove(StorageKeys.LAST_GENERATION_AI_MODEL_KEY);
    return;
  }
  set(StorageKeys.LAST_GENERATION_AI_MODEL_KEY, modelKey);
}

function getLastUploadRepositoryId(): string | null
{
  const repositoryId = get(StorageKeys.LAST_UPLOAD_REPOSITORY_ID);
  return repositoryId !== undefined && repositoryId.length > 0 ? repositoryId : null;
}

function setLastUploadRepositoryId(repositoryId: string | null): void
{
  if (repositoryId === null || repositoryId.length === 0)
  {
    remove(StorageKeys.LAST_UPLOAD_REPOSITORY_ID);
    return;
  }
  set(StorageKeys.LAST_UPLOAD_REPOSITORY_ID, repositoryId);
}

function getImageDeleteShouldDeleteFile(): boolean
{
  return getBoolean(StorageKeys.IMAGE_DELETE_SHOULD_DELETE_FILE, true);
}

function setImageDeleteShouldDeleteFile(shouldDeleteFile: boolean): void
{
  setBoolean(StorageKeys.IMAGE_DELETE_SHOULD_DELETE_FILE, shouldDeleteFile);
}

const EMPTY_ACTIONS_CENTER_USAGE: ActionCenterUsageDataType =
  {
    entries: {},
    queryBoosts: {}
  };

function getActionsCenterUsage(): ActionCenterUsageDataType
{
  const stored = getJson<Partial<ActionCenterUsageDataType>>(StorageKeys.ACTIONS_CENTER_USAGE);
  if (stored === undefined || stored === null || typeof stored !== "object")
  {
    return EMPTY_ACTIONS_CENTER_USAGE;
  }

  return {
    entries: stored.entries !== undefined && stored.entries !== null && typeof stored.entries === "object" ? stored.entries : {},
    queryBoosts: stored.queryBoosts !== undefined && stored.queryBoosts !== null && typeof stored.queryBoosts === "object" ? stored.queryBoosts : {}
  };
}

function setActionsCenterUsage(usage: ActionCenterUsageDataType): void
{
  try
  {
    setJson(StorageKeys.ACTIONS_CENTER_USAGE, usage);
  }
  catch
  {
    // Ignores storage quota errors so action execution is never blocked.
  }
}

function clearActionsCenterUsage(): void
{
  remove(StorageKeys.ACTIONS_CENTER_USAGE);
}

export default {
  COLOR_SCHEME: `${prefix}${StorageKeys.COLOR_SCHEME}`,
  upgrade,
  getVersion,
  setVersion,
  getActivityLogsBatchSize,
  setActivityLogsBatchSize,
  getVisualizerPanelSizes,
  setVisualizerPanelSizes,
  getClosestImagesResultsCount,
  setClosestImagesResultsCount,
  getClosestImagesEmbeddingName,
  setClosestImagesEmbeddingName,
  getTextToImagesResultsCount,
  setTextToImagesResultsCount,
  getLastFolderLocation,
  setLastFolderLocation,
  getAutoReloadImagesViews,
  setAutoReloadImagesViews,
  getExtensionIntentShowShouldConfirm,
  setExtensionIntentShowShouldConfirm,
  getMainViewTabData,
  setMainViewTabData,
  getCollectionsViewSettings,
  setCollectionsViewSettings,
  getRepositoriesViewSettings,
  setRepositoriesViewSettings,
  getExtensionsViewSettings,
  setExtensionsViewSettings,
  getGenerationsViewSettings,
  setGenerationsViewSettings,
  getDeskTabs,
  setDeskTabs,
  getDeskActiveTab,
  setDeskActiveTab,
  getImageDetailTraits,
  setImageDetailTraits,
  getImageDetailHiddenSections,
  setImageDetailHiddenSections,
  getImageDetailSectionsOrder,
  setImageDetailSectionsOrder,
  getImageDetailCommandsOrder,
  setImageDetailCommandsOrder,
  getImageDetailSectionExtensionsOrder,
  setImageDetailSectionExtensionsOrder,
  getImageDetailSectionHiddenExtensions,
  setImageDetailSectionHiddenExtensions,
  getRunCapabilitiesExcludedCapabilityIds,
  setRunCapabilitiesExcludedCapabilityIds,
  getRunCapabilitiesExcludedExtensionIds,
  setRunCapabilitiesExcludedExtensionIds,
  getSelectedImagesIds,
  setSelectedImageIds,
  getSelectedImagesAction,
  setSelectedImagesAction,
  getCommandsDoNotAskAgainCount,
  isCommandDoNotAskAgain,
  setCommandDoNotAskAgain,
  resetCommandsDoNotAskAgain,
  getCommandParameters,
  setCommandParameters,
  getRecentImageIds,
  addRecentImageId,
  getLastGenerationAiModelKey,
  setLastGenerationAiModelKey,
  getLastUploadRepositoryId,
  setLastUploadRepositoryId,
  getImageDeleteShouldDeleteFile,
  setImageDeleteShouldDeleteFile,
  getActionsCenterUsage,
  setActionsCenterUsage,
  clearActionsCenterUsage
};
