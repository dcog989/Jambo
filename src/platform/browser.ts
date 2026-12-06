import type { BookmarkNode } from "../import/bookmarks";
import type { StorageArea } from "../storage/area";
import { logger } from "./log";
import { MemoryStorage } from "./memory";

interface PermissionsApi {
  request(permissions: { permissions?: string[]; origins?: string[]; data_collection?: string[] }): Promise<boolean>;
  remove(permissions: { permissions?: string[]; origins?: string[]; data_collection?: string[] }): Promise<boolean>;
  contains(permissions: { permissions?: string[]; origins?: string[]; data_collection?: string[] }): Promise<boolean>;
  getAll(): Promise<{ data_collection?: string[] }>;
}

interface BookmarksApi {
  getTree(): Promise<BookmarkNode[]>;
}

export interface StorageChange {
  newValue?: unknown;
}

interface StorageChangedApi {
  addListener(listener: (changes: Record<string, StorageChange>, areaName: string) => void): void;
  removeListener(listener: (changes: Record<string, StorageChange>, areaName: string) => void): void;
}

interface BrowserApi {
  storage?: { local?: StorageArea; onChanged?: StorageChangedApi };
  permissions?: PermissionsApi;
  bookmarks?: BookmarksApi;
}

const WEATHER_ORIGINS = ["https://api.open-meteo.com/*", "https://geocoding-api.open-meteo.com/*"];
const ICON_ORIGINS = [
  "https://icons.duckduckgo.com/*",
  "https://www.google.com/*",
  "https://*.gstatic.com/*",
  "https://github.githubassets.com/*",
];
const ICON_DATA = "browsingActivity";

/** Firefox exposes `browser` in extension pages; `vite dev` has no extension API. */
export function pageStorage(): StorageArea {
  const api = (globalThis as { browser?: BrowserApi }).browser;
  return api?.storage?.local ?? new MemoryStorage();
}

/** Calls `listener` when another tab changes extension storage. Returns an unsubscribe function. */
export function onStorageChanged(listener: (changes: Record<string, StorageChange>) => void): () => void {
  const onChanged = (globalThis as { browser?: BrowserApi }).browser?.storage?.onChanged;
  if (!onChanged) return () => {};

  const wrapped = (changes: Record<string, StorageChange>, areaName: string) => {
    if (areaName === "local") listener(changes);
  };
  onChanged.addListener(wrapped);
  return () => onChanged.removeListener(wrapped);
}

/** Must be called from a user gesture; returns false when the user declines. */
export async function requestWeatherAccess(): Promise<boolean> {
  const api = (globalThis as { browser?: BrowserApi }).browser;
  if (!api?.permissions) return true;

  try {
    return await api.permissions.request({ origins: WEATHER_ORIGINS });
  } catch (error) {
    logger.warn("permissions", "weather access request failed", error);
    return false;
  }
}

/** Requests access to the https origins of the supplied URLs, from a user gesture. */
export async function requestHostAccess(urls: string[]): Promise<boolean> {
  const api = (globalThis as { browser?: BrowserApi }).browser;
  if (!api?.permissions) return true;

  const origins = new Set<string>();
  for (const value of urls) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:") origins.add(`${url.protocol}//${url.host}/*`);
    } catch {
      logger.debug("permissions", "ignored invalid image URL");
    }
  }
  if (origins.size === 0) return false;

  try {
    return await api.permissions.request({ origins: [...origins] });
  } catch (error) {
    logger.warn("permissions", "host access request failed", error);
    return false;
  }
}

/** Requests consent to send link domains to remote icon services; must be called from a user gesture. */
export async function requestIconAccess(): Promise<boolean> {
  const api = (globalThis as { browser?: BrowserApi }).browser;
  if (!api?.permissions) return true;

  try {
    return await api.permissions.request({ data_collection: [ICON_DATA], origins: ICON_ORIGINS });
  } catch (error) {
    logger.warn("permissions", "icon access request failed", error);
    return false;
  }
}

export async function hasIconAccess(): Promise<boolean> {
  const api = (globalThis as { browser?: BrowserApi }).browser;
  if (!api?.permissions) return true;

  try {
    const granted = await api.permissions.getAll();
    if (!(granted.data_collection?.includes(ICON_DATA) ?? false)) return false;
    return await api.permissions.contains({ origins: ICON_ORIGINS });
  } catch (error) {
    logger.warn("permissions", "could not read granted permissions", error);
    return false;
  }
}

export async function releaseIconAccess(): Promise<void> {
  const api = (globalThis as { browser?: BrowserApi }).browser;
  if (!api?.permissions) return;

  try {
    await api.permissions.remove({ data_collection: [ICON_DATA] });
  } catch (error) {
    logger.warn("permissions", "could not release icon access", error);
  }
}

/** Must be called from a user gesture; returns false when the user declines. */
export async function requestBookmarkAccess(): Promise<boolean> {
  const api = (globalThis as { browser?: BrowserApi }).browser;
  if (!api?.permissions) return true;

  try {
    return await api.permissions.request({ permissions: ["bookmarks"] });
  } catch (error) {
    logger.warn("permissions", "bookmark access request failed", error);
    return false;
  }
}

export async function readBookmarks(): Promise<BookmarkNode[]> {
  const api = (globalThis as { browser?: BrowserApi }).browser;
  if (!api?.bookmarks) return [];
  return api.bookmarks.getTree();
}
