/** Calls `handler` whenever the tab is shown or hidden; returns the unsubscribe. */
export function onVisibilityChange(handler: (visible: boolean) => void): () => void {
  const update = () => handler(document.visibilityState === "visible");
  document.addEventListener("visibilitychange", update);
  return () => document.removeEventListener("visibilitychange", update);
}
