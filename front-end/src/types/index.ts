import { ReactElement, ReactNode } from "react";
import { RJSFSchema } from "@rjsf/utils";
import { Icon } from "@tabler/icons-react";

import {
  FrontIntent,
  IntentContext,
  IntentDialog,
  IntentDialogIconSizeContent,
  IntentImages,
  IntentInlineContent,
  IntentResourceContent,
  IntentResourceUrl,
  IntentShow,
  IntentTitleSubtitleDescriptionDetailsIcon,
  IntentUi,
  IntentUrlContent,
  OpenBrowserIntent,
  ProcessCommandIntent,
  ShowIntent,
  UiIntent
} from "@picteus/shared-core";
import { detectImageMimeType } from "@picteus/shared-front-end";
import {
  AiModelModality,
  Extension,
  ExtensionCategory,
  GenerationJobStatus,
  Image,
  ImageFormat,
  ImageSummary,
  ManifestInterfaceElementIntegration,
  SearchFeatures,
  SearchFilter,
  SearchProperties,
  SearchSortingProperty
} from "@picteus/ws-client";


// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type JsonType = Record<string, any>;

export type WithIdAndMilliseconds = {
  id: string;
  milliseconds: number;
};

type SocketEventAdditionalMessage = { contextId: string; isActivity?: boolean };
export type SocketEventType = WithIdAndMilliseconds & SocketEventAdditionalMessage & {
  channel: string;
  value: JsonType;
};

export interface CommandSocketEventType
{
  id: string;

  error?: string;

  value?: JsonType;
}

export type CommandParameters = JsonType;

export type SendCommandType = (command: string, parameters: CommandParameters) => Promise<string>;

export interface CommandContextType
{
  sendCommand: SendCommandType;

  isAvailable: () => boolean;

  sendCommandOnConnected: SendCommandType;
}

export type ImageNotificationDataType = {
  readonly id: string;
};

export type TabNotificationDataType = {
  readonly id: string;
};

export type ActionNotificationIntentType =
  | ShowIntent
  | UiIntent
  | OpenBrowserIntent
  | ProcessCommandIntent;

export type ActionNotificationDataType = {
  readonly extensionId: string;
  readonly intent: ActionNotificationIntentType;
};

export type NotificationNotificationDataType = Record<string, never>;

type BaseNotificationType<Type extends string, Data> = WithIdAndMilliseconds & {
  readonly type: Type;
  readonly title: string;
  readonly subtitle: string;
  readonly body?: string;
  readonly extensionId?: string;
  readonly data: Data;
  readonly illustrationUri?: string;
  readonly actionLabel?: string;
};

export type ImageNotificationType = BaseNotificationType<"image", ImageNotificationDataType>;
export type TabNotificationType = BaseNotificationType<"tab", TabNotificationDataType>;
export type ActionNotificationType = BaseNotificationType<"action", ActionNotificationDataType>;
export type NotificationNotificationType = BaseNotificationType<"notification", NotificationNotificationDataType>;

export type NotificationType =
  | ImageNotificationType
  | TabNotificationType
  | ActionNotificationType
  | NotificationNotificationType;

export type LogEntityType = {
  type: "image" | "repository" | "collection";
  id: string | number;
};

export type LogType = WithIdAndMilliseconds & {
  type: "image" | "repository" | "collection" | "extension" | "generation" | "unknown";
  text: string;
  level: string;
  entityId?: string | number;
  extensionId?: string;
  entity?: LogEntityType;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type EventOnResultValueType = any;

export type EventOnResultType = (result?: EventOnResultValueType) => void;

export type EventInformationType = SocketEventType & {
  onResult?: EventOnResultType;
};

export type ImageOrSummary = Image | ImageSummary;

export type ImageWithCaption = ImageOrSummary & {
  caption?: ReactNode;
};

export type ImageOrSummaryOrCaption = ImageOrSummary | ImageWithCaption;

export type ImageExplorerDataType = {
  total: number;
  images: ImageOrSummaryOrCaption[];
};

export enum FolderTypes
{
  REPOSITORY = "repository",
  EXTENSION = "extension",
}

export enum ImageItemMode
{
  PASSIVE = "PASSIVE",
  SELECT = "SELECT",
  VIEW = "VIEW",
}

export interface WithNavigationType
{
  hasPrevious: boolean;

  hasNext: boolean;

  onPrevious: () => void;

  onNext: () => void;
}

export type SizeType = IntentDialogIconSizeContent["size"];

export type IconSizeType = "xs" | "sm" | "md" | "lg" | "xl";

export type UiCommandType = {
  context?: IntentContext;
  id?: string;
  label?: string;
  iconUri?: string;
  form?: { parameters: RJSFSchema, dialogContent?: IntentDialogIconSizeContent };
  withTags?: string[];
  ui?: IntentUi;
  openBrowser?: {
    url: string
  }
  dialog?: IntentDialog;
  show?: IntentShow;
  images?: IntentImages;
};

export type UiExtensionCommandType = {
  extension: Extension;
  command: UiCommandType;
};

export type CommandKindType = "core" | "extension";

export type ExtensionCommandIdType = {
  extensionId: string;
  commandId: string;
};

export type CoreImageCommandIdType = "generate" | "remix" | "synchronize" | "pin" | "delete" | "closestImages" | "open" | "copy" | "download";

export type ImageCommandIdType = CoreImageCommandIdType | ExtensionCommandIdType;

export type ImageCommandType = {
  id: string;
  kind: CommandKindType;
  commandId: string;
  extensionId?: string;
  label: string;
  subLabel?: string;
  icon: (size?: IconSizeType) => ReactElement;
  execute: () => Promise<void> | void;
  isAvailable: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  rawExtensionCommand?: UiExtensionCommandType;
};

export type CoreProcessCommandIdType = "textToImages";

export type ProcessCommandIdType = CoreProcessCommandIdType | ExtensionCommandIdType;

export type ProcessCommandShortcutType = {
  combo: string;
  label?: ReactNode;
};

export type ProcessCommandType = {
  id: string;
  kind: CommandKindType;
  commandId: string;
  extensionId?: string;
  label: string;
  subLabel?: string;
  shortcut?: ProcessCommandShortcutType;
  icon: (size?: IconSizeType) => ReactElement;
  execute: () => Promise<void> | void;
  isAvailable: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  rawExtensionCommand?: UiExtensionCommandType;
};

export type ExtensionIntentType = {
  id: string;
  intent: FrontIntent;
};

export type ImagePickerCountRangeType = {
  readonly minimum?: number;
  readonly maximum?: number;
};

export type FilterOrCollectionId = { filter: SearchFilter } | { collectionId: number };

export type ViewMode = "masonry" | "gallery" | "table";

export type ViewTabDataType = {
  mode: ViewMode;
  filterOrCollectionId: FilterOrCollectionId;
};

export type ExplorerNavigationStateType = {
  readonly openCollectionId?: number;
  readonly openRepositoryId?: string;
  readonly shouldResetFilter?: boolean;
  readonly requestTimestamp: number;
};

export type CatalogViewModeType = "cards" | "list";

export type CollectionKindType = "smart" | "manual";

export type CollectionsKindFilterType = "all" | CollectionKindType;

export type CollectionKindCountsType = {
  readonly all: number;
  readonly smart: number;
  readonly manual: number;
};

export type CollectionsSortCriterionType = "name" | "kind" | "imageCount" | "createdOn";

export type CollectionsViewSettingsType = {
  viewMode: CatalogViewModeType;
  sortCriterion: CollectionsSortCriterionType;
  isSortAscending: boolean;
  kindFilter: CollectionsKindFilterType;
  searchText: string;
};

export type RepositoriesSortCriterionType = "name" | "imageCount" | "createdOn" | "status";

export type RepositoriesOriginFilterType = "all" | "user" | "extensions";

export type RepositoryOriginCountsType = {
  readonly all: number;
  readonly user: number;
  readonly extensions: number;
};

export type RepositoryFilterableStatusType = "ready" | "indexing" | "disabled" | "unavailable";

export type RepositoriesViewSettingsType = {
  viewMode: CatalogViewModeType;
  sortCriterion: RepositoriesSortCriterionType;
  isSortAscending: boolean;
  originFilter: RepositoriesOriginFilterType;
  searchText: string;
  selectedStatuses: RepositoryFilterableStatusType[];
  isFilteringWatchingOnly: boolean;
};

export type ExtensionsInstallScopeType = "installed" | "notInstalled" | "all";

export type ExtensionsSortCriterionType = "name" | "status";

export type ExtensionFilterableStatusType = "running" | "starting" | "paused" | "error";

export type ExtensionsViewSettingsType = {
  installScope: ExtensionsInstallScopeType;
  viewMode: CatalogViewModeType;
  sortCriterion: ExtensionsSortCriterionType;
  isSortAscending: boolean;
  searchText: string;
  selectedCategories: ExtensionCategory[];
  selectedStatuses: ExtensionFilterableStatusType[];
  isFilteringUpdatesOnly: boolean;
};

export type GenerationsStatusScopeType = "all" | "active" | "completed" | "failed" | "cancelled";

export type GenerationsSortCriterionType = "createdOn" | "model" | "duration" | "status";

export type GenerationsViewSettingsType = {
  statusScope: GenerationsStatusScopeType;
  viewMode: CatalogViewModeType;
  sortCriterion: GenerationsSortCriterionType;
  isSortAscending: boolean;
  pageSize: number;
  selectedStatuses: GenerationJobStatus[];
  selectedExtensionIds: string[];
  selectedAiModelTechnicalIds: string[];
  selectedModalities: AiModelModality[];
};

export type DeskTabImageContentType = {
  kind: "image";
  imageId: string;
};

export type DeskTabImagesContentType = {
  kind: "images";
  images: Array<{ imageId: string }>;
};

export type DeskTabHtmlUrlContentType = {
  kind: "html";
  url: string;
};

export type DeskTabHtmlInlineContentType = {
  kind: "html";
  html: string;
};

export type DeskTabMarkdownUrlContentType = {
  kind: "markdown";
  url: string;
};

export type DeskTabMarkdownInlineContentType = {
  kind: "markdown";
  markdown: string;
};

export type DeskTabContentType =
  | DeskTabImageContentType
  | DeskTabImagesContentType
  | DeskTabHtmlUrlContentType
  | DeskTabHtmlInlineContentType
  | DeskTabMarkdownUrlContentType
  | DeskTabMarkdownInlineContentType;

export type DeskTabType = {
  id: string;
  timestampInMilliseconds: number;
  extensionId?: string;
  icon?: IntentResourceUrl | IntentResourceContent;
  label: string;
  header?: IntentTitleSubtitleDescriptionDetailsIcon;
  content: DeskTabContentType;
  isShiftable?: boolean;
  isClosable?: boolean;
};

export enum ChannelEnum
{
  EXTENSION_PREFIX = "extension",
  EXTENSION_INSTALLED = "extension.installed",
  EXTENSION_UPDATED = "extension.updated",
  EXTENSION_UNINSTALLED = "extension.uninstalled",
  EXTENSION_STATE_STARTED = "extension.state.started",
  EXTENSION_STATE_STOPPED = "extension.state.stopped",
  EXTENSION_PROCESS_STARTED = "extension.process.started",
  EXTENSION_PROCESS_STOPPED = "extension.process.stopped",
  EXTENSION_CONNECTION_STARTED = "extension.connection.started",
  EXTENSION_CONNECTION_STOPPED = "extension.connection.stopped",
  EXTENSION_INTENT = "extension.intent",
  EXTENSION_REPORT = "extension.report",
  EXTENSION_AI_MODELS = "extension.aiModels",
  EXTENSION_ERROR = "extension.error",
  EXTENSION_LOG = "extension.log",
  EXTENSION_ACKNOWLEDGMENT = "extension.acknowledgment",

  REPOSITORY_PREFIX = "repository",
  REPOSITORY_SYNCHRONIZE_PREFIX = "repository.synchronize",
  REPOSITORY_MODE_PREFIX = "repository.mode",
  REPOSITORY_CREATED = "repository.created",
  REPOSITORY_UPDATED = "repository.updated",
  REPOSITORY_MODE_DISABLED = "repository.mode.disabled",
  REPOSITORY_MODE_ENABLED = "repository.mode.enabled",
  REPOSITORY_MODE_WATCHING = "repository.mode.watching",
  REPOSITORY_AVAILABLE_TRUE = "repository.available.true",
  REPOSITORY_AVAILABLE_FALSE = "repository.available.false",
  REPOSITORY_SYNCHRONIZE_STARTED = "repository.synchronize.started",
  REPOSITORY_SYNCHRONIZE_STOPPED = "repository.synchronize.stopped",
  REPOSITORY_WATCH_STARTED = "repository.watch.started",
  REPOSITORY_WATCH_STOPPED = "repository.watch.stopped",
  REPOSITORY_DELETED = "repository.deleted",

  COLLECTION_PREFIX = "collection",
  COLLECTION_CREATED = "collection.created",
  COLLECTION_UPDATED = "collection.updated",
  COLLECTION_DELETED = "collection.deleted",

  IMAGE_PREFIX = "image",
  IMAGE_CREATED = "image.created",
  IMAGE_UPDATED = "image.updated",
  IMAGE_TAGS_UPDATED = "image.tags.updated",
  IMAGE_FEATURES_UPDATED = "image.features.updated",
  IMAGE_EMBEDDINGS_UPDATED = "image.embeddings.updated",
  IMAGE_DELETED = "image.deleted",

  GENERATION_PREFIX = "generation.",
  GENERATION_CREATED = "generation.created",
  GENERATION_UPDATED = "generation.updated",
  GENERATION_DELETED = "generation.deleted"
}


export type ResourceType = IntentResourceUrl | IntentResourceContent;

export function computeResourceTypeUrl(resourceType: ResourceType): string | null
{
  if ("url" in resourceType)
  {
    return resourceType.url;
  }
  else
  {
    const uint8Array = new Uint8Array(resourceType.content);
    let mimeType: string;
    try
    {
      mimeType = detectImageMimeType(uint8Array);
    }
    catch (_error)
    {
      return null;
    }
    const string = String.fromCharCode(...uint8Array);
    return `data:${mimeType};base64,` + btoa(string);
  }
}

export type AdditionalUi = {
  uuid: string;
  integration: ManifestInterfaceElementIntegration;
  content: IntentUrlContent | IntentInlineContent;
  icon: ResourceType;
  title: string;
  extensionId: string;
  automaticallyReopen: boolean;
};

export type LocalFiltersType = {
  keyword?: string;
  searchIn?: ("inName" | "inMetadata" | "inFeatures")[];
  formats?: ImageFormat[];
  features?: SearchFeatures;
  properties?: SearchProperties;
  tags?: string[];
  images?: string[];
  repositories?: string[];
  sortBy?: SearchSortingProperty;
  sortOrder?: string;
};

export type ContentIconType = ResourceType | { icon: ReactNode | Icon };

export type ModalAction = {
  label: string;
  color?: string;
  onClick?: (close: () => void) => void | Promise<void>;
};

export type ActionModalValue = {
  id?: string;
  isStackable?: boolean;
  isFullScreen?: boolean;
  isFullHeight?: boolean;
  withCloseButton?: boolean;
  closeOnEscape?: boolean;
  size?: SizeType;
  icon?: ContentIconType;
  title: ReactNode;
  subtitle?: ReactNode;
  body: ReactElement;
  actions?: ModalAction[];
  onBeforeClose?: (viaOnSuccess: boolean) => void;
};

export const ManualSection =
  {
    Summary: "Summary",
    Prerequisites: "Prerequisites",
    Settings: "Settings",
    Commands: "Commands"
  } as const;

export type ActionCenterUsageEntryType =
  {
    readonly score: number;
    readonly count: number;
    readonly lastUsedAt: number;
  };

export type ActionCenterUsageDataType =
  {
    readonly entries: Record<string, ActionCenterUsageEntryType>;
    readonly queryBoosts: Record<string, string>;
  };
