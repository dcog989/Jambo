import { t } from "../i18n";
import type { Board } from "./types";

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "file:"]);
const WINDOWS_PATH_PATTERN = /^[a-z]:[\\/]/i;
const WINDOWS_DRIVE_SEGMENT = /^[a-z]:$/i;

export class InvalidLinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidLinkError";
  }
}

/** Accepts an absolute path or an allowed URL and returns a canonical href. */
export function normaliseHref(raw: string): string {
  // encodeURIComponent throws on a lone surrogate; replace the broken half the way the URL parser does.
  const value = raw.trim().toWellFormed();
  if (!value) throw new InvalidLinkError(t("errorEmptyAddress"));

  const path = WINDOWS_PATH_PATTERN.test(value) ? `/${value.replaceAll("\\", "/")}` : value;
  const url = path.startsWith("/") ? fileUrlFromPath(path) : parseUrl(value);

  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new InvalidLinkError(t("errorUnsupportedScheme", [url.protocol]));
  }
  if ((url.protocol === "http:" || url.protocol === "https:") && !url.hostname) {
    throw new InvalidLinkError(t("errorMissingHost"));
  }
  if (url.protocol === "file:" && !url.pathname) {
    throw new InvalidLinkError(t("errorMissingFilePath"));
  }

  return url.href;
}

/** Href safe to render, or null when a stored value is not an allowed absolute URL. */
export function safeHref(raw: string): string | null {
  try {
    return normaliseHref(raw);
  } catch {
    return null;
  }
}

/** Normalised href for an https URL; undefined for anything else. Used for remote image sources. */
export function httpsUrl(raw: string): string | undefined {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** Key used to detect duplicate links: host lowercased, trailing slash dropped when there is no query. */
export function normaliseUrl(href: string): string {
  const url = parseUrl(href);
  if (!url.search && url.pathname.length > 1 && url.pathname.endsWith("/")) {
    url.pathname = url.pathname.replace(/\/+$/, "");
  }
  return url.href;
}

/** Normalised URL, or null when a stored href is not absolute. */
export function normaliseUrlOrNull(href: string): string | null {
  try {
    return normaliseUrl(href);
  } catch {
    return null;
  }
}

/** URL keys of every link on a board, for duplicate detection. */
export function boardUrlKeys(board: Board): Set<string> {
  const keys = new Set<string>();
  for (const group of board.groups) {
    for (const link of group.links) {
      const key = normaliseUrlOrNull(link.href);
      if (key) keys.add(key);
    }
  }
  return keys;
}

export function titleFromHref(href: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }

  if (url.protocol === "file:") {
    const name = url.pathname.split("/").filter(Boolean).pop();
    if (name) {
      try {
        return decodeURIComponent(name);
      } catch {
        // A pasted file URL may carry a stray percent escape; show its raw file name.
        return name;
      }
    }
  }
  if (url.hostname) return url.hostname.replace(/^www\./, "");
  return url.href;
}

function parseUrl(value: string): URL {
  try {
    return new URL(value);
  } catch {
    throw new InvalidLinkError(t("errorNotUrl"));
  }
}

function fileUrlFromPath(path: string): URL {
  const encoded = path
    .split("/")
    // The drive colon belongs to the file URL scheme, not the path text.
    .map((segment) => (WINDOWS_DRIVE_SEGMENT.test(segment) ? segment : encodeURIComponent(segment)))
    .join("/");
  return parseUrl(`file://${encoded}`);
}
