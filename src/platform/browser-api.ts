interface ExtensionGlobals<T> {
  browser?: T;
  chrome?: T;
}

/** Chrome exposes `chrome` (and `browser` from Chrome 148); Firefox exposes `browser`; `vite dev` has neither. */
export function browserApi<T>(): T | undefined {
  const globals = globalThis as ExtensionGlobals<T>;
  return globals.browser ?? globals.chrome;
}

/** Firefox-only permissions such as `data_collection` have no Chrome equivalent. */
export function isFirefox(): boolean {
  const runtime = browserApi<{ runtime?: { getBrowserInfo?: unknown } }>()?.runtime;
  return typeof runtime?.getBrowserInfo === "function";
}
