import type { Backup, Board, Link, LocalImageInfo, Settings } from "../model/types";
import { SCHEMA_VERSION } from "../model/types";
import { normaliseUrl } from "../model/url";
import { datedFilename } from "../platform/filename";
import { logger } from "../platform/log";

export type RestoreMode = "merge" | "replace";

export interface MergeResult {
  board: Board;
  added: number;
  skipped: number;
}

export function buildBackup(settings: Settings, board: Board, localImages: LocalImageInfo[] = []): Backup {
  return {
    app: "jambo",
    schema: SCHEMA_VERSION,
    settings,
    board,
    ...(localImages.length > 0 ? { localImages } : {}),
  };
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup, null, 2);
}

export function backupFilename(date = new Date()): string {
  return datedFilename("jambo-backup", date);
}

/** Merge keeps local categories, matching incoming ones by id, then name. */
export function mergeBoard(local: Board, incoming: Board): MergeResult {
  const categories = local.categories.map((category) => ({ ...category, links: [...category.links] }));
  const seenUrls = new Set<string>();

  for (const category of categories) {
    for (const link of category.links) {
      try {
        seenUrls.add(normaliseUrl(link.href));
      } catch (error) {
        logger.debug("backup", "skipped malformed link", error);
      }
    }
  }

  let added = 0;
  let skipped = 0;

  for (const source of incoming.categories) {
    const existing =
      categories.find((category) => category.id === source.id) ??
      categories.find((category) => category.name === source.name);
    const knownIds = new Set(existing?.links.map((link) => link.id) ?? []);
    const links: Link[] = [];

    for (const link of source.links) {
      let url: string;
      try {
        url = normaliseUrl(link.href);
      } catch {
        skipped += 1;
        continue;
      }

      if (knownIds.has(link.id) || seenUrls.has(url)) {
        skipped += 1;
        continue;
      }

      knownIds.add(link.id);
      seenUrls.add(url);
      links.push({ ...link });
      added += 1;
    }

    if (existing) existing.links.push(...links);
    else if (links.length > 0) categories.push({ ...source, links });
  }

  return { board: { categories }, added, skipped };
}
