import i18n from "i18n/i18n.ts";

import { AssetKind, GenerationAssetReference, GenerationJobStatus, ImageSummary } from "@picteus/ws-client";
import {
  isActionIntent,
  isDialogIntent,
  isFormIntent,
  isImagesIntent,
  isNotificationIntent,
  isOpenBrowserIntent,
  isShowIntent,
  isToastIntent,
  isUiIntent
} from "@picteus/shared-core";

import {
  ChannelEnum,
  ExtensionIntentType,
  ImageNotificationType,
  LogEntityType,
  LogType,
  NotificationType,
  SocketEventType
} from "types";
import { createBatchQueue } from "utils";
import { ImageService } from "app/services";
import { Common } from "app/components";
import GenerationService from "./GenerationService.ts";
import { createBatchedIndexedDbStore, deleteDatabase } from "./IndexDbService.ts";


const NOTIFICATION_BATCH_DELAY_IN_MILLISECONDS = 250;
const NOTIFICATION_SUMMARY_MAXIMUM_BATCH_SIZE = 100;
const CONCURRENT_NOTIFICATION_MAXIMUM_BITMAP_CAPTURES = 2;

type PendingNotificationItemType = {
  readonly event: SocketEventType;
  readonly onNotification: (notification: NotificationType) => void;
};

const socketEventsStore = createBatchedIndexedDbStore<SocketEventType>({
  kind: "socketEvents",
  onError: (error: unknown): void =>
  {
    console.warn("Failed to flush buffered socket events to IndexedDB", error);
  }
});

async function upgrade(_previousVersion: string, currentVersion: string): Promise<void>
{
  if (currentVersion === "0.4.0" || currentVersion === "0.5.0")
  {
    await deleteDatabase();
  }
  else if (currentVersion === "0.11.0")
  {
    await deleteAllSocketEvents();
  }
}

async function getSocketEvents(): Promise<SocketEventType []>
{
  return socketEventsStore.getAllNewestFirst();
}

function storeSocketEvent(event: SocketEventType): void
{
  socketEventsStore.add(event);
}

async function deleteAllSocketEvents(): Promise<void>
{
  await socketEventsStore.clear();
}

function computeLogLevelColor(logLevel: string): string
{
  if (logLevel === "info")
  {
    return "blue";
  }
  else if (logLevel === "warn")
  {
    return "orange";
  }
  else if (logLevel === "error")
  {
    return "red";
  }
  else
  {
    return "gray";
  }
}

function computeEventEntityId<T>(event: SocketEventType): T | undefined
{
  return event.value["id"] as T;
}

function computeEventExtensionId(event: SocketEventType): string | undefined
{
  if (event.channel.startsWith(ChannelEnum.EXTENSION_PREFIX))
  {
    return computeEventEntityId<string>(event);
  }
  if (event.channel.startsWith(ChannelEnum.GENERATION_PREFIX) && typeof event.value["extensionId"] === "string")
  {
    return event.value["extensionId"];
  }
  return undefined;
}

function computeLog(event: SocketEventType): LogType
{
  const { id, milliseconds, channel, value } = event;
  const entityId = computeEventEntityId<string | number>(event);
  let type: LogType["type"];
  if (channel.startsWith(ChannelEnum.EXTENSION_PREFIX))
  {
    type = "extension";
  }
  else if (channel.startsWith(ChannelEnum.GENERATION_PREFIX))
  {
    type = "generation";
  }
  else if (channel.startsWith(ChannelEnum.IMAGE_PREFIX))
  {
    type = "image";
  }
  else if (channel.startsWith(ChannelEnum.REPOSITORY_PREFIX))
  {
    type = "repository";
  }
  else if (channel.startsWith(ChannelEnum.COLLECTION_PREFIX))
  {
    type = "collection";
  }
  else
  {
    type = "unknown";
  }

  const extensionId = computeEventExtensionId(event);

  let entity: LogEntityType | undefined;
  if ((type === "image" || type === "repository" || type === "collection") && entityId !== undefined)
  {
    entity = { type, id: entityId };
  }
  else if (type === "generation" && Array.isArray(value.outputAssets) === true)
  {
    const firstImageAsset = (value.outputAssets as GenerationAssetReference[])
      .find(asset => asset.kind === AssetKind.Image);
    if (firstImageAsset !== undefined)
    {
      entity = { type: "image", id: firstImageAsset.id };
    }
  }

  if (channel === ChannelEnum.EXTENSION_LOG)
  {
    const message = value.message;
    return {
      type,
      id,
      milliseconds,
      text: message.message,
      level: message.level,
      entityId,
      extensionId,
      entity: message.entity
    };
  }

  const i18nMnemonic = `eventInformation.${channel}`;
  const isDebugChannel = channel === ChannelEnum.IMAGE_TAGS_UPDATED || channel === ChannelEnum.IMAGE_FEATURES_UPDATED || channel === ChannelEnum.IMAGE_EMBEDDINGS_UPDATED;
  const level = isDebugChannel === true ? "debug" : "info";

  if (channel === ChannelEnum.EXTENSION_INTENT)
  {
    const intent = (value as ExtensionIntentType).intent;
    let intentType: string;
    if (isFormIntent(intent))
    {
      intentType = "a form";
    }
    else if (isUiIntent(intent))
    {
      intentType = "a ui";
    }
    else if (isOpenBrowserIntent(intent))
    {
      intentType = "a open browser";
    }
    else if (isDialogIntent(intent))
    {
      intentType = "a dialog";
    }
    else if (isImagesIntent(intent))
    {
      intentType = "some images";
    }
    else if (isShowIntent(intent))
    {
      intentType = "a show";
    }
    else if (isToastIntent(intent))
    {
      intentType = "a toast";
    }
    else if (isNotificationIntent(intent))
    {
      intentType = "a notification";
    }
    else if (isActionIntent(intent))
    {
      intentType = "an action";
    }
    else
    {
      intentType = "an unknown";
    }
    return {
      type,
      id,
      milliseconds,
      text: i18n.t(i18nMnemonic, { id: entityId, type: intentType }),
      level,
      entityId,
      extensionId,
      entity
    };
  }

  if (channel === ChannelEnum.GENERATION_UPDATED && typeof value.status === "string")
  {
    const status = value.status as GenerationJobStatus;
    const statusPresentation = GenerationService.getJobStatusPresentation(status);
    const generationLevel = status === GenerationJobStatus.Failed ? "error" : level;
    return {
      type,
      id,
      milliseconds,
      text: i18n.t("eventInformation.generation.updatedWithStatus", {
        id: entityId,
        status: i18n.t(statusPresentation.labelKey).toLowerCase()
      }),
      level: generationLevel,
      entityId,
      extensionId,
      entity
    };
  }

  return { type, id, milliseconds, text: i18n.t(i18nMnemonic, { id: entityId }), level, entityId, extensionId, entity };
}

async function processNotificationBatch(batch: readonly PendingNotificationItemType[]): Promise<void>
{
  const uniqueImageIds = [ ...new Set(batch.map(item => computeEventEntityId<string>(item.event))) ];
  if (uniqueImageIds.length === 0)
  {
    return;
  }

  // We fetch image names and URLs for the whole batch in one lightweight summary query instead of per-image GET calls
  const summaries = await ImageService.getSummariesByIds(uniqueImageIds);
  const summaryById = new Map<string, ImageSummary>();
  for (const summary of summaries)
  {
    summaryById.set(summary.id, summary);
  }

  // We cap concurrent resize and canvas bitmap captures so bulk indexing does not saturate HTTP connections or freeze the UI
  const illustrationUriPromisesByUrl = new Map<string, Promise<string>>();
  let nextItemIndex = 0;

  async function runBitmapWorker(): Promise<void>
  {
    while (nextItemIndex < batch.length)
    {
      const currentItem = batch[nextItemIndex];
      nextItemIndex++;
      const imageId = computeEventEntityId<string>(currentItem.event);
      if (imageId === undefined)
      {
        continue;
      }
      const summary = summaryById.get(imageId);
      if (summary === undefined)
      {
        continue;
      }
      try
      {
        let illustrationUriPromise = illustrationUriPromisesByUrl.get(summary.url);
        if (illustrationUriPromise === undefined)
        {
          illustrationUriPromise = ImageService.computeImageUriFromUrls([ summary.url ], Common.NotificationIllustrationEdge);
          illustrationUriPromisesByUrl.set(summary.url, illustrationUriPromise);
        }
        const illustrationUri = await illustrationUriPromise;
        const suffix = currentItem.event.channel === ChannelEnum.IMAGE_CREATED ? "imageCreated" : "imageUpdated";
        const notification: ImageNotificationType =
          {
            id: currentItem.event.id,
            milliseconds: currentItem.event.milliseconds,
            type: "image",
            title: i18n.t(`notifications.${suffix}`),
            subtitle: i18n.t(`notifications.${suffix}Description`, { imageName: summary.name }),
            data: { id: imageId },
            illustrationUri
          };
        currentItem.onNotification(notification);
      }
      catch (error)
      {
        console.warn(`Failed to generate notification for image with id '${imageId}'`, error);
      }
    }
  }

  const workerCount = Math.min(CONCURRENT_NOTIFICATION_MAXIMUM_BITMAP_CAPTURES, batch.length);
  await Promise.all(Array.from({ length: workerCount }, () => runBitmapWorker()));
}

const notificationGenerationQueue = createBatchQueue<PendingNotificationItemType>({
  delayInMilliseconds: NOTIFICATION_BATCH_DELAY_IN_MILLISECONDS,
  maximumBatchSize: NOTIFICATION_SUMMARY_MAXIMUM_BATCH_SIZE,
  onBatch: processNotificationBatch,
  onError: (error: unknown): void =>
  {
    console.warn("Failed to generate notifications for a batch of image socket events", error);
  }
});

function enqueueNotification(event: SocketEventType, onNotification: (notification: NotificationType) => void): void
{
  const channel = event.channel;
  if (channel !== ChannelEnum.IMAGE_CREATED && channel !== ChannelEnum.IMAGE_UPDATED)
  {
    return;
  }
  notificationGenerationQueue.enqueue({ event, onNotification });
}

export default {
  upgrade,
  getSocketEvents,
  storeSocketEvent,
  deleteAllSocketEvents,
  enqueueNotification,
  computeEventEntityId,
  computeEventExtensionId,
  computeLog,
  computeLogLevelColor
};
