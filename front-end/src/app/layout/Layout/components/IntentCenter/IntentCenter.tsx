import React from "react";
import { useTranslation } from "react-i18next";
import { randomId } from "@mantine/hooks";
import i18n from "i18next";

import {
  ActionIntent,
  DialogIntent,
  FormIntent,
  ImagesIntent,
  isActionIntent,
  isDialogIntent,
  isFormIntent,
  isImagesIntent,
  isNotificationIntent,
  isOpenBrowserIntent,
  isShowIntent,
  isToastIntent,
  isUiIntent,
  NotificationIntent,
  ToastIntent
} from "@picteus/shared-core";
import { detectImageMimeType } from "@picteus/shared-front-end";
import { SearchOriginNature } from "@picteus/ws-client";

import { ChannelEnum, ContentIconType, EventOnResultValueType, ExtensionIntentType, ResourceType } from "types";
import { ToastService } from "utils";
import { useActionModalContext, useDeskTabsContext, useSocketEvent } from "app/context";
import { useExtensionIntentRunner, useExtensions } from "app/hooks";
import { ImageService, NotificationService } from "app/services";
import { CommandForm, Common, DialogForm, ExtensionIcon } from "app/components";


export default function IntentCenter()
{
  const [ t ] = useTranslation();
  const { addModal, removeModal } = useActionModalContext();
  const intentRunner = useExtensionIntentRunner();
  const { addTab } = useDeskTabsContext();
  const { data: extensions = [] } = useExtensions();

  useSocketEvent(ChannelEnum.EXTENSION_INTENT, (event) =>
    {
      const value = event.value as ExtensionIntentType;
      const intent = value.intent;
      const extensionId = value.id;
      const extensionName = extensions.find(anExtension => anExtension.manifest.id === extensionId)?.manifest.name;

      function computeIcon(resourceType: ResourceType): ResourceType | ContentIconType
      {
        return resourceType ?? { icon: <ExtensionIcon idOrExtension={extensionId} size="md"/> };
      }

      function respondWithValue(value: EventOnResultValueType = {}): void
      {
        event.onResult({ value });
      }

      function respondWithCancel(): void
      {
        event.onResult({ cancel: "Cancelled" });
      }

      function respondWithError(message: string): void
      {
        event.onResult({ error: message });
      }

      function handleOnSend(value: EventOnResultValueType, modalId: string): void
      {
        try
        {
          respondWithValue(value);
          removeModal(modalId);
        }
        catch (error)
        {
          ToastService.failureAndMessage(error, t("extensionIntent.onResultError"));
        }
      }

      async function computeIllustrationUriViaBlob(arrayBuffer: ArrayBuffer): Promise<string>
      {
        return new Promise<string>((resolve, reject) =>
        {
          let mimeType: string;
          try
          {
            mimeType = detectImageMimeType(arrayBuffer);
          }
          catch (error)
          {
            reject(error);
          }
          const blob = new Blob([ arrayBuffer ], { type: mimeType });
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });

      }

      function handleForm(formIntent: FormIntent): void
      {
        const form = formIntent.form;
        const modalId = randomId();
        addModal({
          id: modalId,
          size: form.dialogContent?.size,
          icon: computeIcon(form?.dialogContent?.icon),
          title: form.dialogContent?.title || t("extensionIntent.modalTitle", { extension: extensionName }),
          body: (
            <CommandForm
              command={intent}
              extensionId={extensionId}
              searchFilter={formIntent.context?.imageIds === undefined ? undefined : {
                origin: {
                  kind: SearchOriginNature.Images,
                  ids: formIntent.context?.imageIds
                }
              }}
              onSend={(_extensionId, _commandId, parameters) => handleOnSend(parameters, modalId)}
            />
          ),
          onBeforeClose: (viaOnSuccess: boolean) =>
          {
            if (viaOnSuccess === false)
            {
              respondWithCancel();
            }
          }
        });
      }

      function handleDialog(dialogIntent: DialogIntent): void
      {
        const dialog = dialogIntent.dialog;
        addModal({
          withCloseButton: dialogIntent.dialog.isClosable,
          closeOnEscape: dialogIntent.dialog.isClosable,
          isFullHeight: true,
          size: dialog.size,
          icon: computeIcon(dialog.icon),
          title: dialog.title,
          body: (
            <DialogForm
              onSend={(isYes: boolean): void =>
              {
                try
                {
                  respondWithValue(isYes);
                }
                catch (error)
                {
                  ToastService.failureAndMessage(error, t("extensionIntent.onResultError"));
                }
              }}
              dialog={dialog}
              imageIds={dialogIntent.context?.imageIds}
            />
          ),
          onBeforeClose: (viaOnSuccess: boolean): void =>
          {
            if (viaOnSuccess === false)
            {
              respondWithCancel();
            }
          }
        });
      }

      async function handleImages(imagesIntent: ImagesIntent): Promise<void>
      {
        const images = imagesIntent.images;
        const content = images.content;
        let icon = content.icon;
        let illustrationUri: string | undefined;

        if (icon === undefined)
        {
          if (images.images.length > 0)
          {
            illustrationUri = await ImageService.computeImageUriFromIds(images.images.map(image => image.imageId), Common.NotificationIllustrationEdge);
            icon = { url: illustrationUri };
          }
        }
        else if ("url" in icon)
        {
          illustrationUri = icon.url;
        }
        else if ("content" in icon)
        {
          try
          {
            illustrationUri = await computeIllustrationUriViaBlob(icon.content as unknown as ArrayBuffer);
          }
          catch (error)
          {
            console.warn("Failed to compute illustration URI from icon content", error);
          }
        }

        const id = randomId();
        addTab({
          id,
          extensionId,
          icon,
          label: content.title,
          header: content,
          content: {
            kind: "images",
            images: images.images
          }
        }, false);
        void NotificationService.storeNotification({
          id,
          milliseconds: Date.now(),
          type: "tab",
          title: content.title,
          subtitle: content.subtitle,
          data: { id },
          illustrationUri
        });
        respondWithValue();
      }

      async function handleToast(toastIntent: ToastIntent): Promise<void>
      {
        const toast = toastIntent.toast;
        const title = toast.title ?? (toast.type === "error" ? i18n.t("message.toastFailureTitle") : (toast.type === "cancel" ? i18n.t("message.toastCancelTitle") : i18n.t("message.toastSuccessTitle")));
        ToastService.withTitleAndSubtitle(toast.type, title, toast.subtitle);
        respondWithValue();
      }

      async function handleNotification(notificationIntent: NotificationIntent): Promise<void>
      {
        const notification = notificationIntent.notification;
        const illustrationIcon: ArrayBuffer = notification.icon === undefined ? undefined : notification.icon as unknown as ArrayBuffer;
        void NotificationService.storeNotification({
          id: event.id,
          milliseconds: event.milliseconds,
          type: "notification",
          title: notification.title,
          subtitle: notification.subtitle,
          body: notification.body,
          data: {},
          illustrationUri: illustrationIcon === undefined ? undefined : await computeIllustrationUriViaBlob(illustrationIcon)
        });
        respondWithValue();
      }

      async function handleAction(actionIntent: ActionIntent): Promise<void>
      {
        const action = actionIntent.action;
        const dialogContent = action.dialogContent;
        const illustrationIcon: ArrayBuffer = "content" in dialogContent.icon === false ? undefined : dialogContent.icon.content as unknown as ArrayBuffer;
        void NotificationService.storeNotification({
          id: event.id,
          milliseconds: event.milliseconds,
          type: "action",
          title: dialogContent.title,
          subtitle: dialogContent.description,
          body: dialogContent.details,
          extensionId: extensionId,
          data: { extensionId, intent: action.intent },
          illustrationUri: illustrationIcon === undefined ? ("url" in dialogContent.icon ? dialogContent.icon.url : undefined) : await computeIllustrationUriViaBlob(illustrationIcon),
          actionLabel: action.label
        });
        respondWithValue();
      }

      if (isFormIntent(intent))
      {
        handleForm(intent);
      }
      else if (isUiIntent(intent) === true || isOpenBrowserIntent(intent) === true || isShowIntent(intent) === true)
      {
        void intentRunner(extensionId, intent, {
          onSuccess: respondWithValue,
          onCancel: respondWithCancel,
          onFailure: respondWithError
        });
      }
      else if (isDialogIntent(intent))
      {
        handleDialog(intent);
      }
      else if (isImagesIntent(intent))
      {
        void handleImages(intent);
      }
      else if (isNotificationIntent(intent))
      {
        void handleNotification(intent);
      }
      else if (isToastIntent(intent))
      {
        void handleToast(intent);
      }
      else if (isActionIntent(intent))
      {
        void handleAction(intent);
      }
      else
      {
        respondWithError(`Cannot handle the unexpected intent '${JSON.stringify(intent)}'`);
      }
    }
  );

  return <></>;
}
