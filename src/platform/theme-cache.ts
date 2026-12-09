/** The shell colour kept in localStorage so the first frame paints the stored theme. */
const THEME_KEY = "jambo.theme";

export interface CachedTheme {
  uiColor: string;
  /** Derived background, ready for CSS without rebuilding the theme before first paint. */
  background: string;
}

export function cachedTheme(): CachedTheme | null {
  try {
    const raw = globalThis.localStorage?.getItem(THEME_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const { uiColor, background } = parsed;
    return typeof uiColor === "string" && typeof background === "string" ? { uiColor, background } : null;
  } catch {
    return null;
  }
}

export function rememberTheme(theme: CachedTheme): void {
  try {
    globalThis.localStorage?.setItem(THEME_KEY, JSON.stringify(theme));
  } catch {
    // Best effort: the stored settings still hold the colour.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
