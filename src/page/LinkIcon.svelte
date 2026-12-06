<script lang="ts">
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
let host: HTMLElement | undefined = $state();
let visible = $state(false);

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
    return { image: { blob: entry.blob, pixels: await resolvePixels(entry) } };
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
  if (!element) return;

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
  let cancelled = false;
  let created: string | null = null;

  src = null;
  currentUrl = null;
  loaded = false;

  void (async () => {
    let bestPixels = -1;
    let unreachable: string | undefined;

    for (const url of list) {
      const { image, unreachable: blocked } = await load(url);
      if (cancelled) return;
      if (blocked) unreachable ??= url;
      if (!image || image.pixels <= bestPixels) continue;

      bestPixels = image.pixels;
      const next = URL.createObjectURL(image.blob);
      if (created) URL.revokeObjectURL(created);
      created = next;
      currentUrl = url;
      src = next;

      if (bestPixels >= needed) return;
    }

    if (bestPixels >= 0 || !unreachable) return;
    // Without host access a fetch fails while the image element can still load the URL.
    currentUrl = unreachable;
    src = unreachable;
  })();

  return () => {
    cancelled = true;
    if (created) URL.revokeObjectURL(created);
  };
});

function onerror() {
  if (currentUrl && !excluded.includes(currentUrl)) excluded = [...excluded, currentUrl];
}
</script>

{#if customIcon}
  <span class="host loaded">
    <img class="icon" src={customIcon} alt="" aria-hidden="true">
  </span>
{:else}
  <span class="host" class:loaded bind:this={host}>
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

@media (prefers-reduced-motion: reduce) {
  .monogram,
  img.icon {
    transition: none;
  }
}
</style>
