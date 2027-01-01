import { DAILY_ORIGINS } from "../bg/daily";
import type { BookmarkNode } from "../import/bookmarks";
import type { Background, DailySource, Profiles, Settings } from "../model/types";
import type { StorageArea } from "../storage/area";
import { AIR_QUALITY_ORIGIN } from "../weather/air";
import { browserApi, isFirefox } from "./browser-api";
import { logger } from "./log";
import { MemoryStorage } from "./memory";

interface PermissionsApi {
  request(permissions: { permissions?: string[]; origins?: string[]; data_collection?: string[] }): Promise<boolean>;
  remove(permissions: { permissions?: string[]; origins?: string[]; data_collection?: string[] }): Promise<boolean>;
  contains(permissions: { permissions?: string[]; origins?: string[]; data_collection?: string[] }): Promise<boolean>;
  getAll(): Promise<{ data_collection?: string[]; origins?: string[] }>;
}

interface BookmarksEvent {
  addListener(listener: () => void): void;
  removeListener(listener: () => void): void;
}

interface BookmarksApi {
  getTree(): Promise<BookmarkNode[]>;
  onCreated?: BookmarksEvent;
  onRemoved?: BookmarksEvent;
  onChanged?: BookmarksEvent;
  onMoved?: BookmarksEvent;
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
const AIR_QUALITY_ORIGINS = [AIR_QUALITY_ORIGIN];
const ICON_ORIGINS = [
  "https://icons.duckduckgo.com/*",
  "https://www.google.com/*",
  "https://*.gstatic.com/*",
  "https://github.githubassets.com/*",
];
const ICON_DATA = "browsingActivity";
/** Every image service host; a service stays granted once approved, so switching back never re-prompts. */
const DAILY_ACCESS_ORIGINS = new Set(Object.values(DAILY_ORIGINS).flat());

/** Extension pages expose storage; `vite dev` has no extension API. */
export function pageStorage(): StorageArea {
  const api = browserApi<BrowserApi>();
  return api?.storage?.local ?? new MemoryStorage();
}

/** Calls `listener` when another tab changes extension storage. Returns an unsubscribe function. */
export function onStorageChanged(listener: (changes: Record<string, StorageChange>) => void): () => void {
  const onChanged = browserApi<BrowserApi>()?.storage?.onChanged;
  if (!onChanged) return () => {};

  const wrapped = (changes: Record<string, StorageChange>, areaName: string) => {
    if (areaName === "local") listener(changes);
  };
  onChanged.addListener(wrapped);
  return () => onChanged.removeListener(wrapped);
}

/** Must be called from a user gesture; returns false when the user declines. */
export async function requestWeatherAccess(airQuality = false): Promise<boolean> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return true;

  const origins = airQuality ? [...WEATHER_ORIGINS, ...AIR_QUALITY_ORIGINS] : WEATHER_ORIGINS;
  try {
    return await api.permissions.request({ origins });
  } catch (error) {
    logger.warn("permissions", "weather access request failed", error);
    return false;
  }
}

/** Drops weather access that a failed city search asked for but the settings never used. */
export async function releaseWeatherAccess(): Promise<void> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return;

  try {
    await api.permissions.remove({ origins: [...WEATHER_ORIGINS, ...AIR_QUALITY_ORIGINS] });
  } catch (error) {
    logger.warn("permissions", "could not release weather access", error);
  }
}

/** Requests access to a daily picture service, from the settings change that selects it. */
export async function requestDailyAccess(source: DailySource): Promise<boolean> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return true;

  try {
    return await api.permissions.request({ origins: DAILY_ORIGINS[source] });
  } catch (error) {
    logger.warn("permissions", "image service access request failed", error);
    return false;
  }
}

/**
 * Requests every host a restored backup or saved profile needs, from its button click.
 * One call keeps the user gesture: an awaited request loses it.
 */
export async function requestSettingsAccess(settings: Settings, icons = false, bookmarks = false): Promise<boolean> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return true;

  const origins = [...new Set([...settingsOrigins(settings), ...(icons ? ICON_ORIGINS : [])])];
  const dataCollection = icons && isFirefox() ? [ICON_DATA] : [];
  const permissions = bookmarks ? ["bookmarks"] : [];
  if (origins.length === 0 && dataCollection.length === 0 && permissions.length === 0) return true;

  try {
    return await api.permissions.request({
      ...(origins.length > 0 ? { origins } : {}),
      ...(dataCollection.length > 0 ? { data_collection: dataCollection } : {}),
      ...(permissions.length > 0 ? { permissions } : {}),
    });
  } catch (error) {
    logger.warn("permissions", "settings access request failed", error);
    return false;
  }
}

/** Every host the settings need is already granted; false when one is missing. */
export async function hasSettingsAccess(settings: Settings): Promise<boolean> {
  const origins = settingsOrigins(settings);
  const api = browserApi<BrowserApi>();
  if (!api?.permissions || origins.length === 0) return true;

  try {
    return await api.permissions.contains({ origins });
  } catch (error) {
    logger.warn("permissions", "could not read granted host access", error);
    return false;
  }
}

/** Hosts the saved settings need: the daily picture service and Open-Meteo when weather is set. */
function settingsOrigins(settings: Settings): string[] {
  const origins = new Set(backgroundOrigins(settings.background));
  if (settings.weather.latitude !== undefined && settings.weather.longitude !== undefined) {
    for (const origin of WEATHER_ORIGINS) origins.add(origin);
    if (settings.weather.showAirQuality) {
      for (const origin of AIR_QUALITY_ORIGINS) origins.add(origin);
    }
  }
  return [...origins];
}

function backgroundOrigins(background: Background): string[] {
  if (background.type !== "image" || background.source === "local") return [];
  return DAILY_ORIGINS[background.source];
}

/** Releases weather hosts the new settings and no saved profile still use; image service consent lasts until Reset. */
export async function releaseUnusedAccess(
  previous: Settings,
  next: Settings,
  profiles: Profiles = {},
  previousProfiles: Profiles = {},
): Promise<void> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return;

  const keep = new Set([...settingsOrigins(next), ...profileOrigins(profiles)]);
  const origins = [...new Set([...settingsOrigins(previous), ...profileOrigins(previousProfiles)])].filter(
    (origin) => !keep.has(origin) && !DAILY_ACCESS_ORIGINS.has(origin),
  );
  if (origins.length === 0) return;

  try {
    await api.permissions.remove({ origins });
  } catch (error) {
    logger.warn("permissions", "could not release unused host access", error);
  }
}

/** Hosts every saved profile needs, including the ones a restore replaced. */
function profileOrigins(profiles: Profiles): string[] {
  return Object.values(profiles).flatMap((profile) => (profile ? settingsOrigins(profile.settings) : []));
}

/** Revokes optional hosts and icon consent; used by Reset, which keeps no settings. */
export async function releaseAllAccess(): Promise<void> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return;

  try {
    const granted = await api.permissions.getAll();
    await api.permissions.remove({
      ...(isFirefox() ? { data_collection: [ICON_DATA] } : {}),
      origins: granted.origins ?? [],
    });
  } catch (error) {
    logger.warn("permissions", "could not release access", error);
  }
  await releaseBookmarkAccess();
}

/** Requests consent to send link domains to remote icon services; must be called from a user gesture. */
export async function requestIconAccess(): Promise<boolean> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return true;

  try {
    return await api.permissions.request({
      ...(isFirefox() ? { data_collection: [ICON_DATA] } : {}),
      origins: ICON_ORIGINS,
    });
  } catch (error) {
    logger.warn("permissions", "icon access request failed", error);
    return false;
  }
}

export async function hasIconAccess(): Promise<boolean> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return true;

  try {
    if (isFirefox()) {
      const granted = await api.permissions.getAll();
      if (!(granted.data_collection?.includes(ICON_DATA) ?? false)) return false;
    }
    return await api.permissions.contains({ origins: ICON_ORIGINS });
  } catch (error) {
    logger.warn("permissions", "could not read granted permissions", error);
    return false;
  }
}

export async function releaseIconAccess(): Promise<void> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return;

  try {
    await api.permissions.remove({
      ...(isFirefox() ? { data_collection: [ICON_DATA] } : {}),
      origins: ICON_ORIGINS,
    });
  } catch (error) {
    logger.warn("permissions", "could not release icon access", error);
  }
}

/** Must be called from a user gesture; returns false when the user declines. */
export async function requestBookmarkAccess(): Promise<boolean> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return true;

  try {
    return await api.permissions.request({ permissions: ["bookmarks"] });
  } catch (error) {
    logger.warn("permissions", "bookmark access request failed", error);
    return false;
  }
}

export async function readBookmarks(): Promise<BookmarkNode[]> {
  const api = browserApi<BrowserApi>();
  if (!api?.bookmarks) return [];
  return api.bookmarks.getTree();
}

export async function hasBookmarkAccess(): Promise<boolean> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return true;

  try {
    return await api.permissions.contains({ permissions: ["bookmarks"] });
  } catch (error) {
    logger.warn("permissions", "could not read bookmark access", error);
    return false;
  }
}

/** Calls `listener` after any bookmark change; returns the unsubscribe. */
export function onBookmarksChanged(listener: () => void): () => void {
  const api = browserApi<BrowserApi>()?.bookmarks;
  if (!api) return () => {};

  const events = [api.onCreated, api.onRemoved, api.onChanged, api.onMoved].filter(
    (event): event is BookmarksEvent => event !== undefined,
  );
  if (events.length === 0) return () => {};
  for (const event of events) event.addListener(listener);
  return () => {
    for (const event of events) event.removeListener(listener);
  };
}

/** True when the page or any saved profile mirrors a bookmark folder. */
export function usesBookmarksIn(settings: Settings, profiles: Profiles = {}): boolean {
  if (settings.bookmarkFolder !== "") return true;
  return Object.values(profiles).some((profile) => profile !== undefined && profile.settings.bookmarkFolder !== "");
}

/** Drops the access the folder picker reads with, so the grant does not outlive the import. */
export async function releaseBookmarkAccess(): Promise<void> {
  const api = browserApi<BrowserApi>();
  if (!api?.permissions) return;

  try {
    await api.permissions.remove({ permissions: ["bookmarks"] });
  } catch (error) {
    logger.warn("permissions", "could not release bookmark access", error);
  }
}
