import { LOCAL_KEYS, readLocal, writeLocal } from "../platform/local";
import type { Quote } from "./corpus";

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
  return readLocal(LOCAL_KEYS.quoteLast);
}

export function rememberQuote(id: string): void {
  writeLocal(LOCAL_KEYS.quoteLast, id);
}
