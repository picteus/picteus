import React, { ReactElement, useEffect } from "react";
import i18n from "i18next";

import { ImageNotificationType, NotificationNotificationType, NotificationType } from "types";
import { ToastService } from "utils";
import { NotificationsChangeEventType, NotificationService } from "app/services";
import { Notification } from "app/components";


const IMAGE_NOTIFICATION_TOAST_ID = "image-notification";
const IMAGE_BURST_WINDOW_IN_MILLISECONDS = 3_000;
const IMAGE_BURST_TOAST_UPDATE_INTERVAL_IN_MILLISECONDS = 500;
const IMAGE_BURST_AUTO_CLOSE_IN_MILLISECONDS = 3_000;

type ImageBurstKindType = "created" | "updated" | "mixed";

const IMAGE_BURST_TITLE_KEY_BY_KIND: Record<ImageBurstKindType, string> = {
  created: "notifications.imagesCreatedBurstTitle",
  updated: "notifications.imagesUpdatedBurstTitle",
  mixed: "notifications.imagesBurstTitle"
};

type ImageBurstStateType = {
  count: number;
  kind?: ImageBurstKindType;
  latestNotification?: ImageNotificationType;
  displayedSingleNotificationId?: string;
  lastEventTimestamp: number;
  lastToastUpdateTimestamp: number;
  isDismissedForBurst: boolean;
  pendingUpdateTimer?: ReturnType<typeof setTimeout>;
};

type ShowNotificationToastParametersType = {
  readonly toastId: string;
  readonly notification: NotificationType;
  readonly showAction?: boolean;
  readonly closeOnClick: boolean;
  readonly autoClose?: number;
  readonly onOpen: () => void;
  readonly onClose: () => void;
  readonly onToastClick?: () => void;
  readonly onToastClose?: () => void;
};

type NotificationToastControllerType = {
  readonly handleNotificationsChanged: (changeEvent: NotificationsChangeEventType) => void;
  readonly dispose: () => void;
};

function createEmptyImageBurstState(): ImageBurstStateType
{
  return {
    count: 0,
    lastEventTimestamp: 0,
    lastToastUpdateTimestamp: 0,
    isDismissedForBurst: false
  };
}

function computeInteractiveToastId(notificationId: string): string
{
  return `notification-${notificationId}`;
}

function computeImageBurstKind(notification: ImageNotificationType, imageCreatedTitle: string, imageUpdatedTitle: string): ImageBurstKindType
{
  if (notification.title === imageCreatedTitle)
  {
    return "created";
  }
  if (notification.title === imageUpdatedTitle)
  {
    return "updated";
  }
  return "mixed";
}

function mergeImageBurstKind(currentKind: ImageBurstKindType | undefined, incomingKind: ImageBurstKindType): ImageBurstKindType
{
  if (currentKind === undefined)
  {
    return incomingKind;
  }
  return currentKind === incomingKind ? currentKind : "mixed";
}

function createImageBurstSummaryNotification(burstState: ImageBurstStateType, latestNotification: ImageNotificationType): NotificationNotificationType
{
  const titleKey = IMAGE_BURST_TITLE_KEY_BY_KIND[burstState.kind ?? "mixed"];
  return {
    id: IMAGE_NOTIFICATION_TOAST_ID,
    milliseconds: latestNotification.milliseconds,
    type: "notification",
    title: i18n.t(titleKey, { count: burstState.count }),
    subtitle: latestNotification.subtitle,
    data: {},
    illustrationUri: latestNotification.illustrationUri
  };
}

function showNotificationToast({
  toastId,
  notification,
  showAction = true,
  closeOnClick,
  autoClose,
  onOpen,
  onClose,
  onToastClick,
  onToastClose
}: ShowNotificationToastParametersType): void
{
  ToastService.triggerToast(
    <Notification
      isCompact={true}
      showAction={showAction}
      notification={notification}
      onOpen={onOpen}
      onClose={onClose}
    />,
    {
      position: "top-center",
      toastId,
      closeOnClick,
      ...(autoClose !== undefined ? { autoClose } : {}),
      ...(onToastClick !== undefined ? { onClick: onToastClick } : {}),
      ...(onToastClose !== undefined ? { onClose: onToastClose } : {})
    },
    toastId
  );
}

function createNotificationToastController(): NotificationToastControllerType
{
  let imageBurstState = createEmptyImageBurstState();
  const activeInteractiveToastIds = new Set<string>();

  function clearPendingImageBurstTimer(): void
  {
    if (imageBurstState.pendingUpdateTimer !== undefined)
    {
      clearTimeout(imageBurstState.pendingUpdateTimer);
      imageBurstState.pendingUpdateTimer = undefined;
    }
  }

  function resetImageBurstState(): void
  {
    clearPendingImageBurstTimer();
    imageBurstState = createEmptyImageBurstState();
  }

  function dismissImageBurst(): void
  {
    clearPendingImageBurstTimer();
    imageBurstState.isDismissedForBurst = true;
    imageBurstState.displayedSingleNotificationId = undefined;
    ToastService.dismissToast(IMAGE_NOTIFICATION_TOAST_ID);
  }

  function dismissInteractiveToast(toastId: string): void
  {
    activeInteractiveToastIds.delete(toastId);
    ToastService.dismissToast(toastId);
  }

  function dismissAllToasts(): void
  {
    resetImageBurstState();
    ToastService.dismissToast(IMAGE_NOTIFICATION_TOAST_ID);
    for (const toastId of activeInteractiveToastIds)
    {
      ToastService.dismissToast(toastId);
    }
    activeInteractiveToastIds.clear();
  }

  function showInteractiveNotificationToast(notification: NotificationType): void
  {
    const toastId = computeInteractiveToastId(notification.id);
    activeInteractiveToastIds.add(toastId);
    showNotificationToast({
      toastId,
      notification,
      closeOnClick: notification.type !== "action",
      onOpen: () =>
      {
        void NotificationService.deleteNotification(notification.id);
        dismissInteractiveToast(toastId);
      },
      onClose: () =>
      {
        dismissInteractiveToast(toastId);
      },
      onToastClose: () =>
      {
        activeInteractiveToastIds.delete(toastId);
      }
    });
  }

  function showSingleImageNotificationToast(notification: ImageNotificationType): void
  {
    imageBurstState.displayedSingleNotificationId = notification.id;
    imageBurstState.lastToastUpdateTimestamp = Date.now();
    let isOpened = false;
    showNotificationToast({
      toastId: IMAGE_NOTIFICATION_TOAST_ID,
      notification,
      showAction: true,
      closeOnClick: true,
      autoClose: IMAGE_BURST_AUTO_CLOSE_IN_MILLISECONDS,
      onOpen: () =>
      {
        isOpened = true;
        void NotificationService.deleteNotification(notification.id);
        resetImageBurstState();
        ToastService.dismissToast(IMAGE_NOTIFICATION_TOAST_ID);
      },
      onClose: () =>
      {
        if (isOpened === false)
        {
          dismissImageBurst();
        }
        else
        {
          ToastService.dismissToast(IMAGE_NOTIFICATION_TOAST_ID);
        }
      }
    });
  }

  function renderImageBurstSummaryToast(): void
  {
    if (imageBurstState.isDismissedForBurst === true || imageBurstState.latestNotification === undefined || imageBurstState.count < 2)
    {
      return;
    }

    const summaryNotification = createImageBurstSummaryNotification(imageBurstState, imageBurstState.latestNotification);
    imageBurstState.displayedSingleNotificationId = undefined;
    imageBurstState.lastToastUpdateTimestamp = Date.now();
    showNotificationToast({
      toastId: IMAGE_NOTIFICATION_TOAST_ID,
      notification: summaryNotification,
      showAction: false,
      closeOnClick: true,
      autoClose: IMAGE_BURST_AUTO_CLOSE_IN_MILLISECONDS,
      onOpen: dismissImageBurst,
      onClose: dismissImageBurst,
      onToastClick: dismissImageBurst
    });
  }

  function scheduleImageBurstToastUpdate(): void
  {
    if (imageBurstState.isDismissedForBurst === true)
    {
      return;
    }

    const elapsedSinceLastUpdate = Date.now() - imageBurstState.lastToastUpdateTimestamp;
    if (elapsedSinceLastUpdate >= IMAGE_BURST_TOAST_UPDATE_INTERVAL_IN_MILLISECONDS)
    {
      clearPendingImageBurstTimer();
      renderImageBurstSummaryToast();
      return;
    }

    if (imageBurstState.pendingUpdateTimer === undefined)
    {
      const remainingDelay = IMAGE_BURST_TOAST_UPDATE_INTERVAL_IN_MILLISECONDS - elapsedSinceLastUpdate;
      imageBurstState.pendingUpdateTimer = setTimeout(() =>
      {
        imageBurstState.pendingUpdateTimer = undefined;
        renderImageBurstSummaryToast();
      }, remainingDelay);
    }
  }

  function handleAddedImageNotifications(addedImageNotifications: readonly ImageNotificationType[]): void
  {
    const now = Date.now();
    if (imageBurstState.count > 0 && (now - imageBurstState.lastEventTimestamp) > IMAGE_BURST_WINDOW_IN_MILLISECONDS)
    {
      resetImageBurstState();
    }

    const imageCreatedTitle = i18n.t("notifications.imageCreated");
    const imageUpdatedTitle = i18n.t("notifications.imageUpdated");
    const isIdleBeforeBatch = imageBurstState.count === 0;

    for (const imageNotification of addedImageNotifications)
    {
      imageBurstState.count += 1;
      imageBurstState.kind = mergeImageBurstKind(imageBurstState.kind, computeImageBurstKind(imageNotification, imageCreatedTitle, imageUpdatedTitle));
      imageBurstState.latestNotification = imageNotification;
    }
    imageBurstState.lastEventTimestamp = now;

    if (imageBurstState.isDismissedForBurst === true)
    {
      return;
    }

    if (isIdleBeforeBatch === true && addedImageNotifications.length === 1)
    {
      showSingleImageNotificationToast(addedImageNotifications[0]);
      return;
    }

    scheduleImageBurstToastUpdate();
  }

  function handleNotificationsChanged(changeEvent: NotificationsChangeEventType): void
  {
    if (changeEvent.kind === "cleared")
    {
      dismissAllToasts();
      return;
    }

    if (changeEvent.kind === "deleted")
    {
      const deletedIds = new Set<string>(changeEvent.ids);
      if (imageBurstState.displayedSingleNotificationId !== undefined && deletedIds.has(imageBurstState.displayedSingleNotificationId))
      {
        resetImageBurstState();
        ToastService.dismissToast(IMAGE_NOTIFICATION_TOAST_ID);
      }
      for (const deletedId of changeEvent.ids)
      {
        const interactiveToastId = computeInteractiveToastId(deletedId);
        if (activeInteractiveToastIds.has(interactiveToastId))
        {
          dismissInteractiveToast(interactiveToastId);
        }
      }
      return;
    }

    const addedImageNotifications: ImageNotificationType[] = [];
    for (const notification of changeEvent.notifications)
    {
      if (notification.type === "image")
      {
        addedImageNotifications.push(notification);
      }
      else
      {
        showInteractiveNotificationToast(notification);
      }
    }
    if (addedImageNotifications.length > 0)
    {
      handleAddedImageNotifications(addedImageNotifications);
    }
  }

  return {
    handleNotificationsChanged,
    dispose: dismissAllToasts
  };
}

export default function NotificationCenter(): ReactElement
{
  useEffect(() =>
  {
    const controller = createNotificationToastController();
    const unsubscribe = NotificationService.subscribeToNotificationsChanged(controller.handleNotificationsChanged);
    return () =>
    {
      unsubscribe();
      controller.dispose();
    };
  }, []);

  return <></>;
}
