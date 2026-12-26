import { type ReactElement, useEffect, useRef, useState } from "react";
import { Anchor, Divider, Flex, Stack } from "@mantine/core";
import { IconBell, IconBellZ } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { NotificationType } from "types";
import { NotificationsChangeEventType, NotificationService } from "app/services";
import { Common, EmptyResults, Notification } from "app/components";
import TopBarPopoverButton from "../TopBarPopoverButton/TopBarPopoverButton.tsx";

import style from "./Notifications.module.scss";


const BELL_ANIMATION_COOLDOWN_IN_MILLISECONDS = 10_000;

type NotificationsDropdownContentPropsType = {
  readonly notifications: readonly NotificationType[];
  readonly onOpenNotification: () => void;
  readonly onClearAll: () => void;
};

function NotificationsDropdownContent({ notifications, onOpenNotification, onClearAll }: NotificationsDropdownContentPropsType): ReactElement
{
  const [ t ] = useTranslation();

  return (
    <Stack gap={10} className={style.container}>
      {notifications.length === 0 ? (
        <EmptyResults
          icon={IconBellZ}
          isSmall={true}
          title={t("notifications.empty.title")}
          description={t("notifications.empty.description")}
        />
      ) : (
        <>
          <Flex mr="sm" align="flex-end" justify="flex-end">
            <Anchor
              component="button"
              type="button"
              c="dimmed"
              underline="always"
              size="sm"
              onClick={onClearAll}
            >
              {t("button.clearAll")}
            </Anchor>
          </Flex>
          {notifications.map((notification, index) => (
            <div key={notification.id}>
              <Notification
                isCompact={false}
                notification={notification}
                onOpen={onOpenNotification}
                onClose={() =>
                {
                  void NotificationService.deleteNotification(notification.id);
                }}
              />
              {index < (notifications.length - 1) && (<Divider mt={4} mb={8}/>)}
            </div>
          ))}
        </>
      )}
    </Stack>
  );
}

export default function Notifications(): ReactElement
{
  const [ notifications, setNotifications ] = useState<NotificationType[]>([]);
  const [ isOpened, setIsOpened ] = useState<boolean>(false);
  const [ isAnimating, setIsAnimating ] = useState<boolean>(false);
  const lastAnimationStartTimestampRef = useRef<number>(0);

  useEffect(() =>
  {
    let isMounted = true;

    void NotificationService.getNotifications().then((loadedNotifications: NotificationType[]) =>
    {
      if (isMounted === false)
      {
        return;
      }
      // We merge with any notifications added while the initial IndexedDB load was in flight
      setNotifications(previousNotifications =>
      {
        if (previousNotifications.length === 0)
        {
          return loadedNotifications;
        }
        const loadedIds = new Set<string>(loadedNotifications.map(notification => notification.id));
        const extraLiveNotifications = previousNotifications.filter(notification => loadedIds.has(notification.id) === false);
        if (extraLiveNotifications.length === 0)
        {
          return loadedNotifications;
        }
        return [ ...extraLiveNotifications, ...loadedNotifications ].sort((notification1, notification2) => notification2.milliseconds - notification1.milliseconds);
      });
    });

    const unsubscribe = NotificationService.subscribeToNotificationsChanged((changeEvent: NotificationsChangeEventType) =>
    {
      if (changeEvent.kind === "cleared")
      {
        lastAnimationStartTimestampRef.current = 0;
        setNotifications([]);
        return;
      }
      if (changeEvent.kind === "deleted")
      {
        const deletedIds = new Set<string>(changeEvent.ids);
        setNotifications(previousNotifications => previousNotifications.filter(notification => deletedIds.has(notification.id) === false));
        return;
      }
      const sortedAddedNotifications = [ ...changeEvent.notifications ].sort((notification1, notification2) => notification2.milliseconds - notification1.milliseconds);
      setNotifications(previousNotifications =>
      {
        const existingIds = new Set<string>(previousNotifications.map(notification => notification.id));
        const unseenNotifications: NotificationType[] = [];
        for (const addedNotification of sortedAddedNotifications)
        {
          if (existingIds.has(addedNotification.id) === false)
          {
            existingIds.add(addedNotification.id);
            unseenNotifications.push(addedNotification);
          }
        }
        if (unseenNotifications.length === 0)
        {
          return previousNotifications;
        }
        return [ ...unseenNotifications, ...previousNotifications ];
      });
      if (sortedAddedNotifications.length > 0)
      {
        // We throttle the bell ring animation during long bursts while keeping the orange counter badge live
        const now = Date.now();
        if ((now - lastAnimationStartTimestampRef.current) >= BELL_ANIMATION_COOLDOWN_IN_MILLISECONDS)
        {
          lastAnimationStartTimestampRef.current = now;
          setIsAnimating(true);
        }
      }
    });

    return () =>
    {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  useEffect(() =>
  {
    if (isAnimating === true)
    {
      const timeout = setTimeout(() =>
      {
        setIsAnimating(false);
      }, 2_000);
      return () =>
      {
        clearTimeout(timeout);
      };
    }
  }, [ isAnimating ]);

  function handleOnOpenNotification(): void
  {
    setIsOpened(false);
  }

  function handleOnClearAll(): void
  {
    void NotificationService.deleteAllNotifications();
  }

  return (
    <TopBarPopoverButton
      opened={isOpened}
      onChange={setIsOpened}
      badgeCount={notifications.length}
      processing={isAnimating}
      actionIconClassName={isAnimating === true ? style.ringAnimation : undefined}
      width={460}
      icon={<IconBell size={Common.IconXSmallSize} stroke={Common.IconStrokeSize}/>}
    >
      <NotificationsDropdownContent
        notifications={notifications}
        onOpenNotification={handleOnOpenNotification}
        onClearAll={handleOnClearAll}
      />
    </TopBarPopoverButton>
  );
}
