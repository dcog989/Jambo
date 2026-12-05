import { language, type MessageKey, plural, t, uiLocale } from "../i18n";
import type { TemperatureUnit, WeatherCache } from "../model/types";

export const REFRESH_MS = 15 * 60 * 1000;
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
  url.searchParams.set("current", "temperature_2m,weather_code,is_day,wind_speed_10m");
  url.searchParams.set("daily", "sunrise,sunset");
  url.searchParams.set("forecast_days", "1");
  url.searchParams.set("timezone", "auto");

  const response = await fetcher(url);
  if (!response.ok) throw new Error(t("weatherRequestFailed"));

  const data = await response.json();
  const current = isRecord(data) ? data.current : undefined;
  if (!isRecord(current) || typeof current.temperature_2m !== "number" || typeof current.weather_code !== "number") {
    throw new Error(t("weatherNotUnderstood"));
  }

  const daily = isRecord(data) && isRecord(data.daily) ? data.daily : undefined;
  const sunrise = daily && Array.isArray(daily.sunrise) ? daily.sunrise[0] : undefined;
  const sunset = daily && Array.isArray(daily.sunset) ? daily.sunset[0] : undefined;
  const windKph = typeof current.wind_speed_10m === "number" ? current.wind_speed_10m : undefined;

  return {
    temperatureC: current.temperature_2m,
    code: current.weather_code,
    ...(windKph !== undefined ? { windKph } : {}),
    ...(typeof current.is_day === "number" ? { isDay: current.is_day === 1 } : {}),
    ...(typeof sunrise === "string" ? { sunrise } : {}),
    ...(typeof sunset === "string" ? { sunset } : {}),
    fetchedAt: Date.now(),
  };
}

export function isStale(cached: WeatherCache | undefined, now = Date.now(), interval = REFRESH_MS): boolean {
  return !cached || now - cached.fetchedAt >= interval;
}

/** Readings cached before day/night or sun times existed must be fetched again. */
export function needsRefresh(cached: WeatherCache | undefined, requireSunTimes = false): boolean {
  return (
    isStale(cached) ||
    cached?.isDay === undefined ||
    (requireSunTimes && (!cached.sunrise || !cached.sunset))
  );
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

export function formatWind(kph: number | undefined, unit: TemperatureUnit, locale = uiLocale()): string | undefined {
  if (kph === undefined) return undefined;
  const value = unit === "f" ? kph * 0.621371 : kph;
  const suffix = unit === "f" ? "mph" : "km/h";
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)} ${suffix}`;
}

/** Formats Open-Meteo's local wall-clock time without shifting it to the browser's timezone. */
export function formatSunTime(value: string | undefined, locale = uiLocale()): string | undefined {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return undefined;

  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5])),
  );
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(date);
}

export function formatTemperature(celsius: number, unit: TemperatureUnit, locale = uiLocale()): string {
  const value = unit === "f" ? (celsius * 9) / 5 + 32 : unit === "k" ? celsius + KELVIN_OFFSET : celsius;
  const suffix = unit === "k" ? "K" : `°${unit.toUpperCase()}`;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)}${suffix}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
