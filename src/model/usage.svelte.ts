import type { LinkUsage, UsageMap } from "./types";

const STORAGE_KEY = "jambo.usage";

/** Click counts and last-used times, keyed by link id. Synchronous so a click survives navigation. */
export const usage = $state<UsageMap>(loadUsage());

/** Another tab changed the counts; adopt its copy instead of overwriting it on the next click. */
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    const next = loadUsage();
    for (const key of Object.keys(usage)) delete usage[key];
    Object.assign(usage, next);
  });
}

export function recordUse(id: string): void {
  const previous = usage[id];
  usage[id] = { visits: (previous?.visits ?? 0) + 1, lastUsed: Date.now() };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // Usage is best-effort; sorting still works for this session.
  }
}

/** Clears both the live counts and the stored copy. */
export function resetUsage(): void {
  for (const key of Object.keys(usage)) delete usage[key];
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // localStorage may be unavailable; the in-memory counts are already gone.
  }
}

function loadUsage(): UsageMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!isRecord(parsed)) return {};

    const result: UsageMap = {};
    for (const [id, value] of Object.entries(parsed)) {
      const entry = parseUsage(value);
      if (entry) result[id] = entry;
    }
    return result;
  } catch {
    return {};
  }
}

function parseUsage(value: unknown): LinkUsage | undefined {
  if (!isRecord(value)) return undefined;
  const { visits, lastUsed } = value;
  if (typeof visits !== "number" || !Number.isFinite(visits) || visits < 0) return undefined;
  if (typeof lastUsed !== "number" || !Number.isFinite(lastUsed) || lastUsed < 0) return undefined;
  return { visits: Math.trunc(visits), lastUsed };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
