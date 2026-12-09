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

export async function deleteWallpaper(id: string): Promise<undefined> {
  const deleted = (await run(WALLPAPER_STORE, "readwrite", (store) => store.delete(id))) as undefined;
  forgetWallpaperSample(id);
  return deleted;
}

export async function clearWallpapers(): Promise<undefined> {
  const cleared = (await run(WALLPAPER_STORE, "readwrite", (store) => store.clear())) as undefined;
  clearWallpaperSamples();
  return cleared;
}

/** Sampled widget colours by wallpaper id then region; synchronous so the first frame can use them. */
const SAMPLE_KEY = "jambo.wallpaperSamples";

type SampleCache = Record<string, Record<string, string>>;

/** Parsed samples held for the session; every write goes through these helpers. */
let sampleCache: SampleCache | undefined;

function samples(): SampleCache {
  sampleCache ??= readSamples();
  return sampleCache;
}

export function cachedWallpaperSample(id: string, region: string): string | undefined {
  return samples()[id]?.[region];
}

export function rememberWallpaperSample(id: string, region: string, colour: string): void {
  const stored = samples();
  const colours = stored[id] ?? {};
  colours[region] = colour;
  stored[id] = colours;
  writeSamples(stored);
}

export function forgetWallpaperSample(id: string): void {
  const stored = samples();
  if (!(id in stored)) return;
  delete stored[id];
  writeSamples(stored);
}

function clearWallpaperSamples(): void {
  sampleCache = undefined;
  try {
    globalThis.localStorage?.removeItem(SAMPLE_KEY);
  } catch {
    // Best effort: the next sample simply decodes again.
  }
}

function readSamples(): SampleCache {
  try {
    const raw = globalThis.localStorage?.getItem(SAMPLE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};

    const samples: SampleCache = {};
    for (const [id, regions] of Object.entries(parsed)) {
      if (!isRecord(regions)) continue;
      const colours: Record<string, string> = {};
      for (const [region, colour] of Object.entries(regions)) {
        if (typeof colour === "string") colours[region] = colour;
      }
      if (Object.keys(colours).length > 0) samples[id] = colours;
    }
    return samples;
  } catch {
    return {};
  }
}

function writeSamples(samples: SampleCache): void {
  try {
    globalThis.localStorage?.setItem(SAMPLE_KEY, JSON.stringify(samples));
  } catch {
    // Best effort: a missing sample only costs one extra decode.
  }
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
