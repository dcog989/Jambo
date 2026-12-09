import { isRecord } from "../model/value";
import { LOCAL_KEYS, readJsonLocal, writeJsonLocal } from "./local";

export interface CachedTheme {
  uiColor: string;
  /** Derived background, ready for CSS without rebuilding the theme before first paint. */
  background: string;
}

export function cachedTheme(): CachedTheme | null {
  const parsed = readJsonLocal(LOCAL_KEYS.theme);
  if (!isRecord(parsed)) return null;
  const { uiColor, background } = parsed;
  return typeof uiColor === "string" && typeof background === "string" ? { uiColor, background } : null;
}

export function rememberTheme(theme: CachedTheme): void {
  writeJsonLocal(LOCAL_KEYS.theme, theme);
}
