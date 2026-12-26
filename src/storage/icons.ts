import { ICON_STORE, run } from "./db";

export interface IconRecord {
  url: string;
  blob: Blob;
  /** Larger dimension of the stored blob in pixels; unbounded for vector images. Missing on old records. */
  pixels?: number;
}

/** A URL that produced no icon, kept so a dead service is not retried forever. */
export interface IconFailure {
  url: string;
  failures: number;
}

export type IconEntry = IconRecord | IconFailure;

const iconMemory = new Map<string, IconEntry>();
let unloading = false;

if (typeof window !== "undefined") {
  // A closing tab aborts its icon requests; those aborts are not dead URLs.
  window.addEventListener("pagehide", () => {
    unloading = true;
  });
  window.addEventListener("pageshow", () => {
    unloading = false;
  });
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
export function putIconFailure(url: string, failures: number): Promise<IDBValidKey | undefined> {
  // The tab is going away, so the failure may only be the browser cancelling the request.
  if (unloading) return Promise.resolve(undefined);
  iconMemory.set(url, { url, failures });
  return run(ICON_STORE, "readwrite", (store) => store.put({ url, failures }));
}

export async function clearIconCache(): Promise<undefined> {
  const cleared = (await run(ICON_STORE, "readwrite", (store) => store.clear())) as undefined;
  iconMemory.clear();
  return cleared;
}
