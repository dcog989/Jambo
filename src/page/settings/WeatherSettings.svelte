<script lang="ts">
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
import { requestWeatherAccess } from "../../platform/browser";
import { logger } from "../../platform/log";
import { geocodeCity } from "../../weather/client";
import Radio from "./Radio.svelte";

let { settings, onchange }: { settings: Settings; onchange: (next: Settings, persist?: boolean) => void } = $props();

let city = $state("");
let weatherError = $state<string | null>(null);
let searching = $state(false);

function setWeather(patch: Partial<Settings["weather"]>, persist = true) {
  onchange({ ...settings, weather: { ...settings.weather, ...patch } }, persist);
}

async function submitCity(event: SubmitEvent) {
  event.preventDefault();
  weatherError = null;
  searching = true;

  try {
    if (!(await requestWeatherAccess())) {
      weatherError = t("weatherAccessDenied");
      return;
    }
    const place = await geocodeCity(city);
    setWeather({
      latitude: place.latitude,
      longitude: place.longitude,
      place: place.place,
      cached: undefined,
    });
    city = "";
  } catch (error) {
    logger.warn("weather", "city search failed", error);
    weatherError = error instanceof Error ? error.message : t("citySearchFailed");
  } finally {
    searching = false;
  }
}

function clearWeather() {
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

function setOutlookDays(event: Event) {
  setWeather({ outlookDays: Number((event.currentTarget as HTMLInputElement).value) }, false);
}

function setWeatherLink(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  weatherError = null;
  const raw = input.value.trim();
  if (!raw) {
    setWeather({ link: undefined });
    return;
  }

  const link = httpsUrl(raw);
  if (!link) {
    weatherError = t("notHttpsUrl", [raw]);
    return;
  }
  input.value = link;
  setWeather({ link });
}
</script>

<fieldset>
  <legend>{t("weather")}</legend>
  <form class="search" onsubmit={submitCity}>
    <input
      bind:value={city}
      placeholder={settings.weather.place ?? t("city")}
      aria-label={t("cityForWeather")}
      autocomplete="off"
    >
    <button type="submit" disabled={searching}>{t("search")}</button>
    <button type="button" onclick={clearWeather}>{t("clearWeather")}</button>
  </form>
  <label class="row">
    <span>{t("showLocation")}</span>
    <input
      type="checkbox"
      checked={settings.weather.showPlace}
      onchange={(event) => setWeather({ showPlace: (event.currentTarget as HTMLInputElement).checked })}
    >
  </label>
  <label class="weather-link">
    <span>{t("weatherLink")}</span>
    <input
      type="url"
      inputmode="url"
      placeholder="https://…"
      value={settings.weather.link ?? ""}
      onchange={setWeatherLink}
    >
  </label>
  <div class="row">
    <span>{t("temperature")}</span>
    <span class="checks" role="radiogroup" aria-label={t("temperature")}>
      <Radio name="weather-unit" value="c" label="°C" checked={settings.weather.unit === "c"} change={setWeatherUnit} />
      <Radio name="weather-unit" value="f" label="°F" checked={settings.weather.unit === "f"} change={setWeatherUnit} />
      <Radio name="weather-unit" value="k" label="K" checked={settings.weather.unit === "k"} change={setWeatherUnit} />
    </span>
  </div>
  <label class="row">
    <span>{t("windSpeed")}</span>
    <select onchange={setWindDisplay}>
      <option value="off" selected={settings.weather.wind === "off"}>{t("windOff")}</option>
      <option value="strong" selected={settings.weather.wind === "strong"}>{t("windStrong")}</option>
      <option value="always" selected={settings.weather.wind === "always"}>{t("windAlways")}</option>
    </select>
  </label>
  <label class="row">
    <span>{t("windUnit")}</span>
    <select onchange={setWindUnit}>
      <option value="auto" selected={settings.weather.windUnit === "auto"}>{t("windAuto")}</option>
      <option value="kmh" selected={settings.weather.windUnit === "kmh"}>km/h</option>
      <option value="mph" selected={settings.weather.windUnit === "mph"}>mph</option>
      <option value="ms" selected={settings.weather.windUnit === "ms"}>m/s</option>
      <option value="kn" selected={settings.weather.windUnit === "kn"}>kn</option>
    </select>
  </label>
  <label class="row">
    <span>{t("weatherExtras")}</span>
    <input
      type="checkbox"
      checked={settings.weather.showExtras}
      onchange={(event) => setWeather({ showExtras: (event.currentTarget as HTMLInputElement).checked })}
    >
  </label>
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
      onchange={() => onchange({ ...settings })}
    >
    <output for="weather-outlook">{settings.weather.outlookDays || t("none")}</output>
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
    <span>{t("dayLength")}</span>
    <input
      type="checkbox"
      checked={settings.weather.showDayLength}
      disabled={!settings.weather.showSunTimes}
      onchange={(event) => setWeather({ showDayLength: (event.currentTarget as HTMLInputElement).checked })}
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
    <span>{t("moonriseMoonset")}</span>
    <input
      type="checkbox"
      checked={settings.weather.showMoon}
      onchange={(event) => setWeather({ showMoon: (event.currentTarget as HTMLInputElement).checked })}
    >
  </label>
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
      onchange={() => onchange({ ...settings })}
    >
    <output for="weather-size">{Math.round(settings.weather.size * 100)}%</output>
  </label>
  {#if weatherError}
    <p class="error" role="alert">{weatherError}</p>
  {/if}
</fieldset>
