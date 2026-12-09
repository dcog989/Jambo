import { browserApi } from "../platform/browser-api";
import { logger } from "../platform/log";

export interface SearchEngine {
  name: string;
  isDefault?: boolean;
}

type SearchDisposition = "CURRENT_TAB" | "NEW_TAB" | "NEW_WINDOW";

interface SearchApi {
  get(): Promise<SearchEngine[]>;
  search(details: { query: string; engine?: string; disposition?: SearchDisposition }): Promise<void>;
}

/** Firefox exposes `browser.search` in extension pages; `vite dev` has no extension API. */
function searchApi(): SearchApi | undefined {
  return browserApi<{ search?: SearchApi }>()?.search;
}

/** Opens results in the current tab from an http(s) preview-only page. */
function isDevPreview(): boolean {
  return typeof location !== "undefined" && (location.protocol === "http:" || location.protocol === "https:");
}

let engineList: Promise<SearchEngine[]> | undefined;

/** Installed Firefox engines, default first. Cached because the list changes only in Firefox settings. */
export function loadEngines(): Promise<SearchEngine[]> {
  const api = searchApi();
  if (!api) return Promise.resolve([]);

  engineList ??= api
    .get()
    .then((engines) =>
      [...engines].sort(
        (left, right) =>
          Number(right.isDefault === true) - Number(left.isDefault === true) || left.name.localeCompare(right.name),
      ),
    )
    .catch((error) => {
      logger.warn("search", "could not list search engines", error);
      engineList = undefined;
      return [];
    });

  return engineList;
}

/**
 * Searches with the stored engine, falling back to the Firefox default when it has been removed.
 * Returns false when no search could be started.
 */
export async function runSearch(query: string, engine?: string): Promise<boolean> {
  const text = query.trim();
  if (!text) return true;

  const api = searchApi();
  if (!api) {
    // shortcut: browser.search is absent outside Firefox, so dev previews use DuckDuckGo.
    if (!isDevPreview()) return false;
    location.assign(`https://duckduckgo.com/?q=${encodeURIComponent(text)}`);
    return true;
  }

  try {
    await api.search({ query: text, ...(engine ? { engine } : {}), disposition: "CURRENT_TAB" });
    return true;
  } catch (error) {
    logger.warn("search", "search with the chosen engine failed", error);
    if (!engine) return false;
  }

  try {
    await api.search({ query: text, disposition: "CURRENT_TAB" });
    return true;
  } catch (error) {
    logger.error("search", "search failed", error);
    return false;
  }
}
