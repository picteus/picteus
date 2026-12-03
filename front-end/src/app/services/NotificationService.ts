import { NotificationType } from "types";
import { createBatchedIndexedDbStore } from "./IndexDbService.ts";


export type NotificationsChangeEventType =
  | { readonly kind: "added"; readonly notifications: readonly NotificationType[] }
  | { readonly kind: "deleted"; readonly ids: readonly string[] }
  | { readonly kind: "cleared" };

type NotificationsChangedListenerType = (event: NotificationsChangeEventType) => void;

const notificationsChangedListeners: Set<NotificationsChangedListenerType> = new Set();

function notifyNotificationsChangedListeners(event: NotificationsChangeEventType): void
{
  for (const listener of notificationsChangedListeners)
  {
    listener(event);
  }
}

const notificationsStore = createBatchedIndexedDbStore<NotificationType>({
  kind: "notifications",
  onBatchPersisted: (persistedNotifications: readonly NotificationType[]): void =>
  {
    notifyNotificationsChangedListeners({ kind: "added", notifications: persistedNotifications });
  },
  onError: (error: unknown): void =>
  {
    console.warn("Failed to flush buffered notifications to IndexedDB", error);
  }
});

async function upgrade(_previousVersion: string, currentVersion: string): Promise<void>
{
  if (currentVersion === "0.7.0" || currentVersion === "0.11.0")
  {
    await deleteAllNotifications();
  }
}

function subscribeToNotificationsChanged(callback: NotificationsChangedListenerType): () => void
{
  notificationsChangedListeners.add(callback);
  return () => notificationsChangedListeners.delete(callback);
}

async function getNotifications(): Promise<NotificationType []>
{
  return notificationsStore.getAllNewestFirst();
}

function storeNotification(notification: NotificationType): void
{
  notificationsStore.add(notification);
}

async function deleteNotification(id: string): Promise<void>
{
  await deleteNotificationsByIds([ id ]);
}

async function deleteNotificationsByIds(notificationIds: string[]): Promise<void>
{
  if (notificationIds.length === 0)
  {
    return;
  }

  await notificationsStore.deleteByIds(notificationIds);
  notifyNotificationsChangedListeners({ kind: "deleted", ids: notificationIds });
}

async function deleteNotificationsForImage(imageId: string, tabIds: Set<string>): Promise<void>
{
  const notifications = await getNotifications();
  const matchingNotificationIds: string[] = [];
  for (const notification of notifications)
  {
    if (notification.type === "image" && notification.data.id === imageId)
    {
      matchingNotificationIds.push(notification.id);
    }
  }

  await deleteNotificationsByIds(matchingNotificationIds);
  await deleteNotificationsForTabs(tabIds);
}

async function deleteNotificationsForTabs(tabIds: Set<string>): Promise<void>
{
  if (tabIds.size === 0)
  {
    return;
  }

  const notifications = await getNotifications();
  const matchingNotificationIds: string[] = [];
  for (const notification of notifications)
  {
    if (notification.type === "tab" && tabIds.has(notification.data.id))
    {
      matchingNotificationIds.push(notification.id);
    }
  }

  await deleteNotificationsByIds(matchingNotificationIds);
}

async function deleteNotificationsForTab(tabId: string): Promise<void>
{
  await deleteNotificationsForTabs(new Set<string>([ tabId ]));
}

async function deleteAllNotifications(): Promise<void>
{
  await notificationsStore.clear();
  notifyNotificationsChangedListeners({ kind: "cleared" });
}

export default {
  upgrade,
  subscribeToNotificationsChanged,
  deleteNotification,
  deleteNotificationsForImage,
  deleteNotificationsForTab,
  deleteNotificationsForTabs,
  deleteAllNotifications,
  getNotifications,
  storeNotification
};
