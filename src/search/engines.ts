import { browserApi } from "../platform/browser-api";
import { logger } from "../platform/log";

export interface SearchEngine {
  name: string;
  isDefault?: boolean;
}

type SearchDisposition = "CURRENT_TAB" | "NEW_TAB" | "NEW_WINDOW";

interface FirefoxSearchDetails {
  query: string;
  engine?: string;
  disposition?: SearchDisposition;
}

interface SearchApi {
  /** Firefox only: lists installed engines. */
  get?: () => Promise<SearchEngine[]>;
  /** Firefox only: searches with a chosen engine. */
  search?: (details: FirefoxSearchDetails) => Promise<void>;
  /** Chrome and Firefox: searches with the default engine. */
  query?: (details: { text: string; disposition?: SearchDisposition }) => Promise<void>;
}

function searchApi(): SearchApi | undefined {
  return browserApi<{ search?: SearchApi }>()?.search;
}

/** Opens results in the current tab from an http(s) preview-only page. */
function isDevPreview(): boolean {
  return typeof location !== "undefined" && (location.protocol === "http:" || location.protocol === "https:");
}

/** Cached per API object because the installed engine list changes only in browser settings. */
const engineLists = new WeakMap<object, Promise<SearchEngine[]>>();

/** Installed engines, default first. Chrome only exposes its default engine, so the list is empty there. */
export function loadEngines(): Promise<SearchEngine[]> {
  const api = searchApi();
  const getEngines = api?.get?.bind(api);
  if (!api || !getEngines) return Promise.resolve([]);

  let list = engineLists.get(api);
  if (!list) {
    list = getEngines()
      .then((engines) =>
        [...engines].sort(
          (left, right) =>
            Number(right.isDefault === true) - Number(left.isDefault === true) || left.name.localeCompare(right.name),
        ),
      )
      .catch((error) => {
        logger.warn("search", "could not list search engines", error);
        engineLists.delete(api);
        return [];
      });
    engineLists.set(api, list);
  }
  return list;
}

/**
 * Searches with the stored engine on Firefox, falling back to the default when it has been removed.
 * Chrome searches with the browser's default provider. Returns false when no search could be started.
 */
export async function runSearch(query: string, engine?: string): Promise<boolean> {
  const text = query.trim();
  if (!text) return true;

  const api = searchApi();
  if (!api) {
    // shortcut: browser.search is absent in `vite dev`, so dev previews use DuckDuckGo.
    if (!isDevPreview()) return false;
    location.assign(`https://duckduckgo.com/?q=${encodeURIComponent(text)}`);
    return true;
  }

  const search = api.search?.bind(api);
  if (search) {
    try {
      await search({ query: text, ...(engine ? { engine } : {}), disposition: "CURRENT_TAB" });
      return true;
    } catch (error) {
      logger.warn("search", "search with the chosen engine failed", error);
      if (!engine) return false;
    }

    try {
      await search({ query: text, disposition: "CURRENT_TAB" });
      return true;
    } catch (error) {
      logger.error("search", "search failed", error);
      return false;
    }
  }

  const queryDefault = api.query?.bind(api);
  if (queryDefault) {
    try {
      await queryDefault({ text, disposition: "CURRENT_TAB" });
      return true;
    } catch (error) {
      logger.warn("search", "search with the default engine failed", error);
      return false;
    }
  }

  return false;
}
