<script lang="ts">
import { duckDuckGoIconUrl, googleIconUrl, isGitHubHost, isGoogleHost, linkIcon, siteIconUrl } from "../model/icon";
import { type IconImage, iconPixelSize, iconTargetPixels, optimiseIcon } from "../model/iconImage";
import type { IconSource, Link } from "../model/types";
import { logger } from "../platform/log";
import { cachedIcon, getIcon, type IconRecord, putIcon } from "../storage/wallpapers";

let { link, source, size }: { link: Link; source: IconSource; size: number } = $props();

type Stage = "duckduckgo" | "google" | "site";

const icon = $derived(linkIcon(link.title, link.href));
const target = $derived(iconTargetPixels(size));
const candidates = $derived.by<Stage[]>(() => {
  if (source !== "duckduckgo" || !icon.host) return [];
  // GitHub serves its own white mark, which the other services never return.
  if (isGitHubHost(icon.host)) return ["site"];
  return isGoogleHost(icon.host) ? ["google", "site"] : ["duckduckgo", "google", "site"];
});

let excluded = $state<string[]>([]);
let currentUrl = $state<string | null>(null);
let src = $state<string | null>(null);
let loading = $state(false);
let host: HTMLElement | undefined = $state();
let visible = $state(false);

const urls = $derived.by(() => {
  const list: string[] = [];
  for (const stage of candidates) {
    const url = stageUrl(stage);
    if (url && !excluded.includes(url) && !list.includes(url)) list.push(url);
  }
  return list;
});

function stageUrl(stage: Stage): string | undefined {
  if (!icon.host) return undefined;
  if (stage === "duckduckgo") return duckDuckGoIconUrl(icon.host);
  if (stage === "google") return googleIconUrl(icon.host, link.href);
  return siteIconUrl(icon.host);
}

async function resolvePixels(record: IconRecord): Promise<number> {
  if (record.pixels !== undefined) return record.pixels;
  const pixels = await iconPixelSize(record.blob);
  void putIcon({ ...record, pixels }).catch((error) => {
    logger.debug("icon", "could not update the cached icon size", error);
  });
  return pixels;
}

async function load(url: string): Promise<IconImage | undefined> {
  const cached = cachedIcon(url);
  if (cached) return { blob: cached.blob, pixels: await resolvePixels(cached) };

  const stored = await getIcon(url).catch((error) => {
    logger.debug("icon", "could not read the icon cache", error);
    return undefined;
  });
  if (stored) return { blob: stored.blob, pixels: await resolvePixels(stored) };

  try {
    const response = await fetch(url, { referrerPolicy: "no-referrer" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const image = await optimiseIcon(await response.blob());
    void putIcon({ url, blob: image.blob, pixels: image.pixels, fetchedAt: Date.now() }).catch((error) => {
      logger.debug("icon", "could not cache the remote icon", error);
    });
    return image;
  } catch (error) {
    logger.debug("icon", "could not fetch the remote icon", error);
    return undefined;
  }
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
  if (!visible) return;
  const list = urls;
  const needed = target;
  let cancelled = false;
  let created: string | null = null;

  src = null;
  currentUrl = null;
  loading = true;

  void (async () => {
    let bestPixels = -1;

    for (const url of list) {
      const image = await load(url);
      if (cancelled) return;
      if (!image || image.pixels <= bestPixels) continue;

      bestPixels = image.pixels;
      const next = URL.createObjectURL(image.blob);
      if (created) URL.revokeObjectURL(created);
      created = next;
      currentUrl = url;
      src = next;
      loading = false;

      if (bestPixels >= needed) return;
    }

    loading = false;
    if (bestPixels >= 0) return;
    // Without host access a fetch fails while the image element can still load the URL.
    const fallback = list[0];
    if (fallback) {
      currentUrl = fallback;
      src = fallback;
    }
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

<span class="host" bind:this={host}>
  {#if src}
    <img
      class="icon"
      {src}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      {onerror}
    >
  {:else if loading}
    <span class="icon loading" aria-hidden="true"></span>
  {:else}
    <span class="icon monogram" style:background-color={icon.colour} aria-hidden="true">{icon.label}</span>
  {/if}
</span>

<style>
.host {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
}

.icon {
  display: block;
  width: calc(var(--icon-size, 2rem) * 0.75);
  height: calc(var(--icon-size, 2rem) * 0.75);
  border-radius: calc(var(--icon-size, 2rem) * 0.1875);
}

.monogram {
  display: grid;
  place-items: center;
  color: #fff;
  font-size: calc(var(--icon-size, 2rem) * 0.375);
  font-weight: 600;
  line-height: 1;
}
</style>
