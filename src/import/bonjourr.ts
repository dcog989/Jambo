import type { ImportFolder } from "./bookmarks";

/**
 * Bonjourr saves every quick link as a top-level object with a `parent` group
 * name. Each parent group becomes a Jambo group, ordered as Bonjourr lists them.
 */
export function parseBonjourr(data: unknown): ImportFolder[] {
  if (!isRecord(data)) return [];

  const groups = new Map<string, { order: number; title: string; href: string }[]>();
  for (const value of Object.values(data)) {
    if (!isRecord(value)) continue;

    const parent = typeof value.parent === "string" ? value.parent.trim() : "";
    const url = typeof value.url === "string" ? value.url.trim() : "";
    if (!parent || !url) continue;

    const links = groups.get(parent) ?? [];
    links.push({
      order: typeof value.order === "number" && Number.isFinite(value.order) ? value.order : Number.MAX_SAFE_INTEGER,
      title: typeof value.title === "string" ? value.title : "",
      href: url,
    });
    groups.set(parent, links);
  }

  const rank = new Map(groupNames(data).map((name, index) => [name, index]));
  return [...groups]
    .map(([parent, links]) => ({
      path: parent,
      links: links.sort((left, right) => left.order - right.order).map(({ title, href }) => ({ title, href })),
    }))
    .sort((left, right) => (rank.get(left.path) ?? rank.size) - (rank.get(right.path) ?? rank.size));
}

function groupNames(data: Record<string, unknown>): string[] {
  const linkgroups = data.linkgroups;
  const groups = isRecord(linkgroups) ? linkgroups.groups : undefined;
  return Array.isArray(groups) ? groups.filter((name): name is string => typeof name === "string") : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
