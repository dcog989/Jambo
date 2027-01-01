// Firefox for Android has no new-tab override, so redirect a blank new tab to Jambo instead.
// Chrome/Chromium exposes `chrome` (and `browser` from Chrome 148); Firefox exposes `browser`.
const api = globalThis.browser ?? globalThis.chrome;
const JAMBO_URL = api.runtime.getURL("index.html");
const NEW_TAB_URLS = new Set(["about:blank", "about:newtab", "about:home"]);
const platform = api.runtime.getPlatformInfo().catch(() => ({ os: "" }));

api.action.onClicked.addListener(() => {
  void api.tabs.create({ url: JAMBO_URL });
});

api.tabs.onCreated.addListener((tab) => {
  void (async () => {
    const { os } = await platform;
    if (os !== "android" || tab.id === undefined || tab.openerTabId !== undefined) return;

    const url = tab.pendingUrl ?? tab.url;
    if (!url || !NEW_TAB_URLS.has(url)) return;

    try {
      await api.tabs.update(tab.id, { url: JAMBO_URL, loadReplace: true });
    } catch {
      // The tab can close before the redirect lands.
    }
  })();
});
