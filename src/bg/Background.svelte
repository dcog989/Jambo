<script lang="ts">
import { onDestroy } from "svelte";
import type { SampleRegion, WallpaperSample } from "../contrast/sample";
import { sampleWallpaper } from "../contrast/sample";
import type { Background } from "../model/types";
import { logger } from "../platform/log";
import type { WallpaperRecord } from "../storage/wallpapers";
import { getWallpaper, newestCached, putWallpaper } from "../storage/wallpapers";
import { nextRotationDelay, wallpaperIndex } from "./wallpaper";

const REMOTE_MAX_AGE_MS = 60 * 60 * 1000;
/** Must match the wallpaper animation in the style block. */
const FADE_MS = 600;

interface Layer {
  id: number;
  url: string;
  /** When it was put on screen, so a covered layer is not dropped before the fade ends. */
  at: number;
}

interface Loaded {
  record: WallpaperRecord;
  /** Remote URL whose cached copy went stale; refetched behind the fade. */
  refresh?: string;
}

let {
  settings,
  region,
  onsample,
}: { settings: Background; region: SampleRegion; onsample: (sample: WallpaperSample | null) => void } = $props();

/** Newest layer last; the one beneath stays until the crossfade ends. */
let layers = $state<Layer[]>([]);
let now = $state(Date.now());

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
    const loaded = await resolve(background, at);
    if (cancelled) return;

    if (!loaded) {
      shownKey = null;
      clearLayers();
      onsample(null);
      return;
    }

    await display(loaded.record, area, () => cancelled);
    if (cancelled || !loaded.refresh) return;

    const fresh = await revalidate(loaded.refresh);
    if (cancelled || !fresh) return;
    await display(fresh, area, () => cancelled);
  })().catch((error) => logger.debug("background", "could not load the wallpaper", error));

  const period = background.type === "image" ? background.periodMinutes : 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clear = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  const schedule = () => {
    clear();
    if (cancelled || period <= 0 || document.visibilityState !== "visible") return;
    timer = setTimeout(() => (now = Date.now()), nextRotationDelay(Date.now(), period));
  };

  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      now = Date.now();
      schedule();
    } else {
      clear();
    }
  };

  schedule();
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    cancelled = true;
    clear();
    document.removeEventListener("visibilitychange", onVisibility);
  };
});

/** Shows a record unless it is already on screen, so refocusing a tab no longer repaints it. */
async function display(record: WallpaperRecord, area: SampleRegion, cancelled: () => boolean): Promise<void> {
  const key = `${record.id}:${record.fetchedAt}`;
  if (key !== shownKey) {
    if (!(await present(record.blob, cancelled)) || cancelled()) return;
    shownKey = key;
  }

  const sample = await sampleWallpaper(record.blob, area).catch((error) => {
    logger.debug("background", "wallpaper sample failed", error);
    return null;
  });
  if (!cancelled()) onsample(sample);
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

async function resolve(background: Background, at: number): Promise<Loaded | null> {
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
  if (!background.imageUrls.length) return null;

  const index = wallpaperIndex(at, background.periodMinutes, background.imageUrls.length);
  const target = background.imageUrls[index];
  if (!target) return null;

  // A cached copy paints at once; a stale one is refetched after it is on screen.
  const cached = await getWallpaper(target);
  if (cached) {
    return { record: cached, refresh: Date.now() - cached.fetchedAt < REMOTE_MAX_AGE_MS ? undefined : target };
  }

  try {
    const record = await download(target);
    await putWallpaper(record);
    return { record };
  } catch (error) {
    logger.debug("background", "wallpaper fetch failed", error);
    const fallback = await newestCached(background.imageUrls);
    return fallback ? { record: fallback } : null;
  }
}

async function revalidate(target: string): Promise<WallpaperRecord | null> {
  try {
    const record = await download(target);
    await putWallpaper(record);
    return record;
  } catch (error) {
    logger.debug("background", "wallpaper revalidation failed", error);
    return null;
  }
}

async function download(target: string): Promise<WallpaperRecord> {
  // Revalidate with the server's cached copy so a changed image is picked up without a custom header.
  const response = await fetch(target, { cache: "no-cache" });
  if (!response.ok) throw new Error("Image request failed.");
  return { id: target, source: "remote", blob: await response.blob(), fetchedAt: Date.now() };
}
</script>

{#if settings.type === "logo"}
  <div class="logo"><img src="./icons/icon.svg" alt="" width="600" height="600"></div>
{/if}

{#each layers as layer (layer.id)}
  <div class="wallpaper" style:background-image={`url("${layer.url}")`}></div>
{/each}

<style>
.logo {
  position: fixed;
  inset: 0;
  z-index: var(--layer-background);
  display: grid;
  place-items: center;
  pointer-events: none;
}

.logo img {
  width: 33vw;
  height: auto;
}

.wallpaper {
  position: fixed;
  inset: 0;
  z-index: var(--layer-background);
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  pointer-events: none;
  animation: wallpaper-in 600ms ease;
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
