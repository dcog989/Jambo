import { LOCAL_KEYS, readJsonLocal, removeLocal, writeJsonLocal } from "../platform/local";
import type { LinkUsage, UsageMap } from "./types";
import { isRecord } from "./value";

/** Click counts and last-used times, keyed by link id. Synchronous so a click survives navigation. */
export const usage = $state<UsageMap>(loadUsage());

/** Another tab changed the counts; adopt its copy instead of overwriting it on the next click. */
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== LOCAL_KEYS.usage) return;
    const next = loadUsage();
    for (const key of Object.keys(usage)) delete usage[key];
    Object.assign(usage, next);
  });
}

export function recordUse(id: string): void {
  const previous = usage[id];
  usage[id] = { visits: (previous?.visits ?? 0) + 1, lastUsed: Date.now() };
  persist();
}

/** Drops counts for links the board no longer has, so a later restore cannot bring deleted counts back. */
export function pruneUsage(keep: ReadonlySet<string>): void {
  let removed = false;
  for (const key of Object.keys(usage)) {
    if (keep.has(key)) continue;
    delete usage[key];
    removed = true;
  }
  if (removed) persist();
}

/** Clears both the live counts and the stored copy. */
export function resetUsage(): void {
  for (const key of Object.keys(usage)) delete usage[key];
  removeLocal(LOCAL_KEYS.usage);
}

function persist(): void {
  writeJsonLocal(LOCAL_KEYS.usage, usage);
}

function loadUsage(): UsageMap {
  const parsed = readJsonLocal(LOCAL_KEYS.usage);
  if (!isRecord(parsed)) return {};

  const result: UsageMap = {};
  for (const [id, value] of Object.entries(parsed)) {
    const entry = parseUsage(value);
    if (entry) result[id] = entry;
  }
  return result;
}

function parseUsage(value: unknown): LinkUsage | undefined {
  if (!isRecord(value)) return undefined;
  const { visits, lastUsed } = value;
  if (typeof visits !== "number" || !Number.isFinite(visits) || visits < 0) return undefined;
  if (typeof lastUsed !== "number" || !Number.isFinite(lastUsed) || lastUsed < 0) return undefined;
  return { visits: Math.trunc(visits), lastUsed };
}
