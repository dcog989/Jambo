import { language, type MessageKey, t, uiLocale } from "../i18n";
import type { DailyForecast, TemperatureUnit, WeatherCache, WindUnit } from "../model/types";

export const REFRESH_MS = 60 * 60 * 1000;
const FAST_REFRESH_MS = 30 * 60 * 1000;
export const WINDY_KPH = 30;

const KELVIN_OFFSET = 273.15;

const CONDITIONS: Record<number, MessageKey> = {
  0: "weatherClear",
  1: "weatherMainlyClear",
  2: "weatherPartlyCloudy",
  3: "weatherOvercast",
  45: "weatherFog",
  48: "weatherRimeFog",
  51: "weatherLightDrizzle",
  53: "weatherDrizzle",
  55: "weatherDenseDrizzle",
  56: "weatherLightFreezingDrizzle",
  57: "weatherFreezingDrizzle",
  61: "weatherLightRain",
  63: "weatherRain",
  65: "weatherHeavyRain",
  66: "weatherLightFreezingRain",
  67: "weatherFreezingRain",
  71: "weatherLightSnow",
  73: "weatherSnow",
  75: "weatherHeavySnow",
  77: "weatherSnowGrains",
  80: "weatherLightShowers",
  81: "weatherShowers",
  82: "weatherViolentShowers",
  85: "weatherLightSnowShowers",
  86: "weatherSnowShowers",
  95: "weatherThunderstorm",
  96: "weatherThunderstormHail",
  99: "weatherThunderstormHeavyHail",
};

export type Fetcher = (url: URL) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export interface Place {
  latitude: number;
  longitude: number;
  place: string;
}

const defaultFetcher: Fetcher = (url) => fetch(url);

/** Open-Meteo returns its own region names, so common country spellings need aliases. */
const COUNTRY_ALIASES: Record<string, string[]> = {
  uk: ["gb", "united kingdom"],
  gb: ["united kingdom"],
  usa: ["us", "united states"],
  us: ["united states"],
};

const REGION_FIELDS = ["country_code", "country", "admin1", "admin2", "admin3"] as const;

/** Tokens tried as a name before the rest is read as region filters; keeps a typo'd query cheap. */
const MAX_NAME_TOKENS = 4;

/**
 * Open-Meteo matches the whole `name` against one place name, so "Topsham, Devon, UK"
 * or "Topsham UK" find nothing. Try the longest name first, then retry with the
 * trailing words treated as region filters.
 */
export async function geocodeCity(query: string, fetcher: Fetcher = defaultFetcher): Promise<Place> {
  const tokens = query.split(/[\s,]+/).filter(Boolean);

  for (let length = Math.min(tokens.length, MAX_NAME_TOKENS); length > 0; length -= 1) {
    const results = await searchPlaces(tokens.slice(0, length).join(" "), fetcher);
    const filters = tokens.slice(length);
    const match = filters.length > 0 ? results.find((candidate) => matchesRegion(candidate, filters)) : results[0];
    if (match) return toPlace(match);
  }

  throw new Error(t("noMatchingCity"));
}

async function searchPlaces(name: string, fetcher: Fetcher): Promise<unknown[]> {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", name);
  url.searchParams.set("count", "10");
  url.searchParams.set("language", language());
  url.searchParams.set("format", "json");

  const response = await fetcher(url);
  if (!response.ok) throw new Error(t("citySearchFailed"));

  const data = await response.json();
  return isRecord(data) && Array.isArray(data.results) ? data.results : [];
}

function toPlace(result: unknown): Place {
  if (
    !isRecord(result) ||
    typeof result.latitude !== "number" ||
    typeof result.longitude !== "number" ||
    typeof result.name !== "string"
  ) {
    throw new Error(t("noMatchingCity"));
  }

  const country = typeof result.country === "string" ? result.country : "";
  return {
    latitude: result.latitude,
    longitude: result.longitude,
    place: country ? `${result.name}, ${country}` : result.name,
  };
}

/** True when every filter word names a region of the candidate, e.g. Devon, UK. */
function matchesRegion(candidate: unknown, filters: string[]): boolean {
  if (!isRecord(candidate)) return false;

  const words = REGION_FIELDS.flatMap((key) => {
    const value = candidate[key];
    return typeof value === "string" ? value.toLowerCase().split(/\s+/) : [];
  });

  return filters.every((filter) => {
    const wanted = filter.toLowerCase();
    const aliases = [wanted, ...(COUNTRY_ALIASES[wanted] ?? [])];
    return aliases.some((alias) => words.includes(alias));
  });
}

export async function fetchWeather(
  latitude: number,
  longitude: number,
  outlookDays = 0,
  fetcher: Fetcher = defaultFetcher,
): Promise<WeatherCache> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set(
    "current",
    "temperature_2m,weather_code,is_day,wind_speed_10m,apparent_temperature,uv_index,wind_gusts_10m",
  );
  url.searchParams.set(
    "daily",
    "sunrise,sunset,daylight_duration,moonrise,moonset,weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  );
  url.searchParams.set("forecast_days", String(Math.max(1, outlookDays)));
  url.searchParams.set("timezone", "auto");

  const response = await fetcher(url);
  if (!response.ok) throw new Error(t("weatherRequestFailed"));

  const data = await response.json();
  const current = isRecord(data) ? data.current : undefined;
  if (!isRecord(current) || typeof current.temperature_2m !== "number" || typeof current.weather_code !== "number") {
    throw new Error(t("weatherNotUnderstood"));
  }

  const daily = isRecord(data) && isRecord(data.daily) ? data.daily : undefined;
  const sunrise = dailyString(daily, "sunrise");
  const sunset = dailyString(daily, "sunset");
  const daylightSeconds = dailyNumber(daily, "daylight_duration");
  const moonrise = dailyString(daily, "moonrise");
  const moonset = dailyString(daily, "moonset");
  const windKph = typeof current.wind_speed_10m === "number" ? current.wind_speed_10m : undefined;
  const apparentC = typeof current.apparent_temperature === "number" ? current.apparent_temperature : undefined;
  const uvIndex = typeof current.uv_index === "number" ? current.uv_index : undefined;
  const windGustKph = typeof current.wind_gusts_10m === "number" ? current.wind_gusts_10m : undefined;
  const precipitationChance = dailyNumber(daily, "precipitation_probability_max");
  const forecast = parseForecast(daily, Math.max(1, outlookDays));

  return {
    temperatureC: current.temperature_2m,
    code: current.weather_code,
    ...(windKph !== undefined ? { windKph } : {}),
    ...(apparentC !== undefined ? { apparentC } : {}),
    ...(uvIndex !== undefined ? { uvIndex } : {}),
    ...(precipitationChance !== undefined ? { precipitationChance } : {}),
    ...(windGustKph !== undefined ? { windGustKph } : {}),
    ...(typeof current.is_day === "number" ? { isDay: current.is_day === 1 } : {}),
    ...(sunrise ? { sunrise } : {}),
    ...(sunset ? { sunset } : {}),
    ...(daylightSeconds !== undefined ? { daylightSeconds } : {}),
    ...(moonrise ? { moonrise } : {}),
    ...(moonset ? { moonset } : {}),
    ...(forecast.length > 0 ? { daily: forecast } : {}),
    fetchedAt: Date.now(),
  };
}

function parseForecast(daily: Record<string, unknown> | undefined, days: number): DailyForecast[] {
  const forecast: DailyForecast[] = [];
  for (let index = 0; index < days; index += 1) {
    const date = dailyString(daily, "time", index);
    const code = dailyNumber(daily, "weather_code", index);
    const maxC = dailyNumber(daily, "temperature_2m_max", index);
    const minC = dailyNumber(daily, "temperature_2m_min", index);
    if (date && code !== undefined && maxC !== undefined && minC !== undefined) {
      forecast.push({ date, code, minC, maxC });
    }
  }
  return forecast;
}

function dailyValue(daily: Record<string, unknown> | undefined, key: string, index = 0): unknown {
  const values = daily?.[key];
  return Array.isArray(values) ? values[index] : undefined;
}

function dailyString(daily: Record<string, unknown> | undefined, key: string, index = 0): string | undefined {
  const value = dailyValue(daily, key, index);
  return typeof value === "string" ? value : undefined;
}

function dailyNumber(daily: Record<string, unknown> | undefined, key: string, index = 0): number | undefined {
  const value = dailyValue(daily, key, index);
  return typeof value === "number" ? value : undefined;
}

export function isStale(cached: WeatherCache | undefined, now = Date.now(), interval = REFRESH_MS): boolean {
  return !cached || now - cached.fetchedAt >= interval;
}

/**
 * Europe and North America get 15-minutely model data, so they are polled at
 * twice the rate; everywhere else the models update hourly.
 */
export function pollInterval(latitude: number, longitude: number): number {
  const europe = latitude >= 34 && latitude <= 72 && longitude >= -25 && longitude <= 45;
  const northAmerica = latitude >= 15 && latitude <= 75 && longitude >= -170 && longitude <= -50;
  return europe || northAmerica ? FAST_REFRESH_MS : REFRESH_MS;
}

export interface WeatherNeeds {
  sunTimes: boolean;
  moon: boolean;
  dayLength: boolean;
  extras: boolean;
  outlookDays: number;
}

/** Readings cached before the shown fields existed must be fetched again. */
export function needsRefresh(cached: WeatherCache | undefined, needs?: WeatherNeeds, interval = REFRESH_MS): boolean {
  if (isStale(cached, Date.now(), interval) || cached?.isDay === undefined) return true;
  if (needs?.sunTimes && (!cached.sunrise || !cached.sunset)) return true;
  if (needs?.dayLength && cached.daylightSeconds === undefined) return true;
  // A day without a moonrise has no moonset either, so both missing marks a cache from before moon data.
  if (needs?.moon && cached.moonrise === undefined && cached.moonset === undefined) return true;
  // All four missing marks a cache from before the extra readings; one missing may be unavailable for a location.
  if (
    needs?.extras &&
    cached.apparentC === undefined &&
    cached.uvIndex === undefined &&
    cached.precipitationChance === undefined &&
    cached.windGustKph === undefined
  ) {
    return true;
  }
  if (needs && needs.outlookDays > 0 && (cached.daily?.length ?? 0) < needs.outlookDays) return true;
  return false;
}

/** Best-effort day/night fallback while a legacy reading is being refreshed. */
export function isDaytime(now = new Date()): boolean {
  const hour = now.getHours();
  return hour >= 6 && hour < 21;
}

/** At most one request per interval, including failed attempts. */
export function requestDue(lastAttempt: number, now = Date.now(), interval = REFRESH_MS): boolean {
  return now - lastAttempt >= interval;
}

export function describeCode(code: number): string {
  return t(CONDITIONS[code] ?? "weatherUnknown");
}

export function weatherIcon(code: number, isDay = true): string {
  if (code === 0) return isDay ? "☀️" : "🌙";
  if (code === 1) return isDay ? "🌤️" : "🌙";
  if (code === 2) return isDay ? "⛅" : "☁️";
  if (code === 3) return "☁️";
  if (code === 45 || code === 48) return "🌫️";
  if (code >= 51 && code <= 57) return "🌦️";
  if (code >= 61 && code <= 67) return "🌧️";
  if (code >= 71 && code <= 77) return "🌨️";
  if (code >= 80 && code <= 82) return "🌧️";
  if (code === 85 || code === 86) return "🌨️";
  if (code >= 95) return "⛈️";
  return "❔";
}

export function isWindy(kph: number | undefined): kph is number {
  return kph !== undefined && kph >= WINDY_KPH;
}

const WIND_SUFFIXES: Record<Exclude<WindUnit, "auto">, string> = {
  kmh: "km/h",
  mph: "mph",
  ms: "m/s",
  kn: "kn",
};

/** Wind speed in the chosen unit; auto follows the temperature unit's measurement system. */
export function formatWind(
  kph: number | undefined,
  unit: WindUnit,
  temperatureUnit: TemperatureUnit,
  locale = uiLocale(),
): string | undefined {
  if (kph === undefined) return undefined;

  const resolved = unit === "auto" ? (temperatureUnit === "f" ? "mph" : "kmh") : unit;
  const factor = resolved === "mph" ? 0.621371 : resolved === "ms" ? 1 / 3.6 : resolved === "kn" ? 0.539957 : 1;
  const suffix = WIND_SUFFIXES[resolved];
  const digits = resolved === "ms" ? 1 : 0;
  return `${formatNumber(kph * factor, locale, digits)} ${suffix}`;
}

/** Daylight length as hours and minutes, e.g. 9h 42m. */
export function formatDayLength(seconds: number, locale = uiLocale()): string {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hour = new Intl.NumberFormat(locale, { style: "unit", unit: "hour", unitDisplay: "narrow" }).format(hours);
  const minute = new Intl.NumberFormat(locale, { style: "unit", unit: "minute", unitDisplay: "narrow" }).format(
    minutes,
  );
  if (hours === 0) return minute;
  if (minutes === 0) return hour;
  return `${hour} ${minute}`;
}

/** Whole-degree angle, e.g. 45°, in the locale's digits. */
export function formatAngle(degrees: number, locale = uiLocale()): string {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(degrees)}°`;
}

/** Formats Open-Meteo's local wall-clock time without shifting it to the browser's timezone. */
export function formatAstroTime(value: string | undefined, hour12: boolean, locale = uiLocale()): string | undefined {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  // Open-Meteo reports 00:00 for both sun times on days without sunrise or sunset.
  if (!match || (match[4] === "00" && match[5] === "00")) return undefined;

  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5])),
  );
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12, timeZone: "UTC" }).format(date);
}

/** Short weekday for an outlook date, in the location's calendar. */
export function formatWeekday(date: string, locale = uiLocale()): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(parsed);
}

export function formatTemperature(celsius: number, unit: TemperatureUnit, locale = uiLocale()): string {
  const suffix = unit === "k" ? "K" : `°${unit.toUpperCase()}`;
  return `${formatNumber(toTemperature(celsius, unit), locale)}${suffix}`;
}

/** Temperature without the scale, for compact high/low pairs. */
export function formatTemperatureShort(celsius: number, unit: TemperatureUnit, locale = uiLocale()): string {
  const suffix = unit === "k" ? "K" : "°";
  return `${formatNumber(toTemperature(celsius, unit), locale)}${suffix}`;
}

function toTemperature(celsius: number, unit: TemperatureUnit): number {
  return unit === "f" ? (celsius * 9) / 5 + 32 : unit === "k" ? celsius + KELVIN_OFFSET : celsius;
}

function formatNumber(value: number, locale: string, maximumFractionDigits = 0): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits }).format(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
