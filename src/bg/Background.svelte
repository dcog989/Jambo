<script lang="ts">
import { onDestroy } from "svelte";
import type { WallpaperSample } from "../contrast/sample";
import { sampleWallpaper } from "../contrast/sample";
import type { Background } from "../model/types";
import { logger } from "../platform/log";
import type { WallpaperRecord } from "../storage/wallpapers";
import { getWallpaper, newestCached, putWallpaper } from "../storage/wallpapers";
import { nextRotationDelay, wallpaperIndex } from "./wallpaper";

const REMOTE_MAX_AGE_MS = 60 * 60 * 1000;

let { settings, onsample }: { settings: Background; onsample: (sample: WallpaperSample | null) => void } = $props();

let url = $state<string | null>(null);
let now = $state(Date.now());
let objectUrl: string | null = null;

onDestroy(() => {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
});

function applyUrl(next: string | null) {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = next;
  url = next;
}

$effect(() => {
  const background = settings;
  const at = now;
  let cancelled = false;

  void (async () => {
    const record = await resolve(background, at);
    if (cancelled) return;

    if (!record) {
      applyUrl(null);
      onsample(null);
      return;
    }

    applyUrl(URL.createObjectURL(record.blob));
    const sample = await sampleWallpaper(record.blob).catch((error) => {
      logger.debug("background", "wallpaper sample failed", error);
      return null;
    });
    if (!cancelled) onsample(sample);
  })();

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

async function resolve(background: Background, at: number): Promise<WallpaperRecord | null> {
  if (background.type !== "image") return null;
  if (background.source === "local") {
    if (!background.imageIds.length) return null;
    const index = wallpaperIndex(at, background.periodMinutes, background.imageIds.length);
    const id = background.imageIds[index];
    return id ? getWallpaper(id) : null;
  }
  if (!background.imageUrls.length) return null;

  const index = wallpaperIndex(at, background.periodMinutes, background.imageUrls.length);
  const target = background.imageUrls[index];
  if (!target) return null;

  const cached = await getWallpaper(target);
  if (cached && Date.now() - cached.fetchedAt < REMOTE_MAX_AGE_MS) return cached;

  try {
    // Revalidate with the server's cached copy so a changed image is picked up without a custom header.
    const response = await fetch(target, { cache: "no-cache" });
    if (!response.ok) throw new Error("Image request failed.");
    const blob = await response.blob();
    const record: WallpaperRecord = {
      id: target,
      source: "remote",
      blob,
      fetchedAt: Date.now(),
    };
    await putWallpaper(record);
    return record;
  } catch (error) {
    logger.debug("background", "wallpaper fetch failed", error);
    return cached ?? (await newestCached(background.imageUrls));
  }
}
</script>

{#if url}
  <div class="wallpaper" style:background-image={`url("${url}")`}></div>
{/if}

<style>
.wallpaper {
  position: fixed;
  inset: 0;
  z-index: var(--layer-background);
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  pointer-events: none;
}
</style>
