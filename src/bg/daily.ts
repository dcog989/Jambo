import { t } from "../i18n";
import type { DailyImage, DailyImageCredit, DailySource } from "../model/types";
import { httpsUrl } from "../model/url";
import { isRecord } from "../model/value";

const NASA_ORIGINS = ["https://*.nasa.gov/*"];

/** Hosts each service needs; requested from the settings change that selects it. */
export const DAILY_ORIGINS: Record<DailySource, string[]> = {
  bing: ["https://www.bing.com/*"],
  // Earth Observatory and EPIC live under *.nasa.gov.
  earth: NASA_ORIGINS,
  epic: NASA_ORIGINS,
  wikimedia: ["https://en.wikipedia.org/*", "https://upload.wikimedia.org/*", "https://thumb.wikimedia.org/*"],
  hubble: ["https://esahubble.org/*", "https://cdn.esahubble.org/*"],
  webb: ["https://esawebb.org/*", "https://cdn.esawebb.org/*"],
  noirlab: ["https://noirlab.edu/*", "https://storage.noirlab.edu/*"],
};

const BING_ENDPOINT = "https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=en-GB";
const BING_IMAGE_BASE = "https://www.bing.com";
/** A fixed rendition, so the picture keeps the same size every day. */
const BING_RENDITION = "_1920x1080.jpg";
const EARTH_FEED = "https://earthobservatory.nasa.gov/feeds/image-of-the-day.rss";
const EPIC_ENDPOINT = "https://epic.gsfc.nasa.gov/api/natural";
const WIKIMEDIA_ENDPOINT = "https://en.wikipedia.org/api/rest_v1/feed/featured";
const WIKIMEDIA_IMAGE_BASE = "https://upload.wikimedia.org";
const HUBBLE_FEED = "https://esahubble.org/images/feed/";
const WEBB_FEED = "https://esawebb.org/images/feed/";
const NOIRLAB_FEED = "https://noirlab.edu/public/images/iotw/feed/";

/** How often a service is polled. Pictures change on their own schedule, never per render. */
export const DAILY_REFRESH_MS = 6 * 60 * 60 * 1000;
/** A failed refresh is retried on this shorter beat, so one bad request does not stop the poll. */
export const DAILY_RETRY_MS = 15 * 60 * 1000;
/** Longest a feed or JSON request may run before it counts as failed. */
const REQUEST_TIMEOUT_MS = 15_000;
/** Above this the picture is shown from its thumbnail; an original this large costs two full decodes. */
const MAX_WALLPAPER_PIXELS = 16_000_000;

/** Waits out the polling interval from the last fetch, so refocusing does not postpone the next one. */
export function nextDailyDelay(now: number, fetchedAt: number | undefined): number {
  if (fetchedAt === undefined) return DAILY_REFRESH_MS;
  return Math.max(0, DAILY_REFRESH_MS - (now - fetchedAt));
}

/** Wikimedia rotates at UTC midnight, so request its calendar day rather than the local one. */
function utcPath(now: Date): string {
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  return `${now.getUTCFullYear()}/${month}/${day}`;
}

export async function fetchDaily(source: DailySource, now = new Date()): Promise<DailyImage> {
  const fetchedAt = now.getTime();

  if (source === "bing") {
    return { fetchedAt, url: parseBing(await getJson(BING_ENDPOINT)) };
  }
  if (source === "earth") {
    return { fetchedAt, url: parseEarth(await getText(EARTH_FEED)) };
  }
  if (source === "epic") {
    return { fetchedAt, url: parseEpic(await getJson(EPIC_ENDPOINT)) };
  }
  if (source === "hubble") {
    return { fetchedAt, ...parseHubble(await getText(HUBBLE_FEED)) };
  }
  if (source === "webb") {
    return { fetchedAt, ...parseWebb(await getText(WEBB_FEED)) };
  }
  if (source === "noirlab") {
    return { fetchedAt, ...parseNoirlab(await getText(NOIRLAB_FEED)) };
  }

  const image = parseWikimedia(await getJson(`${WIKIMEDIA_ENDPOINT}/${utcPath(now)}`));
  return { fetchedAt, ...image };
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { cache: "no-cache", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(t("imageRequestFailed"));
  return response.json();
}

async function getText(url: string): Promise<string> {
  const response = await fetch(url, { cache: "no-cache", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(t("imageRequestFailed"));
  return response.text();
}

/** Bing answers with a relative image path under its own host. */
export function parseBing(data: unknown): string {
  const images = isRecord(data) ? data.images : undefined;
  const first = Array.isArray(images) ? images[0] : undefined;
  if (!isRecord(first)) throw new Error(t("imageNotUnderstood"));

  const urlbase = typeof first.urlbase === "string" && first.urlbase !== "" ? first.urlbase : undefined;
  const url = absolute(urlbase ? `${urlbase}${BING_RENDITION}` : first.url, BING_IMAGE_BASE);
  if (!url) throw new Error(t("imageNotUnderstood"));
  return url;
}

/** Earth Observatory answers with RSS; the newest item's first image is the picture of the day. */
export function parseEarth(xml: string): string {
  for (const item of items(xml)) {
    const src = /<img[^>]+src="([^"]+)"/.exec(item);
    const url = src ? httpsUrl(decodeEntities(src[1])) : undefined;
    if (url) return url;
  }
  throw new Error(t("imageNotUnderstood"));
}

/** EPIC answers with its latest frames newest first; the first one is the current picture. */
export function parseEpic(data: unknown): string {
  const first = Array.isArray(data) ? data[0] : undefined;
  if (!isRecord(first) || typeof first.date !== "string" || typeof first.image !== "string") {
    throw new Error(t("imageNotUnderstood"));
  }

  const day = first.date.slice(0, 10);
  const [year, month, date] = day.split("-");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^[A-Za-z0-9_]+$/.test(first.image)) {
    throw new Error(t("imageNotUnderstood"));
  }
  return `https://epic.gsfc.nasa.gov/archive/natural/${year}/${month}/${date}/png/${first.image}.png`;
}

/** ESA/Hubble answers with RSS; the newest item's enclosure is the picture. */
export function parseHubble(xml: string): { url: string; credit?: DailyImageCredit } {
  return parseEsaImages(xml, t("hubbleCredit"));
}

/** ESA/Webb publishes the same feed shape as ESA/Hubble. */
export function parseWebb(xml: string): { url: string; credit?: DailyImageCredit } {
  return parseEsaImages(xml, t("webbCredit"));
}

/** NOIRLab's Image of the Week uses the same RSS shape; its item links are plain http, so the credit is text only. */
export function parseNoirlab(xml: string): { url: string; credit?: DailyImageCredit } {
  return parseEsaImages(xml, t("noirlabCredit"));
}

function parseEsaImages(xml: string, credit: string): { url: string; credit?: DailyImageCredit } {
  for (const item of items(xml)) {
    const enclosure = /<enclosure[^>]*url="([^"]+)"/.exec(item);
    const url = enclosure ? httpsUrl(decodeEntities(enclosure[1])) : undefined;
    if (!url) continue;

    const link = /<link>(.*?)<\/link>/.exec(item);
    const href = link ? httpsUrl(decodeEntities(link[1])) : undefined;
    return { url, credit: { text: credit, ...(href ? { href } : {}) } };
  }
  throw new Error(t("imageNotUnderstood"));
}

export function parseWikimedia(data: unknown): { url: string; credit?: DailyImageCredit } {
  const image = isRecord(data) ? data.image : undefined;
  if (!isRecord(image)) throw new Error(t("imageNotUnderstood"));

  const full = isRecord(image.image) ? image.image.source : undefined;
  const thumb = isRecord(image.thumbnail) ? image.thumbnail.source : undefined;
  // The featured day is sometimes a panorama; its original would be decoded whole, twice.
  const withinCap = pixels(image.image) <= MAX_WALLPAPER_PIXELS;
  const url = absolute(withinCap ? (full ?? thumb) : (thumb ?? full), WIKIMEDIA_IMAGE_BASE);
  if (!url) throw new Error(t("imageNotUnderstood"));

  const artist = isRecord(image.artist) ? image.artist.text : undefined;
  const license = isRecord(image.license) ? image.license.type : undefined;
  const text = [artist, license]
    .filter((part): part is string => typeof part === "string" && part.trim() !== "")
    .map((part) => part.trim())
    .join(" · ");
  const href = absolute(image.file_page, "https://commons.wikimedia.org");
  const credit = text ? { text, ...(href ? { href } : {}) } : undefined;

  return { url, ...(credit ? { credit } : {}) };
}

/** How many pixels an image object reports, or Infinity when it does not say. */
function pixels(image: unknown): number {
  if (!isRecord(image) || typeof image.width !== "number" || typeof image.height !== "number") return Infinity;
  return image.width * image.height;
}

/** Top-level RSS items; both feeds carry a flat list. */
function items(xml: string): string[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((match) => match[1] ?? "");
}

/** WordPress feeds escape the ampersands in image URLs. */
function decodeEntities(value: string): string {
  return value.replaceAll("&amp;", "&").replaceAll("&#038;", "&").replaceAll("&#38;", "&").replaceAll("&quot;", '"');
}

/** Resolves a value against a service's host and keeps only https results. */
function absolute(raw: unknown, base: string): string | undefined {
  if (typeof raw !== "string" || raw === "") return undefined;
  try {
    return httpsUrl(new URL(raw, base).href);
  } catch {
    return undefined;
  }
}
