<script lang="ts">
import { untrack } from "svelte";
import { type MessageKey, t, uiLocale } from "../../i18n";
import {
  CLOCK_FACES,
  type ClockFace,
  type ClockSeconds,
  type ClockSettings,
  DATE_FORMATS,
  type DateFormat,
  QUOTE_SOURCES,
  type QuoteSettings,
  type QuoteSource,
  type Settings,
  WIDGET_SIZE_MAX,
  WIDGET_SIZE_MIN,
  WIDGET_SIZE_STEP,
} from "../../model/types";
import { httpsUrl } from "../../model/url";
import { timeZoneName } from "../../model/validate";
import type { SearchEngine } from "../../search/engines";
import { formatDate } from "../../widgets/format";
import { commitChange, type SettingsChange } from "./change";
import Legend from "./Legend.svelte";
import Radio from "./Radio.svelte";
import WeatherSettings from "./WeatherSettings.svelte";

const QUOTE_LABELS: Record<QuoteSource, MessageKey> = {
  bible: "quoteBible",
  drama: "quoteDrama",
  eastern: "quoteEastern",
  persian: "quotePersian",
  poetry: "quotePoetry",
  proverbs: "quoteProverbs",
  quran: "quoteQuran",
  science: "quoteScience",
  stoics: "quoteStoics",
  tao: "quoteTao",
  transcendental: "quoteTranscendental",
  wisdom: "quoteWisdom",
};

const QUOTE_OPTIONS = QUOTE_SOURCES.map((value) => ({ value, label: QUOTE_LABELS[value] })).sort((left, right) =>
  t(left.label).localeCompare(t(right.label), uiLocale(), { sensitivity: "base" }),
);

const CLOCK_FACE_LABELS: Record<ClockFace, MessageKey> = {
  none: "none",
  analog: "analog",
  analog24: "analog24",
  digital: "digital",
  led: "digitalLed",
  neon: "digitalNeon",
  text: "text",
};

/** Face options by their visible names; None stays first. */
const CLOCK_FACE_OPTIONS = CLOCK_FACES.filter((face) => face !== "none")
  .map((face) => ({ face, label: t(CLOCK_FACE_LABELS[face]) }))
  .sort((left, right) => left.label.localeCompare(right.label, uiLocale(), { sensitivity: "base" }));

/** The browser's own zone list, which the datalist filters as the user types. */
const TIME_ZONES = Intl.supportedValuesOf("timeZone");

let {
  settings,
  onchange,
  previewDate,
  engines,
}: {
  settings: Settings;
  onchange: SettingsChange;
  previewDate: Date;
  engines: SearchEngine[];
} = $props();

function dateFormatLabel(value: DateFormat): string {
  return value === "system" ? t("dateFormatSystem") : formatDate(previewDate, value, uiLocale());
}

function setClock<K extends keyof ClockSettings>(key: K, value: ClockSettings[K], persist = true) {
  onchange({ ...settings, clock: { ...settings.clock, [key]: value } }, persist);
}

function setClockFace(event: Event) {
  setClock("face", (event.currentTarget as HTMLSelectElement).value as ClockFace);
}

function setDateFormat(event: Event) {
  setClock("date", (event.currentTarget as HTMLSelectElement).value as DateFormat | "none");
}

function setTimeFormat(event: Event) {
  setClock("hour12", (event.currentTarget as HTMLInputElement).value === "12");
}

function setClockSeconds(event: Event) {
  setClock("seconds", (event.currentTarget as HTMLInputElement).value as ClockSeconds);
}

/** An empty field means none; any name Intl resolves becomes the stored canonical zone. */
function resolveZone(text: string): string | undefined {
  const value = text.trim();
  return value === "" ? "" : timeZoneName(value);
}

function onZoneInput(event: Event) {
  zoneQuery = (event.currentTarget as HTMLInputElement).value;
  const zone = resolveZone(zoneQuery);
  // Partial text stays local while the browser filters the list; a complete name applies at once.
  if (zone === undefined) return;
  zoneError = null;
  if (zone !== settings.clock.secondZone) setClock("secondZone", zone);
}

function onZoneChange() {
  const zone = resolveZone(zoneQuery);
  if (zone === undefined) {
    zoneError = t("unknownTimezone");
    zoneQuery = settings.clock.secondZone;
    return;
  }
  zoneError = null;
  zoneQuery = zone;
  if (zone !== settings.clock.secondZone) setClock("secondZone", zone);
}

function clearZone() {
  zoneQuery = "";
  zoneError = null;
  if (settings.clock.secondZone !== "") setClock("secondZone", "");
}

let clockError = $state<string | null>(null);
let clockLinkText = $state(untrack(() => settings.clock.link ?? ""));

function setClockLink(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  clockError = null;
  const raw = input.value.trim();
  if (!raw) {
    clockLinkText = "";
    setClock("link", undefined);
    return;
  }

  const link = httpsUrl(raw);
  if (!link) {
    clockError = t("notHttpsUrl", [raw]);
    clockLinkText = settings.clock.link ?? "";
    return;
  }
  clockLinkText = link;
  setClock("link", link);
}

function clearClockLink() {
  clockError = null;
  clockLinkText = "";
  setClock("link", undefined);
}

function setQuote(patch: Partial<QuoteSettings>) {
  onchange({ ...settings, quote: { ...settings.quote, ...patch } });
}

function setQuoteSize(event: Event) {
  const size = Number((event.currentTarget as HTMLInputElement).value);
  onchange({ ...settings, quote: { ...settings.quote, size } }, false);
}

function toggleQuoteSource(source: QuoteSource) {
  const sources = settings.quote.sources.includes(source)
    ? settings.quote.sources.filter((value) => value !== source)
    : [...settings.quote.sources, source];
  setQuote({ sources });
}

function setSearchMode(event: Event) {
  const value = (event.currentTarget as HTMLSelectElement).value;
  const next = { ...settings.search };
  if (value === "none") {
    next.enabled = false;
    delete next.engine;
  } else if (value === "default") {
    next.enabled = true;
    delete next.engine;
  } else {
    next.enabled = true;
    next.engine = value;
  }
  onchange({ ...settings, search: next });
}

function setSearchSize(event: Event) {
  const size = Number((event.currentTarget as HTMLInputElement).value);
  onchange({ ...settings, search: { ...settings.search, size } }, false);
}

/** Saves the value a slider moved to on release; dragging only updates the preview. */
const commit = () => commitChange(settings, onchange);

/** Engine options by name; the browser's default engine sorts with the rest. */
const engineOptions = $derived(
  [...engines].sort((left, right) => left.name.localeCompare(right.name, uiLocale(), { sensitivity: "base" })),
);
/** Chrome only offers its default engine, so a stored Firefox engine name has no effect there. */
const hasEngines = $derived(engineOptions.length > 0);
const searchMode = $derived(
  !settings.search.enabled ? "none" : hasEngines && settings.search.engine ? settings.search.engine : "default",
);
/** Date options by their visible sample; a newer locale or preview day re-sorts them. */
const dateFormats = $derived(
  DATE_FORMATS.map((format) => ({ format, label: dateFormatLabel(format) })).sort((left, right) =>
    left.label.localeCompare(right.label, uiLocale(), { sensitivity: "base" }),
  ),
);
/** The zone text being typed; the clock follows as soon as the text names a zone. */
let zoneQuery = $state(untrack(() => settings.clock.secondZone));
let zoneError = $state<string | null>(null);
</script>

<style>
.zone-field {
  display: flex;
  align-items: stretch;
}

.zone-field .zone-input {
  border-start-end-radius: 0;
  border-end-end-radius: 0;
}
</style>

<fieldset>
  <Legend title={t("clock")} hint={t("clockHint")} />
  <label class="row">
    <span>{t("clockFace")}</span>
    <select value={settings.clock.face} onchange={setClockFace}>
      <option value="none">{t("none")}</option>
      {#each CLOCK_FACE_OPTIONS as option (option.face)}
        <option value={option.face}>{option.label}</option>
      {/each}
    </select>
  </label>
  <div class="rows">
    <div class="row">
      <span>{t("timeFormat")}</span>
      <span class="checks" role="radiogroup" aria-label={t("timeFormat")}>
        <Radio
          name="time-format"
          value="24"
          label={t("hour24")}
          checked={!settings.clock.hour12}
          change={setTimeFormat}
        />
        <Radio
          name="time-format"
          value="12"
          label={t("hour12")}
          checked={settings.clock.hour12}
          change={setTimeFormat}
        />
      </span>
    </div>
    <div class="row">
      <span>{t("seconds")}</span>
      <span class="checks" role="radiogroup" aria-label={t("seconds")}>
        <Radio
          name="clock-seconds"
          value="none"
          label={t("none")}
          checked={settings.clock.seconds === "none"}
          change={setClockSeconds}
          disabled={settings.clock.face === "none" || settings.clock.face === "text"}
        />
        <Radio
          name="clock-seconds"
          value="tick"
          label={t("tick")}
          checked={settings.clock.seconds === "tick"}
          change={setClockSeconds}
          disabled={settings.clock.face === "none" || settings.clock.face === "text"}
        />
        <Radio
          name="clock-seconds"
          value="sweep"
          label={t("sweep")}
          checked={settings.clock.seconds === "sweep"}
          change={setClockSeconds}
          disabled={settings.clock.face === "none" || settings.clock.face === "text"}
        />
      </span>
    </div>
  </div>
  <label class="row">
    <span>{t("date")}</span>
    <select value={settings.clock.date} onchange={setDateFormat}>
      <option value="none">{t("none")}</option>
      {#each dateFormats as option (option.format)}
        <option value={option.format}>{option.label}</option>
      {/each}
    </select>
  </label>
  <div class="row">
    <label for="second-clock-zone">{t("secondClock")}</label>
    <div class="zone-field">
      <input
        id="second-clock-zone"
        class="zone-input"
        list="clock-zones"
        value={zoneQuery}
        placeholder={t("searchTimezones")}
        spellcheck="false"
        autocomplete="off"
        oninput={onZoneInput}
        onchange={onZoneChange}
      >
      <button
        type="button"
        class="field-clear"
        onclick={clearZone}
        disabled={!zoneQuery}
        aria-label={t("clearSecondClock")}
        title={t("clearSecondClock")}
      >
        ×
      </button>
    </div>
  </div>
  <datalist id="clock-zones">
    {#each TIME_ZONES as zone (zone)}
      <option value={zone}></option>
    {/each}
  </datalist>
  {#if zoneError}
    <p class="error" role="alert">{zoneError}</p>
  {/if}
  <div class="row">
    <label for="clock-link">{t("clockLink")}</label>
    <div class="field-group">
      <input
        id="clock-link"
        type="url"
        inputmode="url"
        placeholder="https://…"
        bind:value={clockLinkText}
        onchange={setClockLink}
      >
      <button
        type="button"
        class="field-clear"
        onclick={clearClockLink}
        disabled={!clockLinkText.trim()}
        aria-label={t("clearClockLink")}
        title={t("clearClockLink")}
      >
        ×
      </button>
    </div>
  </div>
  {#if clockError}
    <p class="error" role="alert">{clockError}</p>
  {/if}
  <label class="row">
    <span>{t("size")}</span>
    <input
      id="clock-size"
      type="range"
      min={WIDGET_SIZE_MIN}
      max={WIDGET_SIZE_MAX}
      step={WIDGET_SIZE_STEP}
      value={settings.clock.size}
      aria-label={t("size")}
      oninput={(event) => setClock("size", Number((event.currentTarget as HTMLInputElement).value), false)}
      onchange={commit}
    >
    <output for="clock-size">{Math.round(settings.clock.size * 100)}%</output>
  </label>
</fieldset>

<WeatherSettings {settings} {onchange} />

<fieldset>
  <Legend title={t("search")} hint={t("searchHint")} />
  <label class="row">
    <span>{t("searchEngine")}</span>
    <select value={searchMode} onchange={setSearchMode}>
      <option value="none">{t("none")}</option>
      <option value="default">{t("defaultSearchEngine")}</option>
      {#if
        hasEngines &&
        settings.search.engine &&
        !engineOptions.some((engine) => engine.name === settings.search.engine)
      }
        <option value={settings.search.engine}>{settings.search.engine}</option>
      {/if}
      {#each engineOptions as engine (engine.name)}
        <option value={engine.name}>{engine.name}</option>
      {/each}
    </select>
  </label>
  <label class="row">
    <span>{t("size")}</span>
    <input
      id="search-size"
      type="range"
      min={WIDGET_SIZE_MIN}
      max={WIDGET_SIZE_MAX}
      step={WIDGET_SIZE_STEP}
      value={settings.search.size}
      aria-label={t("size")}
      oninput={setSearchSize}
      onchange={commit}
    >
    <output for="search-size">{Math.round(settings.search.size * 100)}%</output>
  </label>
</fieldset>

<fieldset>
  <Legend title={t("quotes")} hint={t("quotesHint")} />
  <div class="checks">
    {#each QUOTE_OPTIONS as source (source.value)}
      <label class="check">
        <input
          type="checkbox"
          checked={settings.quote.sources.includes(source.value)}
          onchange={() => toggleQuoteSource(source.value)}
        >
        <span>{t(source.label)}</span>
      </label>
    {/each}
  </div>
  <label class="row">
    <span>{t("size")}</span>
    <input
      id="quote-size"
      type="range"
      min={WIDGET_SIZE_MIN}
      max={WIDGET_SIZE_MAX}
      step={WIDGET_SIZE_STEP}
      value={settings.quote.size}
      aria-label={t("size")}
      oninput={setQuoteSize}
      onchange={commit}
    >
    <output for="quote-size">{Math.round(settings.quote.size * 100)}%</output>
  </label>
</fieldset>
