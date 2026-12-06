<script lang="ts">
import { onDestroy } from "svelte";
import { duckDuckGoIconUrl, googleIconUrl, isGitHubHost, isGoogleHost, linkIcon, siteIconUrls } from "../model/icon";
import { type IconImage, iconPixelSize, iconTargetPixels, optimiseIcon } from "../model/iconImage";
import type { IconSource, Link } from "../model/types";
import { logger } from "../platform/log";
import { cachedIcon, getIcon, type IconRecord, putIcon, putIconFailure } from "../storage/wallpapers";

let { link, source, size }: { link: Link; source: IconSource; size: number } = $props();

/** Give up on a URL after this many failed fetches; clearing the icon cache resets the counts. */
const MAX_ATTEMPTS = 5;

type Stage = "duckduckgo" | "google" | "site";

interface LoadResult {
  image?: IconImage;
  /** Served from the local cache, so it can replace the monogram without a fade. */
  cached?: boolean;
  /** The request never reached the server, so an image element may still load the URL. */
  unreachable?: boolean;
}

const icon = $derived(linkIcon(link.title, link.href));
const customIcon = $derived(link.icon ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(link.icon)}` : null);
const target = $derived(iconTargetPixels(size));
const candidates = $derived.by<Stage[]>(() => {
  if (source !== "duckduckgo" || !icon.host) return [];
  // GitHub serves its own white mark, which the other services never return.
  if (isGitHubHost(icon.host)) return ["site"];
  // Google's own icons win; DuckDuckGo covers products its service has no icon for.
  return isGoogleHost(icon.host) ? ["google", "duckduckgo", "site"] : ["duckduckgo", "google", "site"];
});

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
  const list: string[] = [];
  for (const stage of candidates) {
    for (const url of stageUrls(stage)) {
      if (!excluded.includes(url) && !list.includes(url)) list.push(url);
    }
  }
  return list;
});

function stageUrls(stage: Stage): string[] {
  if (!icon.host) return [];
  if (stage === "duckduckgo") return [duckDuckGoIconUrl(icon.host)];
  if (stage === "google") return [googleIconUrl(icon.host, link.href)];
  return siteIconUrls(icon.host, link.href);
}

async function resolvePixels(record: IconRecord): Promise<number> {
  if (record.pixels !== undefined) return record.pixels;
  const pixels = await iconPixelSize(record.blob);
  void putIcon({ ...record, pixels }).catch((error) => {
    logger.debug("icon", "could not update the cached icon size", error);
  });
  return pixels;
}

async function load(url: string): Promise<LoadResult> {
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
    response = await fetch(url, { referrerPolicy: "no-referrer" });
  } catch (error) {
    logger.debug("icon", "could not reach the icon service", error);
    return { unreachable: true };
  }
  // An answered request, including Google's 404 globe, is not an icon worth showing.
  if (!response.ok) return rememberFailure(url, attempts);

  try {
    const image = await optimiseIcon(await response.blob());
    if (image.pixels <= 0) return rememberFailure(url, attempts);
    void putIcon({ url, blob: image.blob, pixels: image.pixels, fetchedAt: Date.now() }).catch((error) => {
      logger.debug("icon", "could not cache the remote icon", error);
    });
    return { image };
  } catch (error) {
    logger.debug("icon", "could not read the remote icon", error);
    return rememberFailure(url, attempts);
  }
}

function rememberFailure(url: string, attempts: number): LoadResult {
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
  void (async () => {
    let bestPixels = -1;
    let unreachable: string | undefined;

    for (const url of list) {
      const { image, cached, unreachable: blocked } = await load(url);
      if (id !== run) return;
      if (blocked) unreachable ??= url;
      if (!image || image.pixels <= bestPixels) continue;

      bestPixels = image.pixels;
      show(url, image.blob, cached === true);
      if (bestPixels >= needed) return;
    }

    if (bestPixels >= 0 || !unreachable) return;
    // Without host access a fetch fails while the image element can still load the URL.
    currentUrl = unreachable;
    src = unreachable;
  })();
});

function onerror() {
  if (currentUrl && !excluded.includes(currentUrl)) excluded = [...excluded, currentUrl];
}
</script>

{#if customIcon}
  <span class="host loaded" class:fallback={customIcon === failedCustom}>
    <span class="icon monogram" style:background-color={icon.colour} aria-hidden="true">{icon.label}</span>
    <img class="icon" src={customIcon} alt="" aria-hidden="true" onerror={() => (failedCustom = customIcon)}>
  </span>
{:else}
  <span class="host" class:loaded class:instant bind:this={host}>
    <span class="icon monogram" style:background-color={icon.colour} aria-hidden="true">{icon.label}</span>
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
  font-size: calc(var(--icon-size, 2rem) * 0.375);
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
