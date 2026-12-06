import { type Backup, type Board, DEFAULT_BACKGROUND, type Link, SCHEMA_VERSION, type Settings } from "../model/types";
import { normaliseUrl } from "../model/url";
import { datedFilename } from "../platform/filename";
import { logger } from "../platform/log";

export type RestoreMode = "merge" | "replace";

/** A local image blob is not part of a backup, so its background falls back to a plain colour. */
export function restorableSettings(source: Settings): Settings {
  if (source.background.type === "image" && source.background.source === "local") {
    return { ...source, background: { type: "color", color: DEFAULT_BACKGROUND } };
  }
  return source;
}

export interface MergeResult {
  board: Board;
  added: number;
  skipped: number;
}

export function buildBackup(settings: Settings, board: Board): Backup {
  return { app: "jambo", schema: SCHEMA_VERSION, settings, board };
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup, null, 2);
}

export function backupFilename(date = new Date()): string {
  return datedFilename("jambo-backup", date);
}

/** Merge keeps local groups, matching incoming ones by id, then name. */
export function mergeBoard(local: Board, incoming: Board): MergeResult {
  const groups = local.groups.map((group) => ({ ...group, links: [...group.links] }));
  const seenUrls = new Set<string>();

  for (const group of groups) {
    for (const link of group.links) {
      try {
        seenUrls.add(normaliseUrl(link.href));
      } catch (error) {
        logger.debug("backup", "skipped malformed link", error);
      }
    }
  }

  let added = 0;
  let skipped = 0;

  for (const source of incoming.groups) {
    const existing =
      groups.find((group) => group.id === source.id) ?? groups.find((group) => group.name === source.name);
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
    else if (links.length > 0) groups.push({ ...source, links });
  }

  return { board: { groups }, added, skipped };
}
