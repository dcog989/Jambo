import type { Board, Group, Link } from "../model/types";
import { normaliseHref, normaliseUrl, titleFromHref } from "../model/url";
import { logger } from "../platform/log";

export const MAX_IMPORT_FOLDERS = 500;
export const MAX_IMPORT_LINKS = 5_000;

const PATH_SEPARATOR = " / ";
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

/** Additive merge: duplicates by normalised URL are skipped, group names are reused. */
export function mergeImports(board: Board, folders: ImportFolder[]): ImportResult {
  const groups: Group[] = board.groups.map((group) => ({
    ...group,
    links: [...group.links],
  }));

  const seen = new Set<string>();
  for (const group of groups) {
    for (const link of group.links) {
      try {
        seen.add(normaliseUrl(link.href));
      } catch (error) {
        logger.debug("import", "skipped malformed existing link", error);
      }
    }
  }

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

      const key = normaliseUrl(href);
      if (seen.has(key) || keys.has(key)) {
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

    const existing = groups.find((group) => group.name === folder.path);
    if (existing) existing.links.push(...links);
    else groups.push({ id: crypto.randomUUID(), name: folder.path, links });
  }

  return { board: { groups }, added, skipped, skippedFolders };
}

function countLinks(node: BookmarkNode): number {
  if (typeof node.url === "string") return 1;
  return (node.children ?? []).reduce((total, child) => total + countLinks(child), 0);
}
