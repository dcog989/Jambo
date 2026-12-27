import {
  type Backup,
  type Board,
  isSyncedGroup,
  type Link,
  type Profiles,
  SCHEMA_VERSION,
  type Settings,
} from "../model/types";
import { boardUrlKeys, normaliseUrlOrNull } from "../model/url";

export type RestoreMode = "merge" | "replace";

/** A local image blob is not part of a backup, so its background falls back to no wallpaper. */
export function restorableSettings(source: Settings): Settings {
  if (source.background.type === "image" && source.background.source === "local") {
    return { ...source, background: { type: "none" } };
  }
  return source;
}

export interface MergeResult {
  board: Board;
  added: number;
  skipped: number;
}

export function buildBackup(settings: Settings, board: Board, profiles: Profiles): Backup {
  return { app: "jambo", schema: SCHEMA_VERSION, settings, profiles, board };
}

/** True when these settings, or any saved profile, would load remote icons. */
export function usesRemoteIconsIn(settings: Settings, profiles: Profiles): boolean {
  return (
    settings.iconSource === "remote" ||
    Object.values(profiles).some((profile) => profile?.settings.iconSource === "remote")
  );
}

/** True when restoring the backup would enable remote icons in the page or a saved profile. */
export function usesRemoteIcons(backup: Backup): boolean {
  return usesRemoteIconsIn(backup.settings, backup.profiles);
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup, null, 2);
}

/** Merge keeps local groups, matching incoming ones by id, then name. */
export function mergeBoard(local: Board, incoming: Board): MergeResult {
  const groups = local.groups.map((group) => ({ ...group, links: [...group.links] }));
  const seenUrls = boardUrlKeys(local);
  // Ids must stay unique across the whole board, so a collision in another group gets a new id.
  const seenIds = new Set(local.groups.flatMap((group) => group.links.map((link) => link.id)));
  const seenGroupIds = new Set(local.groups.map((group) => group.id));

  let added = 0;
  let skipped = 0;

  for (const source of incoming.groups) {
    const existing =
      groups.find((group) => group.id === source.id && !isSyncedGroup(group)) ??
      groups.find((group) => group.name === source.name && !isSyncedGroup(group));
    const links: Link[] = [];

    for (const link of source.links) {
      const url = normaliseUrlOrNull(link.href);
      if (!url || seenUrls.has(url)) {
        skipped += 1;
        continue;
      }

      const id = seenIds.has(link.id) ? crypto.randomUUID() : link.id;
      seenIds.add(id);
      seenUrls.add(url);
      links.push({ ...link, id });
      added += 1;
    }

    if (existing) existing.links.push(...links);
    // Merged bookmark mirrors become ordinary groups, since the current binding is not replaced.
    else if (links.length > 0) {
      const id = seenGroupIds.has(source.id) ? crypto.randomUUID() : source.id;
      seenGroupIds.add(id);
      groups.push({ id, name: source.name, links });
    }
  }

  return { board: { groups }, added, skipped };
}
