# Privacy Policy — Jambo

Last updated: 2026-12-08

Jambo is a new tab page for Firefox and Chrome. This policy explains what the extension does with your data.
The extension is open source (GNU GPL-3.0), so every claim below can be checked against the source
code.

## Summary

- The extension does **not** collect, sell or share personal data with the developer.
- There are no accounts, analytics, telemetry, crash reporting or advertising.
- Everything you configure is stored **locally in your browser**.
- Network requests go only to the services a feature you enable needs: site icons, weather, remote
  wallpapers, or your chosen search engine.

## What the extension stores

Jambo keeps the following on your device:

- `browser.storage.local` — your board (groups, links, titles, addresses and icon choices), all
  settings, and the diagnostics log when you turn logging on.
- IndexedDB (database `jambo`) — cached wallpaper images and cached site icons, with fetch times and
  failure counts.
- `localStorage` — link usage counts, the last quote shown, and the last weather attempt.

This data never leaves your browser except as described under "Network requests". Uninstalling the
extension removes it; **Settings → Reset** also clears the stored board, settings, caches, usage
counts and logs.

## Network requests

The extension makes these requests directly from your browser. They do not include your board,
settings or browsing history, and none are sent to the developer.

- **Site icons** — when you enable fetched icons, the host of a saved link is sent to DuckDuckGo
  (`https://icons.duckduckgo.com`), Google (`https://www.google.com/s2/favicons` and
  `https://*.gstatic.com`) or `https://github.githubassets.com`, or the link's own site is asked for
  its icon. These providers receive your IP address and the site address, and their own privacy
  policies apply.
- **Weather** — the place you search for is sent to Open-Meteo's geocoding service
  (`https://geocoding-api.open-meteo.com`), and the resulting coordinates and time zone are sent to
  Open-Meteo's forecast service (`https://api.open-meteo.com`). See
  [Open-Meteo's privacy policy](https://open-meteo.com/en/terms).
- **Wallpapers** — an image address you add is fetched from that host and cached locally. No other
  data is sent.
- **Search** — the search bar uses the browser's built-in search API, so the query goes to the
  search engine you selected in Firefox, or to Chrome's default search engine, not to Jambo or the
  developer.
- **Bookmarks** — importing or live-syncing bookmarks reads the browser's local bookmark tree. It is not transmitted.

## What the extension does not do

- It does not read your browsing history, cookies or the contents of other sites. On Firefox for
  Android it redirects a blank new tab to the Jambo page; on desktop Firefox loads Jambo as the new
  tab and homepage; on Chrome it loads Jambo as the new tab.
- It does not include remote code. All code is bundled in the extension package.
- It does not use tracking pixels, fingerprinting or advertising identifiers.

## Permissions and why they are needed

- `storage` — to save your board and settings locally.
- `search` — to list Firefox's search engines and run a search with the one you pick, or to run a
  search with Chrome's default engine.
- `tabs` (Firefox only) — to redirect a blank new tab to Jambo on Firefox for Android. The Chrome
  build does not request it.
- `bookmarks` (optional) — requested when you import or sync a bookmark folder; kept while live sync is on or a saved profile uses it.
- Host access to `https://*/*` (optional) — requested per feature, from your click, for weather,
  fetched icons and remote wallpapers. It is released when you switch the feature off. On Chrome,
  fetching icons also shows the host permission prompt in place of Firefox's browsing-activity
  permission.
- File URL access to `file:///*` (optional) — lets local file links open; grant it from the
  add-on’s permissions on Firefox, or enable *Allow access to file URLs* on the extension's
  details page in Chrome.

## Backup and restore

Export writes a JSON file through the browser's download flow to a location you choose. Restore
reads only the file you select. Neither the export nor the import contacts a server.

## Children's privacy

The extension does not collect personal data from anyone, including children.

## Changes to this policy

If this policy changes, the updated version will be committed to this repository with a new
"Last updated" date.

## Contact

Questions or concerns: open an issue at <https://github.com/dcog989/jambo/issues>.
