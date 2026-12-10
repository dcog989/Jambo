import type { Background } from "../model/types";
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

export async function deleteWallpaper(id: string): Promise<void> {
  await run(WALLPAPER_STORE, "readwrite", (store) => store.delete(id));
  forgetWallpaperSample(id);
}

export async function clearWallpapers(): Promise<void> {
  await run(WALLPAPER_STORE, "readwrite", (store) => store.clear());
  clearWallpaperSamples();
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

/** Store keys a background keeps: local image ids or the cached daily picture. */
function wallpaperKeys(background: Background): string[] {
  if (background.type !== "image") return [];
  return background.source === "local" ? background.imageIds : background.cached ? [background.cached.url] : [];
}

/** Store keys no background in `keep` uses, so a settings change deletes only real orphans. */
export function unusedWallpaperKeys(candidates: readonly Background[], keep: readonly Background[]): string[] {
  const kept = new Set(keep.flatMap(wallpaperKeys));
  return [...new Set(candidates.flatMap(wallpaperKeys))].filter((key) => !kept.has(key));
}
