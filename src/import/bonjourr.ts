import { type ImportFolder, pathSegment } from "./bookmarks";

interface FolderRecord {
  parent: string;
  order: number;
  title: string;
}

/**
 * Bonjourr saves every quick link as a top-level object with a `parent` group
 * or folder id. Each parent becomes a Jambo group, ordered as Bonjourr lists
 * them; folder ids resolve to the folder's title.
 */
export function parseBonjourr(data: unknown): ImportFolder[] {
  if (!isRecord(data)) return [];

  const folders = new Map<string, FolderRecord>();
  for (const value of Object.values(data)) {
    if (!isRecord(value) || value.folder !== true || typeof value._id !== "string") continue;
    folders.set(value._id, {
      parent: typeof value.parent === "string" ? value.parent : "",
      order: position(value),
      title: typeof value.title === "string" ? value.title : "",
    });
  }

  const rank = new Map(groupNames(data).map((name, index) => [name, index]));
  const groups = new Map<string, { order: [number, number]; links: LinkRecord[] }>();

  for (const value of Object.values(data)) {
    if (!isRecord(value)) continue;

    const parent = typeof value.parent === "string" ? value.parent.trim() : "";
    const url = typeof value.url === "string" ? value.url.trim() : "";
    if (!parent || !url) continue;

    const folder = folders.get(parent);
    const path = folder ? folderPath(parent, folders) : parent;
    const order: [number, number] = folder ? [rank.size, folder.order] : [rank.get(parent) ?? rank.size, 0];

    const group = groups.get(path) ?? { order, links: [] };
    group.links.push({
      order: position(value),
      title: typeof value.title === "string" ? value.title : "",
      href: url,
    });
    groups.set(path, group);
  }

  return [...groups]
    .sort(([, left], [, right]) => left.order[0] - right.order[0] || left.order[1] - right.order[1])
    .map(([path, group]) => ({
      path,
      links: group.links.sort((left, right) => left.order - right.order).map(({ title, href }) => ({ title, href })),
    }));
}

interface LinkRecord {
  order: number;
  title: string;
  href: string;
}

/** Folder titles are composed through nested folder ids, stopping on a cycle. */
function folderPath(id: string, folders: Map<string, FolderRecord>): string {
  const titles: string[] = [];
  const seen = new Set<string>();
  let current: string | undefined = id;

  while (current && !seen.has(current)) {
    seen.add(current);
    const folder = folders.get(current);
    if (!folder) break;
    if (folder.title.trim()) titles.unshift(pathSegment(folder.title));
    current = folders.has(folder.parent) ? folder.parent : undefined;
  }

  return titles.join(" / ") || id;
}

function groupNames(data: Record<string, unknown>): string[] {
  const linkgroups = data.linkgroups;
  const groups = isRecord(linkgroups) ? linkgroups.groups : undefined;
  return Array.isArray(groups) ? groups.filter((name): name is string => typeof name === "string") : [];
}

function position(value: Record<string, unknown>): number {
  return typeof value.order === "number" && Number.isFinite(value.order) ? value.order : Number.MAX_SAFE_INTEGER;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
