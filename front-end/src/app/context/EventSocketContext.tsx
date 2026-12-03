import { ReactNode, RefObject, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { io, ManagerOptions, Socket, SocketOptions } from "socket.io-client";

import { API_KEY, BASE_PATH, createBatchQueue, generateRandomId } from "utils";
import { ChannelEnum, EventInformationType, EventOnResultType, SocketEventType } from "types";
import { EventService, NotificationService } from "app/services";
import createHmrStableContext from "./createHmrStableContext.ts";


const DEFAULT_EVENT_BATCH_INTERVAL_IN_MILLISECONDS = 250;

type EventSocketContextType = {
  eventStore: SocketClient
};
const EventSocketContext = createHmrStableContext<EventSocketContextType>(import.meta.hot, "eventSocketContext", undefined);

function useEventSocket(): EventSocketContextType
{
  return useContext(EventSocketContext);
}

type EventSubscriptionCallbackType = (event: EventInformationType) => void;
type EventBatchSubscriptionCallbackType = (events: readonly EventInformationType[]) => void;

export type UseBatchedSocketEventsResultType = {
  readonly clear: () => void;
};

type BatchedEventSubscriptionType = UseBatchedSocketEventsResultType & {
  readonly unsubscribe: () => void;
};

class SocketClient
{

  private readonly socket: Socket;

  private readonly socketEventListeners: Set<EventSubscriptionCallbackType> = new Set();

  constructor(url: string, apiKey: string)
  {
    const options: Partial<ManagerOptions & SocketOptions> =
      {
        autoConnect: true,
        reconnection: true,
        transports: [ "websocket" ]
      };
    this.socket = io(url, options);
    const socket = this.socket;
    socket.on("connect", (): void =>
    {
      console.debug(`The events socket client with id '${socket.id}' is connected`);
      socket.emit("connection", { apiKey, isOpen: true });
    });
    socket.on("connect_error", (error): void =>
    {
      console.warn(`A connection issue occurred with the events socket client with id '${socket.id}'`, error);
    });
    socket.on("disconnect", (reason: Socket.DisconnectReason) =>
    {
      console.warn(`The events socket client is disconnected with reason '${reason}'`);
    });
    socket.on("events", (
        { channel, contextId, isActivity, milliseconds, value }: SocketEventType,
        onResult: EventOnResultType
      ): void =>
      {
        const socketEvent: SocketEventType = {
          id: generateRandomId(),
          channel,
          contextId,
          isActivity,
          milliseconds,
          value
        };
        console.debug(`Received an ${isActivity === true ? "activity " : ""}event on channel '${channel}' with context id '${contextId}' emitted at ${milliseconds} ms with value ${JSON.stringify(value, undefined, 2)}`);
        const event: EventInformationType = { ...socketEvent, onResult };
        EventService.storeSocketEvent(socketEvent);
        for (const listener of this.socketEventListeners)
        {
          listener(event);
        }

        EventService.enqueueNotification(socketEvent, NotificationService.storeNotification);
      }
    );
  }

  disconnect(): void
  {
    this.socket.disconnect();
    console.debug("The socket has been disconnected");
  }

  subscribeToSocketEvents = (callback: EventSubscriptionCallbackType): () => void =>
  {
    this.socketEventListeners.add(callback);
    return () =>
    {
      this.socketEventListeners.delete(callback);
    };
  };

  subscribeToSocketEventsBatched = (
    callback: EventBatchSubscriptionCallbackType,
    intervalMilliseconds = DEFAULT_EVENT_BATCH_INTERVAL_IN_MILLISECONDS
  ): BatchedEventSubscriptionType =>
  {
    const eventBatchQueue = createBatchQueue<EventInformationType>({
      delayInMilliseconds: intervalMilliseconds,
      onBatch: callback
    });

    const unsubscribeListener = this.subscribeToSocketEvents((event: EventInformationType): void =>
    {
      eventBatchQueue.enqueue(event);
    });

    const unsubscribe = (): void =>
    {
      unsubscribeListener();
      eventBatchQueue.clear();
    };

    return { unsubscribe, clear: eventBatchQueue.clear };
  };

  subscribeToEvents = (channels: readonly ChannelEnum[], callback: EventSubscriptionCallbackType): () => void =>
  {
    const channelSet = new Set<string>(channels);
    const filteredListener = (event: EventInformationType): void =>
    {
      if (channelSet.has(event.channel))
      {
        callback(event);
      }
    };
    return this.subscribeToSocketEvents(filteredListener);
  };

}

function useLatestCallback<CallbackType>(callback: CallbackType): RefObject<CallbackType>
{
  const callbackReference = useRef<CallbackType>(callback);
  useEffect(() =>
  {
    callbackReference.current = callback;
  }, [ callback ]);
  return callbackReference;
}

export function useSocketEvent(channel: ChannelEnum, callback: EventSubscriptionCallbackType): void
{
  const channels = useMemo<readonly ChannelEnum[]>(() => [ channel ], [ channel ]);
  useSocketEvents(channels, callback);
}

export function useSocketEvents(channels: readonly ChannelEnum[], callback: EventSubscriptionCallbackType): void
{
  const { eventStore } = useEventSocket();
  const callbackReference = useLatestCallback(callback);

  const serializedChannels = useMemo(() =>
  {
    return channels.slice().sort().join(",");
  }, [ channels ]);

  useEffect(() =>
  {
    return eventStore.subscribeToEvents(channels, (event: EventInformationType) =>
    {
      callbackReference.current(event);
    });
  }, [ eventStore, serializedChannels ]);
}

export function useBatchedSocketEvents(
  callback: EventBatchSubscriptionCallbackType,
  intervalMilliseconds = DEFAULT_EVENT_BATCH_INTERVAL_IN_MILLISECONDS
): UseBatchedSocketEventsResultType
{
  const { eventStore } = useEventSocket();
  const callbackReference = useLatestCallback(callback);
  const clearReference = useRef<(() => void) | undefined>(undefined);

  useEffect(() =>
  {
    const subscription = eventStore.subscribeToSocketEventsBatched((events: readonly EventInformationType[]) =>
    {
      callbackReference.current(events);
    }, intervalMilliseconds);
    clearReference.current = subscription.clear;

    return () =>
    {
      subscription.unsubscribe();
      clearReference.current = undefined;
    };
  }, [ eventStore, intervalMilliseconds ]);

  const clear = useCallback((): void =>
  {
    clearReference.current?.();
  }, []);

  return useMemo<UseBatchedSocketEventsResultType>(() => ({ clear }), [ clear ]);
}

export function EventSocketProvider({ children }: { children?: ReactNode })
{
  const socketClient = useMemo<SocketClient>(() => new SocketClient(BASE_PATH, API_KEY), []);

  useEffect(() =>
  {
    return () =>
    {
      socketClient.disconnect();
    };
  }, [ socketClient ]);

  const contextValue = useMemo<EventSocketContextType>(() =>
  {
    return { eventStore: socketClient };
  }, [ socketClient ]);

  return (
    <EventSocketContext.Provider value={contextValue}>
      {children}
    </EventSocketContext.Provider>
  );
}
