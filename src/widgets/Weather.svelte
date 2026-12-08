<script lang="ts">
import { parseHex, widgetStyle } from "../contrast/apca";
import { t } from "../i18n";
import { OUTLOOK_DAYS_MAX, type WeatherSettings } from "../model/types";
import { logger } from "../platform/log";
import { sunAngles } from "../scene/solar";
import {
  describeCode,
  fetchWeather,
  formatAngle,
  formatAstroTime,
  formatDayLength,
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

const LAST_ATTEMPT_KEY = "jambo.weather.lastAttempt";
/** Settles a slider drag into a single catch-up request. */
const OUTLOOK_CATCH_UP_MS = 400;
const MINUTE_MS = 60_000;
/** Below this difference the perceived temperature adds nothing to the reading. */
const FEELS_LIKE_DELTA_C = 2;

/** A page load counts as a manual poll, so the first visible run bypasses the interval. */
let polledOnLoad = false;

let {
  settings,
  background,
  hour12,
  onupdate,
}: {
  settings: WeatherSettings;
  background: string;
  hour12: boolean;
  onupdate: (next: WeatherSettings) => void;
} = $props();

let now = $state(new Date());

const style = $derived(widgetStyle(parseHex(background), 60));
const source = $derived(
  settings.latitude !== undefined && settings.longitude !== undefined
    ? `https://open-meteo.com/en/docs?latitude=${settings.latitude}&longitude=${settings.longitude}&timezone=auto`
    : "https://open-meteo.com/en/docs",
);
const href = $derived(settings.link ?? source);
const outlook = $derived(
  settings.outlookDays > 0 ? (settings.cached?.daily?.slice(0, settings.outlookDays) ?? []) : [],
);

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

/** UV, rain chance and gusts, in the order a glance wants them. */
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

/** The first two outlook rows read better as relative days than as weekdays. */
function outlookLabel(date: string, index: number): string {
  if (index === 0) return t("today");
  if (index === 1) return t("tomorrow");
  return formatWeekday(date);
}

function readLastAttempt(latitude: number, longitude: number): number {
  try {
    const raw = globalThis.localStorage?.getItem(LAST_ATTEMPT_KEY);
    if (!raw) return 0;
    const separator = raw.lastIndexOf("|");
    if (separator < 0 || raw.slice(0, separator) !== `${latitude},${longitude}`) return 0;
    const value = Number(raw.slice(separator + 1));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function rememberAttempt(latitude: number, longitude: number): void {
  try {
    globalThis.localStorage?.setItem(LAST_ATTEMPT_KEY, `${latitude},${longitude}|${Date.now()}`);
  } catch {
    return;
  }
}

async function refresh(force = false) {
  const { latitude, longitude } = settings;
  if (latitude === undefined || longitude === undefined) return;
  if (document.visibilityState !== "visible") return;
  if (!force && !requestDue(readLastAttempt(latitude, longitude), Date.now(), pollInterval(latitude, longitude))) {
    return;
  }

  rememberAttempt(latitude, longitude);

  try {
    const cached = await fetchWeather(latitude, longitude, OUTLOOK_DAYS_MAX);
    // A location change during the request makes this reading obsolete.
    if (settings.latitude !== latitude || settings.longitude !== longitude) return;
    onupdate({ ...settings, cached });
  } catch (error) {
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
    if (!polledOnLoad) {
      polledOnLoad = true;
      void refresh(true);
      return;
    }
    if (
      needsRefresh(
        settings.cached,
        {
          sunTimes: settings.showSunTimes,
          moon: settings.showMoon,
          dayLength: settings.showDayLength,
          extras: settings.showExtras,
          outlookDays: settings.outlookDays,
        },
        interval,
      )
    ) {
      refresh();
    }
  };
  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      refreshIfMissing();
      start();
    } else {
      stop();
    }
  };

  if (document.visibilityState === "visible") {
    refreshIfMissing();
    start();
  }
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    stop();
    document.removeEventListener("visibilitychange", onVisibility);
  };
});

/**
 * Asking for more outlook days than the cache holds is a direct response to the
 * user, so it bypasses the request interval; the debounce collapses a slider drag.
 */
$effect(() => {
  const days = settings.outlookDays;
  const cachedDays = settings.cached?.daily?.length ?? 0;
  if (days <= cachedDays) return;
  const timer = setTimeout(() => void refresh(true), OUTLOOK_CATCH_UP_MS);
  return () => clearTimeout(timer);
});

/** The sun angle creeps, so refreshing it once a minute keeps it current. */ $effect(() => {
  if (!settings.showSunAngle) return;

  const update = () => (now = new Date());
  update();
  const timer = setInterval(update, MINUTE_MS);
  const onVisibility = () => {
    if (document.visibilityState === "visible") update();
  };
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisibility);
  };
});
</script>

{#if settings.cached && settings.latitude !== undefined && settings.longitude !== undefined}
  <a class="weather fade-in" {href} rel="noreferrer" title="Open-Meteo" {style}>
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
    {#if outlook.length > 0}
      <span class="outlook">
        {#each outlook as day, index (day.date)}
          <span class="day">
            <span class="weekday">{outlookLabel(day.date, index)}</span>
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
    {#if settings.showSunTimes}
      {@const sunrise = formatAstroTime(settings.cached.sunrise, hour12)}
      {@const sunset = formatAstroTime(settings.cached.sunset, hour12)}
      {#if sunrise || sunset}
        <span class="detail">
          <svg class="sun-icon" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="3" />
            <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5 13 13M13 3l-1.5 1.5M4.5 11.5 3 13" />
          </svg>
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
        <svg class="sun-icon" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="3" />
          <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.5 1.5M11.5 11.5 13 13M13 3l-1.5 1.5M4.5 11.5 3 13" />
        </svg>
        <svg class="angle-icon" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 13h12M2 13 12 3M7.5 13a5.5 5.5 0 0 0-1.6-3.9" />
        </svg>
        {sunAngle}
      </span>
    {/if}
    {#if settings.showMoon}
      {@const moonrise = formatAstroTime(settings.cached.moonrise, hour12)}
      {@const moonset = formatAstroTime(settings.cached.moonset, hour12)}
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
{/if}

<style>
.weather {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: end;
  /* rem, not em: the outer padding must stay on the page inset when the widget is magnified. */
  padding: 0.75rem 0.75rem 0;
  border-radius: 0.75em;
  font-size: calc(1rem * var(--weather-size, 1));
  text-align: right;
  text-decoration: none;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  opacity: var(--reveal-weather, 1);
  transform-origin: var(--widgets-origin, right bottom);
  transition:
    opacity var(--fade-duration) ease,
    color var(--fade-duration) ease,
    background-color var(--fade-duration) ease,
    transform var(--hover-duration) ease;
}

.weather:hover,
.weather:focus-within {
  opacity: max(0.9, var(--reveal-weather, 1));
  transform: scale(1.15);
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

.day {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.4em;
}

.weekday {
  min-width: 2.4em;
  text-align: right;
  opacity: 0.8;
}

.range {
  font-variant-numeric: tabular-nums;
}

@media (prefers-reduced-motion: reduce) {
  .weather {
    transition: none;
  }
}
</style>
