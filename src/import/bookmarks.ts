import type { Board, Category, Link } from "../model/types";
import { normaliseHref, normaliseUrl, titleFromHref } from "../model/url";
import { logger } from "../platform/log";

export const MAX_IMPORT_FOLDERS = 500;
export const MAX_IMPORT_LINKS = 5_000;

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

/** Every folder with a title and at least one link below it, for the picker. */
export function listFolders(tree: BookmarkNode[]): FolderOption[] {
  const folders: FolderOption[] = [];

  const walk = (node: BookmarkNode, parentPath: string[]) => {
    const title = node.title.trim();
    const path = title ? [...parentPath, title] : parentPath;

    if (Array.isArray(node.children)) {
      if (path.length > 0) {
        folders.push({ id: node.id, path: path.join(" / "), links: countLinks(node) });
      }
      for (const child of node.children) walk(child, path);
    }
  };

  for (const node of tree) walk(node, []);
  return folders;
}

/**
 * Categories for the selected folders and their descendants, using absolute
 * paths from the bookmark root. Selecting a nested folder still yields
 * `Parent / Child`, never a bare child name.
 */
export function collectImports(tree: BookmarkNode[], selectedIds: string[]): ImportFolder[] {
  const selected = new Set(selectedIds);
  const folders: ImportFolder[] = [];

  const walk = (node: BookmarkNode, parentPath: string[], included: boolean) => {
    const title = node.title.trim();
    const path = title ? [...parentPath, title] : parentPath;
    if (!Array.isArray(node.children)) return;

    const active = included || selected.has(node.id);
    const links = node.children
      .filter((child) => typeof child.url === "string")
      .map((child) => ({ title: child.title, href: child.url ?? "" }));

    if (active && links.length > 0 && path.length > 0) {
      folders.push({ path: path.join(" / "), links });
    }

    for (const child of node.children) walk(child, path, active);
  };

  for (const node of tree) walk(node, [], false);
  return folders;
}

/** Additive merge: duplicates by normalised URL are skipped, category names are reused. */
export function mergeImports(board: Board, folders: ImportFolder[]): ImportResult {
  const categories: Category[] = board.categories.map((category) => ({
    ...category,
    links: [...category.links],
  }));

  const seen = new Set<string>();
  for (const category of categories) {
    for (const link of category.links) {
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
    folderCount += 1;

    const links: Link[] = [];
    for (const item of folder.links) {
      if (added >= MAX_IMPORT_LINKS) {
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
      if (seen.has(key)) {
        skipped += 1;
        continue;
      }

      seen.add(key);
      links.push({
        id: crypto.randomUUID(),
        title: item.title.trim() || titleFromHref(href),
        href,
      });
      added += 1;
    }

    if (links.length === 0) continue;
    const existing = categories.find((category) => category.name === folder.path);
    if (existing) existing.links.push(...links);
    else categories.push({ id: crypto.randomUUID(), name: folder.path, span: 1, sort: "manual", links });
  }

  return { board: { categories }, added, skipped, skippedFolders };
}

function countLinks(node: BookmarkNode): number {
  if (typeof node.url === "string") return 1;
  return (node.children ?? []).reduce((total, child) => total + countLinks(child), 0);
}
