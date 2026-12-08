<script lang="ts">
import { type RestoreMode, usesRemoteIcons } from "../backup/backup";
import { BackupTooLargeError, readJsonFile } from "../backup/file";
import { plural, t, uiLocale } from "../i18n";
import { parseBonjourr } from "../import/bonjourr";
import type { ImportFolder } from "../import/bookmarks";
import {
  type Background,
  type Backup,
  type ClockFace,
  type ClockSeconds,
  type ClockSettings,
  DATE_FORMATS,
  type DateFormat,
  type Effect,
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
  MAX_PERIOD_MINUTES,
  normalisePeriodMinutes,
  OUTLOOK_DAYS_MAX,
  PROFILE_IDS,
  type ProfileId,
  type Profiles,
  type QuoteSettings,
  type QuoteSource,
  type Settings,
  type SortMode,
  type VerticalAlignment,
  type WeatherSettings,
  WIDGET_SIZE_MAX,
  WIDGET_SIZE_MIN,
  WIDGET_SIZE_STEP,
  type WindDisplay,
  type WindUnit,
} from "../model/types";
import { httpsUrl } from "../model/url";
import { parseBackup } from "../model/validate";
import {
  releaseIconAccess,
  requestHostAccess,
  requestIconAccess,
  requestSettingsAccess,
  requestWeatherAccess,
} from "../platform/browser";
import { downloadJson } from "../platform/download";
import { clearLog, logFilename, logger, readLog } from "../platform/log";
import { loadEngines, type SearchEngine } from "../search/engines";
import { clearIconCache, deleteWallpaper, putWallpaper } from "../storage/wallpapers";
import { geocodeCity } from "../weather/client";
import { formatDate } from "../widgets/format";

const DEFAULT_SLIDESHOW_PERIOD_MINUTES = 60;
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
const QUOTE_SOURCES = [
  { value: "bible", label: "quoteBible" },
  { value: "drama", label: "quoteDrama" },
  { value: "eastern", label: "quoteEastern" },
  { value: "persian", label: "quotePersian" },
  { value: "poetry", label: "quotePoetry" },
  { value: "proverbs", label: "quoteProverbs" },
  { value: "quran", label: "quoteQuran" },
  { value: "science", label: "quoteScience" },
  { value: "stoics", label: "quoteStoics" },
  { value: "tao", label: "quoteTao" },
  { value: "transcendental", label: "quoteTranscendental" },
  { value: "wisdom", label: "quoteWisdom" },
] as const;
const TABS = [
  { id: "visuals", label: "visuals" },
  { id: "content", label: "content" },
  { id: "data", label: "data" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function dateFormatLabel(value: DateFormat): string {
  return value === "system" ? t("dateFormatSystem") : formatDate(previewDate, value, uiLocale());
}

let {
  settings,
  profiles,
  current,
  onchange,
  onsaveprofile,
  onloadprofile,
  onimport,
  onexport,
  onrestore,
  onreset,
}: {
  settings: Settings;
  profiles: Profiles;
  current: { groups: number; links: number };
  onchange: (next: Settings, persist?: boolean) => void;
  onsaveprofile: (id: ProfileId) => Promise<boolean>;
  onloadprofile: (id: ProfileId) => void;
  onimport: (folders: ImportFolder[]) => Promise<string>;
  onexport: () => void;
  onrestore: (backup: Backup, mode: RestoreMode) => Promise<string>;
  onreset: () => Promise<void>;
} = $props();

let dialog: HTMLDialogElement | undefined = $state();
let confirmDialog: HTMLDialogElement | undefined = $state();
let trigger: HTMLButtonElement | undefined = $state();
/** Today, refreshed on open so a panel left mounted overnight shows the right date. */
let previewDate = $state(new Date());
let engines = $state<SearchEngine[]>([]);
let activeTab = $state<TabId>("visuals");

function open() {
  previewDate = new Date();
  city = "";
  iconError = null;
  iconCacheMessage = null;
  imageError = null;
  weatherError = null;
  backupMessage = null;
  backupError = null;
  pendingBackup = null;
  resetMessage = null;
  resetError = null;
  logStatus = null;
  profileMessage = null;
  void loadEngines().then((list) => {
    engines = list;
  });
  dialog?.showModal();
}

function close() {
  dialog?.close();
}

/** Closing persists any slider value a release may have missed, then returns focus to the gear. */
function onDialogClose() {
  onchange({ ...settings });
  trigger?.focus();
}

function closeOnBackdrop(event: PointerEvent) {
  const target = dialog;
  if (!target || event.target !== target) return;
  const rect = target.getBoundingClientRect();
  const outside =
    event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  if (outside) close();
}

/** Arrow keys, Home and End move between tabs and select them, as the ARIA tabs pattern expects. */
function onTabKeydown(event: KeyboardEvent) {
  const index = TABS.findIndex((tab) => tab.id === activeTab);
  let next: number;
  switch (event.key) {
    case "ArrowRight":
      next = (index + 1) % TABS.length;
      break;
    case "ArrowLeft":
      next = (index - 1 + TABS.length) % TABS.length;
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = TABS.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  const tab = TABS[next];
  activeTab = tab.id;
  document.getElementById(`settings-tab-${tab.id}`)?.focus();
}

function setHorizontalAlignment(event: Event) {
  const horizontal = (event.currentTarget as HTMLInputElement).value as HorizontalAlignment;
  onchange({ ...settings, alignment: { ...settings.alignment, horizontal } });
}

function setVerticalAlignment(event: Event) {
  const vertical = (event.currentTarget as HTMLInputElement).value as VerticalAlignment;
  onchange({ ...settings, alignment: { ...settings.alignment, vertical } });
}

function setLinkFormat(event: Event) {
  onchange({ ...settings, showIcons: (event.currentTarget as HTMLInputElement).value === "icons" });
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
function commitSettings() {
  onchange({ ...settings });
}

function setSort(event: Event) {
  onchange({ ...settings, sort: (event.currentTarget as HTMLSelectElement).value as SortMode });
}

let iconError = $state<string | null>(null);
/** Pending choice while a permission request runs; the saved setting is used once it settles. */
let pendingIconSource = $state<IconSource | null>(null);
const iconSourceChoice = $derived(pendingIconSource ?? settings.iconSource);

async function setIconSource(source: IconSource) {
  pendingIconSource = source;
  iconError = null;

  if (source === "duckduckgo" && !(await requestIconAccess())) {
    pendingIconSource = null;
    iconError = t("iconAccessDenied");
    return;
  }
  if (source === "monogram") await releaseIconAccess();
  onchange({ ...settings, iconSource: source });
  pendingIconSource = null;
}

let iconCacheMessage = $state<string | null>(null);

async function clearIcons() {
  iconCacheMessage = null;
  try {
    await clearIconCache();
    iconCacheMessage = t("iconCacheCleared");
  } catch (error) {
    logger.warn("icon", "could not clear the icon cache", error);
    iconCacheMessage = t("couldNotClearIconCache");
  }
}

function setAccent(event: Event) {
  onchange({ ...settings, accent: (event.currentTarget as HTMLInputElement).value });
}

function setUiColor(event: Event) {
  onchange({ ...settings, uiColor: (event.currentTarget as HTMLInputElement).value });
}

let imageUrlsText = $state("");
let periodMinutes = $state(0);
let imageError = $state<string | null>(null);
let syncedBackgroundKey = "";

/** Image details read outside the template, so the union does not have to be narrowed there. */
const imageSource = $derived(settings.background.type === "image" ? settings.background.source : "local");
const imageCount = $derived(
  settings.background.type === "image" && settings.background.source === "local"
    ? settings.background.imageIds.length
    : 0,
);
const remoteCount = $derived(
  settings.background.type === "image" && settings.background.source === "remote"
    ? settings.background.imageUrls.length
    : 0,
);

/** Follows a replaced background (restore, reset, another tab) without clobbering an edit. */
$effect(() => {
  const background = settings.background;
  const key = backgroundKey(background);
  if (key === syncedBackgroundKey) return;
  syncedBackgroundKey = key;
  if (background.type === "image") {
    periodMinutes = background.periodMinutes;
    imageUrlsText = background.source === "remote" ? background.imageUrls.join("\n") : "";
  } else {
    periodMinutes = 0;
    imageUrlsText = "";
  }
});

/** Content key: a reparsed settings object with the same background must not reset the field. */
function backgroundKey(background: Background): string {
  if (background.type !== "image") return background.type;
  const images = background.source === "remote" ? background.imageUrls : background.imageIds;
  return `${background.source}\n${background.periodMinutes}\n${images.join("\n")}`;
}

async function storeLocalFiles(files: File[], emptyMessage: string) {
  imageError = null;
  const images = files.filter((file) => file.type.startsWith("image/"));
  if (images.length === 0) {
    imageError = emptyMessage;
    return;
  }

  const background = settings.background;
  const kept = background.type === "image" && background.source === "local" ? background.imageIds : [];
  const period =
    kept.length + images.length > 1 ? normalisePeriodMinutes(periodMinutes) || DEFAULT_SLIDESHOW_PERIOD_MINUTES : 0;

  const ids: string[] = [];
  try {
    for (const file of images) {
      const id = crypto.randomUUID();
      await putWallpaper({ id, source: "local", blob: file, fetchedAt: Date.now() });
      ids.push(id);
    }

    onchange({
      ...settings,
      background: { type: "image", source: "local", imageIds: [...kept, ...ids], periodMinutes: period },
    });
  } catch (error) {
    await Promise.all(ids.map((id) => deleteWallpaper(id).catch(() => {})));
    logger.warn("wallpaper", "could not store the local images", error);
    imageError = error instanceof Error ? error.message : t("couldNotStoreImage");
  }
}

async function useLocalFiles(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const files = [...(input.files ?? [])].sort((left, right) =>
    left.name.localeCompare(right.name, undefined, { numeric: true }),
  );
  try {
    await storeLocalFiles(files, t("chooseImages"));
  } finally {
    input.value = "";
  }
}

function applyPeriod() {
  const background = settings.background;
  if (background.type !== "image") return;
  onchange({ ...settings, background: { ...background, periodMinutes: normalisePeriodMinutes(periodMinutes) } });
}

async function applyRemoteImages() {
  imageError = null;

  const urls = new Set<string>();
  for (const line of imageUrlsText.split(/\s+/)) {
    if (!line) continue;
    const url = httpsUrl(line);
    if (!url) {
      imageError = t("notHttpsImageUrl", [line]);
      return;
    }
    urls.add(url);
  }

  if (urls.size === 0) return;
  const list = [...urls];
  if (!(await requestHostAccess(list))) {
    imageError = t("allowImageHosts");
    return;
  }

  const period = normalisePeriodMinutes(periodMinutes);
  onchange({ ...settings, background: { type: "image", source: "remote", imageUrls: list, periodMinutes: period } });
}

/** Switches the background kind; the store drops images the new background no longer keeps. */
function setBackgroundKind(event: Event) {
  const kind = (event.currentTarget as HTMLInputElement).value;
  if (kind === "diorama") {
    onchange({ ...settings, background: { type: "diorama" } });
  } else if (kind === "logo") {
    onchange({ ...settings, background: { type: "logo" } });
  } else if (kind === "none") {
    onchange({ ...settings, background: { type: "none" } });
  } else if (settings.background.type !== "image") {
    onchange({ ...settings, background: { type: "image", source: "local", imageIds: [], periodMinutes: 0 } });
  }
}

function setReveal(key: keyof Settings["reveal"], event: Event) {
  const value = Number((event.currentTarget as HTMLSelectElement).value);
  onchange({ ...settings, reveal: { ...settings.reveal, [key]: value } });
}

/** Keeps an imported value visible even when it is between the offered steps. */
function revealSteps(value: number): number[] {
  return REVEAL_STEPS.includes(value) ? REVEAL_STEPS : [...REVEAL_STEPS, value].sort((left, right) => left - right);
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

let city = $state("");
let weatherError = $state<string | null>(null);
let searching = $state(false);

function setWeather(patch: Partial<WeatherSettings>, persist = true) {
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

function setEffect(event: Event) {
  onchange({ ...settings, effect: (event.currentTarget as HTMLSelectElement).value as Effect });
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

let pendingBackup = $state<Backup | null>(null);

let backupMessage = $state<string | null>(null);
let backupError = $state<string | null>(null);
let restoring = $state(false);
let resetting = $state(false);
let resetMessage = $state<string | null>(null);
let resetError = $state<string | null>(null);
let logStatus = $state<string | null>(null);
let profileMessage = $state<string | null>(null);

function toggleDebugLog(event: Event) {
  onchange({ ...settings, debugLog: (event.currentTarget as HTMLInputElement).checked });
}

async function exportLog() {
  logStatus = null;

  try {
    const entries = await readLog();
    if (entries.length === 0) {
      logStatus = t("logEmpty");
      return;
    }

    downloadJson(JSON.stringify(entries, null, 2), logFilename());
    logStatus = t("logExported");
  } catch (error) {
    logger.error("diagnostics", "could not export the log", error);
    logStatus = t("couldNotExportLog");
  }
}

async function clearLogEntries() {
  logStatus = null;
  await clearLog();
  logStatus = t("logCleared");
}

const pendingLinks = $derived(pendingBackup?.board.groups.reduce((total, group) => total + group.links.length, 0) ?? 0);

function exportBackup() {
  backupError = null;
  try {
    onexport();
    backupMessage = t("backupDownloaded");
  } catch (error) {
    logger.error("backup", "could not create the backup", error);
    backupError = error instanceof BackupTooLargeError ? error.message : t("couldNotCreateBackup");
  }
}

async function chooseImport(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  backupError = null;
  backupMessage = null;
  pendingBackup = null;
  try {
    const data = await readJsonFile(file);
    if (isJamboBackup(data)) {
      pendingBackup = parseBackup(data);
      confirmDialog?.showModal();
      return;
    }

    const folders = parseBonjourr(data);
    if (folders.length === 0) {
      backupError = t("noBonjourrLinks");
      return;
    }
    backupMessage = await onimport(folders);
  } catch (error) {
    logger.warn("backup", "could not read the import file", error);
    backupError = error instanceof Error ? error.message : t("couldNotReadBackup");
  } finally {
    input.value = "";
  }
}

function isJamboBackup(data: unknown): boolean {
  return typeof data === "object" && data !== null && (data as { app?: unknown }).app === "jambo";
}

async function restoreStaged(mode: RestoreMode) {
  if (!pendingBackup || restoring) return;

  restoring = true;
  backupMessage = null;
  backupError = null;
  try {
    const backup = pendingBackup;
    // Ask from this click so Firefox keeps the gesture; the restore keeps remote icons only if granted.
    if (mode === "replace") {
      if (usesRemoteIcons(backup)) await requestIconAccess();
      await requestSettingsAccess(backup.settings);
    }
    pendingBackup = null;
    confirmDialog?.close();
    backupMessage = await onrestore(backup, mode);
  } catch (error) {
    logger.warn("backup", "could not restore the backup", error);
    backupError = error instanceof Error ? error.message : t("couldNotSaveRestored");
  } finally {
    restoring = false;
  }
}

function closeImport() {
  confirmDialog?.close();
}

function onImportClose() {
  pendingBackup = null;
}

async function reset() {
  if (!confirm(t("resetConfirm"))) return;

  resetting = true;
  resetError = null;
  resetMessage = null;
  try {
    await onreset();
    resetMessage = t("jamboReset");
  } catch (error) {
    logger.error("storage", "could not reset the data", error);
    resetError = t("couldNotReset");
  } finally {
    resetting = false;
  }
}

async function saveProfile(id: ProfileId) {
  profileMessage = null;
  if (await onsaveprofile(id)) profileMessage = t("savedProfile", [String(id)]);
}
</script>

{#snippet radio(
  name: string,
  value: string,
  label: string,
  checked: boolean,
  change: (event: Event) => void,
  disabled = false,
)}
  <label class="check" class:disabled={disabled}>
    <input type="radio" {name} {value} {checked} {disabled} onchange={change}>
    <span>{label}</span>
  </label>
{/snippet}

<button
  class="trigger fade-in"
  bind:this={trigger}
  type="button"
  aria-label={t("settings")}
  title={t("settings")}
  onclick={open}
>
  ⚙
</button>

<div class="profiles" role="group" aria-label={t("profiles")}>
  {#each PROFILE_IDS as id (id)}
    <button
      type="button"
      class="profile"
      disabled={profiles[id] === undefined}
      aria-label={t("profile", [String(id)])}
      title={t("profile", [String(id)])}
      onclick={() => onloadprofile(id)}
    >
      {id}
    </button>
  {/each}
</div>

<dialog
  bind:this={dialog}
  class="settings"
  aria-labelledby="settings-title"
  onpointerdown={closeOnBackdrop}
  onclose={onDialogClose}
>
  <div class="panel">
    <header>
      <div class="title">
        <img src="./icons/icon.svg" alt="" width="24" height="24">
        <h2 id="settings-title">{t("settings")}</h2>
      </div>
      <button type="button" aria-label={t("closeSettings")} onclick={close}>×</button>
    </header>

    <div class="tabs" role="tablist" aria-label={t("settings")}>
      {#each TABS as tab (tab.id)}
        <button
          type="button"
          role="tab"
          id={`settings-tab-${tab.id}`}
          aria-selected={activeTab === tab.id}
          aria-controls={`settings-panel-${tab.id}`}
          tabindex={activeTab === tab.id ? 0 : -1}
          onclick={() => (activeTab = tab.id)}
          onkeydown={onTabKeydown}
        >
          {t(tab.label)}
        </button>
      {/each}
    </div>

    {#if activeTab === "visuals"}
      <div class="tab-panel" role="tabpanel" id="settings-panel-visuals" aria-labelledby="settings-tab-visuals">
        <fieldset>
          <legend>{t("colours")}</legend>
          <label class="row">
            <span>{t("accentColour")}</span>
            <input type="color" value={settings.accent} onchange={setAccent}>
          </label>
          <label class="row">
            <span>{t("uiColour")}</span>
            <input type="color" value={settings.uiColor} onchange={setUiColor}>
          </label>
        </fieldset>

        <fieldset>
          <legend>{t("groups")}</legend>
          <div class="row">
            <span>{t("vertical")}</span>
            <span class="checks" role="radiogroup" aria-label={t("vertical")}>
              {#each VERTICAL_ALIGNMENTS as option (option.value)}
                {@render radio(
                  "vertical-align",
                  option.value,
                  t(option.label),
                  settings.alignment.vertical === option.value,
                  setVerticalAlignment,
                )}
              {/each}
            </span>
          </div>
          <div class="row">
            <span>{t("horizontal")}</span>
            <span class="checks" role="radiogroup" aria-label={t("horizontal")}>
              {#each HORIZONTAL_ALIGNMENTS as option (option.value)}
                {@render radio(
                  "horizontal-align",
                  option.value,
                  t(option.label),
                  settings.alignment.horizontal === option.value,
                  setHorizontalAlignment,
                )}
              {/each}
            </span>
          </div>
        </fieldset>

        <fieldset>
          <legend>{t("links")}</legend>
          <div class="row">
            <span>{t("linkFormat")}</span>
            <span class="checks" role="radiogroup" aria-label={t("linkFormat")}>
              {@render radio("link-format", "text", t("text"), !settings.showIcons, setLinkFormat)}
              {@render radio("link-format", "icons", t("icons"), settings.showIcons, setLinkFormat)}
            </span>
          </div>
          <label class="row">
            <span>{t("sortLinks")}</span>
            <select onchange={setSort}>
              {#each SORT_OPTIONS as option (option.mode)}
                <option value={option.mode} selected={settings.sort === option.mode}>{t(option.label)}</option>
              {/each}
            </select>
          </label>
          <label class="row">
            <span>{t(settings.showIcons ? "maxIconColumns" : "maxGroupWidth")}</span>
            {#if settings.showIcons}
              <input
                id="icon-columns"
                type="range"
                min={ICON_COLUMNS_MIN}
                max={ICON_COLUMNS_MAX}
                step="1"
                value={settings.iconColumns}
                aria-label={t("maxIconColumns")}
                oninput={setIconColumns}
                onchange={commitSettings}
              >
              <output for="icon-columns">{settings.iconColumns}</output>
            {:else}
              <input
                id="group-width"
                type="range"
                min={GROUP_WIDTH_MIN}
                max={GROUP_WIDTH_MAX}
                step={GROUP_WIDTH_STEP}
                value={settings.groupWidth}
                aria-label={t("maxGroupWidth")}
                oninput={setGroupWidth}
                onchange={commitSettings}
              >
              <output for="group-width">{settings.groupWidth}rem</output>
            {/if}
          </label>
          <div class="row" class:disabled={!settings.showIcons}>
            <span>{t("iconSource")}</span>
            <span class="checks" role="radiogroup" aria-label={t("iconSource")}>
              <label class="check">
                <input
                  type="radio"
                  name="icon-source"
                  value="monogram"
                  checked={iconSourceChoice === "monogram"}
                  disabled={!settings.showIcons}
                  onchange={() => setIconSource("monogram")}
                >
                <span>{t("monogram")}</span>
              </label>
              <label class="check">
                <input
                  type="radio"
                  name="icon-source"
                  value="duckduckgo"
                  checked={iconSourceChoice === "duckduckgo"}
                  disabled={!settings.showIcons}
                  onchange={() => setIconSource("duckduckgo")}
                >
                <span>{t("remote")}</span>
              </label>
            </span>
          </div>
          <label class="row" class:disabled={!settings.showIcons}>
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
              onchange={commitSettings}
            >
            <output for="icon-size">{settings.iconSize}rem</output>
          </label>
          {#if iconError}
            <p class="error" role="alert">{iconError}</p>
          {/if}
        </fieldset>

        <fieldset>
          <legend>{t("background")}</legend>
          <div class="row">
            <span>{t("backgroundType")}</span>
            <span class="checks" role="radiogroup" aria-label={t("backgroundType")}>
              {@render radio(
                "background-type",
                "none",
                t("none"),
                settings.background.type === "none",
                setBackgroundKind,
              )}
              {@render radio(
                "background-type",
                "diorama",
                t("diorama"),
                settings.background.type === "diorama",
                setBackgroundKind,
              )}
              {@render radio(
                "background-type",
                "logo",
                t("jambo"),
                settings.background.type === "logo",
                setBackgroundKind,
              )}
              {@render radio(
                "background-type",
                "image",
                t("images"),
                settings.background.type === "image",
                setBackgroundKind,
              )}
            </span>
          </div>
          <label class="row">
            <span>{t("ambientEffect")}</span>
            <select disabled={settings.background.type === "diorama"} onchange={setEffect}>
              <option value="none" selected={settings.effect === "none"}>{t("none")}</option>
              <option value="matrix" selected={settings.effect === "matrix"}>{t("matrix")}</option>
              <option value="dust" selected={settings.effect === "dust"}>{t("dust")}</option>
              <option value="rain" selected={settings.effect === "rain"}>{t("rain")}</option>
              <option value="snow" selected={settings.effect === "snow"}>{t("snow")}</option>
              <option value="spotlights" selected={settings.effect === "spotlights"}>{t("spotlights")}</option>
            </select>
          </label>
          {#if settings.background.type === "diorama"}
            <p class="hint">{t("effectDioramaHint")}</p>
          {/if}
          {#if settings.background.type === "image"}
            <div class="row">
              <span>
                {t("localImages")}
                {#if imageSource === "local"}
                  <span class="hint">{t("selectedImages", [String(imageCount)])}</span>
                {/if}
              </span>
              <label class="file-action">
                {t("addImages")}
                <input class="file" type="file" accept="image/*" multiple onchange={useLocalFiles}>
              </label>
            </div>
            <label class="row">
              <span>{t("rotateEvery")}</span>
              <input
                type="number"
                min="0"
                max={MAX_PERIOD_MINUTES}
                step="5"
                bind:value={periodMinutes}
                onchange={applyPeriod}
              >
            </label>
            <label class="image-urls">
              {t("imageUrlsLabel")}
              <textarea
                bind:value={imageUrlsText}
                rows="3"
                placeholder="https://…"
                onchange={applyRemoteImages}
              ></textarea>
            </label>
            {#if imageSource === "remote"}
              <p class="hint">{t("usingImages", [plural("remoteImageCount", remoteCount)])}</p>
            {/if}
            {#if imageError}
              <p class="error" role="alert">{imageError}</p>
            {/if}
          {/if}
        </fieldset>

        <fieldset>
          <legend>{t("opacityLegend")}</legend>
          {#each SORTED_REVEAL_ROWS as row (row.key)}
            <label class="row">
              <span>{t(row.label)}</span>
              <select onchange={(event) => setReveal(row.key, event)}>
                {#each revealSteps(settings.reveal[row.key]) as step}
                  <option value={step} selected={settings.reveal[row.key] === step}>{Math.round(step * 100)}%</option>
                {/each}
              </select>
            </label>
          {/each}
        </fieldset>
      </div>
    {:else if activeTab === "content"}
      <div class="tab-panel" role="tabpanel" id="settings-panel-content" aria-labelledby="settings-tab-content">
        <fieldset>
          <legend>{t("clock")}</legend>
          <div class="row">
            <span>{t("clockFace")}</span>
            <span class="checks" role="radiogroup" aria-label={t("clockFace")}>
              {@render radio("clock-face", "none", t("none"), settings.clock.face === "none", setClockFace)}
              {@render radio("clock-face", "analog", t("analog"), settings.clock.face === "analog", setClockFace)}
              {@render radio("clock-face", "digital", t("digital"), settings.clock.face === "digital", setClockFace)}
              {@render radio("clock-face", "led", t("digitalLed"), settings.clock.face === "led", setClockFace)}
              {@render radio("clock-face", "neon", t("digitalNeon"), settings.clock.face === "neon", setClockFace)}
            </span>
          </div>
          <div class="row">
            <span>{t("timeFormat")}</span>
            <span class="checks" role="radiogroup" aria-label={t("timeFormat")}>
              {@render radio("time-format", "24", t("hour24"), !settings.clock.hour12, setTimeFormat)}
              {@render radio("time-format", "12", t("hour12"), settings.clock.hour12, setTimeFormat)}
            </span>
          </div>
          <div class="row">
            <span>{t("seconds")}</span>
            <span class="checks" role="radiogroup" aria-label={t("seconds")}>
              {@render radio(
                "clock-seconds",
                "none",
                t("none"),
                settings.clock.seconds === "none",
                setClockSeconds,
                settings.clock.face === "none",
              )}
              {@render radio(
                "clock-seconds",
                "tick",
                t("tick"),
                settings.clock.seconds === "tick",
                setClockSeconds,
                settings.clock.face === "none",
              )}
              {@render radio(
                "clock-seconds",
                "sweep",
                t("sweep"),
                settings.clock.seconds === "sweep",
                setClockSeconds,
                settings.clock.face === "none",
              )}
            </span>
          </div>
          <label class="row">
            <span>{t("date")}</span>
            <select onchange={setDateFormat}>
              <option value="none" selected={settings.clock.date === "none"}>{t("none")}</option>
              {#each DATE_FORMATS as format (format)}
                <option value={format} selected={settings.clock.date === format}>{dateFormatLabel(format)}</option>
              {/each}
            </select>
          </label>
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
              onchange={commitSettings}
            >
            <output for="clock-size">{Math.round(settings.clock.size * 100)}%</output>
          </label>
        </fieldset>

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
              {@render radio("weather-unit", "c", "°C", settings.weather.unit === "c", setWeatherUnit)}
              {@render radio("weather-unit", "f", "°F", settings.weather.unit === "f", setWeatherUnit)}
              {@render radio("weather-unit", "k", "K", settings.weather.unit === "k", setWeatherUnit)}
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
              onchange={commitSettings}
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
              onchange={commitSettings}
            >
            <output for="weather-size">{Math.round(settings.weather.size * 100)}%</output>
          </label>
          {#if weatherError}
            <p class="error" role="alert">{weatherError}</p>
          {/if}
        </fieldset>

        <fieldset>
          <legend>{t("search")}</legend>
          <select aria-label={t("search")} onchange={setSearchMode}>
            <option value="none" selected={!settings.search.enabled}>{t("none")}</option>
            <option value="default" selected={settings.search.enabled && !settings.search.engine}>
              {t("defaultSearchEngine")}
            </option>
            {#if settings.search.engine && !engines.some((engine) => engine.name === settings.search.engine)}
              <option value={settings.search.engine} selected>{settings.search.engine}</option>
            {/if}
            {#each engines as engine (engine.name)}
              <option value={engine.name} selected={settings.search.enabled && settings.search.engine === engine.name}>
                {engine.name}
              </option>
            {/each}
          </select>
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
              onchange={commitSettings}
            >
            <output for="search-size">{Math.round(settings.search.size * 100)}%</output>
          </label>
        </fieldset>

        <fieldset>
          <legend>{t("quotes")}</legend>
          <div class="checks">
            {#each QUOTE_SOURCES as source (source.value)}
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
      </div>
    {:else}
      <div class="tab-panel" role="tabpanel" id="settings-panel-data" aria-labelledby="settings-tab-data">
        <fieldset>
          <legend>{t("diagnostics")}</legend>
          <label class="row">
            <span>{t("debugLogging")}</span>
            <input type="checkbox" checked={settings.debugLog} onchange={toggleDebugLog}>
          </label>
          <div class="backup-actions">
            <button type="button" onclick={exportLog}>{t("exportLog")}</button>
            <button type="button" onclick={clearLogEntries}>{t("clearLog")}</button>
          </div>
          <p class="hint">{t("logHint")}</p>
          {#if logStatus}
            <p class="hint" role="status">{logStatus}</p>
          {/if}
        </fieldset>

        <fieldset>
          <legend>{t("cache")}</legend>
          <div class="backup-actions">
            <button type="button" onclick={clearIcons}>{t("clearIconCache")}</button>
          </div>
          {#if iconCacheMessage}
            <p class="hint" role="status">{iconCacheMessage}</p>
          {/if}
        </fieldset>

        <fieldset>
          <legend>{t("profiles")}</legend>
          <div class="row profile-save">
            <span>{t("saveCurrentSettingsTo")}</span>
            <div class="backup-actions">
              {#each PROFILE_IDS as id (id)}
                <button type="button" onclick={() => saveProfile(id)}>{t("profile", [String(id)])}</button>
              {/each}
            </div>
          </div>
          {#if profileMessage}
            <p class="hint" role="status">{profileMessage}</p>
          {/if}
        </fieldset>

        <fieldset>
          <legend>{t("backup")}</legend>
          <div class="backup-actions">
            <button type="button" onclick={exportBackup}>{t("exportSettings")}</button>
            <label class="file-action">
              {t("importSettings")}
              <input class="file" type="file" accept="application/json,.json" onchange={chooseImport}>
            </label>
          </div>
          <p class="hint">{t("backupContentsHint")}</p>
          <p class="hint">{t("importHint")}</p>
          {#if backupMessage}
            <p class="hint" role="status">{backupMessage}</p>
          {/if}
          {#if backupError}
            <p class="error" role="alert">{backupError}</p>
          {/if}
        </fieldset>

        <fieldset>
          <legend>{t("reset")}</legend>
          <div class="backup-actions">
            <button type="button" class="destructive" onclick={reset} disabled={resetting}>{t("resetJambo")}</button>
          </div>
          <p class="hint">{t("resetHint")}</p>
          {#if resetMessage}
            <p class="hint" role="status">{resetMessage}</p>
          {/if}
          {#if resetError}
            <p class="error" role="alert">{resetError}</p>
          {/if}
        </fieldset>
      </div>
    {/if}

    <footer>
      <button type="button" onclick={close}>{t("done")}</button>
    </footer>
  </div>
</dialog>

<dialog bind:this={confirmDialog} class="confirm" aria-labelledby="import-confirm-title" onclose={onImportClose}>
  {#if pendingBackup}
    <h2 id="import-confirm-title">{t("importSettings")}</h2>
    <p class="hint">
      {t("backupSummary", [plural("groupCount", pendingBackup.board.groups.length), plural("linkCount", pendingLinks)])}
    </p>
    <p class="hint">
      {t("replaceConfirm", [plural("groupCount", current.groups), plural("linkCount", current.links)])}
    </p>
    <div class="backup-actions">
      <button type="button" class="destructive" onclick={() => restoreStaged("replace")} disabled={restoring}>
        {t("replace")}
      </button>
      <button type="button" onclick={() => restoreStaged("merge")} disabled={restoring}>{t("merge")}</button>
      <button type="button" onclick={closeImport} disabled={restoring}>{t("cancel")}</button>
    </div>
  {/if}
</dialog>

<style>
.trigger {
  position: fixed;
  top: 1rem;
  right: 1rem;
  z-index: var(--layer-settings);
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  background: var(--surface);
  color: var(--text);
  font-size: 1.4rem;
  opacity: var(--reveal-settings, 1);
  transition: opacity var(--fade-duration) ease;
}

.trigger:hover,
.trigger:focus-visible {
  opacity: max(0.9, var(--reveal-settings, 1));
}

.profiles {
  position: fixed;
  top: calc(1rem + 48px + 0.5rem);
  right: 1rem;
  z-index: var(--layer-settings);
  display: grid;
  justify-items: center;
  gap: 0.35rem;
  opacity: var(--reveal-settings, 1);
  transition: opacity var(--fade-duration) ease;
}

.profiles:hover,
.profiles:focus-within {
  opacity: max(0.9, var(--reveal-settings, 1));
}

.profile {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  background: var(--surface);
  color: var(--text);
  font-size: 0.85rem;
}

.settings {
  /* Same page inset as the blocks; the motion scales from the gear's centre. */
  --gear-inset: 1rem;
  --gear-size: 48px;
  --content-inset: 2rem;
  --gear-offset: calc(var(--gear-inset) + var(--gear-size) / 2 - var(--content-inset));
  position: fixed;
  inset: var(--content-inset) var(--content-inset) auto auto;
  box-sizing: border-box;
  width: min(44rem, calc(100vw - 2 * var(--content-inset)));
  height: auto;
  max-height: calc(100vh - 2 * var(--content-inset));
  margin: 0;
  padding: 0;
  overflow: auto;
  display: none;
  opacity: 0;
  transform: scale(0.4);
  transform-origin: calc(100% - var(--gear-offset)) var(--gear-offset);
  transition:
    opacity var(--fade-duration) ease,
    transform var(--fade-duration) ease,
    display var(--fade-duration) ease,
    overlay var(--fade-duration) ease;
  transition-behavior: allow-discrete;
}

.settings[open] {
  display: block;
  opacity: var(--reveal-settings-panel, 1);
  transform: none;
}

/* Hover and keyboard focus reveal the panel, so a 0% setting cannot hide it while it is modal. */
.settings[open]:has(.panel:hover),
.settings[open]:has(.panel :focus-visible) {
  opacity: max(0.9, var(--reveal-settings-panel, 1));
}

@starting-style {
  .settings[open] {
    opacity: 0;
    transform: scale(0.4);
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings {
    transition: none;
  }
}

.confirm {
  box-sizing: border-box;
  width: min(30rem, calc(100vw - 4rem));
}

.confirm[open] {
  display: grid;
  gap: 0.75rem;
}

.panel {
  position: relative;
  box-sizing: border-box;
  display: grid;
  align-content: start;
  gap: 0.9rem;
  padding: 1.25rem;
  /* Match Firefox's menu text instead of the 16px page default. */
  font-size: 0.8125rem;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

header .title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

header img {
  width: 1.5rem;
  height: 1.5rem;
}

header button {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 1.25em;
}

header button:hover,
header button:focus-visible {
  background: var(--overlay-hover);
}

.panel button {
  justify-self: start;
}

.tabs {
  display: flex;
  gap: 0.25rem;
  border-bottom: 1px solid var(--border);
}

.tabs button {
  padding: 0.35rem 0.75rem;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--text-muted);
}

.tabs button:hover:not([aria-selected="true"]) {
  background: var(--overlay-hover);
}

.tabs button[aria-selected="true"] {
  border-bottom-color: var(--accent);
  color: var(--text);
}

.tab-panel {
  display: grid;
  gap: 0.9rem;
}

.panel fieldset button,
footer button {
  min-width: var(--button-min-width);
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

output {
  min-width: 3ch;
  text-align: right;
}

input[type="range"] {
  flex: 1;
}

input[type="color"] {
  width: 3rem;
}

.backup-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.profile-save {
  flex-wrap: wrap;
}

.file-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--button-min-width);
  padding: 0.35rem 0.75rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-small);
  background: var(--control-surface);
  cursor: pointer;
  text-align: center;
  transition:
    background-color var(--hover-duration) ease,
    border-color var(--hover-duration) ease;
}

.file-action:hover {
  border-color: var(--control-border-hover);
  background: var(--surface-active);
}

.file-action:active {
  background: var(--overlay-active);
}

.file-action:has(input:focus-visible) {
  outline: 2px solid var(--accent-text, var(--accent));
  outline-offset: 2px;
}

/* The input keeps the label keyboard-reachable without showing a native control. */
.file {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

/* White on #b91c1c is APCA Lc 85, well above the 60 needed at this size. */
.destructive {
  border-color: var(--danger-surface);
  background: var(--danger-surface);
  color: #ffffff;
}

.destructive:hover:not(:disabled) {
  border-color: var(--danger-surface-hover);
  background: var(--danger-surface-hover);
}

.checks {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
}

.check.disabled,
fieldset:disabled .check,
.row.disabled {
  opacity: 0.5;
}

.search {
  display: flex;
  gap: 0.375rem;
}

.image-urls {
  display: grid;
  gap: 0.25rem;
}

.weather-link {
  display: grid;
  gap: 0.25rem;
}

.weather-link input {
  width: 100%;
}

textarea {
  width: 100%;
  resize: vertical;
}

input[type="number"] {
  width: 5rem;
}

.search input {
  flex: 1;
  min-width: 0;
}

footer {
  display: flex;
  justify-content: end;
}

@media (prefers-reduced-motion: reduce) {
  .trigger,
  .profiles,
  .file-action {
    transition: none;
  }
}
</style>
