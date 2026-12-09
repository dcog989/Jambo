import { run, WALLPAPER_STORE } from "./db";
import { clearWallpaperSamples, forgetWallpaperSample } from "./samples";

export interface WallpaperRecord {
  id: string;
  blob: Blob;
  fetchedAt: number;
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

/** Most recently cached image among the configured URLs, for fetch failures. */
export async function newestCached(urls: string[]): Promise<WallpaperRecord | null> {
  let newest: WallpaperRecord | null = null;
  for (const url of urls) {
    const record = await getWallpaper(url);
    if (record && (!newest || record.fetchedAt > newest.fetchedAt)) newest = record;
  }
  return newest;
}
