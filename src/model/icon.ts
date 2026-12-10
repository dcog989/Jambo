const MAX_BADGE_LENGTH = 4;
const HOST_BADGE_LENGTH = 2;
const GOOGLE_HOST = /(^|\.)google\.com$/;
const GITHUB_HOST = /(^|\.)github\.com$/;
const GOOGLE_EDITOR_SECTIONS = new Set(["document", "spreadsheets", "presentation", "forms", "drawings"]);
// Names that only resolve on the local network, where a public icon service has nothing to find.
const LOCAL_SUFFIXES = [".local", ".lan", ".home", ".internal", ".home.arpa"];
const IPV4_HOST = /^\d{1,3}(?:\.\d{1,3}){3}$/;
// GitHub serves a near-black mark by default; the dark variant is white.
const GITHUB_ICON = "https://github.githubassets.com/favicons/favicon-dark.svg";
// Google's favicon service answers with the shared "G" for the products it does not index, so
// those take their own mark from Google's branding set instead.
const GOOGLE_PRODUCT_ICONS: Readonly<Record<string, string>> = {
  "contacts.google.com": "https://www.gstatic.com/images/branding/product/2x/contacts_2022_48dp.png",
};

export interface LinkIcon {
  label: string;
  colour: string;
}

/** Local fallback for a link: a title initial, or a file extension for local files. */
export function linkIcon(title: string, href: string): LinkIcon {
  const url = parseHref(href);
  const host = hostFrom(url);
  return { label: labelFrom(title, url, host), colour: colourFrom(host ?? title) };
}

/** Remote favicon URL; Google products get their own icons instead of the Google "G". */
export function googleIconUrl(host: string, href: string): string {
  return googleIconUrlFor(host, parseHref(href));
}

function googleIconUrlFor(host: string, url: URL | undefined): string {
  const section = url?.pathname.split("/").filter(Boolean)[0];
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
  return siteIconUrlsFor(host, parseHref(href));
}

function siteIconUrlsFor(host: string, url: URL | undefined): string[] {
  if (isGitHubHost(host)) return [GITHUB_ICON];
  if (!url) return [];

  const directory = url.pathname.replace(/[^/]*$/, "");
  const beside =
    directory === "/" ? [] : [`${url.origin}${directory}favicon.svg`, `${url.origin}${directory}favicon.ico`];
  return [...beside, `${url.origin}/favicon.svg`, `${url.origin}/favicon.ico`];
}

/** Remote icon URLs a link can try, in fetch order; the page and cache pruning share this list. */
export function possibleIconUrls(href: string): string[] {
  const url = parseHref(href);
  const host = hostFrom(url);
  if (!host) return [];

  const urls = new Set<string>();
  if (!isGitHubHost(host) && !isLocalHost(host)) {
    if (isGoogleHost(host)) {
      const product = GOOGLE_PRODUCT_ICONS[host];
      if (product) urls.add(product);
      urls.add(googleIconUrlFor(host, url));
      urls.add(duckDuckGoIconUrl(host));
    } else {
      urls.add(duckDuckGoIconUrl(host));
      urls.add(googleIconUrlFor(host, url));
    }
  }
  for (const icon of siteIconUrlsFor(host, url)) urls.add(icon);
  return [...urls];
}

function hostFrom(url: URL | undefined): string | undefined {
  return url && (url.protocol === "http:" || url.protocol === "https:")
    ? url.hostname.replace(/^www\./, "")
    : undefined;
}

/** A host only the local machine or network can reach, so the icon services cannot know it. */
function isLocalHost(host: string): boolean {
  return !host.includes(".") || IPV4_HOST.test(host) || LOCAL_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

function parseHref(href: string): URL | undefined {
  try {
    return new URL(href);
  } catch {
    return undefined;
  }
}

/**
 * A file extension, a host badge, or else the title initial.
 * The host wins over the title so Gmail, Google and GitHub no longer share one letter.
 */
function labelFrom(title: string, url: URL | undefined, host: string | undefined): string {
  if (url?.protocol === "file:") {
    const name = url.pathname.split("/").filter(Boolean).pop() ?? "";
    const extension = name.includes(".") ? (name.split(".").pop() ?? "") : "";
    if (extension.length > 0 && extension.length <= MAX_BADGE_LENGTH) return extension.toUpperCase();
  }
  const badge = host ? hostBadge(host, url) : "";
  if (badge) return badge;
  return [...title.trim()][0]?.toUpperCase() ?? "?";
}

/** The host's first label, so distinct sites get distinct badges; a Google editor uses its section. */
function hostBadge(host: string, url: URL | undefined): string {
  const section = url?.pathname.split("/").filter(Boolean)[0];
  if (section && GOOGLE_EDITOR_SECTIONS.has(section) && isGoogleHost(host)) {
    return section.slice(0, MAX_BADGE_LENGTH - 1).toUpperCase();
  }
  const label = (host.split(".")[0] ?? "").replace(/[^a-z0-9]/gi, "");
  // An IP address has no word to badge, so the title initial wins.
  if (!/[a-z]/i.test(label)) return "";
  return label.slice(0, HOST_BADGE_LENGTH).toUpperCase();
}

function colourFrom(seed: string): string {
  let hash = 0;
  for (const character of seed) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  return `hsl(${hash % 360} 40% 30%)`;
}
