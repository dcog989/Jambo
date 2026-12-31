<script lang="ts">
import { parseHex, widgetStyle } from "../contrast/apca";
import { t } from "../i18n";
import { OUTLOOK_DAYS_MAX, type WeatherSettings } from "../model/types";
import { LOCAL_KEYS, readLocal, writeLocal } from "../platform/local";
import { logger } from "../platform/log";
import { onVisibilityChange } from "../platform/visibility";
import { sunAngles } from "../scene/solar";
import { describeAirQuality, fetchAirQuality } from "../weather/air";
import {
  describeCode,
  fetchWeather,
  formatAngle,
  formatAstroTime,
  formatDayLength,
  formatHour,
  formatTemperature,
  formatTemperatureShort,
  formatWeekday,
  formatWind,
  isDaytime,
  isWindy,
  needsRefresh,
  pollInterval,
  requestDue,
  weatherIcon,
} from "../weather/client";

const LAST_ATTEMPT_KEY = LOCAL_KEYS.weatherLastAttempt;
const MINUTE_MS = 60_000;
/** Below this difference the perceived temperature adds nothing to the reading. */
const FEELS_LIKE_DELTA_C = 2;

let {
  settings,
  background,
  hour12,
  onupdate,
}: {
  settings: WeatherSettings;
  background: string | null;
  hour12: boolean;
  onupdate: (next: WeatherSettings) => void;
} = $props();

let now = $state(new Date());
/** Set by a failed request so the widget can say why it has no reading. */
let failed = $state(false);

const style = $derived(background ? widgetStyle(parseHex(background)) : "");
const source = $derived(
  settings.latitude !== undefined && settings.longitude !== undefined
    ? `https://open-meteo.com/en/docs?latitude=${settings.latitude}&longitude=${settings.longitude}&timezone=auto`
    : "https://open-meteo.com/en/docs",
);
const href = $derived(settings.link ?? source);
const outlook = $derived(
  settings.outlookDays > 0 ? (settings.cached?.daily?.slice(0, settings.outlookDays) ?? []) : [],
);
const hourly = $derived(settings.showHourly ? (settings.cached?.hourly ?? []) : []);
const airQuality = $derived(settings.showAirQuality ? settings.cached?.airQuality : undefined);

/** Sun elevation now and at its highest today, in whole degrees. */
const sunAngle = $derived.by(() => {
  const { latitude, longitude } = settings;
  if (!settings.showSunAngle || latitude === undefined || longitude === undefined) return undefined;
  const { elevation, highest } = sunAngles(latitude, longitude, now);
  return `${formatAngle(elevation)} / ${formatAngle(highest)}`;
});

/** Shown only when the perceived temperature differs enough to mean something. */
const feelsLike = $derived.by(() => {
  const cached = settings.cached;
  if (!cached || cached.apparentC === undefined) return undefined;
  if (Math.abs(cached.apparentC - cached.temperatureC) < FEELS_LIKE_DELTA_C) return undefined;
  return formatTemperature(cached.apparentC, settings.unit);
});

/** UV, rain chance, and gusts, in the order a glance wants them. */
const extras = $derived.by(() => {
  const cached = settings.cached;
  if (!settings.showExtras || !cached) return [];
  const parts: string[] = [];
  if (cached.uvIndex !== undefined) parts.push(t("uvIndex", [String(Math.round(cached.uvIndex))]));
  if (cached.precipitationChance !== undefined) {
    parts.push(t("rainChance", [String(Math.round(cached.precipitationChance))]));
  }
  if (cached.windGustKph !== undefined) {
    const gust = formatWind(cached.windGustKph, settings.windUnit, settings.unit);
    if (gust) parts.push(t("gusts", [gust]));
  }
  return parts;
});

function readLastAttempt(latitude: number, longitude: number): number {
  const raw = readLocal(LAST_ATTEMPT_KEY);
  if (!raw) return 0;
  const separator = raw.lastIndexOf("|");
  if (separator < 0 || raw.slice(0, separator) !== `${latitude},${longitude}`) return 0;
  const value = Number(raw.slice(separator + 1));
  return Number.isFinite(value) ? value : 0;
}

function rememberAttempt(latitude: number, longitude: number): void {
  writeLocal(LAST_ATTEMPT_KEY, `${latitude},${longitude}|${Date.now()}`);
}

async function refresh(force = false) {
  const { latitude, longitude } = settings;
  if (latitude === undefined || longitude === undefined) return;
  if (document.visibilityState !== "visible") return;
  // A missing reading is a direct need, so it is not throttled by an earlier attempt for the same place.
  if (
    !force &&
    settings.cached &&
    !requestDue(readLastAttempt(latitude, longitude), Date.now(), pollInterval(latitude, longitude))
  ) {
    return;
  }

  rememberAttempt(latitude, longitude);

  try {
    const [cached, airQuality] = await Promise.all([
      fetchWeather(latitude, longitude, OUTLOOK_DAYS_MAX),
      settings.showAirQuality
        ? fetchAirQuality(latitude, longitude).catch((error) => {
            logger.warn("weather", "air quality refresh failed", error);
            return undefined;
          })
        : undefined,
    ]);
    // A location change during the request makes this reading obsolete.
    if (settings.latitude !== latitude || settings.longitude !== longitude) return;
    failed = false;
    const air = settings.showAirQuality ? { airQuality, airQualityAt: Date.now() } : {};
    onupdate({ ...settings, cached: { ...cached, ...air } });
  } catch (error) {
    failed = true;
    logger.warn("weather", "refresh failed", error);
  }
}

$effect(() => {
  const { latitude, longitude } = settings;
  if (latitude === undefined || longitude === undefined) return;
  const interval = pollInterval(latitude, longitude);

  let timer: ReturnType<typeof setInterval> | undefined;

  const stop = () => {
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  };
  const start = () => {
    if (timer !== undefined || document.visibilityState !== "visible") return;
    // The interval is the polling cadence; the request throttle only guards event-driven refreshes.
    timer = setInterval(() => void refresh(true), interval);
  };
  const refreshIfMissing = () => {
    if (
      needsRefresh(
        settings.cached,
        {
          sunTimes: settings.showSunTimes,
          moon: settings.showMoon,
          dayLength: settings.showDayLength,
          extras: settings.showExtras,
          hourly: settings.showHourly,
          airQuality: settings.showAirQuality,
          outlookDays: settings.outlookDays,
        },
        interval,
      )
    ) {
      // A newly shown field is a direct need, so bypass the attempt throttle.
      refresh(true);
    }
  };
  const stopVisibility = onVisibilityChange((visible) => {
    if (visible) {
      refreshIfMissing();
      start();
    } else {
      stop();
    }
  });

  if (document.visibilityState === "visible") {
    refreshIfMissing();
    start();
  }

  return () => {
    stop();
    stopVisibility();
  };
});

/** The sun angle creeps, so refreshing it once a minute keeps it current while visible. */
$effect(() => {
  if (!settings.showSunAngle) return;

  let timer: ReturnType<typeof setInterval> | undefined;
  const update = () => (now = new Date());
  const start = () => {
    if (timer !== undefined) return;
    update();
    timer = setInterval(update, MINUTE_MS);
  };
  const stop = () => {
    if (timer === undefined) return;
    clearInterval(timer);
    timer = undefined;
  };
  const stopVisibility = onVisibilityChange((visible) => (visible ? start() : stop()));

  if (document.visibilityState === "visible") start();

  return () => {
    stop();
    stopVisibility();
  };
});
</script>

{#snippet sunIcon()}
  <svg class="sun-icon" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="3" />
    <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5 13 13M13 3l-1.5 1.5M4.5 11.5 3 13" />
  </svg>
{/snippet}

{#if settings.cached && settings.latitude !== undefined && settings.longitude !== undefined}
  <a class="widget weather" {href} rel="noreferrer" title="Open-Meteo" {style}>
    <span class="reading">
      <span class="icon" aria-hidden="true">
        {weatherIcon(settings.cached.code, settings.cached.isDay ?? isDaytime())}
      </span>
      <span class="temperature">{formatTemperature(settings.cached.temperatureC, settings.unit)}</span>
    </span>
    <span class="condition">
      {describeCode(settings.cached.code)}
      {#if feelsLike}
        <span class="separator" aria-hidden="true">·</span>{feelsLike}
      {/if}
    </span>
    {#if settings.showPlace && settings.place}
      <span class="place">{settings.place}</span>
    {/if}
    {#if hourly.length > 0}
      <span class="hourly" role="group" aria-label={t("hourlyForecast")}>
        {#each hourly as hour (hour.time)}
          <span class="hour">
            <span class="hour-time">{formatHour(hour.time, hour12)}</span>
            <span class="hour-icon" aria-hidden="true">{weatherIcon(hour.code, hour.isDay ?? true)}</span>
            <span class="hour-temperature">{formatTemperatureShort(hour.temperatureC, settings.unit)}</span>
          </span>
        {/each}
      </span>
    {/if}
    {#if outlook.length > 0}
      <span class="outlook">
        {#each outlook as day (day.date)}
          <span class="day">
            <span class="weekday">{formatWeekday(day.date, undefined, new Date(), settings.cached.timezone)}</span>
            <span class="day-icon" aria-hidden="true">{weatherIcon(day.code)}</span>
            <span class="range">
              {formatTemperatureShort(day.maxC, settings.unit)} / {formatTemperatureShort(day.minC, settings.unit)}
            </span>
          </span>
        {/each}
      </span>
    {/if}
    {#if settings.wind !== "off" && settings.cached.windKph !== undefined}
      {#if settings.wind === "always" || isWindy(settings.cached.windKph)}
        <span class="detail">
          <svg class="wind-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 6h9.5a2 2 0 1 0-2-2M2 10h6.5a2 2 0 1 1-2 2" />
          </svg>
          {formatWind(settings.cached.windKph, settings.windUnit, settings.unit)}
        </span>
      {/if}
    {/if}
    {#if extras.length > 0}
      <span class="detail">
        {#each extras as extra, index (extra)}
          {#if index > 0}
            <span class="separator" aria-hidden="true">·</span>
          {/if}
          {extra}
        {/each}
      </span>
    {/if}
    {#if airQuality}
      <span class="detail" title={t("airQualityTitle")}>
        {t("airQualityReading", [String(Math.round(airQuality.europeanAqi))])}
        <span class="separator" aria-hidden="true">·</span>
        {describeAirQuality(airQuality.europeanAqi)}
      </span>
    {/if}
    {#if settings.showSunTimes}
      {const sunrise = $derived(formatAstroTime(settings.cached.sunrise, hour12))}
      {const sunset = $derived(formatAstroTime(settings.cached.sunset, hour12))}
      {#if sunrise || sunset}
        <span class="detail">
          {@render sunIcon()}
          {#if sunrise}
            <span aria-hidden="true">↑</span>{sunrise}
          {/if}
          {#if sunrise && sunset}
            <span aria-hidden="true">…</span>
          {/if}
          {#if sunset}
            <span aria-hidden="true">↓</span>{sunset}
          {/if}
          {#if settings.showDayLength && settings.cached.daylightSeconds !== undefined}
            <span class="separator" aria-hidden="true">·</span>
            {formatDayLength(settings.cached.daylightSeconds)}
          {/if}
        </span>
      {/if}
    {/if}
    {#if sunAngle}
      <span class="detail" title={t("sunAngleTitle")}>
        {@render sunIcon()}
        <svg class="angle-icon" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 13h12M2 13 12 3M7.5 13a5.5 5.5 0 0 0-1.6-3.9" />
        </svg>
        {sunAngle}
      </span>
    {/if}
    {#if settings.showMoon}
      {const moonrise = $derived(formatAstroTime(settings.cached.moonrise, hour12))}
      {const moonset = $derived(formatAstroTime(settings.cached.moonset, hour12))}
      {#if moonrise || moonset}
        <span class="detail">
          <svg class="moon-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M9 2a6 6 0 1 0 5 9A5 5 0 0 1 9 2Z" />
          </svg>
          {#if moonrise}
            <span aria-hidden="true">↑</span>{moonrise}
          {/if}
          {#if moonrise && moonset}
            <span aria-hidden="true">…</span>
          {/if}
          {#if moonset}
            <span aria-hidden="true">↓</span>{moonset}
          {/if}
        </span>
      {/if}
    {/if}
  </a>
{:else if failed && settings.latitude !== undefined && settings.longitude !== undefined}
  <span class="widget weather" {style}>
    <span class="condition">{t("weatherUnavailable")}</span>
  </span>
{/if}

<style>
.weather {
  --reveal: var(--reveal-weather, 1);
  --widget-size: var(--weather-size, 1);
  display: flex;
  flex-direction: column;
  align-items: end;
  text-decoration: none;
}

.reading {
  display: flex;
  align-items: center;
  gap: 0.35em;
}

.icon {
  font-size: 1.3em;
  line-height: 1;
}

.temperature {
  font-size: 1.5em;
  font-weight: 300;
  line-height: 1.1;
}

.condition {
  font-size: 0.85em;
}

.place,
.detail {
  font-size: 0.7em;
}

/* A flex container cannot trim its own end edge, so trim the line that sits on the inset. */
.weather > :last-child {
  text-box-trim: trim-end;
  text-box-edge: cap alphabetic;
}

.sun-icon,
.moon-icon,
.wind-icon,
.angle-icon {
  width: 1em;
  height: 1em;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  vertical-align: -0.15em;
}

.separator {
  padding: 0 0.15em;
  opacity: 0.6;
}

.outlook {
  display: grid;
  gap: 0.15em;
  margin-top: 0.25em;
  font-size: 0.7em;
}

.hourly {
  display: flex;
  flex-wrap: wrap;
  justify-content: end;
  gap: 0.6em;
  margin-top: 0.25em;
  font-size: 0.7em;
}

.hour {
  display: grid;
  justify-items: center;
  gap: 0.1em;
}

.hour-time,
.hour-temperature {
  font-variant-numeric: tabular-nums;
}

.day {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.4em;
}

.weekday {
  min-width: 2.9em;
  text-align: right;
}

.range {
  font-variant-numeric: tabular-nums;
}
</style>
