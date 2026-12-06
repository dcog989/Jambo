<script lang="ts">
import { parseHex, readableForeground, rgbaCss, rgbCss } from "../contrast/apca";
import { t } from "../i18n";
import type { WeatherSettings } from "../model/types";
import { logger } from "../platform/log";
import {
  describeCode,
  fetchWeather,
  formatSunTime,
  formatTemperature,
  formatWind,
  isDaytime,
  isStale,
  isWindy,
  needsRefresh,
  REFRESH_MS,
  requestDue,
  weatherIcon,
} from "../weather/client";

const LAST_ATTEMPT_KEY = "jambo.weather.lastAttempt";

let {
  settings,
  background,
  onupdate,
}: { settings: WeatherSettings; background: string; onupdate: (next: WeatherSettings) => void } = $props();

let visible = $state(true);
/** Location and cached reading already forced; another settings edit must not refetch it. */
let forcedRefresh: string | undefined;

const readable = $derived(readableForeground(parseHex(background), 60));
const style = $derived(
  `color: ${rgbCss(readable.text)};` +
    (readable.scrim > 0 ? ` background-color: ${rgbaCss(readable.scrimColor, readable.scrim)};` : ""),
);
const source = $derived(
  settings.latitude !== undefined && settings.longitude !== undefined
    ? `https://open-meteo.com/en/docs?latitude=${settings.latitude}&longitude=${settings.longitude}&timezone=auto`
    : "https://open-meteo.com/en/docs",
);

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
  if (!force && !requestDue(readLastAttempt(latitude, longitude))) {
    if (isStale(settings.cached)) visible = false;
    return;
  }

  rememberAttempt(latitude, longitude);

  try {
    const cached = await fetchWeather(latitude, longitude);
    // A location change during the request makes this reading obsolete.
    if (settings.latitude !== latitude || settings.longitude !== longitude) return;
    visible = true;
    onupdate({ ...settings, cached });
  } catch (error) {
    logger.warn("weather", "refresh failed", error);
    if (settings.latitude === latitude && settings.longitude === longitude && isStale(settings.cached)) visible = false;
  }
}

$effect(() => {
  if (settings.latitude === undefined || settings.longitude === undefined) return;

  let timer: ReturnType<typeof setInterval> | undefined;

  const stop = () => {
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  };
  const start = () => {
    if (timer !== undefined || document.visibilityState !== "visible") return;
    timer = setInterval(refresh, REFRESH_MS);
  };
  const refreshIfMissing = () => {
    const { latitude, longitude } = settings;
    if (latitude === undefined || longitude === undefined) return;
    const attempt = `${latitude},${longitude}|${settings.cached?.fetchedAt ?? "none"}`;
    if (needsRefresh(settings.cached, settings.showSunTimes) && forcedRefresh !== attempt) {
      forcedRefresh = attempt;
      refresh(true);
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
</script>

{#if settings.cached && visible && settings.latitude !== undefined && settings.longitude !== undefined}
  <a class="weather fade-in" href={source} rel="noreferrer" title="Open-Meteo" {style}>
    <span class="reading">
      <span class="icon" aria-hidden="true">
        {weatherIcon(settings.cached.code, settings.cached.isDay ?? isDaytime())}
      </span>
      <span class="temperature">{formatTemperature(settings.cached.temperatureC, settings.unit)}</span>
    </span>
    <span class="condition">{describeCode(settings.cached.code)}</span>
    {#if settings.place}
      <span class="place">{settings.place}</span>
    {/if}
    {#if settings.showSunTimes}
      {@const sunrise = formatSunTime(settings.cached.sunrise)}
      {@const sunset = formatSunTime(settings.cached.sunset)}
      {#if sunrise && sunset}
        <span class="detail">
          <svg class="sun-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 12h12M5 12a3 3 0 0 1 6 0M8 8V2M5.5 4.5 8 2l2.5 2.5" />
          </svg>
          {sunrise}
          <span aria-hidden="true">…</span>
          <svg class="sun-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 12h12M5 12a3 3 0 0 1 6 0M8 2v6M5.5 5.5 8 8l2.5-2.5" />
          </svg>
          {sunset}
        </span>
      {/if}
    {/if}
    {#if isWindy(settings.cached.windKph)}
      <span class="detail">
        <span aria-hidden="true">🌬️</span>
        {formatWind(settings.cached.windKph, settings.unit)}
      </span>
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
  opacity: 0.75;
}

/* A flex container cannot trim its own end edge, so trim the line that sits on the inset. */
.weather > :last-child {
  text-box-trim: trim-end;
  text-box-edge: cap alphabetic;
}

.sun-icon {
  width: 1em;
  height: 1em;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
  vertical-align: -0.15em;
}

@media (prefers-reduced-motion: reduce) {
  .weather {
    transition: none;
  }
}
</style>
