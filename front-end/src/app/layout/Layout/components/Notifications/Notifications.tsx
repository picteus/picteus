import React, { ReactElement, useEffect, useRef, useState } from "react";
import { ActionIcon, Divider, Flex, HoverCard, Indicator, Stack, Text } from "@mantine/core";
import { randomId } from "@mantine/hooks";
import { IconBell, IconBellZ } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

import { NotificationType } from "types";
import { NotificationsChangeEventType, NotificationService } from "app/services";
import { Common, EmptyResults, Notification } from "app/components";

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
            <Text
              style={{ cursor: "pointer" }}
              c="dimmed"
              td={"underline"}
              size={"sm"}
              onClick={onClearAll}
            >
              {t("button.clearAll")}
            </Text>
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
  const [ hoverCardKey, setHoverCardKey ] = useState<string>(randomId());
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
    setHoverCardKey(randomId());
  }

  function handleOnClearAll(): void
  {
    void NotificationService.deleteAllNotifications();
  }

  return (<HoverCard
    key={hoverCardKey}
    withinPortal={true}
    position="left"
    shadow="lg"
    withArrow
    arrowSize={Common.ArrowSize}
    offset={Common.RightSideBarOffset}
    closeDelay={Common.HoverCloseDelayInMilliseconds}
    width={460}
  >
    <HoverCard.Target>
      <Indicator
        inline
        color="orange"
        label={notifications.length}
        size={Common.IconXSmallSize}
        processing={isAnimating}
        disabled={notifications.length === 0}
      >
        <ActionIcon variant="outline" size="md" className={isAnimating === true ? style.ringAnimation : undefined}>
          <IconBell stroke={Common.IconStrokeSize}/>
        </ActionIcon>
      </Indicator>
    </HoverCard.Target>
    <HoverCard.Dropdown>
      <NotificationsDropdownContent
        notifications={notifications}
        onOpenNotification={handleOnOpenNotification}
        onClearAll={handleOnClearAll}
      />
    </HoverCard.Dropdown>
  </HoverCard>);
}
