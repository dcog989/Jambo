import { t } from "../i18n";
import { logger } from "../platform/log";

const DB_NAME = "jambo";
const DB_VERSION = 3;
export const WALLPAPER_STORE = "wallpapers";
export const ICON_STORE = "icons";

let database: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (database) return database;

  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    let settled = false;

    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error instanceof Error ? error : new Error(t("wallpaperStorageUnavailable")));
    };

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(WALLPAPER_STORE)) {
        db.createObjectStore(WALLPAPER_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(ICON_STORE)) {
        db.createObjectStore(ICON_STORE, { keyPath: "url" });
      }
    };
    request.onblocked = () => {
      logger.warn("wallpaper", "storage upgrade is blocked by another tab");
      fail(request.error);
    };
    request.onerror = () => fail(request.error);
    request.onsuccess = () => {
      const db = request.result;
      // A success after a blocked rejection must still close, or it blocks the next upgrade.
      if (settled) {
        db.close();
        return;
      }
      settled = true;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      resolve(db);
    };
  });

  // A failed or blocked open is retried by the next caller instead of caching the failure for the session.
  database = opening;
  void opening.catch(() => {
    if (database === opening) database = undefined;
  });
  return opening;
}

export async function run<T>(
  storeName: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    request.onerror = () => reject(request.error ?? new Error(t("wallpaperRequestFailed")));
    // Only a committed transaction counts: a commit can still fail after the request succeeded.
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error ?? new Error(t("wallpaperTransactionFailed")));
    transaction.onabort = () => reject(transaction.error ?? new Error(t("wallpaperTransactionFailed")));
  });
}
