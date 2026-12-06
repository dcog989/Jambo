import { t } from "../i18n";
import type { LocalImageInfo } from "../model/types";

export interface WallpaperRecord {
  id: string;
  source: "local" | "remote";
  blob: Blob;
  /** Original file name for local images; missing on records stored before it was kept. */
  name?: string;
  fetchedAt: number;
}

export interface IconRecord {
  url: string;
  blob: Blob;
  /** Larger natural dimension in pixels; unbounded for vector images. Missing on old records. */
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
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(WALLPAPER_STORE)) {
        db.createObjectStore(WALLPAPER_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(ICON_STORE)) {
        db.createObjectStore(ICON_STORE, { keyPath: "url" });
      }
    };
    request.onblocked = () => reject(request.error ?? new Error(t("wallpaperStorageUnavailable")));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error(t("wallpaperStorageUnavailable")));
  });
  return database;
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
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error(t("wallpaperRequestFailed")));
    transaction.onerror = () => reject(transaction.error ?? new Error(t("wallpaperTransactionFailed")));
  });
}

export function putWallpaper(record: WallpaperRecord): Promise<IDBValidKey> {
  return run(WALLPAPER_STORE, "readwrite", (store) => store.put(record));
}

export function getWallpaper(id: string): Promise<WallpaperRecord | undefined> {
  return run(WALLPAPER_STORE, "readonly", (store) => store.get(id)) as Promise<WallpaperRecord | undefined>;
}

/** File names of the configured local wallpapers, for the backup. */
export async function localImageNames(ids: string[]): Promise<LocalImageInfo[]> {
  const names: LocalImageInfo[] = [];
  for (const id of ids) {
    const record = await getWallpaper(id);
    if (record?.name) names.push({ id, name: record.name });
  }
  return names;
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
