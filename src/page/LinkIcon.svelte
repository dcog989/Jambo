<script lang="ts">
import { onDestroy } from "svelte";
import { linkIcon, possibleIconUrls } from "../model/icon";
import {
  type IconLoad,
  iconPixelSize,
  iconTargetPixels,
  optimiseIcon,
  readIcon,
  resolveIcons,
} from "../model/iconImage";
import type { IconSource, Link } from "../model/types";
import { logger } from "../platform/log";
import { cachedIcon, getIcon, type IconRecord, putIcon, putIconFailure } from "../storage/icons";

let { link, source, size }: { link: Link; source: IconSource; size: number } = $props();

/** Give up on a URL after this many failed fetches; clearing the icon cache resets the counts. */
const MAX_ATTEMPTS = 5;
/** A favicon that has not answered by now is not worth the wait. */
const FETCH_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_STATUS = 408;
const TOO_MANY_REQUESTS_STATUS = 429;
const SERVER_ERROR_STATUS = 500;

/** A busy or unavailable service can answer later; only a definitive response counts as a dead URL. */
function isTransientStatus(status: number): boolean {
  return status === REQUEST_TIMEOUT_STATUS || status === TOO_MANY_REQUESTS_STATUS || status >= SERVER_ERROR_STATUS;
}

const icon = $derived(linkIcon(link.title, link.href));
/** Badge text fills the tile: a single letter stays large, a longer badge shrinks to fit. */
const BADGE_SCALES = [0.375, 0.3, 0.24, 0.2];
const badgeScale = $derived(BADGE_SCALES[Math.min(Math.max(1, icon.label.length), BADGE_SCALES.length) - 1]);
const customIcon = $derived(link.icon ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(link.icon)}` : null);
const target = $derived(iconTargetPixels(size));

let excluded = $state<string[]>([]);
let currentUrl = $state<string | null>(null);
let src = $state<string | null>(null);
let loaded = $state(false);
/** A cached icon skips the fade it would otherwise cross-fade from the monogram. */
let instant = $state(false);
let host: HTMLElement | undefined = $state();
let visible = $state(false);
/** The custom icon source that failed to decode, so the monogram can show instead. */
let failedCustom = $state<string | null>(null);

/** Inputs whose icon is shown or loading; a rebuild that changes nothing keeps the image. */
let shownKey: string | null = null;
/** Blob URL on screen, revoked when it is replaced or the component goes away. */
let created: string | null = null;
/** Bumped to abandon an in-flight resolve when the inputs change. */
let run = 0;

onDestroy(() => {
  run += 1;
  if (created) URL.revokeObjectURL(created);
});

/** True when a candidate can be painted without a network request. */
function hasCached(urls: string[]): boolean {
  return urls.some((url) => {
    const entry = cachedIcon(url);
    return entry !== undefined && !("failures" in entry);
  });
}

function show(url: string, blob: Blob, cached: boolean): void {
  const next = URL.createObjectURL(blob);
  if (created) URL.revokeObjectURL(created);
  created = next;
  if (!loaded) instant = cached;
  currentUrl = url;
  src = next;
}

const urls = $derived.by(() => {
  if (source !== "remote") return [];
  return possibleIconUrls(link.href).filter((url) => !excluded.includes(url));
});

async function resolvePixels(record: IconRecord): Promise<number> {
  if (record.pixels !== undefined) return record.pixels;
  const pixels = await iconPixelSize(record.blob);
  void putIcon({ ...record, pixels }).catch((error) => {
    logger.debug("icon", "could not update the cached icon size", error);
  });
  return pixels;
}

async function load(url: string): Promise<IconLoad> {
  const entry =
    cachedIcon(url) ??
    (await getIcon(url).catch((error) => {
      logger.debug("icon", "could not read the icon cache", error);
      return undefined;
    }));

  if (entry && !("failures" in entry)) {
    return { image: { blob: entry.blob, pixels: await resolvePixels(entry) }, cached: true };
  }

  const attempts = entry ? entry.failures : 0;
  if (attempts >= MAX_ATTEMPTS) return {};

  let response: Response;
  try {
    response = await fetch(url, {
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (error) {
    logger.debug("icon", "could not reach the icon service", error);
    return { unreachable: true };
  }
  // An answered request, including Google's 404 globe, is not an icon worth showing.
  if (!response.ok) {
    if (isTransientStatus(response.status)) return {};
    return rememberFailure(url, attempts);
  }

  let blob: Blob | undefined;
  try {
    blob = await readIcon(response);
  } catch (error) {
    logger.debug("icon", "could not read the remote icon", error);
    return {};
  }
  if (!blob) return rememberFailure(url, attempts);
  const image = await optimiseIcon(blob);
  if (image.pixels <= 0) return rememberFailure(url, attempts);
  void putIcon({ url, blob: image.blob, pixels: image.pixels }).catch((error) => {
    logger.debug("icon", "could not cache the remote icon", error);
  });
  return { image };
}

function rememberFailure(url: string, attempts: number): IconLoad {
  void putIconFailure(url, attempts + 1).catch((error) => {
    logger.debug("icon", "could not remember a missing icon", error);
  });
  return {};
}

$effect(() => {
  const element = host;
  if (!element || visible) return;

  // A preloaded icon can paint with the first frame, so it need not wait to scroll into view.
  if (hasCached(urls)) {
    visible = true;
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      visible = true;
      observer.disconnect();
    },
    { rootMargin: "200px" },
  );
  observer.observe(element);
  return () => observer.disconnect();
});

$effect(() => {
  if (link.icon || !visible) return;
  const list = urls;
  const needed = target;
  // The board object is rebuilt after every storage write, but the icon inputs do not change.
  const key = `${link.href}\n${source}\n${list.join("\n")}\n${needed}`;
  if (key === shownKey) return;
  shownKey = key;

  // A new host or source must not keep the previous favicon on screen.
  if (created) URL.revokeObjectURL(created);
  created = null;
  currentUrl = null;
  src = null;
  loaded = false;
  instant = false;

  const id = ++run;
  const cancelled = () => id !== run;
  void (async () => {
    const fallback = await resolveIcons(
      list,
      needed,
      load,
      (url, image, cached) => show(url, image.blob, cached),
      cancelled,
    );
    if (cancelled() || !fallback) return;
    // Without host access a fetch fails while the image element can still load the URL.
    currentUrl = fallback;
    src = fallback;
  })();
});

function countFailure(url: string): void {
  const entry = cachedIcon(url);
  const attempts = entry && "failures" in entry ? entry.failures : 0;
  void putIconFailure(url, attempts + 1).catch((error) => {
    logger.debug("icon", "could not remember a missing icon", error);
  });
}

function onerror() {
  if (!currentUrl || excluded.includes(currentUrl)) return;
  excluded = [...excluded, currentUrl];
  // The image element could not load it either, so this URL is a dead end.
  countFailure(currentUrl);
}
</script>

{#if customIcon}
  <span class={["host loaded", { fallback: customIcon === failedCustom }]}>
    <span class="icon monogram" style:background-color={icon.colour} style:--badge-scale={badgeScale} aria-hidden="true"
      >{icon.label}</span
    >
    <img class="icon" src={customIcon} alt="" aria-hidden="true" onerror={() => (failedCustom = customIcon)}>
  </span>
{:else}
  <span class={["host", { loaded, instant }]} bind:this={host}>
    <span class="icon monogram" style:background-color={icon.colour} style:--badge-scale={badgeScale} aria-hidden="true"
      >{icon.label}</span
    >
    {#if src}
      <img
        class="icon"
        {src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        referrerpolicy="no-referrer"
        onload={() => (loaded = true)}
        {onerror}
      >
    {/if}
  </span>
{/if}

<style>
.host {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
}

.icon {
  grid-area: 1 / 1;
  display: block;
  width: calc(var(--icon-size, 2rem) * 0.75);
  height: calc(var(--icon-size, 2rem) * 0.75);
  border-radius: calc(var(--icon-size, 2rem) * 0.1875);
}

/* The monogram holds the tile until the image has painted over it. */
.monogram {
  display: grid;
  place-items: center;
  color: #fff;
  font-size: calc(var(--icon-size, 2rem) * var(--badge-scale, 0.375));
  font-weight: 600;
  line-height: 1;
  transition: opacity var(--fade-duration) ease;
}

img.icon {
  opacity: 0;
  transition: opacity var(--fade-duration) ease;
}

.host.loaded img.icon {
  opacity: 1;
}

.host.loaded .monogram {
  opacity: 0;
}

/* A custom icon that cannot decode falls back to the monogram. */
.host.fallback img.icon {
  display: none;
}

.host.fallback .monogram {
  opacity: 1;
}

/* A cached icon is ready on the first frame, where a fade would read as a flicker. */
.host.instant img.icon,
.host.instant .monogram {
  transition: none;
}

@media (prefers-reduced-motion: reduce) {
  .monogram,
  img.icon {
    transition: none;
  }
}
</style>
