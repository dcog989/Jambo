import { language, type MessageKey, plural, t, uiLocale } from "../i18n";
import type { TemperatureUnit, WeatherCache } from "../model/types";

export const REFRESH_MS = 15 * 60 * 1000;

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

export async function geocodeCity(query: string, fetcher: Fetcher = defaultFetcher): Promise<Place> {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", query.trim());
  url.searchParams.set("count", "1");
  url.searchParams.set("language", language());
  url.searchParams.set("format", "json");

  const response = await fetcher(url);
  if (!response.ok) throw new Error(t("citySearchFailed"));

  const data = await response.json();
  const result = isRecord(data) && Array.isArray(data.results) ? data.results[0] : undefined;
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

export async function fetchWeather(
  latitude: number,
  longitude: number,
  fetcher: Fetcher = defaultFetcher,
): Promise<WeatherCache> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("current", "temperature_2m,weather_code");

  const response = await fetcher(url);
  if (!response.ok) throw new Error(t("weatherRequestFailed"));

  const data = await response.json();
  const current = isRecord(data) ? data.current : undefined;
  if (!isRecord(current) || typeof current.temperature_2m !== "number" || typeof current.weather_code !== "number") {
    throw new Error(t("weatherNotUnderstood"));
  }

  return { temperatureC: current.temperature_2m, code: current.weather_code, fetchedAt: Date.now() };
}

export function isStale(cached: WeatherCache | undefined, now = Date.now(), interval = REFRESH_MS): boolean {
  return !cached || now - cached.fetchedAt >= interval;
}

/** At most one request per interval, including failed attempts. */
export function requestDue(lastAttempt: number, now = Date.now(), interval = REFRESH_MS): boolean {
  return now - lastAttempt >= interval;
}

/** Human-readable age of a cached reading. */
export function formatAge(fetchedAt: number, now = Date.now()): string {
  const minutes = Math.floor(Math.max(0, now - fetchedAt) / 60_000);
  if (minutes < 1) return t("ageJustNow");
  if (minutes < 60) return plural("ageMinutes", minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return plural("ageHours", hours);
  return plural("ageDays", Math.floor(hours / 24));
}

export function describeCode(code: number): string {
  return t(CONDITIONS[code] ?? "weatherUnknown");
}

export function formatTemperature(celsius: number, unit: TemperatureUnit, locale = uiLocale()): string {
  const value = unit === "f" ? (celsius * 9) / 5 + 32 : unit === "k" ? celsius + KELVIN_OFFSET : celsius;
  const suffix = unit === "k" ? "K" : `°${unit.toUpperCase()}`;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)}${suffix}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
