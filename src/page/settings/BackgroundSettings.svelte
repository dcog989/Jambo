<script lang="ts">
import { plural, t } from "../../i18n";
import {
  type Background,
  type Effect,
  MAX_PERIOD_MINUTES,
  normalisePeriodMinutes,
  type Settings,
} from "../../model/types";
import { httpsUrl } from "../../model/url";
import { requestHostAccess } from "../../platform/browser";
import { logger } from "../../platform/log";
import { deleteWallpaper, putWallpaper } from "../../storage/wallpapers";
import Radio from "./Radio.svelte";

const DEFAULT_SLIDESHOW_PERIOD_MINUTES = 60;

let { settings, onchange }: { settings: Settings; onchange: (next: Settings, persist?: boolean) => void } = $props();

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

function setEffect(event: Event) {
  onchange({ ...settings, effect: (event.currentTarget as HTMLSelectElement).value as Effect });
}
</script>

<fieldset>
  <legend>{t("background")}</legend>
  <div class="row">
    <span>{t("backgroundType")}</span>
    <span class="checks" role="radiogroup" aria-label={t("backgroundType")}>
      <Radio
        name="background-type"
        value="none"
        label={t("none")}
        checked={settings.background.type === "none"}
        change={setBackgroundKind}
      />
      <Radio
        name="background-type"
        value="diorama"
        label={t("diorama")}
        checked={settings.background.type === "diorama"}
        change={setBackgroundKind}
      />
      <Radio
        name="background-type"
        value="logo"
        label={t("jambo")}
        checked={settings.background.type === "logo"}
        change={setBackgroundKind}
      />
      <Radio
        name="background-type"
        value="image"
        label={t("images")}
        checked={settings.background.type === "image"}
        change={setBackgroundKind}
      />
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
      <input type="number" min="0" max={MAX_PERIOD_MINUTES} step="5" bind:value={periodMinutes} onchange={applyPeriod}>
    </label>
    <label class="image-urls">
      {t("imageUrlsLabel")}
      <textarea bind:value={imageUrlsText} rows="3" placeholder="https://…" onchange={applyRemoteImages}></textarea>
    </label>
    {#if imageSource === "remote"}
      <p class="hint">{t("usingImages", [plural("remoteImageCount", remoteCount)])}</p>
    {/if}
    {#if imageError}
      <p class="error" role="alert">{imageError}</p>
    {/if}
  {/if}
</fieldset>
