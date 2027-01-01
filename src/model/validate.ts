import { t } from "../i18n";
import { isSvgMarkup } from "./iconImage";
import { MAX_PERIOD_MINUTES, normalisePeriodMinutes } from "./period";
import {
  type AirQuality,
  type Alignment,
  type Background,
  type Backup,
  BEDTIME_END_DEFAULT,
  BEDTIME_LAST_MINUTE,
  BEDTIME_START_DEFAULT,
  type BedtimeSettings,
  type Board,
  CLOCK_FACES,
  CLOCK_SECONDS,
  type ClockFace,
  type ClockSeconds,
  type ClockSettings,
  DAILY_SOURCES,
  DATE_FORMATS,
  type DailyForecast,
  type DailyImage,
  type DailyImageCredit,
  type DailySource,
  type DateFormat,
  DEFAULT_ACCENT,
  DEFAULT_UI_COLOR,
  defaultSettings,
  EFFECTS,
  type Effect,
  GROUP_WIDTH_MAX,
  GROUP_WIDTH_MIN,
  type Group,
  HORIZONTAL_ALIGNMENTS,
  HOURLY_HOURS,
  type HorizontalAlignment,
  type HourlyForecast,
  ICON_COLUMNS_MAX,
  ICON_COLUMNS_MIN,
  ICON_SIZE_MAX,
  ICON_SIZE_MIN,
  ICON_SVG_MAX_BYTES,
  type Link,
  OUTLOOK_DAYS_MAX,
  PROFILE_IDS,
  type Profiles,
  QUOTE_SOURCES,
  type QuoteSettings,
  type QuoteSource,
  SCHEMA_VERSION,
  type SearchSettings,
  type Settings,
  SORT_MODES,
  type SortMode,
  type TemperatureUnit,
  VERTICAL_ALIGNMENTS,
  type VerticalAlignment,
  WALLPAPER_BLUR_MAX,
  WALLPAPER_DIM_MAX,
  WALLPAPER_GRAYSCALE_MAX,
  type WallpaperEffects,
  type WeatherCache,
  type WeatherSettings,
  WIDGET_SIZE_MAX,
  WIDGET_SIZE_MIN,
  WIND_DISPLAYS,
  WIND_UNITS,
  type WindDisplay,
  type WindUnit,
} from "./types";
import { httpsUrl, InvalidLinkError, normaliseHref, titleFromHref } from "./url";
import { compact, isRecord } from "./value";

const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const HOUR_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
/** Ids reach HTML attributes and a CSS anchor name; keep them to the app's UUID alphabet. */
const ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;
/** Firefox bookmark folder ids are short GUID strings; Chrome uses numeric ids. */
const BOOKMARK_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function bookmarkFolderId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const id = value.trim();
  return BOOKMARK_ID_PATTERN.test(id) ? id : undefined;
}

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
    alignment: parseAlignment(raw.alignment),
    sort: SORT_MODES.includes(raw.sort as SortMode) ? (raw.sort as SortMode) : "manual",
    bookmarkFolder: bookmarkFolderId(raw.bookmarkFolder) ?? "",
    bookmarkElidePaths: raw.bookmarkElidePaths === true,
    showIcons: raw.showIcons === true,
    showLinkCount: raw.showLinkCount !== false,
    // The icon grid owns the whole icon, so a stored prefix only applies to the text layout.
    showIconPrefix: raw.showIcons !== true && raw.showIconPrefix === true,
    iconSize: clamp(raw.iconSize, ICON_SIZE_MIN, ICON_SIZE_MAX, defaults.iconSize),
    iconColumns: intInRange(raw.iconColumns, defaults.iconColumns, ICON_COLUMNS_MIN, ICON_COLUMNS_MAX),
    groupWidth: intInRange(raw.groupWidth, defaults.groupWidth, GROUP_WIDTH_MIN, GROUP_WIDTH_MAX),
    accent: typeof raw.accent === "string" && COLOR_PATTERN.test(raw.accent) ? raw.accent : DEFAULT_ACCENT,
    uiColor: parseColour(raw.uiColor) ?? DEFAULT_UI_COLOR,
    bedtime: parseBedtime(raw.bedtime),
    // Stored as "duckduckgo" before schema 2.
    iconSource: raw.iconSource === "remote" || raw.iconSource === "duckduckgo" ? "remote" : "monogram",
    debugLog: raw.debugLog === true,
    reveal: {
      groups: clamp(reveal.groups, 0, 1, 1),
      clock: clamp(reveal.clock, 0, 1, 1),
      weather: clamp(reveal.weather, 0, 1, 1),
      settings: clamp(reveal.settings, 0, 1, 1),
      settingsPanel: clamp(reveal.settingsPanel, 0, 1, 1),
      quote: clamp(reveal.quote, 0, 1, 1),
      search: clamp(reveal.search, 0, 1, 1),
    },
    background: parseBackground(raw.background, defaults.background),
    effect: parseEffect(raw.effect),
    clock: parseClock(raw.clock, defaults.clock),
    weather: parseWeather(raw.weather, defaults.weather),
    quote: parseQuote(raw.quote, defaults.quote),
    search: parseSearch(raw.search, defaults.search),
  };
}

export function parseLink(raw: unknown): Link {
  if (!isRecord(raw)) throw new InvalidDataError(t("errorLinkObject"));

  const input = typeof raw.href === "string" ? raw.href : "";
  const rawTitle = typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : undefined;

  let href: string;
  try {
    href = normaliseHref(input);
  } catch (error) {
    if (error instanceof InvalidLinkError) {
      throw new InvalidDataError(t("errorLinkUnsupported", [rawTitle || input || t("untitledLink")]));
    }
    throw error;
  }

  const icon = customIcon(raw.icon);
  const title = rawTitle ?? titleFromHref(href);
  return { id: validId(raw.id), title: title || href, href, ...(icon ? { icon } : {}) };
}

/** Keeps pasted icons that are SVG and within the size cap; anything else falls back to a fetched icon. */
function customIcon(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const svg = value.trim();
  if (!isSvgMarkup(svg)) return undefined;
  return new Blob([svg]).size <= ICON_SVG_MAX_BYTES ? svg : undefined;
}

function parseGroup(raw: unknown): Group {
  if (!isRecord(raw)) throw new InvalidDataError(t("errorGroupObject"));
  if (raw.links !== undefined && !Array.isArray(raw.links)) {
    throw new InvalidDataError(t("errorGroupLinks"));
  }

  const folderId = bookmarkFolderId(raw.bookmarkFolderId);
  return {
    id: validId(raw.id),
    name: nonEmptyString(raw.name)?.trim() ?? t("untitled"),
    links: Array.isArray(raw.links) ? raw.links.map(parseLink) : [],
    ...(folderId ? { bookmarkFolderId: folderId } : {}),
  };
}

export function parseBoard(raw: unknown): Board {
  if (!isRecord(raw) || !Array.isArray(raw.groups)) {
    throw new InvalidDataError(t("errorBoardGroups"));
  }

  // Keyed lists and usage lookups need unique ids; repair duplicates from a hand-edited file.
  const groupIds = new Set<string>();
  const linkIds = new Set<string>();
  const groups: Group[] = [];
  for (const rawGroup of raw.groups) {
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

  const settings = parseSettings(raw.settings);
  const profiles = parseProfiles(raw.profiles);
  const board = parseBoard(raw.board);

  return { app: "jambo", schema: SCHEMA_VERSION, settings, profiles, board };
}

/** Snapshots that are not objects are skipped; saving over one is an explicit user action. */
export function parseProfiles(value: unknown): Profiles {
  if (!isRecord(value)) return {};

  const profiles: Profiles = {};
  for (const id of PROFILE_IDS) {
    const entry = value[id];
    if (!isRecord(entry)) continue;
    // Profiles saved before schema 3 store the settings object itself and carry no board.
    if (!isRecord(entry.settings)) {
      profiles[id] = { settings: parseSettings(entry) };
      continue;
    }
    const board = parseProfileBoard(entry.board);
    profiles[id] = { settings: parseSettings(entry.settings), ...(board ? { board } : {}) };
  }
  return profiles;
}

/** A malformed board drops the board, keeping the profile's settings. */
function parseProfileBoard(value: unknown): Board | undefined {
  if (value === undefined) return undefined;
  try {
    return parseBoard(value);
  } catch {
    return undefined;
  }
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

  return { horizontal: "left", vertical: "top" };
}

function parseBedtime(value: unknown): BedtimeSettings {
  if (!isRecord(value)) {
    return { enabled: false, start: BEDTIME_START_DEFAULT, end: BEDTIME_END_DEFAULT };
  }

  return {
    enabled: value.enabled === true,
    start: intInRange(value.start, BEDTIME_START_DEFAULT, 0, BEDTIME_LAST_MINUTE),
    end: intInRange(value.end, BEDTIME_END_DEFAULT, 0, BEDTIME_LAST_MINUTE),
  };
}

function parseBackground(value: unknown, fallback: Background): Background {
  if (!isRecord(value)) return fallback;

  if (value.type === "logo") return { type: "logo" };

  if (value.type === "diorama") return { type: "diorama" };

  if (value.type === "image") {
    if (value.source === "local") return localImage(value);
    if (DAILY_SOURCES.includes(value.source as DailySource)) {
      const cached = parseDailyImage(value.cached);
      const effects = parseWallpaperEffects(value.effects);
      return {
        type: "image",
        source: value.source as DailySource,
        ...(cached ? { cached } : {}),
        ...(effects ? { effects } : {}),
      };
    }
    if (value.source === "remote") {
      // The custom-URL background is gone; keep the image choice so a source can be picked.
      return { type: "image", source: "local", imageIds: [], periodMinutes: 0 };
    }
    // An image background without a source predates them; treat it as local.
    return localImage(value);
  }
  return fallback;
}

function localImage(value: Record<string, unknown>): Background {
  const effects = parseWallpaperEffects(value.effects);
  return {
    type: "image",
    source: "local",
    imageIds: parseImageIds(value.imageIds),
    periodMinutes: parsePeriodMinutes(value.periodMinutes),
    ...(effects ? { effects } : {}),
  };
}

function parseColour(value: unknown): string | undefined {
  return typeof value === "string" && COLOR_PATTERN.test(value) ? value : undefined;
}

function parseEffect(value: unknown): Effect {
  return EFFECTS.includes(value as Effect) ? (value as Effect) : "none";
}

function parseImageIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  for (const item of value) {
    const id = nonEmptyString(item);
    if (id) ids.add(id);
  }
  return [...ids];
}

function parseDailyImage(value: unknown): DailyImage | undefined {
  if (!isRecord(value)) return undefined;

  const url = typeof value.url === "string" ? httpsUrl(value.url) : undefined;
  const fetchedAt = finiteNumber(value.fetchedAt);
  if (!url || fetchedAt === undefined) return undefined;

  const credit = parseDailyCredit(value.credit);
  return { url, fetchedAt, ...(credit ? { credit } : {}) };
}

function parseDailyCredit(value: unknown): DailyImageCredit | undefined {
  if (!isRecord(value)) return undefined;

  const text = nonEmptyString(value.text);
  if (!text) return undefined;
  const href = typeof value.href === "string" ? httpsUrl(value.href) : undefined;
  return { text, ...(href ? { href } : {}) };
}

/** Keeps adjustments in range; an all-neutral set is not stored, so old data stays byte-identical. */
function parseWallpaperEffects(value: unknown): WallpaperEffects | undefined {
  if (!isRecord(value)) return undefined;

  const effects: WallpaperEffects = {
    dim: clamp(value.dim, 0, WALLPAPER_DIM_MAX, 0),
    blur: clamp(value.blur, 0, WALLPAPER_BLUR_MAX, 0),
    grayscale: clamp(value.grayscale, 0, WALLPAPER_GRAYSCALE_MAX, 0),
  };
  return effects.dim === 0 && effects.blur === 0 && effects.grayscale === 0 ? undefined : effects;
}

function parseClock(value: unknown, fallback: ClockSettings): ClockSettings {
  if (!isRecord(value)) return fallback;

  const zone = typeof value.secondZone === "string" ? value.secondZone.trim() : "";
  const link = typeof value.link === "string" ? httpsUrl(value.link.trim()) : undefined;
  return {
    face: CLOCK_FACES.includes(value.face as ClockFace) ? (value.face as ClockFace) : "digital",
    hour12: value.hour12 === true,
    seconds: CLOCK_SECONDS.includes(value.seconds as ClockSeconds) ? (value.seconds as ClockSeconds) : "none",
    date: parseDateFormat(value.date),
    size: clamp(value.size, WIDGET_SIZE_MIN, WIDGET_SIZE_MAX, fallback.size),
    secondZone: zone !== "" ? (timeZoneName(zone) ?? "") : "",
    ...(link ? { link } : {}),
  };
}

/** Canonical IANA zone name Intl accepts, or undefined; stored names come from typed input or an import. */
export function timeZoneName(value: string): string | undefined {
  try {
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone;
  } catch (error) {
    if (error instanceof RangeError) return undefined;
    throw error;
  }
}

/** "weekdayDayMonth" was removed; keep a date that chose it visible under the nearest remaining format. */
function parseDateFormat(value: unknown): DateFormat | "none" {
  if (value === "weekdayDayMonth") return "weekdayDay";
  return typeof value === "string" && DATE_FORMATS.includes(value as DateFormat) ? (value as DateFormat) : "none";
}

function parseWeather(value: unknown, fallback: WeatherSettings): WeatherSettings {
  if (!isRecord(value)) return fallback;

  const link = typeof value.link === "string" ? httpsUrl(value.link.trim()) : undefined;
  return {
    latitude: finiteNumber(value.latitude),
    longitude: finiteNumber(value.longitude),
    place: nonEmptyString(value.place),
    unit: parseTemperatureUnit(value.unit),
    cached: parseWeatherCache(value.cached),
    size: clamp(value.size, WIDGET_SIZE_MIN, WIDGET_SIZE_MAX, fallback.size),
    showSunTimes: value.showSunTimes === true,
    showPlace: value.showPlace !== false,
    showDayLength: value.showDayLength !== false,
    showSunAngle: value.showSunAngle === true,
    showMoon: value.showMoon !== false,
    showExtras: value.showExtras === true,
    showHourly: value.showHourly === true,
    showAirQuality: value.showAirQuality === true,
    outlookDays: intInRange(value.outlookDays, fallback.outlookDays, 0, OUTLOOK_DAYS_MAX),
    wind: WIND_DISPLAYS.includes(value.wind as WindDisplay) ? (value.wind as WindDisplay) : "strong",
    windUnit: WIND_UNITS.includes(value.windUnit as WindUnit) ? (value.windUnit as WindUnit) : "auto",
    ...(link ? { link } : {}),
  };
}

function parseWeatherCache(value: unknown): WeatherCache | undefined {
  if (!isRecord(value)) return undefined;
  const windKph = finiteNumber(value.windKph);
  const apparentC = finiteNumber(value.apparentC);
  const uvIndex = finiteNumber(value.uvIndex);
  const precipitationChance = finiteNumber(value.precipitationChance);
  const windGustKph = finiteNumber(value.windGustKph);
  const sunrise = nonEmptyString(value.sunrise);
  const sunset = nonEmptyString(value.sunset);
  const daylightSeconds = finiteNumber(value.daylightSeconds);
  const moonrise = nonEmptyString(value.moonrise);
  const moonset = nonEmptyString(value.moonset);
  const daily = parseDailyForecast(value.daily);
  const hourly = parseHourlyForecast(value.hourly);
  const airQualityAt = finiteNumber(value.airQualityAt);
  const timezone = typeof value.timezone === "string" ? timeZoneName(value.timezone) : undefined;
  return compact({
    temperatureC: finiteNumber(value.temperatureC) ?? 0,
    code: intInRange(value.code, 0, 0, 999),
    windKph: windKph !== undefined && windKph >= 0 ? windKph : undefined,
    apparentC,
    uvIndex: uvIndex !== undefined && uvIndex >= 0 ? uvIndex : undefined,
    precipitationChance:
      precipitationChance !== undefined && precipitationChance >= 0 && precipitationChance <= 100
        ? precipitationChance
        : undefined,
    windGustKph: windGustKph !== undefined && windGustKph >= 0 ? windGustKph : undefined,
    isDay: typeof value.isDay === "boolean" ? value.isDay : undefined,
    sunrise,
    sunset,
    daylightSeconds: daylightSeconds !== undefined && daylightSeconds >= 0 ? daylightSeconds : undefined,
    moonrise,
    moonset,
    daily: daily.length > 0 ? daily : undefined,
    hourly: hourly.length > 0 ? hourly : undefined,
    airQuality: parseAirQuality(value.airQuality),
    airQualityAt: airQualityAt !== undefined && airQualityAt >= 0 ? airQualityAt : undefined,
    timezone,
    fetchedAt: finiteNumber(value.fetchedAt) ?? 0,
  });
}

function parseHourlyForecast(value: unknown): HourlyForecast[] {
  if (!Array.isArray(value)) return [];

  const hours: HourlyForecast[] = [];
  for (const item of value) {
    if (hours.length >= HOURLY_HOURS) break;
    if (!isRecord(item) || typeof item.time !== "string" || !HOUR_PATTERN.test(item.time)) continue;
    const code = item.code;
    const temperatureC = finiteNumber(item.temperatureC);
    if (typeof code !== "number" || !Number.isInteger(code) || temperatureC === undefined) continue;
    hours.push({
      time: item.time,
      code,
      temperatureC,
      isDay: typeof item.isDay === "boolean" ? item.isDay : undefined,
    });
  }
  return hours;
}

function parseAirQuality(value: unknown): AirQuality | undefined {
  if (!isRecord(value)) return undefined;
  const europeanAqi = finiteNumber(value.europeanAqi);
  return europeanAqi !== undefined && europeanAqi >= 0 ? { europeanAqi } : undefined;
}

function parseDailyForecast(value: unknown): DailyForecast[] {
  if (!Array.isArray(value)) return [];

  const days: DailyForecast[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.date !== "string" || !DAY_PATTERN.test(item.date)) continue;
    const code = item.code;
    const minC = finiteNumber(item.minC);
    const maxC = finiteNumber(item.maxC);
    if (typeof code !== "number" || !Number.isInteger(code) || minC === undefined || maxC === undefined) continue;
    days.push({ date: item.date, code, minC, maxC });
  }
  return days.slice(0, OUTLOOK_DAYS_MAX);
}

function parseTemperatureUnit(value: unknown): TemperatureUnit {
  return value === "f" || value === "k" ? value : "c";
}

function parseQuote(value: unknown, fallback: QuoteSettings): QuoteSettings {
  if (!isRecord(value)) return fallback;
  const sources = Array.isArray(value.sources)
    ? value.sources.filter((source): source is QuoteSource => QUOTE_SOURCES.includes(source as QuoteSource))
    : [];
  return {
    sources,
    size: clamp(value.size, WIDGET_SIZE_MIN, WIDGET_SIZE_MAX, fallback.size),
  };
}

function parseSearch(value: unknown, fallback: SearchSettings): SearchSettings {
  if (!isRecord(value)) return fallback;

  const engine = nonEmptyString(value.engine);
  return {
    enabled: value.enabled === true,
    ...(engine ? { engine } : {}),
    size: clamp(value.size, WIDGET_SIZE_MIN, WIDGET_SIZE_MAX, fallback.size),
  };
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

/** Keeps an id that is safe in HTML and CSS; a crafted backup cannot inject declarations. */
function validId(value: unknown): string {
  const id = nonEmptyString(value);
  return id && ID_PATTERN.test(id) ? id : crypto.randomUUID();
}
