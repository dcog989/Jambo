import type { Quote } from "./corpus";

const LAST_KEY = "jambo.quote.last";

/** Random quote from the loaded pool, avoiding the previous one when possible. */
export function pickQuote(pool: Quote[], lastId: string | null, random = Math.random): Quote | null {
  if (pool.length === 0) return null;

  const candidates = lastId && pool.length > 1 ? pool.filter((quote) => quote.id !== lastId) : pool;
  const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
  return candidates[index] ?? null;
}

/** The neighbouring quote in the pool, wrapping at both ends. */
export function stepQuote(pool: Quote[], id: string | null, step: number): Quote | null {
  if (pool.length === 0) return null;

  const current = id ? pool.findIndex((quote) => quote.id === id) : -1;
  const next = current < 0 ? 0 : (current + step + pool.length) % pool.length;
  return pool[next] ?? null;
}

export function readLastQuote(): string | null {
  try {
    return globalThis.localStorage?.getItem(LAST_KEY) ?? null;
  } catch {
    return null;
  }
}

export function rememberQuote(id: string): void {
  try {
    globalThis.localStorage?.setItem(LAST_KEY, id);
  } catch {
    return;
  }
}
