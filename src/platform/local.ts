/**
 * localStorage may be unavailable or full; a failed read or write only costs
 * the cached value, so every helper is best effort.
 */
export const LOCAL_PREFIX = "jambo.";

export const LOCAL_KEYS = {
  theme: `${LOCAL_PREFIX}theme`,
  usage: `${LOCAL_PREFIX}usage`,
  quoteLast: `${LOCAL_PREFIX}quote.last`,
  weatherLastAttempt: `${LOCAL_PREFIX}weather.lastAttempt`,
  wallpaperSamples: `${LOCAL_PREFIX}wallpaperSamples`,
} as const;

export function readLocal(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Best effort: the live value still works for this session.
  }
}

export function removeLocal(key: string): void {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    // Best effort: the value is already gone from memory.
  }
}

/** Parsed localStorage value, or null when it is missing or not JSON. */
export function readJsonLocal(key: string): unknown {
  const raw = readLocal(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function writeJsonLocal(key: string, value: unknown): void {
  writeLocal(key, JSON.stringify(value));
}

/** Removes every key this app owns; used by Reset. */
export function clearLocal(): void {
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(LOCAL_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // localStorage may be unavailable; extension storage is still cleared.
  }
}
