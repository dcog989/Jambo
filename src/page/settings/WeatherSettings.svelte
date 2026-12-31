<script lang="ts">
import { untrack } from "svelte";
import { t } from "../../i18n";
import {
  OUTLOOK_DAYS_MAX,
  type Settings,
  WIDGET_SIZE_MAX,
  WIDGET_SIZE_MIN,
  WIDGET_SIZE_STEP,
  type WindDisplay,
  type WindUnit,
} from "../../model/types";
import { httpsUrl } from "../../model/url";
import { releaseWeatherAccess, requestWeatherAccess } from "../../platform/browser";
import { logger } from "../../platform/log";
import { geocodeCity } from "../../weather/client";
import { commitChange, type SettingsChange } from "./change";
import Legend from "./Legend.svelte";
import Radio from "./Radio.svelte";

let { settings, onchange }: { settings: Settings; onchange: SettingsChange } = $props();

let city = $state("");
let weatherError = $state<string | null>(null);
let searching = $state(false);
/** Bumped by every search and clear so an older result cannot overwrite the newest choice. */
let searchToken = 0;

function setWeather(patch: Partial<Settings["weather"]>, persist = true) {
  onchange({ ...settings, weather: { ...settings.weather, ...patch } }, persist);
}

async function submitCity(event: SubmitEvent) {
  event.preventDefault();
  weatherError = null;
  const token = ++searchToken;
  searching = true;

  try {
    if (!(await requestWeatherAccess(settings.weather.showAirQuality))) {
      if (token === searchToken) weatherError = t("weatherAccessDenied");
      return;
    }
    const place = await geocodeCity(city);
    if (token !== searchToken) return;
    setWeather({
      latitude: place.latitude,
      longitude: place.longitude,
      place: place.place,
      cached: undefined,
    });
    city = "";
  } catch (error) {
    if (token !== searchToken) return;
    logger.warn("weather", "city search failed", error);
    weatherError = error instanceof Error ? error.message : t("citySearchFailed");
    // The prompt may have granted access for a place that was never saved.
    if (settings.weather.latitude === undefined || settings.weather.longitude === undefined) {
      await releaseWeatherAccess();
    }
  } finally {
    if (token === searchToken) searching = false;
  }
}

function clearWeather() {
  searchToken += 1;
  searching = false;
  weatherError = null;
  city = "";
  setWeather({ latitude: undefined, longitude: undefined, place: undefined, cached: undefined });
}

function setWeatherUnit(event: Event) {
  const unit = (event.currentTarget as HTMLInputElement).value;
  setWeather({ unit: unit === "f" || unit === "k" ? unit : "c" });
}

function setWindDisplay(event: Event) {
  setWeather({ wind: (event.currentTarget as HTMLSelectElement).value as WindDisplay });
}

function setWindUnit(event: Event) {
  setWeather({ windUnit: (event.currentTarget as HTMLSelectElement).value as WindUnit });
}

/** Turning on air quality asks for Open-Meteo's air-quality host, once the place is known. */
async function setAirQuality(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  weatherError = null;
  if (!input.checked) {
    setWeather({ showAirQuality: false });
    return;
  }
  if (
    settings.weather.latitude !== undefined &&
    settings.weather.longitude !== undefined &&
    !(await requestWeatherAccess(true))
  ) {
    weatherError = t("airQualityAccessDenied");
    input.checked = false;
    return;
  }
  const cached = settings.weather.cached;
  // Dropping the attempt marker makes the widget fetch again with the new line.
  setWeather({
    showAirQuality: true,
    ...(cached ? { cached: { ...cached, airQuality: undefined, airQualityAt: undefined } } : {}),
  });
}

function setOutlookDays(event: Event) {
  setWeather({ outlookDays: Number((event.currentTarget as HTMLInputElement).value) }, false);
}

/** Saves the value a slider moved to on release; dragging only updates the preview. */
const commit = () => commitChange(settings, onchange);

let weatherLinkText = $state(untrack(() => settings.weather.link ?? ""));
const hasWeather = $derived(
  city.trim() !== "" ||
    settings.weather.latitude !== undefined ||
    settings.weather.longitude !== undefined ||
    settings.weather.place !== undefined ||
    settings.weather.cached !== undefined,
);

function setWeatherLink(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  weatherError = null;
  const raw = input.value.trim();
  if (!raw) {
    weatherLinkText = "";
    setWeather({ link: undefined });
    return;
  }

  const link = httpsUrl(raw);
  if (!link) {
    weatherError = t("notHttpsUrl", [raw]);
    weatherLinkText = settings.weather.link ?? "";
    return;
  }
  weatherLinkText = link;
  setWeather({ link });
}

function clearWeatherLink() {
  weatherError = null;
  weatherLinkText = "";
  setWeather({ link: undefined });
}
</script>

<fieldset>
  <Legend title={t("weather")} hint={t("weatherHint")} />
  <form class="search" onsubmit={submitCity}>
    <div class="field-group">
      <input
        bind:value={city}
        placeholder={settings.weather.place ?? t("city")}
        aria-label={t("cityForWeather")}
        autocomplete="off"
      >
      <button
        type="button"
        class="field-clear"
        onclick={clearWeather}
        disabled={!hasWeather}
        aria-label={t("clearWeather")}
        title={t("clearWeather")}
      >
        ×
      </button>
    </div>
    <button type="submit" disabled={searching}>{t("search")}</button>
  </form>
  <div class="rows">
    <label class="row">
      <span>{t("airQuality")}</span>
      <input type="checkbox" checked={settings.weather.showAirQuality} onchange={setAirQuality}>
    </label>
    <label class="row">
      <span>{t("dayLength")}</span>
      <input
        type="checkbox"
        checked={settings.weather.showDayLength}
        disabled={!settings.weather.showSunTimes}
        onchange={(event) => setWeather({ showDayLength: (event.currentTarget as HTMLInputElement).checked })}
      >
    </label>
    <label class="row">
      <span>{t("hourlyForecast")}</span>
      <input
        type="checkbox"
        checked={settings.weather.showHourly}
        onchange={(event) => setWeather({ showHourly: (event.currentTarget as HTMLInputElement).checked })}
      >
    </label>
    <label class="row">
      <span>{t("showLocation")}</span>
      <input
        type="checkbox"
        checked={settings.weather.showPlace}
        onchange={(event) => setWeather({ showPlace: (event.currentTarget as HTMLInputElement).checked })}
      >
    </label>
    <label class="row">
      <span>{t("moonriseMoonset")}</span>
      <input
        type="checkbox"
        checked={settings.weather.showMoon}
        onchange={(event) => setWeather({ showMoon: (event.currentTarget as HTMLInputElement).checked })}
      >
    </label>
    <label class="row">
      <span>{t("sunAngle")}</span>
      <input
        type="checkbox"
        checked={settings.weather.showSunAngle}
        onchange={(event) => setWeather({ showSunAngle: (event.currentTarget as HTMLInputElement).checked })}
      >
    </label>
    <label class="row">
      <span>{t("sunriseSunset")}</span>
      <input
        type="checkbox"
        checked={settings.weather.showSunTimes}
        onchange={(event) => setWeather({ showSunTimes: (event.currentTarget as HTMLInputElement).checked })}
      >
    </label>
    <label class="row">
      <span>{t("weatherExtras")}</span>
      <input
        type="checkbox"
        checked={settings.weather.showExtras}
        onchange={(event) => setWeather({ showExtras: (event.currentTarget as HTMLInputElement).checked })}
      >
    </label>
  </div>
  <div class="row">
    <span>{t("temperature")}</span>
    <span class="checks" role="radiogroup" aria-label={t("temperature")}>
      <Radio name="weather-unit" value="c" label="°C" checked={settings.weather.unit === "c"} change={setWeatherUnit} />
      <Radio name="weather-unit" value="f" label="°F" checked={settings.weather.unit === "f"} change={setWeatherUnit} />
      <Radio name="weather-unit" value="k" label="K" checked={settings.weather.unit === "k"} change={setWeatherUnit} />
    </span>
  </div>
  <div class="rows">
    <label class="row">
      <span>{t("windSpeed")}</span>
      <select value={settings.weather.wind} onchange={setWindDisplay}>
        <option value="off">{t("windOff")}</option>
        <option value="strong">{t("windStrong")}</option>
        <option value="always">{t("windAlways")}</option>
      </select>
    </label>
    <label class="row">
      <span>{t("windUnit")}</span>
      <select value={settings.weather.windUnit} onchange={setWindUnit}>
        <option value="auto">{t("windAuto")}</option>
        <option value="kmh">km/h</option>
        <option value="mph">mph</option>
        <option value="ms">m/s</option>
        <option value="kn">kn</option>
      </select>
    </label>
  </div>
  <label class="row">
    <span>{t("outlookDays")}</span>
    <input
      id="weather-outlook"
      type="range"
      min="0"
      max={OUTLOOK_DAYS_MAX}
      step="1"
      value={settings.weather.outlookDays}
      aria-label={t("outlookDays")}
      oninput={setOutlookDays}
      onchange={commit}
    >
    <output for="weather-outlook">{settings.weather.outlookDays || t("none")}</output>
  </label>
  <div class="row">
    <label for="weather-link">{t("weatherLink")}</label>
    <div class="field-group">
      <input
        id="weather-link"
        type="url"
        inputmode="url"
        placeholder="https://…"
        bind:value={weatherLinkText}
        onchange={setWeatherLink}
      >
      <button
        type="button"
        class="field-clear"
        onclick={clearWeatherLink}
        disabled={!weatherLinkText.trim()}
        aria-label={t("clearWeatherLink")}
        title={t("clearWeatherLink")}
      >
        ×
      </button>
    </div>
  </div>
  <label class="row">
    <span>{t("size")}</span>
    <input
      id="weather-size"
      type="range"
      min={WIDGET_SIZE_MIN}
      max={WIDGET_SIZE_MAX}
      step={WIDGET_SIZE_STEP}
      value={settings.weather.size}
      aria-label={t("size")}
      oninput={(event) => setWeather({ size: Number((event.currentTarget as HTMLInputElement).value) }, false)}
      onchange={commit}
    >
    <output for="weather-size">{Math.round(settings.weather.size * 100)}%</output>
  </label>
  {#if weatherError}
    <p class="error" role="alert">{weatherError}</p>
  {/if}
</fieldset>
