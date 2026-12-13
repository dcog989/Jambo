<script lang="ts">
import { type MessageKey, t, uiLocale } from "../../i18n";
import {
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
  setClock("face", (event.currentTarget as HTMLInputElement).value as ClockFace);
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

function setQuote(patch: Partial<QuoteSettings>) {
  onchange({ ...settings, quote: { ...settings.quote, ...patch } });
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

const searchMode = $derived(!settings.search.enabled ? "none" : (settings.search.engine ?? "default"));
/** The zone text being typed; the clock follows as soon as the text names a zone. */
let zoneQuery = $state(settings.clock.secondZone);
let zoneError = $state<string | null>(null);
</script>

<fieldset>
  <Legend title={t("clock")} hint={t("clockHint")} />
  <div class="row">
    <span>{t("clockFace")}</span>
    <span class="checks" role="radiogroup" aria-label={t("clockFace")}>
      <Radio
        name="clock-face"
        value="none"
        label={t("none")}
        checked={settings.clock.face === "none"}
        change={setClockFace}
      />
      <Radio
        name="clock-face"
        value="analog"
        label={t("analog")}
        checked={settings.clock.face === "analog"}
        change={setClockFace}
      />
      <Radio
        name="clock-face"
        value="digital"
        label={t("digital")}
        checked={settings.clock.face === "digital"}
        change={setClockFace}
      />
      <Radio
        name="clock-face"
        value="led"
        label={t("digitalLed")}
        checked={settings.clock.face === "led"}
        change={setClockFace}
      />
      <Radio
        name="clock-face"
        value="neon"
        label={t("digitalNeon")}
        checked={settings.clock.face === "neon"}
        change={setClockFace}
      />
      <Radio
        name="clock-face"
        value="text"
        label={t("text")}
        checked={settings.clock.face === "text"}
        change={setClockFace}
      />
    </span>
  </div>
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
      {#each DATE_FORMATS as format (format)}
        <option value={format}>{dateFormatLabel(format)}</option>
      {/each}
    </select>
  </label>
  <label class="row">
    <span>{t("secondClock")}</span>
    <input
      class="zone-input"
      list="clock-zones"
      value={zoneQuery}
      placeholder={t("searchTimezones")}
      spellcheck="false"
      autocomplete="off"
      oninput={onZoneInput}
      onchange={onZoneChange}
    >
  </label>
  <datalist id="clock-zones">
    {#each TIME_ZONES as zone (zone)}
      <option value={zone}></option>
    {/each}
  </datalist>
  {#if zoneError}
    <p class="error" role="alert">{zoneError}</p>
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
      {#if settings.search.engine && !engines.some((engine) => engine.name === settings.search.engine)}
        <option value={settings.search.engine}>{settings.search.engine}</option>
      {/if}
      {#each engines as engine (engine.name)}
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
</fieldset>
