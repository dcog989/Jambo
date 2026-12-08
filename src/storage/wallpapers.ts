import { t } from "../i18n";
import { logger } from "../platform/log";

export interface WallpaperRecord {
  id: string;
  source: "local" | "remote";
  blob: Blob;
  fetchedAt: number;
}

export interface IconRecord {
  url: string;
  blob: Blob;
  /** Larger dimension of the stored blob in pixels; unbounded for vector images. Missing on old records. */
  pixels?: number;
  fetchedAt: number;
}

/** A URL that produced no icon, kept so a dead service is not retried forever. */
export interface IconFailure {
  url: string;
  failures: number;
}

export type IconEntry = IconRecord | IconFailure;

const DB_NAME = "jambo";
const DB_VERSION = 3;
const WALLPAPER_STORE = "wallpapers";
const ICON_STORE = "icons";

let database: Promise<IDBDatabase> | undefined;
const iconMemory = new Map<string, IconEntry>();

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

async function run<T>(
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

export function putWallpaper(record: WallpaperRecord): Promise<IDBValidKey> {
  return run(WALLPAPER_STORE, "readwrite", (store) => store.put(record));
}

export function getWallpaper(id: string): Promise<WallpaperRecord | undefined> {
  return run(WALLPAPER_STORE, "readonly", (store) => store.get(id)) as Promise<WallpaperRecord | undefined>;
}

export function deleteWallpaper(id: string): Promise<undefined> {
  return run(WALLPAPER_STORE, "readwrite", (store) => store.delete(id)) as Promise<undefined>;
}

export function clearWallpapers(): Promise<undefined> {
  return run(WALLPAPER_STORE, "readwrite", (store) => store.clear()) as Promise<undefined>;
}

export async function putIcon(record: IconRecord): Promise<IDBValidKey> {
  const key = await run(ICON_STORE, "readwrite", (store) => store.put(record));
  iconMemory.set(record.url, record);
  return key;
}

export function getIcon(url: string): Promise<IconEntry | undefined> {
  return run(ICON_STORE, "readonly", (store) => store.get(url)) as Promise<IconEntry | undefined>;
}

export function cachedIcon(url: string): IconEntry | undefined {
  return iconMemory.get(url);
}

/** Loads the current board's icons into memory so the first frame can paint them without a monogram flash. */
export async function preloadIcons(keep: ReadonlySet<string>): Promise<void> {
  const entries = (await run(ICON_STORE, "readonly", (store) => store.getAll())) as IconEntry[];
  for (const entry of entries) {
    if (keep.has(entry.url)) iconMemory.set(entry.url, entry);
  }
}

/** Deletes cached icons for URLs no link can use any more; failures expire with them. */
export async function pruneIcons(keep: ReadonlySet<string>): Promise<void> {
  const keys = (await run(ICON_STORE, "readonly", (store) => store.getAllKeys())) as IDBValidKey[];
  const stale = keys.map((key) => String(key)).filter((url) => !keep.has(url));
  for (const url of [...iconMemory.keys()]) {
    if (!keep.has(url)) iconMemory.delete(url);
  }
  if (stale.length === 0) return;

  await run(ICON_STORE, "readwrite", (store) => {
    for (const url of stale) store.delete(url);
    return store.count();
  });
}

/** Counts a failed fetch; the cache clear is the only reset. */
export function putIconFailure(url: string, failures: number): Promise<IDBValidKey> {
  iconMemory.set(url, { url, failures });
  return run(ICON_STORE, "readwrite", (store) => store.put({ url, failures }));
}

export async function clearIconCache(): Promise<undefined> {
  const cleared = (await run(ICON_STORE, "readwrite", (store) => store.clear())) as undefined;
  iconMemory.clear();
  return cleared;
}

/** Most recently cached image among the configured URLs, for fetch failures. */
export async function newestCached(urls: string[]): Promise<WallpaperRecord | null> {
  let newest: WallpaperRecord | null = null;
  for (const url of urls) {
    const record = await getWallpaper(url);
    if (record && (!newest || record.fetchedAt > newest.fetchedAt)) newest = record;
  }
  return newest;
}
