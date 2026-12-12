<script lang="ts">
import { t, uiLocale } from "../../i18n";
import { MAX_PERIOD_MINUTES, normalisePeriodMinutes } from "../../model/period";
import {
  type Background,
  DAILY_SOURCES,
  type DailySource,
  type Effect,
  type Settings,
  WALLPAPER_BLUR_MAX,
  WALLPAPER_BLUR_STEP,
  WALLPAPER_DIM_MAX,
  WALLPAPER_DIM_STEP,
  WALLPAPER_GRAYSCALE_MAX,
  WALLPAPER_GRAYSCALE_STEP,
  type WallpaperEffects,
  wallpaperEffects,
} from "../../model/types";
import { requestDailyAccess } from "../../platform/browser";
import { logger } from "../../platform/log";
import { deleteWallpaper, putWallpaper } from "../../storage/wallpapers";
import { commitChange } from "./change";
import Legend from "./Legend.svelte";

const DEFAULT_SLIDESHOW_PERIOD_MINUTES = 20;

let { settings, onchange }: { settings: Settings; onchange: (next: Settings, persist?: boolean) => void } = $props();

let periodMinutes = $state(0);
let nasaKey = $state("");
let imageError = $state<string | null>(null);
let syncedBackgroundKey = "";
/** Bumped by every image-type choice so an older permission result cannot overwrite it. */
let imageTypeRequest = 0;

/** Service options by their visible names, so the dropdown reads alphabetically. */
const IMAGE_SOURCES = DAILY_SOURCES.map((source) => ({ source, label: t("dailyLabel", [t(source)]) })).sort(
  (left, right) => left.label.localeCompare(right.label, uiLocale(), { sensitivity: "base" }),
);

/** The dropdown value: a background kind, or the image source when the kind is an image. */
const imageType = $derived(backgroundKind(settings.background));
const effects = $derived(wallpaperEffects(settings.background));
const localCount = $derived(
  settings.background.type === "image" && settings.background.source === "local"
    ? settings.background.imageIds.length
    : 0,
);
/** Attribution for the services that require it. */
const credit = $derived(
  settings.background.type === "image" && settings.background.source !== "local"
    ? settings.background.cached?.credit
    : undefined,
);

function backgroundKind(background: Background): string {
  return background.type === "image" ? background.source : background.type;
}

/** Fields the form owns; the cached picture changes on its own and must not reset an edit. */
function formKey(background: Background): string {
  if (background.type !== "image") return background.type;
  if (background.source === "local") return `local\n${background.periodMinutes}`;
  return `${background.source}\n${background.key ?? ""}`;
}

/** Follows a replaced background (restore, reset, another tab) without clobbering an edit. */
$effect(() => {
  const background = settings.background;
  const key = formKey(background);
  if (key === syncedBackgroundKey) return;
  syncedBackgroundKey = key;
  periodMinutes = background.type === "image" && background.source === "local" ? background.periodMinutes : 0;
  // Keep the last key while another service is selected, so returning to NASA does not lose it.
  if (background.type === "image" && background.source === "nasa") nasaKey = background.key ?? "";
});

/** Rejects files the browser cannot decode, so the slideshow never stalls on one. */
async function canDecode(file: File): Promise<boolean> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return true;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function isTiff(file: File): boolean {
  return file.type === "image/tiff" || file.type === "image/x-tiff" || /\.tiff?$/i.test(file.name);
}

/** Firefox cannot paint TIFF, so decode it to WebP before storing it. */
async function prepareImage(file: File): Promise<Blob | null> {
  if (!isTiff(file)) return (await canDecode(file)) ? file : null;
  try {
    const { tiffToWebp } = await import("../../platform/tiff");
    return await tiffToWebp(file);
  } catch (error) {
    logger.debug("wallpaper", "could not decode the TIFF image", error);
    return null;
  }
}

function deleteStored(ids: string[]): Promise<unknown[]> {
  return Promise.all(ids.map((id) => deleteWallpaper(id).catch(() => undefined)));
}

async function storeLocalFiles(files: File[], emptyMessage: string) {
  imageError = null;
  if (files.length === 0) {
    imageError = emptyMessage;
    return;
  }

  const images: Blob[] = [];
  const unsupported: string[] = [];
  const unreadable: string[] = [];
  for (const file of files) {
    if (!file.type.startsWith("image/") && !isTiff(file)) {
      unsupported.push(file.name);
      continue;
    }
    const image = await prepareImage(file);
    if (image) images.push(image);
    else unreadable.push(file.name);
  }
  const failure =
    unsupported.length > 0
      ? t("unsupportedImages", [unsupported.join(", ")])
      : unreadable.length > 0
        ? t("couldNotReadImage")
        : null;
  if (images.length === 0) {
    imageError = failure;
    return;
  }
  if (failure) imageError = failure;

  const ids: string[] = [];
  try {
    for (const image of images) {
      const id = crypto.randomUUID();
      await putWallpaper({ id, blob: image, fetchedAt: Date.now() });
      ids.push(id);
    }

    const background = settings.background;
    // The user may have changed the background while the images decoded or stored.
    if (background.type !== "image" || background.source !== "local") {
      await deleteStored(ids);
      return;
    }
    const kept = background.imageIds;
    const period =
      kept.length + ids.length > 1
        ? normalisePeriodMinutes(periodMinutes) ||
          normalisePeriodMinutes(background.periodMinutes) ||
          DEFAULT_SLIDESHOW_PERIOD_MINUTES
        : 0;
    onchange({
      ...settings,
      background: { ...background, imageIds: [...kept, ...ids], periodMinutes: period },
    });
  } catch (error) {
    await deleteStored(ids);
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
  if (background.type !== "image" || background.source !== "local") return;
  const minutes = normalisePeriodMinutes(periodMinutes);
  periodMinutes = minutes;
  onchange({ ...settings, background: { ...background, periodMinutes: minutes } });
}

/** Switches the background kind; the store drops images the new background no longer keeps. */
async function setImageType(event: Event) {
  const input = event.currentTarget as HTMLSelectElement;
  const value = input.value;
  const token = ++imageTypeRequest;
  imageError = null;
  // Picture adjustments follow the choice to another image source; they do not apply to the others.
  const carried = settings.background.type === "image" ? settings.background.effects : undefined;
  const carriedEffects = carried ? { effects: carried } : {};

  if (value === "none") {
    onchange({ ...settings, background: { type: "none" } });
    return;
  }
  if (value === "diorama") {
    onchange({ ...settings, background: { type: "diorama" } });
    return;
  }
  if (value === "logo") {
    onchange({ ...settings, background: { type: "logo" } });
    return;
  }
  if (value === "local") {
    const background = settings.background;
    if (background.type === "image" && background.source === "local") return;
    onchange({
      ...settings,
      background: { type: "image", source: "local", imageIds: [], periodMinutes: 0, ...carriedEffects },
    });
    return;
  }

  const source = value as DailySource;
  // The permission prompt needs this change event, so ask before applying the choice.
  if (!(await requestDailyAccess(source))) {
    if (token !== imageTypeRequest) return;
    imageError = t("allowImageHosts");
    input.value = imageType;
    return;
  }
  // A newer choice may have landed while the prompt was open; keep that one.
  if (token !== imageTypeRequest) return;
  const key = source === "nasa" ? nasaKey.trim() : "";
  onchange({
    ...settings,
    background: { type: "image", source, ...(key ? { key } : {}), ...carriedEffects },
  });
}

function applyNasaKey() {
  const background = settings.background;
  if (background.type !== "image" || background.source !== "nasa") return;
  const key = nasaKey.trim();
  const carried = background.effects;
  // Dropping the cached picture makes a new key fetch at once instead of waiting for the poll.
  onchange({
    ...settings,
    background: { type: "image", source: "nasa", ...(key ? { key } : {}), ...(carried ? { effects: carried } : {}) },
  });
}

function setImageEffect(key: keyof WallpaperEffects, event: Event) {
  const background = settings.background;
  if (background.type !== "image") return;
  const value = Number((event.currentTarget as HTMLInputElement).value);
  // Dragging previews; releasing the slider persists the value.
  onchange(
    { ...settings, background: { ...background, effects: { ...wallpaperEffects(background), [key]: value } } },
    false,
  );
}

const commitEffects = () => commitChange(settings, onchange);

function setEffect(event: Event) {
  onchange({ ...settings, effect: (event.currentTarget as HTMLSelectElement).value as Effect });
}
</script>

<fieldset>
  <Legend title={t("background")} hint={t("backgroundHint")} />
  <label class="row">
    <span>{t("ambientEffect")}</span>
    <select value={settings.effect} disabled={settings.background.type === "diorama"} onchange={setEffect}>
      <option value="none">{t("none")}</option>
      <option value="matrix">{t("matrix")}</option>
      <option value="dust">{t("dust")}</option>
      <option value="rain">{t("rain")}</option>
      <option value="snow">{t("snow")}</option>
      <option value="spotlights">{t("spotlights")}</option>
    </select>
  </label>
  {#if settings.background.type === "diorama"}
    <p class="hint">{t("effectDioramaHint")}</p>
  {/if}
  <label class="row">
    <span>{t("imageType")}</span>
    <select value={imageType} onchange={setImageType}>
      <option value="none">{t("none")}</option>
      <option value="diorama">{t("diorama")}</option>
      <option value="logo">{t("jambo")}</option>
      <option value="local">{t("localImages")}</option>
      {#each IMAGE_SOURCES as { source, label } (source)}
        <option value={source}>{label}</option>
      {/each}
    </select>
  </label>
  {#if settings.background.type === "image"}
    <label class="row">
      <span>{t("dim")}</span>
      <input
        id="wallpaper-dim"
        type="range"
        min="0"
        max={WALLPAPER_DIM_MAX}
        step={WALLPAPER_DIM_STEP}
        value={effects.dim}
        aria-label={t("dim")}
        oninput={(event) => setImageEffect("dim", event)}
        onchange={commitEffects}
      >
      <output for="wallpaper-dim">{Math.round(effects.dim * 100)}%</output>
    </label>
    <label class="row">
      <span>{t("blur")}</span>
      <input
        id="wallpaper-blur"
        type="range"
        min="0"
        max={WALLPAPER_BLUR_MAX}
        step={WALLPAPER_BLUR_STEP}
        value={effects.blur}
        aria-label={t("blur")}
        oninput={(event) => setImageEffect("blur", event)}
        onchange={commitEffects}
      >
      <output for="wallpaper-blur">{effects.blur}px</output>
    </label>
    <label class="row">
      <span>{t("greyscale")}</span>
      <input
        id="wallpaper-greyscale"
        type="range"
        min="0"
        max={WALLPAPER_GRAYSCALE_MAX}
        step={WALLPAPER_GRAYSCALE_STEP}
        value={effects.grayscale}
        aria-label={t("greyscale")}
        oninput={(event) => setImageEffect("grayscale", event)}
        onchange={commitEffects}
      >
      <output for="wallpaper-greyscale">{Math.round(effects.grayscale * 100)}%</output>
    </label>
  {/if}
  {#if settings.background.type === "image" && settings.background.source === "local"}
    <div class="row">
      <span>
        {t("localImages")}
        <span class="hint">{t("selectedImages", [String(localCount)])}</span>
      </span>
      <label class="file-action">
        {t("addImages")}
        <input type="file" accept="image/*" multiple onchange={useLocalFiles}>
      </label>
    </div>
    <label class="row">
      <span>{t("rotateEvery")}</span>
      <input type="number" min="0" max={MAX_PERIOD_MINUTES} step="5" bind:value={periodMinutes} onchange={applyPeriod}>
    </label>
  {:else if settings.background.type === "image" && settings.background.source === "nasa"}
    <label class="row">
      <span>{t("nasaKey")}</span>
      <input bind:value={nasaKey} placeholder="DEMO_KEY" onchange={applyNasaKey}>
    </label>
    <p class="hint">
      {t("nasaKeyHint")}
      <a href="https://api.nasa.gov" target="_blank" rel="noreferrer">{t("getNasaKey")}</a>
    </p>
  {:else if credit}
    <p class="hint">
      {t("imageCredit")}:
      {#if credit.href}
        <a href={credit.href} target="_blank" rel="noreferrer">{credit.text}</a>
      {:else}
        {credit.text}
      {/if}
    </p>
  {/if}
  {#if imageError}
    <p class="error" role="alert">{imageError}</p>
  {/if}
</fieldset>
