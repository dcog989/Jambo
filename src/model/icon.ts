const MAX_BADGE_LENGTH = 4;
const GOOGLE_HOST = /(^|\.)google\.com$/;
const GITHUB_HOST = /(^|\.)github\.com$/;
const GOOGLE_EDITOR_SECTIONS = new Set(["document", "spreadsheets", "presentation", "forms", "drawings"]);
// GitHub serves a near-black mark by default; the dark variant is white.
const GITHUB_ICON = "https://github.githubassets.com/favicons/favicon-dark.svg";

export interface LinkIcon {
  label: string;
  colour: string;
  host?: string;
}

/** Local fallback for a link: a title initial, or a file extension for local files. */
export function linkIcon(title: string, href: string): LinkIcon {
  const url = parseHref(href);
  const host =
    url && (url.protocol === "http:" || url.protocol === "https:") ? url.hostname.replace(/^www\./, "") : undefined;

  return { label: labelFrom(title, url), colour: colourFrom(host ?? title), host };
}

/** Remote favicon URL; Google products get their own icons instead of the Google "G". */
export function googleIconUrl(host: string, href: string): string {
  const section = parseHref(href)?.pathname.split("/").filter(Boolean)[0];
  const target = section && GOOGLE_EDITOR_SECTIONS.has(section) ? `https://${host}/${section}/` : `https://${host}`;
  return `https://www.google.com/s2/favicons?sz=256&domain_url=${encodeURIComponent(target)}`;
}

export function duckDuckGoIconUrl(host: string): string {
  return `https://icons.duckduckgo.com/ip3/${host}.ico`;
}

export function isGoogleHost(host: string): boolean {
  return GOOGLE_HOST.test(host);
}

export function isGitHubHost(host: string): boolean {
  return GITHUB_HOST.test(host);
}

/**
 * Icons a site serves itself, in order: a `favicon.*` beside the page, then the host root.
 * GitHub's default mark is near-black, invisible on the dark group cards, so it always gets the
 * white variant. The link's origin is kept, so local and plain-HTTP links keep their port.
 */
export function siteIconUrls(host: string, href: string): string[] {
  if (isGitHubHost(host)) return [GITHUB_ICON];

  const url = parseHref(href);
  if (!url) return [];

  const directory = url.pathname.replace(/[^/]*$/, "");
  const beside =
    directory === "/" ? [] : [`${url.origin}${directory}favicon.svg`, `${url.origin}${directory}favicon.ico`];
  return [...beside, `${url.origin}/favicon.svg`, `${url.origin}/favicon.ico`];
}

/** Remote icon URLs a link can try, in fetch order; the page and cache pruning share this list. */
export function possibleIconUrls(href: string): string[] {
  const host = linkIcon("", href).host;
  if (!host) return [];

  const urls = new Set<string>();
  if (isGitHubHost(host)) {
    for (const url of siteIconUrls(host, href)) urls.add(url);
    return [...urls];
  }
  if (isGoogleHost(host)) {
    urls.add(googleIconUrl(host, href));
    urls.add(duckDuckGoIconUrl(host));
  } else {
    urls.add(duckDuckGoIconUrl(host));
    urls.add(googleIconUrl(host, href));
  }
  for (const url of siteIconUrls(host, href)) urls.add(url);
  return [...urls];
}

function parseHref(href: string): URL | undefined {
  try {
    return new URL(href);
  } catch {
    return undefined;
  }
}

function labelFrom(title: string, url: URL | undefined): string {
  if (url?.protocol === "file:") {
    const name = url.pathname.split("/").filter(Boolean).pop() ?? "";
    const extension = name.includes(".") ? (name.split(".").pop() ?? "") : "";
    if (extension.length > 0 && extension.length <= MAX_BADGE_LENGTH) return extension.toUpperCase();
  }
  return [...title.trim()][0]?.toUpperCase() ?? "?";
}

function colourFrom(seed: string): string {
  let hash = 0;
  for (const character of seed) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  return `hsl(${hash % 360} 40% 30%)`;
}
