import { WithIdAndMilliseconds } from "types";
import { createBatchQueue } from "utils";


export const INDEXED_DB_NAME = "picteus";
const INDEXED_DB_SOCKET_EVENTS_STORE = "socketEvents";
const INDEXED_DB_NOTIFICATIONS_STORE = "notifications";
const DEFAULT_INDEXED_DB_BATCH_DELAY_IN_MILLISECONDS = 250;

export type StoreKind = typeof INDEXED_DB_SOCKET_EVENTS_STORE | typeof INDEXED_DB_NOTIFICATIONS_STORE;

export type BatchedIndexedDbStoreOptionsType<ItemType extends WithIdAndMilliseconds> = {
  readonly kind: StoreKind;
  readonly batchDelayInMilliseconds?: number;
  readonly onBatchPersisted?: (items: readonly ItemType[]) => void;
  readonly onError?: (error: unknown) => void;
};

export type BatchedIndexedDbStoreType<ItemType extends WithIdAndMilliseconds> = {
  readonly add: (item: ItemType) => void;
  readonly getAllNewestFirst: () => Promise<ItemType[]>;
  readonly deleteById: (id: string) => Promise<void>;
  readonly deleteByIds: (ids: readonly string[]) => Promise<void>;
  readonly clear: () => Promise<void>;
};

let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase>
{
  if (databasePromise !== undefined)
  {
    return databasePromise;
  }

  databasePromise = new Promise<IDBDatabase>((resolve, reject) =>
  {
    const request = indexedDB.open(INDEXED_DB_NAME, 1);
    request.onupgradeneeded = (): void =>
    {
      const database = request.result;
      const storeNames: readonly StoreKind[] = [ INDEXED_DB_SOCKET_EVENTS_STORE, INDEXED_DB_NOTIFICATIONS_STORE ];
      for (const storeName of storeNames)
      {
        if (database.objectStoreNames.contains(storeName) === false)
        {
          database.createObjectStore(storeName, { keyPath: "id" });
        }
      }
    };
    request.onsuccess = (): void =>
    {
      resolve(request.result);
    };
    request.onerror = (): void =>
    {
      databasePromise = undefined;
      reject(request.error);
    };
  });

  return databasePromise;
}

export async function deleteDatabase(): Promise<void>
{
  if (databasePromise !== undefined)
  {
    try
    {
      const database = await databasePromise;
      database.close();
    }
    catch (_error)
    {
      // We ignore prior open errors before deleting the database
    }
    databasePromise = undefined;
  }
  indexedDB.deleteDatabase(INDEXED_DB_NAME);
}

async function runStoreTransaction(
  kind: StoreKind,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => void
): Promise<void>
{
  const database = await openDatabase();
  const transaction = database.transaction(kind, mode);
  const store = transaction.objectStore(kind);
  await new Promise<void>((resolve, reject) =>
  {
    transaction.oncomplete = (): void =>
    {
      resolve();
    };
    transaction.onerror = (): void =>
    {
      reject(transaction.error);
    };
    transaction.onabort = (): void =>
    {
      reject(transaction.error ?? new Error(`The IndexedDB '${kind}' transaction was aborted`));
    };
    operation(store);
  });
}

export function createBatchedIndexedDbStore<ItemType extends WithIdAndMilliseconds>(
  options: BatchedIndexedDbStoreOptionsType<ItemType>
): BatchedIndexedDbStoreType<ItemType>
{
  const {
    kind,
    batchDelayInMilliseconds = DEFAULT_INDEXED_DB_BATCH_DELAY_IN_MILLISECONDS,
    onBatchPersisted,
    onError
  } = options;

  const writeQueue = createBatchQueue<ItemType>({
    delayInMilliseconds: batchDelayInMilliseconds,
    onBatch: async (items: readonly ItemType[]): Promise<void> =>
    {
      await runStoreTransaction(kind, "readwrite", (store: IDBObjectStore): void =>
      {
        for (const item of items)
        {
          store.add(item);
        }
      });
      onBatchPersisted?.(items);
    },
    onError
  });

  function add(item: ItemType): void
  {
    writeQueue.enqueue(item);
  }

  async function getAllNewestFirst(): Promise<ItemType[]>
  {
    await writeQueue.flush();
    const database = await openDatabase();
    const transaction = database.transaction(kind, "readonly");
    const store = transaction.objectStore(kind);
    return new Promise<ItemType[]>((resolve, reject) =>
    {
      const request = store.getAll();
      request.onsuccess = (): void =>
      {
        const items: ItemType[] = request.result;
        resolve(items.sort((item1, item2) => item2.milliseconds - item1.milliseconds));
      };
      request.onerror = (): void =>
      {
        reject(request.error);
      };
    });
  }

  async function deleteByIds(ids: readonly string[]): Promise<void>
  {
    if (ids.length === 0)
    {
      return;
    }
    await writeQueue.flush();
    await runStoreTransaction(kind, "readwrite", (store: IDBObjectStore): void =>
    {
      for (const id of ids)
      {
        store.delete(id);
      }
    });
  }

  async function deleteById(id: string): Promise<void>
  {
    await deleteByIds([ id ]);
  }

  async function clear(): Promise<void>
  {
    await writeQueue.clearAndSettle();
    await runStoreTransaction(kind, "readwrite", (store: IDBObjectStore): void =>
    {
      store.clear();
    });
  }

  return {
    add,
    getAllNewestFirst,
    deleteById,
    deleteByIds,
    clear
  };
}
