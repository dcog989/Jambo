import { isRecord } from "../model/value";
import { type ImportFolder, PATH_SEPARATOR, pathSegment } from "./bookmarks";

interface FolderRecord {
  parent: string;
  order: number;
  title: string;
}

/**
 * Bonjourr saves every quick link as a top-level object with a `parent` group
 * or folder id. Each parent becomes a Jambo group, ordered as Bonjourr lists
 * them; a folder id resolves to its group and folder titles, so same-titled
 * folders in different groups stay apart.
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
    const location = folder ? folderLocation(parent, folders) : { root: parent, path: pathSegment(parent) };
    const order: [number, number] = [rank.get(location.root) ?? rank.size, folder?.order ?? 0];

    const group = groups.get(location.path) ?? { order, links: [] };
    group.links.push({
      order: position(value),
      title: typeof value.title === "string" ? value.title : "",
      href: url,
    });
    groups.set(location.path, group);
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

interface FolderLocation {
  /** Group name at the top of the folder chain, or "" when the folder has none. */
  root: string;
  path: string;
}

/** Folder titles from the top-level group down, stopping on a cycle. */
function folderLocation(id: string, folders: Map<string, FolderRecord>): FolderLocation {
  const titles: string[] = [];
  const seen = new Set<string>();
  let current = id;
  let root = "";

  while (!seen.has(current)) {
    seen.add(current);
    const folder = folders.get(current);
    if (!folder) break;
    if (folder.title.trim()) titles.unshift(pathSegment(folder.title));
    if (!folders.has(folder.parent)) {
      root = folder.parent;
      break;
    }
    current = folder.parent;
  }

  const group = pathSegment(root);
  return { root, path: (group ? [group, ...titles] : titles).join(PATH_SEPARATOR) || id };
}

function groupNames(data: Record<string, unknown>): string[] {
  const linkgroups = data.linkgroups;
  const groups = isRecord(linkgroups) ? linkgroups.groups : undefined;
  return Array.isArray(groups) ? groups.filter((name): name is string => typeof name === "string") : [];
}

function position(value: Record<string, unknown>): number {
  return typeof value.order === "number" && Number.isFinite(value.order) ? value.order : Number.MAX_SAFE_INTEGER;
}
