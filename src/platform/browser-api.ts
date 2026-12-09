/** Firefox exposes `browser` in extension pages; `vite dev` has no extension API. */
export function browserApi<T>(): T | undefined {
  return (globalThis as { browser?: T }).browser;
}
