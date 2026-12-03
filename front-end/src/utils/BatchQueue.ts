export type BatchQueueOptionsType<ItemType> = {
  readonly delayInMilliseconds: number;
  readonly maximumBatchSize?: number;
  readonly onBatch: (items: readonly ItemType[]) => void | Promise<void>;
  readonly onError?: (error: unknown) => void;
};

export type BatchQueueType<ItemType> = {
  readonly enqueue: (item: ItemType) => void;
  readonly flush: () => Promise<void>;
  readonly clear: () => void;
  readonly clearAndSettle: () => Promise<void>;
};

export function createBatchQueue<ItemType>(options: BatchQueueOptionsType<ItemType>): BatchQueueType<ItemType>
{
  const { delayInMilliseconds, maximumBatchSize, onBatch, onError } = options;

  let pendingItems: ItemType[] = [];
  let flushTimerId: number | undefined;
  let activeDrainPromise: Promise<void> | undefined;

  function cancelTimer(): void
  {
    if (flushTimerId !== undefined)
    {
      window.clearTimeout(flushTimerId);
      flushTimerId = undefined;
    }
  }

  function takeNextBatch(): ItemType[]
  {
    if (maximumBatchSize !== undefined && maximumBatchSize > 0)
    {
      return pendingItems.splice(0, maximumBatchSize);
    }
    const batch = pendingItems;
    pendingItems = [];
    return batch;
  }

  function scheduleFlush(): void
  {
    if (flushTimerId !== undefined)
    {
      return;
    }
    flushTimerId = window.setTimeout(() =>
    {
      flushTimerId = undefined;
      startDrain(true);
    }, delayInMilliseconds);
  }

  async function continueAsyncDrain(firstPromise: Promise<void>, isBackground: boolean): Promise<void>
  {
    try
    {
      await firstPromise;
    }
    catch (error)
    {
      if (isBackground === true)
      {
        onError?.(error);
      }
      else
      {
        throw error;
      }
    }

    while (pendingItems.length > 0)
    {
      const batch = takeNextBatch();
      try
      {
        await onBatch(batch);
      }
      catch (error)
      {
        if (isBackground === true)
        {
          onError?.(error);
        }
        else
        {
          throw error;
        }
      }
    }
  }

  function startDrain(isBackground: boolean): Promise<void> | undefined
  {
    while (pendingItems.length > 0)
    {
      const batch = takeNextBatch();
      try
      {
        const result = onBatch(batch);
        if (result instanceof Promise)
        {
          // We serialize async batch execution so overlapping bursts cannot spawn concurrent drains
          const drainPromise = continueAsyncDrain(result, isBackground).finally(() =>
          {
            if (activeDrainPromise === drainPromise)
            {
              activeDrainPromise = undefined;
            }
            if (pendingItems.length > 0 && flushTimerId === undefined)
            {
              scheduleFlush();
            }
          });
          activeDrainPromise = drainPromise;
          return drainPromise;
        }
      }
      catch (error)
      {
        if (isBackground === true)
        {
          onError?.(error);
        }
        else
        {
          return Promise.reject(error);
        }
      }
    }
    return undefined;
  }

  function enqueue(item: ItemType): void
  {
    pendingItems.push(item);
    if (activeDrainPromise === undefined && flushTimerId === undefined)
    {
      scheduleFlush();
    }
  }

  async function flush(): Promise<void>
  {
    cancelTimer();
    while (activeDrainPromise !== undefined || pendingItems.length > 0)
    {
      if (activeDrainPromise !== undefined)
      {
        await activeDrainPromise;
        continue;
      }
      const drainPromise = startDrain(false);
      if (drainPromise !== undefined)
      {
        await drainPromise;
      }
    }
  }

  function clear(): void
  {
    cancelTimer();
    pendingItems = [];
  }

  async function clearAndSettle(): Promise<void>
  {
    clear();
    if (activeDrainPromise !== undefined)
    {
      try
      {
        await activeDrainPromise;
      }
      catch (error)
      {
        onError?.(error);
      }
    }
  }

  return {
    enqueue,
    flush,
    clear,
    clearAndSettle
  };
}
