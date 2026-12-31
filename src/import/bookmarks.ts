import { type Board, type Group, isSyncedGroup, type Link } from "../model/types";
import { boardUrlKeys, normaliseHref, normaliseUrlOrNull, titleFromHref } from "../model/url";
import { logger } from "../platform/log";

export const MAX_IMPORT_FOLDERS = 500;
export const MAX_IMPORT_LINKS = 5_000;

export const PATH_SEPARATOR = " / ";
/** Titles are joined into paths; escaping a slash keeps "A / B" distinct from folder A > B. */
const TITLE_SLASH_ESCAPE = "∕"; // U+2215 DIVISION SLASH

export function pathSegment(title: string): string {
  return title.trim().replaceAll("/", TITLE_SLASH_ESCAPE);
}

export interface BookmarkNode {
  id: string;
  title: string;
  url?: string;
  children?: BookmarkNode[];
}

export interface FolderOption {
  id: string;
  path: string;
  links: number;
}

export interface ImportFolder {
  path: string;
  links: { title: string; href: string }[];
}

export interface ImportResult {
  board: Board;
  added: number;
  skipped: number;
  skippedFolders: number;
}

export interface SyncFolder {
  id: string;
  path: string;
  name: string;
  links: { title: string; href: string }[];
}

/** Every titled folder with at least one link below it, for the picker. */
export function listFolders(tree: BookmarkNode[]): FolderOption[] {
  const folders: FolderOption[] = [];

  const walk = (node: BookmarkNode, parentPath: string[]) => {
    const title = pathSegment(node.title);
    const path = title ? [...parentPath, title] : parentPath;

    if (Array.isArray(node.children)) {
      if (title) {
        const links = countLinks(node);
        if (links > 0) folders.push({ id: node.id, path: path.join(PATH_SEPARATOR), links });
      }
      for (const child of node.children) walk(child, path);
    }
  };

  for (const node of tree) walk(node, []);
  return folders;
}

/**
 * Import folders for the selected bookmark folders and their descendants,
 * using absolute paths from the bookmark root. Selecting a nested folder
 * still yields `Parent / Child`, never a bare child name.
 */
export function collectImports(tree: BookmarkNode[], selectedIds: string[]): ImportFolder[] {
  const selected = new Set(selectedIds);
  const folders: ImportFolder[] = [];

  const walk = (node: BookmarkNode, parentPath: string[], included: boolean) => {
    const title = pathSegment(node.title);
    const path = title ? [...parentPath, title] : parentPath;
    if (!Array.isArray(node.children)) return;

    const active = included || selected.has(node.id);
    const links = node.children
      .filter((child) => typeof child.url === "string")
      .map((child) => ({ title: child.title, href: child.url ?? "" }));

    if (active && links.length > 0 && path.length > 0) {
      folders.push({ path: path.join(PATH_SEPARATOR), links });
    }

    for (const child of node.children) walk(child, path, active);
  };

  for (const node of tree) walk(node, [], false);
  return folders;
}

/** Every folder under the selected bookmark folder, including itself; null when it is gone. */
export function collectSyncFolders(tree: BookmarkNode[], rootId: string): SyncFolder[] | null {
  const folders: SyncFolder[] = [];
  let found = false;

  const walk = (node: BookmarkNode, parentPath: string[], active: boolean) => {
    const title = pathSegment(node.title);
    const path = title ? [...parentPath, title] : parentPath;
    if (!Array.isArray(node.children)) return;

    const isRoot = node.id === rootId;
    if (isRoot) found = true;
    const include = active || isRoot;
    if (include && path.length > 0) {
      const links = node.children
        .filter((child) => typeof child.url === "string")
        .map((child) => ({ title: child.title, href: child.url ?? "" }));
      folders.push({ id: node.id, path: path.join(PATH_SEPARATOR), name: title, links });
    }
    for (const child of node.children) walk(child, path, include);
  };

  for (const node of tree) walk(node, [], false);
  return found ? folders : null;
}

/** Drops the mirrored groups when live sync is turned off. */
export function removeSyncedGroups(board: Board): Board {
  return { groups: board.groups.filter((group) => !isSyncedGroup(group)) };
}

/** Keeps the links as ordinary, editable groups when the bound folder is missing. */
export function detachSyncedGroups(board: Board): Board {
  return {
    groups: board.groups.map((group) =>
      isSyncedGroup(group) ? { id: group.id, name: group.name, links: group.links } : group,
    ),
  };
}

/**
 * Rebuilds the mirrored groups from the bookmark folder tree. Existing synced
 * group and link ids are reused by folder id and URL so visits and icons survive;
 * manual groups stay in order around the synced block unless `replaceManual` is set.
 */
export function syncBoard(
  board: Board,
  tree: BookmarkNode[],
  rootId: string,
  elidePaths = false,
  replaceManual = false,
): Board | null {
  const folders = collectSyncFolders(tree, rootId);
  if (!folders) return null;

  const existingGroups = new Map<string, Group>();
  for (const group of board.groups) {
    const id = group.bookmarkFolderId;
    if (id !== undefined && !existingGroups.has(id)) existingGroups.set(id, group);
  }

  const synced: Group[] = [];
  let linkCount = 0;
  for (const folder of folders) {
    if (synced.length >= MAX_IMPORT_FOLDERS) break;
    const prior = existingGroups.get(folder.id);
    const priorLinks = new Map<string, string>();
    for (const link of prior?.links ?? []) {
      const key = normaliseUrlOrNull(link.href);
      if (key && !priorLinks.has(key)) priorLinks.set(key, link.id);
    }

    const links: Link[] = [];
    const keys = new Set<string>();
    for (const item of folder.links) {
      if (linkCount + links.length >= MAX_IMPORT_LINKS) break;
      let href: string;
      try {
        href = normaliseHref(item.href);
      } catch (error) {
        logger.debug("import", "skipped synced bookmark link", error);
        continue;
      }
      const key = normaliseUrlOrNull(href);
      if (!key || keys.has(key)) continue;
      keys.add(key);
      links.push({
        id: priorLinks.get(key) ?? crypto.randomUUID(),
        title: item.title.trim() || titleFromHref(href),
        href,
      });
    }

    // Folders with no usable links do not earn a card.
    if (links.length === 0) continue;
    synced.push({
      id: prior?.id ?? crypto.randomUUID(),
      name: elidePaths && folder.name ? folder.name : folder.path,
      links,
      bookmarkFolderId: folder.id,
    });
    linkCount += links.length;
  }

  if (replaceManual) return { groups: synced };

  const firstSynced = board.groups.findIndex(isSyncedGroup);
  const manual = board.groups.filter((group) => !isSyncedGroup(group));
  const before =
    firstSynced === -1
      ? manual.length
      : board.groups.slice(0, firstSynced).filter((group) => !isSyncedGroup(group)).length;
  return { groups: [...manual.slice(0, before), ...synced, ...manual.slice(before)] };
}

/** Additive merge: duplicates by normalised URL are skipped, group names are reused. */
export function mergeImports(board: Board, folders: ImportFolder[]): ImportResult {
  const groups: Group[] = board.groups.map((group) => ({
    ...group,
    links: [...group.links],
  }));

  const seen = boardUrlKeys(board);

  let added = 0;
  let skipped = 0;
  let skippedFolders = 0;
  let folderCount = 0;

  for (const folder of folders) {
    if (folderCount >= MAX_IMPORT_FOLDERS) {
      skippedFolders += 1;
      continue;
    }

    const links: Link[] = [];
    const keys = new Set<string>();
    for (const item of folder.links) {
      if (added + links.length >= MAX_IMPORT_LINKS) {
        skipped += 1;
        continue;
      }

      let href: string;
      try {
        href = normaliseHref(item.href);
      } catch (error) {
        logger.debug("import", "skipped bookmark link", error);
        skipped += 1;
        continue;
      }

      const key = normaliseUrlOrNull(href);
      if (!key || seen.has(key) || keys.has(key)) {
        skipped += 1;
        continue;
      }

      keys.add(key);
      links.push({
        id: crypto.randomUUID(),
        title: item.title.trim() || titleFromHref(href),
        href,
      });
    }

    // A folder that adds nothing must not spend the cap; a re-run would never get past it.
    if (links.length === 0) continue;
    folderCount += 1;
    for (const key of keys) seen.add(key);
    added += links.length;

    const existing = groups.find((group) => !isSyncedGroup(group) && group.name === folder.path);
    if (existing) existing.links.push(...links);
    else groups.push({ id: crypto.randomUUID(), name: folder.path, links });
  }

  return { board: { groups }, added, skipped, skippedFolders };
}

function countLinks(node: BookmarkNode): number {
  if (typeof node.url === "string") return 1;
  return (node.children ?? []).reduce((total, child) => total + countLinks(child), 0);
}
