export const SCHEMA_VERSION = 4;

export const HORIZONTAL_ALIGNMENTS = ["left", "centre", "right"] as const;
export type HorizontalAlignment = (typeof HORIZONTAL_ALIGNMENTS)[number];

export const VERTICAL_ALIGNMENTS = ["top", "centre", "bottom"] as const;
export type VerticalAlignment = (typeof VERTICAL_ALIGNMENTS)[number];

export interface Alignment {
  horizontal: HorizontalAlignment;
  vertical: VerticalAlignment;
}

/** Dropdown order: system, ISO, numbers, short names, long names, year progress. */
export const DATE_FORMATS = [
  "system",
  "iso",
  "numericDmy",
  "numericDmyDot",
  "numericDmSlash",
  "numericDmDot",
  "numericMdy",
  "dmy",
  "mdy",
  "weekday",
  "dayMonth",
  "dayMonthYear",
  "monthDay",
  "monthDayYear",
  "long",
  "weekdayDay",
  "dayOfYear",
  "daysLeft",
] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

export const CLOCK_FACES = ["none", "analog", "analog24", "digital", "led", "neon", "text"] as const;
export type ClockFace = (typeof CLOCK_FACES)[number];

export const CLOCK_SECONDS = ["none", "tick", "sweep"] as const;
export type ClockSeconds = (typeof CLOCK_SECONDS)[number];

export const SORT_MODES = ["manual", "alpha", "most", "recent"] as const;
export type SortMode = (typeof SORT_MODES)[number];

export const EFFECTS = [
  "bubbles",
  "dust",
  "embers",
  "fireworks",
  "fog",
  "leaves",
  "matrix",
  "none",
  "rain",
  "snow",
  "spotlights",
  "starfield",
] as const;
export type Effect = (typeof EFFECTS)[number];

export const QUOTE_SOURCES = [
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
] as const;
export type QuoteSource = (typeof QUOTE_SOURCES)[number];

export type IconSource = "monogram" | "remote";

export type TemperatureUnit = "c" | "f" | "k";

export const ICON_SIZE_MIN = 1.5;
export const ICON_SIZE_MAX = 6;
export const ICON_SIZE_STEP = 0.25;

export const ICON_COLUMNS_MIN = 1;
export const ICON_COLUMNS_MAX = 8;

export const GROUP_WIDTH_MIN = 18;
export const GROUP_WIDTH_MAX = 40;
export const GROUP_WIDTH_STEP = 1;

/** Cap on a link's pasted SVG icon; large enough for any icon, small enough for the stored board. */
export const ICON_SVG_MAX_BYTES = 5 * 1024;

export const WIDGET_SIZE_MIN = 0.5;
export const WIDGET_SIZE_MAX = 3;
export const WIDGET_SIZE_STEP = 0.1;

/** Services whose picture changes on its own. */
export const DAILY_SOURCES = ["bing", "earth", "epic", "wikimedia", "hubble", "webb", "noirlab"] as const;
export type DailySource = (typeof DAILY_SOURCES)[number];

export interface DailyImageCredit {
  text: string;
  href?: string;
}

/** A service's picture, kept so it is fetched a few times a day rather than on every render. */
export interface DailyImage {
  url: string;
  /** Attribution; only Wikimedia requires it. */
  credit?: DailyImageCredit;
  fetchedAt: number;
}

/** Picture adjustments applied before a wallpaper is shown and sampled. */
export interface WallpaperEffects {
  /** Black scrim over the picture, 0–1. */
  dim: number;
  /** CSS blur radius in px. */
  blur: number;
  /** Desaturation, 0–1. */
  grayscale: number;
}

export const WALLPAPER_DIM_MAX = 1;
export const WALLPAPER_BLUR_MAX = 24;
export const WALLPAPER_GRAYSCALE_MAX = 1;
export const WALLPAPER_DIM_STEP = 0.05;
export const WALLPAPER_BLUR_STEP = 1;
export const WALLPAPER_GRAYSCALE_STEP = 0.05;

/** Neutral adjustments; also what a background without any parses to. */
const NO_WALLPAPER_EFFECTS: WallpaperEffects = { dim: 0, blur: 0, grayscale: 0 };

export interface LocalImageBackground {
  type: "image";
  source: "local";
  imageIds: string[];
  periodMinutes: number;
  effects?: WallpaperEffects;
}

export interface DailyBackground {
  type: "image";
  source: DailySource;
  cached?: DailyImage;
  effects?: WallpaperEffects;
}

export type Background =
  { type: "none" } | { type: "logo" } | { type: "diorama" } | LocalImageBackground | DailyBackground;

/** The picture's adjustments; only image backgrounds can carry any. */
export function wallpaperEffects(background: Background): WallpaperEffects {
  return background.type === "image" ? (background.effects ?? NO_WALLPAPER_EFFECTS) : NO_WALLPAPER_EFFECTS;
}

export interface RevealSettings {
  /** Group card and its links, so a group fades as one block. */
  groups: number;
  clock: number;
  weather: number;
  settings: number;
  settingsPanel: number;
  quote: number;
  search: number;
}

export interface ClockSettings {
  face: ClockFace;
  hour12: boolean;
  seconds: ClockSeconds;
  /** Shown date format, or "none" for no date. */
  date: DateFormat | "none";
  size: number;
  /** A second time under the clock in this IANA zone; empty hides it. */
  secondZone: string;
  /** HTTPS page opened when the clock is clicked; absent leaves it unlinked. */
  link?: string;
}

export interface WeatherCache {
  temperatureC: number;
  code: number;
  windKph?: number;
  /** Perceived temperature combining wind, humidity and sun, in °C. */
  apparentC?: number;
  /** Current UV index. */
  uvIndex?: number;
  /** Chance of precipitation today, percent. */
  precipitationChance?: number;
  /** Gust speed at the reading, km/h. */
  windGustKph?: number;
  isDay?: boolean;
  sunrise?: string;
  sunset?: string;
  /** Daylight length for the location's day, in seconds. */
  daylightSeconds?: number;
  moonrise?: string;
  moonset?: string;
  /** Today first, one entry per requested outlook day. */
  daily?: DailyForecast[];
  /** The next hours from the reading, starting at the current local hour. */
  hourly?: HourlyForecast[];
  airQuality?: AirQuality;
  /** When air quality was last attempted, so a place without coverage is not polled again. */
  airQualityAt?: number;
  /** Location's IANA timezone from Open-Meteo, for local day labels. */
  timezone?: string;
  fetchedAt: number;
}

export interface HourlyForecast {
  /** Open-Meteo's local wall-clock time, YYYY-MM-DDTHH:MM. */
  time: string;
  code: number;
  temperatureC: number;
  isDay?: boolean;
}

/** European AQI, the index Open-Meteo reports for every covered place. */
export interface AirQuality {
  europeanAqi: number;
}

export interface DailyForecast {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  code: number;
  minC: number;
  maxC: number;
}

export type WindDisplay = "off" | "strong" | "always";
export type WindUnit = "auto" | "kmh" | "mph" | "ms" | "kn";

export const WIND_DISPLAYS = ["off", "strong", "always"] as const;
export const WIND_UNITS = ["auto", "kmh", "mph", "ms", "kn"] as const;
export const OUTLOOK_DAYS_MAX = 7;
export const OUTLOOK_DAYS_DEFAULT = 3;
/** Hours kept in the cached strip; enough for a glance without bloating the stored reading. */
export const HOURLY_HOURS = 6;

export interface WeatherSettings {
  latitude?: number;
  longitude?: number;
  place?: string;
  unit: TemperatureUnit;
  cached?: WeatherCache;
  size: number;
  showSunTimes: boolean;
  /** Off hides the place name; the location still drives the reading. */
  showPlace: boolean;
  /** HTTPS page opened when the widget is clicked; absent opens Open-Meteo. */
  link?: string;
  showDayLength: boolean;
  /** Degrees above the horizon now and at the day's highest. */
  showSunAngle: boolean;
  showMoon: boolean;
  /** UV, rain chance, and gusts line. */
  showExtras: boolean;
  /** The next hours under the current reading. */
  showHourly: boolean;
  /** European AQI from Open-Meteo's air-quality service. */
  showAirQuality: boolean;
  outlookDays: number;
  wind: WindDisplay;
  windUnit: WindUnit;
}

export interface QuoteSettings {
  sources: QuoteSource[];
  size: number;
}

export interface SearchSettings {
  enabled: boolean;
  /** Name of an installed Firefox search engine; absent uses the browser default (always on Chrome). */
  engine?: string;
  size: number;
}

export const BEDTIME_START_DEFAULT = 22 * 60;
export const BEDTIME_END_DEFAULT = 7 * 60;
/** Last minute of the day a time input can store. */
export const BEDTIME_LAST_MINUTE = 23 * 60 + 59;

/** Night-time view: a warm, dimmed page between two local wall-clock times. */
export interface BedtimeSettings {
  enabled: boolean;
  /** Minutes after local midnight. */
  start: number;
  /** Minutes after local midnight; below `start` wraps past midnight. */
  end: number;
}

export interface Settings {
  alignment: Alignment;
  sort: SortMode;
  /** Bookmark folder id mirrored onto the board; empty when live sync is off. */
  bookmarkFolder: string;
  /** Name synced groups with just the folder name instead of its bookmark path. */
  bookmarkElidePaths: boolean;
  showIcons: boolean;
  /** Show each group's link count in its card header. */
  showLinkCount: boolean;
  /** A small icon before each title in the text layout; off whenever `showIcons` is on. */
  showIconPrefix: boolean;
  iconSize: number;
  /** Cap on icons per row in icon view. */
  iconColumns: number;
  /** Cap on a group card's width in title view, in rem. */
  groupWidth: number;
  /** Accent colour for link text, focus rings and native controls. */
  accent: string;
  /** Page background; every UI surface, border and text colour derives from it. */
  uiColor: string;
  /** Warm, dimmed view during the night schedule. */
  bedtime: BedtimeSettings;
  iconSource: IconSource;
  debugLog: boolean;
  reveal: RevealSettings;
  background: Background;
  effect: Effect;
  clock: ClockSettings;
  weather: WeatherSettings;
  quote: QuoteSettings;
  search: SearchSettings;
}

export const PROFILE_IDS = [1, 2, 3, 4] as const;
export type ProfileId = (typeof PROFILE_IDS)[number];

/** A saved page. `board` is absent in profiles saved before boards were kept. */
export interface Profile {
  settings: Settings;
  board?: Board;
}

/** Saved page snapshots, one per numbered page button. */
export type Profiles = Partial<Record<ProfileId, Profile>>;

export interface Link {
  id: string;
  title: string;
  href: string;
  /** Pasted SVG markup, at most ICON_SVG_MAX_BYTES, shown instead of a fetched icon. */
  icon?: string;
}

export interface LinkUsage {
  visits: number;
  lastUsed: number;
}

export type UsageMap = Record<string, LinkUsage | undefined>;

export interface Group {
  id: string;
  name: string;
  links: Link[];
  /** Bookmark folder this group mirrors; synced groups are read-only. */
  bookmarkFolderId?: string;
}

export function isSyncedGroup(group: Group): boolean {
  return group.bookmarkFolderId !== undefined;
}

export interface Board {
  groups: Group[];
}

export interface Backup {
  app: "jambo";
  schema: number;
  settings: Settings;
  /** Saved page snapshots; absent in files written before profiles were exported. */
  profiles: Profiles;
  board: Board;
}

/** Warm near-black, so the default page's dust fairies read well. */
export const DEFAULT_UI_COLOR = "#2a1815";
export const DEFAULT_ACCENT = "#fc7e00";

export function defaultSettings(): Settings {
  return {
    alignment: { horizontal: "left", vertical: "top" },
    sort: "manual",
    bookmarkFolder: "",
    bookmarkElidePaths: false,
    showIcons: false,
    showLinkCount: true,
    showIconPrefix: false,
    iconSize: 2,
    iconColumns: 4,
    groupWidth: 22,
    accent: DEFAULT_ACCENT,
    uiColor: DEFAULT_UI_COLOR,
    bedtime: { enabled: false, start: BEDTIME_START_DEFAULT, end: BEDTIME_END_DEFAULT },
    iconSource: "monogram",
    debugLog: false,
    reveal: { groups: 1, clock: 1, weather: 1, settings: 1, settingsPanel: 1, quote: 1, search: 1 },
    background: { type: "none" },
    effect: "none",
    clock: { face: "digital", hour12: false, seconds: "none", date: "none", size: 1, secondZone: "" },
    weather: {
      unit: "c",
      size: 1,
      showSunTimes: false,
      showPlace: true,
      showDayLength: true,
      showSunAngle: false,
      showMoon: true,
      showExtras: false,
      showHourly: false,
      showAirQuality: false,
      outlookDays: OUTLOOK_DAYS_DEFAULT,
      wind: "strong",
      windUnit: "auto",
    },
    quote: { sources: [], size: 1 },
    search: { enabled: false, size: 1 },
  };
}

export function emptyBoard(): Board {
  return { groups: [] };
}
