<script lang="ts">
import { onDestroy } from "svelte";
import {
  applyWallpaperEffects,
  regionKey,
  type SampleRegion,
  sampleWallpaper,
  type WallpaperSample,
  WHOLE_SAMPLE_KEY,
} from "../contrast/sample";
import { type Background, type DailyBackground, type WallpaperEffects, wallpaperEffects } from "../model/types";
import { logger } from "../platform/log";
import { onVisibilityChange } from "../platform/visibility";
import { cachedWallpaperSample, rememberWallpaperSample } from "../storage/samples";
import type { WallpaperRecord } from "../storage/wallpapers";
import { getWallpaper, newestCached, putWallpaper } from "../storage/wallpapers";
import { DAILY_REFRESH_MS, DAILY_RETRY_MS, fetchDaily, nextDailyDelay } from "./daily";
import { nextRotationDelay, wallpaperIndex } from "./wallpaper";

/** Sets the wallpaper fade duration as well as the prune delay, so the two never drift. */
const FADE_MS = 1500;
/** A blur bleeds past the layer edges; overscan this multiple of its radius to keep them covered. */
const BLUR_BLEED = 3;

interface Layer {
  id: number;
  url: string;
  /** When it was put on screen, so a covered layer is not dropped before the fade ends. */
  at: number;
}

interface Loaded {
  record: WallpaperRecord;
  /** A newer picture to swap in once this cached one is on screen. */
  refresh?: () => Promise<WallpaperRecord | null>;
}

let {
  settings,
  region,
  onsample,
  onupdate,
}: {
  settings: Background;
  region: SampleRegion;
  onsample: (sample: WallpaperSample | null) => void;
  onupdate: (next: Background) => void;
} = $props();

/** Newest layer last; the one beneath stays until the crossfade ends. */
let layers = $state<Layer[]>([]);
let now = $state(Date.now());

const effects = $derived(wallpaperEffects(settings));
const filter = $derived(
  [effects.blur > 0 ? `blur(${effects.blur}px)` : "", effects.grayscale > 0 ? `grayscale(${effects.grayscale})` : ""]
    .filter(Boolean)
    .join(" ") || "none",
);
/** Keeps the blurred edges outside the viewport instead of showing the page colour through them. */
const bleed = $derived(Math.ceil(effects.blur * BLUR_BLEED));

let nextId = 0;
let shownKey: string | null = null;
let pruneTimer: ReturnType<typeof setTimeout> | undefined;
const objectUrls = new Set<string>();

onDestroy(() => {
  if (pruneTimer !== undefined) clearTimeout(pruneTimer);
  for (const url of objectUrls) URL.revokeObjectURL(url);
});

$effect(() => {
  const background = settings;
  const area = region;
  const at = now;
  let cancelled = false;

  void (async () => {
    const loaded = await resolve(background, at, () => cancelled);
    if (cancelled) return;

    if (!loaded) {
      shownKey = null;
      clearLayers();
      onsample(null);
      return;
    }

    await display(loaded.record, area, effects, () => cancelled);
    if (cancelled || !loaded.refresh) return;

    const fresh = await loaded.refresh();
    if (cancelled || !fresh) return;
    await display(fresh, area, effects, () => cancelled);
  })().catch((error) => logger.debug("background", "could not load the wallpaper", error));

  const period = background.type === "image" && background.source === "local" ? background.periodMinutes : 0;
  const daily = background.type === "image" && background.source !== "local";
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clear = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  const schedule = () => {
    clear();
    if (cancelled || document.visibilityState !== "visible") return;
    const delay = daily
      ? nextDailyDelay(Date.now(), background.cached?.fetchedAt)
      : nextRotationDelay(Date.now(), period);
    if (delay > 0) {
      timer = setTimeout(() => (now = Date.now()), delay);
    } else if (daily) {
      // A stale cache means the refresh failed or is still in flight, so retry on the shorter beat.
      timer = setTimeout(() => (now = Date.now()), DAILY_RETRY_MS);
    }
  };

  const stopVisibility = onVisibilityChange((visible) => {
    if (visible) {
      now = Date.now();
      schedule();
    } else {
      clear();
    }
  });

  schedule();

  return () => {
    cancelled = true;
    clear();
    stopVisibility();
  };
});

/** Shows a record unless it is already on screen, so refocusing a tab no longer repaints it. */
async function display(
  record: WallpaperRecord,
  area: SampleRegion,
  effects: WallpaperEffects,
  cancelled: () => boolean,
): Promise<void> {
  const key = `${record.id}:${record.fetchedAt}`;
  if (key !== shownKey) {
    if (!(await present(record.blob, cancelled)) || cancelled()) return;
    shownKey = key;
  }

  // A remembered colour skips the second decode of the same image on the next new tab.
  const region = regionKey(area);
  const remembered = cachedWallpaperSample(record.id, region);
  const rememberedBackground = cachedWallpaperSample(record.id, WHOLE_SAMPLE_KEY);
  if (remembered && rememberedBackground) {
    onsample(applyWallpaperEffects({ widgets: remembered, background: rememberedBackground }, effects));
    return;
  }

  const sample = await sampleWallpaper(record.blob, area).catch((error) => {
    logger.debug("background", "wallpaper sample failed", error);
    return null;
  });
  if (cancelled()) return;
  if (!sample) {
    // An unreadable picture must not keep the previous one's colours on the widgets.
    onsample(null);
    return;
  }
  onsample(applyWallpaperEffects(sample, effects));
  // Cache the neutral samples, so an adjustment change reuses them instead of decoding the picture again.
  rememberWallpaperSample(record.id, region, sample.widgets);
  if (sample.background) rememberWallpaperSample(record.id, WHOLE_SAMPLE_KEY, sample.background);
}

/** Decodes first, then stacks the image over the current one to fade in. */
async function present(blob: Blob, cancelled: () => boolean): Promise<boolean> {
  const url = URL.createObjectURL(blob);
  objectUrls.add(url);
  try {
    await decode(url);
  } catch (error) {
    logger.debug("background", "wallpaper decode failed", error);
    forget(url);
    return false;
  }
  if (cancelled()) {
    forget(url);
    return false;
  }

  const previous = layers.at(-1);
  const at = Date.now();
  // Keep the layer beneath until the incoming one has faded in: a second paint within
  // FADE_MS (refetch, settings change) must not reveal the background colour.
  const kept = layers.filter((layer) => layer === previous || at - layer.at < FADE_MS);
  layers = [...kept, { id: nextId++, url, at }];
  schedulePrune();
  return true;
}

function decode(url: string): Promise<void> {
  const image = new Image();
  image.src = url;
  return image.decode();
}

function clearLayers(): void {
  layers = [];
  if (pruneTimer !== undefined) {
    clearTimeout(pruneTimer);
    pruneTimer = undefined;
  }
  prune([]);
}

/** Revokes the covered layers once the incoming one has finished fading. */
function schedulePrune(): void {
  if (pruneTimer !== undefined) clearTimeout(pruneTimer);
  pruneTimer = setTimeout(() => {
    pruneTimer = undefined;
    // Drop the covered layer so only one wallpaper is kept alive.
    layers = layers.slice(-1);
    prune(layers);
  }, FADE_MS);
}

function prune(keep: Layer[]): void {
  const live = new Set(keep.map((layer) => layer.url));
  for (const url of objectUrls) {
    if (live.has(url)) continue;
    forget(url);
  }
}

function forget(url: string): void {
  objectUrls.delete(url);
  URL.revokeObjectURL(url);
}

async function resolve(background: Background, at: number, cancelled: () => boolean): Promise<Loaded | null> {
  if (background.type !== "image") return null;
  if (background.source === "local") {
    if (!background.imageIds.length) return null;
    const index = wallpaperIndex(at, background.periodMinutes, background.imageIds.length);
    const id = background.imageIds[index];
    const record = id ? await getWallpaper(id) : undefined;
    if (record) return { record };
    // A stored blob can go missing; show the newest one that is left rather than nothing.
    const fallback = await newestCached(background.imageIds);
    return fallback ? { record: fallback } : null;
  }

  const cached = background.cached;
  if (cached) {
    const record = await getWallpaper(cached.url);
    if (record) {
      // The cached picture paints at once; a stale one is replaced behind the fade.
      return Date.now() - cached.fetchedAt < DAILY_REFRESH_MS
        ? { record }
        : { record, refresh: () => loadDaily(background, cancelled) };
    }
  }

  // No usable copy (first use, a restored backup, or a new device): fetch before painting.
  const fresh = await loadDaily(background, cancelled);
  return fresh ? { record: fresh } : null;
}

async function loadDaily(background: DailyBackground, cancelled: () => boolean): Promise<WallpaperRecord | null> {
  const previous = background.cached;
  try {
    const picture = await fetchDaily(background.source);
    // A provider switch while the request was in flight must not overwrite the new choice.
    if (cancelled()) return null;

    if (previous && picture.url === previous.url) {
      const record = await getWallpaper(previous.url);
      if (cancelled()) return null;
      if (record) {
        // The service still serves the same picture; only record that it was checked.
        onupdate({ ...background, cached: { ...picture, credit: picture.credit ?? previous.credit } });
        return record;
      }
    }
    const record = await download(picture.url);
    if (cancelled()) return null;
    await putWallpaper(record);
    // A source switch made while the blob was written must not be undone by this refresh.
    if (cancelled()) return null;
    // Persist only once the picture is stored, so a failed download keeps the previous image.
    onupdate({ ...background, cached: picture });
    return record;
  } catch (error) {
    logger.warn("background", "image of the day failed", error);
    if (cancelled() || !previous) return null;
    return (await getWallpaper(previous.url)) ?? null;
  }
}

async function download(target: string): Promise<WallpaperRecord> {
  // Revalidate with the server's cached copy so a changed image is picked up without a custom header.
  const response = await fetch(target, { cache: "no-cache" });
  if (!response.ok) throw new Error("Image request failed.");
  return { id: target, blob: await response.blob(), fetchedAt: Date.now() };
}
</script>

{#if settings.type === "logo"}
  <div class="backdrop logo"><img src="./icons/icon.svg" alt="" width="600" height="600"></div>
{/if}

{#each layers as layer (layer.id)}
  <div
    class={["backdrop wallpaper", { blurred: bleed > 0 }]}
    style:--wallpaper-fade={`${FADE_MS}ms`}
    style:--wallpaper-bleed={`${bleed}px`}
    style:background-image={`url("${layer.url}")`}
    style:filter={filter}
  ></div>
{/each}

{#if effects.dim > 0}
  <div class="backdrop dim" style:opacity={effects.dim}></div>
{/if}

<style>
.logo {
  display: grid;
  place-items: center;
}

.logo img {
  width: 33vw;
  height: auto;
}

.wallpaper {
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  animation: wallpaper-in var(--wallpaper-fade, 1500ms) ease;
}

/* Blur samples past the edges, so the layer covers the bleed instead of showing the page under it. */
.wallpaper.blurred {
  inset: calc(-1 * var(--wallpaper-bleed, 0px));
  width: auto;
  height: auto;
}

.dim {
  background: #000;
}

@keyframes wallpaper-in {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .wallpaper {
    animation: none;
  }
}
</style>
