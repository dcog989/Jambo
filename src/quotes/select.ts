import type { Quote } from "./corpus";

const LAST_KEY = "jambo.quote.last";

/** Random quote from the loaded pool, avoiding the previous one when possible. */
export function pickQuote(pool: Quote[], lastId: string | null, random = Math.random): Quote | null {
  if (pool.length === 0) return null;

  const candidates = lastId && pool.length > 1 ? pool.filter((quote) => quote.id !== lastId) : pool;
  const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
  return candidates[index] ?? null;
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
