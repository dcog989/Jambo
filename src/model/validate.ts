import { t } from "../i18n";
import {
  type Alignment,
  type Background,
  type Backup,
  type Board,
  type ClockSettings,
  type Columns,
  type DateFormat,
  DEFAULT_BACKGROUND,
  defaultSettings,
  type Group,
  type HorizontalAlignment,
  ICON_SIZE_MAX,
  ICON_SIZE_MIN,
  ICON_SVG_MAX_BYTES,
  type Link,
  type LocalImageInfo,
  MAX_PERIOD_MINUTES,
  normalisePeriodMinutes,
  type QuoteSettings,
  type QuoteSource,
  SCHEMA_VERSION,
  type Settings,
  type SortMode,
  type TemperatureUnit,
  type VerticalAlignment,
  type WeatherCache,
  type WeatherSettings,
  WIDGET_SIZE_MAX,
  WIDGET_SIZE_MIN,
} from "./types";
import { InvalidLinkError, normaliseHref, titleFromHref } from "./url";

const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const HORIZONTAL_ALIGNMENTS: readonly HorizontalAlignment[] = ["left", "centre", "right"];
const VERTICAL_ALIGNMENTS: readonly VerticalAlignment[] = ["top", "centre", "bottom"];
const DATE_FORMATS: readonly DateFormat[] = ["system", "iso", "dmy", "mdy", "weekday"];
const QUOTE_SOURCES: readonly QuoteSource[] = [
  "bible",
  "quran",
  "wisdom",
  "poetry",
  "stoics",
  "eastern",
  "tao",
  "persian",
  "transcendental",
  "proverbs",
  "drama",
  "science",
];
const SORT_MODES: readonly SortMode[] = ["manual", "alpha", "most", "recent"];

export class InvalidDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidDataError";
  }
}

export function parseSettings(raw: unknown): Settings {
  if (!isRecord(raw)) throw new InvalidDataError(t("errorSettingsObject"));

  const defaults = defaultSettings();
  const reveal = isRecord(raw.reveal) ? raw.reveal : {};

  return {
    columns: parseColumns(raw.columns, defaults.columns),
    alignment: parseAlignment(raw.alignment),
    showIcons: raw.showIcons === true,
    iconSize: clamp(raw.iconSize, ICON_SIZE_MIN, ICON_SIZE_MAX, defaults.iconSize),
    iconSource: raw.iconSource === "duckduckgo" ? "duckduckgo" : "monogram",
    debugLog: raw.debugLog === true,
    reveal: {
      // Schema 3 and older stored this as `categories`.
      groups: revealValue(reveal.groups ?? reveal.categories),
      links: revealValue(reveal.links),
      clock: revealValue(reveal.clock),
      weather: revealValue(reveal.weather),
      settings: revealValue(reveal.settings),
      settingsPanel: revealValue(reveal.settingsPanel),
      quote: revealValue(reveal.quote),
    },
    background: parseBackground(raw.background, defaults.background),
    effect: raw.effect === "particles" ? "particles" : "none",
    clock: parseClock(raw.clock, defaults.clock),
    weather: parseWeather(raw.weather, defaults.weather),
    quote: parseQuote(raw.quote) ?? defaults.quote,
  };
}

export function parseLink(raw: unknown): Link {
  if (!isRecord(raw)) throw new InvalidDataError(t("errorLinkObject"));

  const input = typeof raw.href === "string" ? raw.href : "";
  const title = typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : titleFromHref(input);

  let href: string;
  try {
    href = normaliseHref(input);
  } catch (error) {
    if (error instanceof InvalidLinkError) {
      throw new InvalidDataError(t("errorLinkUnsupported", [title || input || t("untitledLink")]));
    }
    throw error;
  }

  const icon = customIcon(raw.icon);
  return { id: nonEmptyString(raw.id) ?? crypto.randomUUID(), title: title || href, href, ...(icon ? { icon } : {}) };
}

/** Keeps pasted icons that are SVG and within the size cap; anything else falls back to a fetched icon. */
function customIcon(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const svg = value.trim();
  if (!svg.toLowerCase().startsWith("<svg")) return undefined;
  return new Blob([svg]).size <= ICON_SVG_MAX_BYTES ? svg : undefined;
}

export function parseGroup(raw: unknown): Group {
  if (!isRecord(raw)) throw new InvalidDataError(t("errorGroupObject"));
  if (raw.links !== undefined && !Array.isArray(raw.links)) {
    throw new InvalidDataError(t("errorGroupLinks"));
  }

  return {
    id: nonEmptyString(raw.id) ?? crypto.randomUUID(),
    name: nonEmptyString(raw.name)?.trim() ?? t("untitled"),
    span: intInRange(raw.span, 1, 1, 6),
    sort: SORT_MODES.includes(raw.sort as SortMode) ? (raw.sort as SortMode) : "manual",
    links: Array.isArray(raw.links) ? raw.links.map(parseLink) : [],
  };
}

export function parseBoard(raw: unknown): Board {
  if (!isRecord(raw)) throw new InvalidDataError(t("errorBoardGroups"));
  // Schema 3 and older stored the list as `categories`.
  const rawGroups = Array.isArray(raw.groups) ? raw.groups : raw.categories;
  if (!Array.isArray(rawGroups)) throw new InvalidDataError(t("errorBoardGroups"));

  // Keyed lists and usage lookups need unique ids; repair duplicates from a hand-edited file.
  const groupIds = new Set<string>();
  const linkIds = new Set<string>();
  const groups: Group[] = [];
  for (const rawGroup of rawGroups) {
    const group = parseGroup(rawGroup);
    if (groupIds.has(group.id)) group.id = crypto.randomUUID();
    groupIds.add(group.id);
    for (const link of group.links) {
      if (linkIds.has(link.id)) link.id = crypto.randomUUID();
      linkIds.add(link.id);
    }
    groups.push(group);
  }
  return { groups };
}

export function parseBackup(raw: unknown): Backup {
  if (!isRecord(raw)) throw new InvalidDataError(t("errorBackupObject"));
  if (raw.app !== "jambo") throw new InvalidDataError(t("errorBackupForeign"));

  const schema = raw.schema;
  if (typeof schema !== "number" || !Number.isInteger(schema) || schema < 1) {
    throw new InvalidDataError(t("errorBackupSchemaInvalid"));
  }
  if (schema > SCHEMA_VERSION) {
    throw new InvalidDataError(t("errorBackupSchemaNewer", [String(schema), String(SCHEMA_VERSION)]));
  }

  const settings = migrateSettings(parseSettings(raw.settings), schema);
  const board = parseBoard(raw.board);
  const localImages = parseLocalImages(raw.localImages);

  return {
    app: "jambo",
    schema: SCHEMA_VERSION,
    settings,
    board,
    ...(localImages.length > 0 ? { localImages } : {}),
  };
}

function parseLocalImages(value: unknown): LocalImageInfo[] {
  if (!Array.isArray(value)) return [];

  const images: LocalImageInfo[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = nonEmptyString(item.id);
    const name = nonEmptyString(item.name);
    if (id && name) images.push({ id, name });
  }
  return images;
}

function parseColumns(value: unknown, fallback: Columns): Columns {
  if (value === "auto") return "auto";
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 6) {
    return value as Columns;
  }
  return fallback;
}

function parseAlignment(value: unknown): Alignment {
  if (isRecord(value)) {
    const horizontal = value.horizontal as HorizontalAlignment;
    const vertical = value.vertical as VerticalAlignment;
    return {
      horizontal: HORIZONTAL_ALIGNMENTS.includes(horizontal) ? horizontal : "left",
      vertical: VERTICAL_ALIGNMENTS.includes(vertical) ? vertical : "top",
    };
  }

  // Legacy single-axis values from earlier builds.
  switch (value) {
    case "bottom":
      return { horizontal: "left", vertical: "bottom" };
    case "left":
      return { horizontal: "left", vertical: "centre" };
    case "right":
      return { horizontal: "right", vertical: "centre" };
    case "centre":
      return { horizontal: "centre", vertical: "centre" };
    default:
      return { horizontal: "left", vertical: "top" };
  }
}

function parseBackground(value: unknown, fallback: Background): Background {
  if (!isRecord(value)) return fallback;

  if (value.type === "color") {
    const color = typeof value.color === "string" && COLOR_PATTERN.test(value.color) ? value.color : DEFAULT_BACKGROUND;
    return { type: "color", color };
  }
  if (value.type === "image") {
    const periodMinutes = parsePeriodMinutes(value.periodMinutes);
    if (value.source === "remote") {
      return { type: "image", source: "remote", imageUrls: parseImageUrls(value.imageUrls), periodMinutes };
    }
    return {
      type: "image",
      source: "local",
      imageIds: parseImageIds(value.imageIds, value.imageId),
      periodMinutes,
    };
  }
  return fallback;
}

/** Schema 2 stored a single local image id; later schemas store a list. */
function parseImageIds(value: unknown, legacy: unknown): string[] {
  const items = Array.isArray(value) ? value : [legacy];
  const ids: string[] = [];
  for (const item of items) {
    const id = nonEmptyString(item);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function parseImageUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  const urls: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    let url: URL;
    try {
      url = new URL(item);
    } catch {
      continue;
    }
    if (url.protocol === "https:") urls.push(url.href);
  }
  return urls;
}

function parseClock(value: unknown, fallback: ClockSettings): ClockSettings {
  if (!isRecord(value)) return fallback;

  return {
    face: value.face === "analog" ? "analog" : "digital",
    hour12: value.hour12 === true,
    seconds: value.seconds === true,
    date: value.date === true,
    dateFormat: DATE_FORMATS.includes(value.dateFormat as DateFormat) ? (value.dateFormat as DateFormat) : "system",
    size: clamp(value.size, WIDGET_SIZE_MIN, WIDGET_SIZE_MAX, fallback.size),
  };
}

function parseWeather(value: unknown, fallback: WeatherSettings): WeatherSettings {
  if (!isRecord(value)) return fallback;

  return {
    enabled: value.enabled === true,
    latitude: finiteNumber(value.latitude),
    longitude: finiteNumber(value.longitude),
    place: nonEmptyString(value.place),
    unit: parseTemperatureUnit(value.unit),
    cached: parseWeatherCache(value.cached),
    size: clamp(value.size, WIDGET_SIZE_MIN, WIDGET_SIZE_MAX, fallback.size),
    showSunTimes: value.showSunTimes === true,
  };
}

function parseWeatherCache(value: unknown): WeatherCache | undefined {
  if (!isRecord(value)) return undefined;
  const windKph = finiteNumber(value.windKph);
  const sunrise = nonEmptyString(value.sunrise);
  const sunset = nonEmptyString(value.sunset);
  return {
    temperatureC: finiteNumber(value.temperatureC) ?? 0,
    code: intInRange(value.code, 0, 0, 999),
    ...(windKph !== undefined ? { windKph } : {}),
    ...(typeof value.isDay === "boolean" ? { isDay: value.isDay } : {}),
    ...(sunrise ? { sunrise } : {}),
    ...(sunset ? { sunset } : {}),
    fetchedAt: finiteNumber(value.fetchedAt) ?? 0,
  };
}

function parseTemperatureUnit(value: unknown): TemperatureUnit {
  return value === "f" || value === "k" ? value : "c";
}

function parseQuote(value: unknown): QuoteSettings | undefined {
  if (!isRecord(value)) return undefined;
  const sources = Array.isArray(value.sources)
    ? value.sources.filter((source): source is QuoteSource => QUOTE_SOURCES.includes(source as QuoteSource))
    : [];
  // Older data had a separate switch and listed every source while quotes were off.
  return { sources: value.enabled === false ? [] : sources };
}

function revealValue(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

/** Schema 1 used 0 for "reveal off"; schema 2 uses 0 for fully transparent and 1 for visible. */
export function migrateSettings(settings: Settings, schema: number): Settings {
  if (schema >= 2) return settings;
  const reveal = { ...settings.reveal };
  for (const key of Object.keys(reveal) as (keyof Settings["reveal"])[]) {
    if (reveal[key] === 0) reveal[key] = 1;
  }
  return { ...settings, reveal };
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function intInRange(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function parsePeriodMinutes(value: unknown): number {
  return normalisePeriodMinutes(intInRange(value, 0, 0, MAX_PERIOD_MINUTES));
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
