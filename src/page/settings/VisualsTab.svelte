<script lang="ts">
import { t, uiLocale } from "../../i18n";
import { parseTimeValue, timeValue } from "../../model/bedtime";
import {
  GROUP_WIDTH_MAX,
  GROUP_WIDTH_MIN,
  GROUP_WIDTH_STEP,
  type HorizontalAlignment,
  ICON_COLUMNS_MAX,
  ICON_COLUMNS_MIN,
  ICON_SIZE_MAX,
  ICON_SIZE_MIN,
  ICON_SIZE_STEP,
  type IconSource,
  type Settings,
  type SortMode,
  type VerticalAlignment,
} from "../../model/types";
import { requestIconAccess } from "../../platform/browser";
import BackgroundSettings from "./BackgroundSettings.svelte";
import { commitChange, type SettingsChange } from "./change";
import Legend from "./Legend.svelte";
import Radio from "./Radio.svelte";

const REVEAL_STEPS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
const REVEAL_ROWS = [
  { key: "groups", label: "revealGroups" },
  { key: "clock", label: "revealClock" },
  { key: "weather", label: "revealWeather" },
  { key: "quote", label: "revealQuote" },
  { key: "search", label: "revealSearch" },
  { key: "settings", label: "revealSettings" },
  { key: "settingsPanel", label: "revealSettingsPanel" },
] as const;
const SORTED_REVEAL_ROWS = [...REVEAL_ROWS].sort((left, right) =>
  t(left.label).localeCompare(t(right.label), uiLocale(), { sensitivity: "base" }),
);
const HORIZONTAL_ALIGNMENTS = [
  { value: "left", label: "alignLeft" },
  { value: "centre", label: "alignCentre" },
  { value: "right", label: "alignRight" },
] as const;
const VERTICAL_ALIGNMENTS = [
  { value: "top", label: "alignTop" },
  { value: "centre", label: "alignCentre" },
  { value: "bottom", label: "alignBottom" },
] as const;
const SORT_OPTIONS = [
  { mode: "manual", label: "manualSort" },
  { mode: "alpha", label: "alphaSort" },
  { mode: "most", label: "mostUsedSort" },
  { mode: "recent", label: "recentlyUsedSort" },
] as const;

let { settings, onchange }: { settings: Settings; onchange: SettingsChange } = $props();

let iconError = $state<string | null>(null);
/** Pending choice while a permission request runs; the saved setting is used once it settles. */
let pendingIconSource = $state<IconSource | null>(null);
/** Bumped by every choice so an older permission result cannot overwrite the newest one. */
let iconRequest = 0;
const iconSourceChoice = $derived(pendingIconSource ?? settings.iconSource);
/** Monogram or favicon applies to both layouts with icons; the tile size only to the grid. */
const iconSourceDisabled = $derived(!settings.showIcons && !settings.showIconPrefix);

function setHorizontalAlignment(event: Event) {
  const horizontal = (event.currentTarget as HTMLInputElement).value as HorizontalAlignment;
  onchange({ ...settings, alignment: { ...settings.alignment, horizontal } });
}

function setVerticalAlignment(event: Event) {
  const vertical = (event.currentTarget as HTMLInputElement).value as VerticalAlignment;
  onchange({ ...settings, alignment: { ...settings.alignment, vertical } });
}

function setLinkFormat(event: Event) {
  const format = (event.currentTarget as HTMLInputElement).value;
  onchange({ ...settings, showIcons: format === "icons", showIconPrefix: format === "iconText" });
}

function setIconSize(event: Event) {
  onchange({ ...settings, iconSize: Number((event.currentTarget as HTMLInputElement).value) }, false);
}

function setIconColumns(event: Event) {
  onchange({ ...settings, iconColumns: Number((event.currentTarget as HTMLInputElement).value) }, false);
}

function setGroupWidth(event: Event) {
  onchange({ ...settings, groupWidth: Number((event.currentTarget as HTMLInputElement).value) }, false);
}

/** Saves the value a slider moved to on release; dragging only updates the preview. */
const commit = () => commitChange(settings, onchange);

function setSort(event: Event) {
  onchange({ ...settings, sort: (event.currentTarget as HTMLInputElement).value as SortMode });
}

async function setIconSource(source: IconSource) {
  const token = ++iconRequest;
  pendingIconSource = source;
  iconError = null;

  if (source === "remote" && !(await requestIconAccess())) {
    if (token !== iconRequest) return;
    pendingIconSource = null;
    iconError = t("iconAccessDenied");
    return;
  }
  if (token !== iconRequest) return;
  onchange({ ...settings, iconSource: source });
  pendingIconSource = null;
}

function setAccent(event: Event) {
  onchange({ ...settings, accent: (event.currentTarget as HTMLInputElement).value });
}

function setUiColor(event: Event) {
  onchange({ ...settings, uiColor: (event.currentTarget as HTMLInputElement).value });
}

function setBedtimeEnabled(event: Event) {
  const enabled = (event.currentTarget as HTMLInputElement).checked;
  onchange({ ...settings, bedtime: { ...settings.bedtime, enabled } });
}

/** Keeps the stored time when the native control is cleared or gives a partial value. */
function setBedtime(key: "start" | "end", event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const minutes = parseTimeValue(input.value);
  if (minutes === undefined) {
    input.value = timeValue(settings.bedtime[key]);
    return;
  }
  onchange({ ...settings, bedtime: { ...settings.bedtime, [key]: minutes } });
}

function setReveal(key: keyof Settings["reveal"], event: Event) {
  const value = Number((event.currentTarget as HTMLSelectElement).value);
  onchange({ ...settings, reveal: { ...settings.reveal, [key]: value } });
}

/** Keeps an imported value visible even when it is between the offered steps. */
function revealSteps(value: number): number[] {
  return REVEAL_STEPS.includes(value) ? REVEAL_STEPS : [...REVEAL_STEPS, value].sort((left, right) => left - right);
}
</script>

<fieldset>
  <Legend title={t("groups")} hint={t("groupsHint")} />
  <div class="row">
    <span>{t("vertical")}</span>
    <span class="checks" role="radiogroup" aria-label={t("vertical")}>
      {#each VERTICAL_ALIGNMENTS as option (option.value)}
        <Radio
          name="vertical-align"
          value={option.value}
          label={t(option.label)}
          checked={settings.alignment.vertical === option.value}
          change={setVerticalAlignment}
        />
      {/each}
    </span>
  </div>
  <div class="row">
    <span>{t("horizontal")}</span>
    <span class="checks" role="radiogroup" aria-label={t("horizontal")}>
      {#each HORIZONTAL_ALIGNMENTS as option (option.value)}
        <Radio
          name="horizontal-align"
          value={option.value}
          label={t(option.label)}
          checked={settings.alignment.horizontal === option.value}
          change={setHorizontalAlignment}
        />
      {/each}
    </span>
  </div>
</fieldset>

<fieldset>
  <Legend title={t("links")} hint={t("linksHint")} />
  <div class="rows">
    <div class="row">
      <span>{t("linkFormat")}</span>
      <span class="checks" role="radiogroup" aria-label={t("linkFormat")}>
        <Radio
          name="link-format"
          value="text"
          label={t("text")}
          checked={!settings.showIcons && !settings.showIconPrefix}
          change={setLinkFormat}
        />
        <Radio
          name="link-format"
          value="iconText"
          label={t("iconText")}
          checked={!settings.showIcons && settings.showIconPrefix}
          change={setLinkFormat}
        />
        <Radio
          name="link-format"
          value="icons"
          label={t("icons")}
          checked={settings.showIcons}
          change={setLinkFormat}
        />
      </span>
    </div>
  </div>
  <div class="row">
    <span>{t("sortLinks")}</span>
    <span class="checks" role="radiogroup" aria-label={t("sortLinks")}>
      {#each SORT_OPTIONS as option (option.mode)}
        <Radio
          name="sort-links"
          value={option.mode}
          label={t(option.label)}
          checked={settings.sort === option.mode}
          change={setSort}
        />
      {/each}
    </span>
  </div>
  <label class="row">
    <span>{t("linkCount")}</span>
    <input
      type="checkbox"
      checked={settings.showLinkCount}
      onchange={(event) => onchange({ ...settings, showLinkCount: (event.currentTarget as HTMLInputElement).checked })}
    >
  </label>
  <label class={["row", { disabled: settings.showIcons }]}>
    <span>{t("maxGroupWidth")}</span>
    <input
      id="group-width"
      type="range"
      min={GROUP_WIDTH_MIN}
      max={GROUP_WIDTH_MAX}
      step={GROUP_WIDTH_STEP}
      value={settings.groupWidth}
      aria-label={t("maxGroupWidth")}
      disabled={settings.showIcons}
      oninput={setGroupWidth}
      onchange={commit}
    >
    <output for="group-width">{settings.groupWidth}rem</output>
  </label>
  <label class={["row", { disabled: !settings.showIcons }]}>
    <span>{t("maxIconColumns")}</span>
    <input
      id="icon-columns"
      type="range"
      min={ICON_COLUMNS_MIN}
      max={ICON_COLUMNS_MAX}
      step="1"
      value={settings.iconColumns}
      aria-label={t("maxIconColumns")}
      disabled={!settings.showIcons}
      oninput={setIconColumns}
      onchange={commit}
    >
    <output for="icon-columns">{settings.iconColumns}</output>
  </label>
  <div class="rows">
    <div class={["row", { disabled: iconSourceDisabled }]}>
      <span>{t("iconSource")}</span>
      <span class="checks" role="radiogroup" aria-label={t("iconSource")}>
        <Radio
          name="icon-source"
          value="monogram"
          label={t("monogram")}
          checked={iconSourceChoice === "monogram"}
          disabled={iconSourceDisabled}
          change={() => setIconSource("monogram")}
        />
        <Radio
          name="icon-source"
          value="remote"
          label={t("remote")}
          checked={iconSourceChoice === "remote"}
          disabled={iconSourceDisabled}
          change={() => setIconSource("remote")}
        />
      </span>
    </div>
  </div>
  <label class={["row", { disabled: !settings.showIcons }]}>
    <span>{t("iconSize")}</span>
    <input
      id="icon-size"
      type="range"
      min={ICON_SIZE_MIN}
      max={ICON_SIZE_MAX}
      step={ICON_SIZE_STEP}
      value={settings.iconSize}
      aria-label={t("iconSize")}
      disabled={!settings.showIcons}
      oninput={setIconSize}
      onchange={commit}
    >
    <output for="icon-size">{settings.iconSize} rem</output>
  </label>
  {#if iconError}
    <p class="error" role="alert">{iconError}</p>
  {/if}
</fieldset>

<BackgroundSettings {settings} {onchange} />

<fieldset>
  <Legend title={t("colours")} hint={t("coloursHint")} />
  <div class="rows">
    <label class="row">
      <span>{t("accentColour")}</span>
      <input type="color" value={settings.accent} onchange={setAccent}>
    </label>
    <label class="row">
      <span>{t("uiColour")}</span>
      <input type="color" value={settings.uiColor} onchange={setUiColor}>
    </label>
  </div>
</fieldset>

<fieldset>
  <Legend title={t("opacityLegend")} hint={t("opacityHint")} />
  <div class="rows">
    {#each SORTED_REVEAL_ROWS as row (row.key)}
      <label class="row">
        <span>{t(row.label)}</span>
        <select value={settings.reveal[row.key]} onchange={(event) => setReveal(row.key, event)}>
          {#each revealSteps(settings.reveal[row.key]) as step}
            <option value={step}>{Math.round(step * 100)}%</option>
          {/each}
        </select>
      </label>
    {/each}
  </div>
</fieldset>

<fieldset>
  <Legend title={t("bedtime")} hint={t("bedtimeHint")} />
  <label class="row">
    <span>{t("bedtimeEnabled")}</span>
    <input type="checkbox" checked={settings.bedtime.enabled} onchange={setBedtimeEnabled}>
  </label>
  <div class="rows">
    <label class={["row", { disabled: !settings.bedtime.enabled }]}>
      <span>{t("bedtimeStart")}</span>
      <input
        type="time"
        value={timeValue(settings.bedtime.start)}
        disabled={!settings.bedtime.enabled}
        onchange={(event) => setBedtime("start", event)}
      >
    </label>
    <label class={["row", { disabled: !settings.bedtime.enabled }]}>
      <span>{t("bedtimeEnd")}</span>
      <input
        type="time"
        value={timeValue(settings.bedtime.end)}
        disabled={!settings.bedtime.enabled}
        onchange={(event) => setBedtime("end", event)}
      >
    </label>
  </div>
</fieldset>
