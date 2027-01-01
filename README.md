# Jambo

A feature-rich browser homepage - custom links, groups, clocks, quotes, images, UI colors and opacity. Extensive weather information with real-time diorama.

Respects your privacy: all settings stored locally, no cloud storage, no remote access unless you explicitly request it for favicons, online wallpapers, weather.

![screenshot 1](assets/screen-1.webp)
![screenshot 2](assets/screen-2.webp)
![screenshot 3](assets/screen-3.webp)
![screenshot 4](assets/screen-4.webp)
![screenshot 5](assets/screen-5.webp)
![screenshot 6](assets/screen-6.webp)
![screenshot 7](assets/screen-7.webp)

## Features

### Links and groups

- Add links manually, import from browser bookmarks or HTML file, or live-sync a bookmark folder and its subfolders.
- Sort links manually (drag/drop), A–Z, most-used or recently-used.
- Resize and reorder groups (drag/drop) or keyboard.
- Display link text, icon+link text, or large icons using favicon or letters.

### Look and feel

- Plain color, static images or slideshow, images can be dimmed, blurred or desaturated.
- Ambient effects: bubbles, dust, embers, fireworks, fog, leaves, matrix, rain, snow, spotlights or starfield.
- Bedtime replaces the background between set times with a dynamic night sky - moon, twinkling stars and the occasional meteor.
- Multiple alignments for the link groups and other UI auto-aligns to suit.
- Customizable opacity for all UI elements, revealed on hover.

### Diorama

- Real-time dynamic background depicts day / night cycle.
- Shows actual angle and movement of sun and moon.
- Current weather is depicted: rain, snow, clear or cloudy, wind speed (clouds move faster).
- Stars come out at night.

### Clock

- Analog, 24-hour day/night, digital or spoken-text clock, with adjustable size.
- Optional second clock for different timezone.
- 12/24-hour time, various date formats, ticking or sweeping seconds.

### Weather

- Current, hourly and forecast weather with detailed conditions.
- Sunrise and sunset, moonrise and moonset, angle of sun.
- Air quality, wind speed with gusts, UV.

### Search and quotes

- Optional search bar using the browser's search engine: pick an installed engine on Firefox, or use the default engine on Chrome.
- Optional quotes from included public-domain sources.

### Backup, profiles, privacy and extras

- Save up to four page profiles with quick-switch buttons on the page.
- Backup all settings and restore by merging or replacing, or reset to default.
- Local-only: no account, no tracking, no remote code. See [PRIVACY.md](PRIVACY.md).
- Translatable interface.

## Install

### Firefox

Install from [Add-ons for Firefox](https://addons.mozilla.org/en-US/firefox/addon/jambo/).

### Chrome

Chrome and Chromium require manual install as Jambo is not published to the Chrome Web Store:

1. Download `jambo-chrome.zip` from the [latest release](https://github.com/dcog989/jambo/releases).
2. Extract the zip archive to a permanent location.
3. Open `chrome://extensions` then turn on *Developer mode* (toggle in the top-right corner).
4. Click *Load unpacked* (top left) and select the unzipped folder.
5. Reload any open new-tab pages.

### Homepage (optional)

On Firefox desktop, Jambo sets the homepage as well as the new tab. Chrome uses the new-tab override only. To set the homepage manually in either browser:

1. Open a new tab and copy the extension address from the address bar (`moz-extension://…/index.html` on Firefox, `chrome-extension://…/index.html` on Chrome).
2. Open the browser's home settings and set *Homepage and new windows* to that address.

## Usage

1. Open a new tab.
2. Add a link, import bookmark folders, or sync a bookmark folder on the first-run panel.
3. Use the top-right settings button for layout, backgrounds, clock, weather, quotes, backup and reset.

> [!NOTE]
> Jambo targets Firefox 154 or newer on desktop and Android, and Chrome 133 or newer on desktop. On Firefox desktop it sets the homepage and new tab; on Chrome it overrides only the new tab. Firefox for Android has no homepage or new-tab override, so Jambo redirects a blank new tab to its page. Local file links need file URL access: grant it in the add-on's permissions on Firefox, or enable *Allow access to file URLs* on the extension's details page in Chrome.

## Privacy

> [!NOTE]
> On Firefox, fetching link icons asks for the optional *browsing activity* permission, which Firefox labels *“Share browsing activity with extension developer”*. The label is generic: only the host of each saved link is sent to DuckDuckGo, Google or the link's own site to fetch its icon, and never to the Jambo developer. On Chrome, the browser asks for access to those icon service hosts instead. Switch *Icon source* to monogram or revoke the permission to turn it off.

---

## Project Structure

- `.github/` — CI, tag-driven release and Dependabot
- `.docs/` — local architecture and planning notes, not committed
- `manifests/` — Firefox and Chrome extension manifests
- `public/` — static extension files, including icons and the Android new-tab redirect
- `scripts/` — setup and utility scripts
- `src/` — source code
  - `i18n/` — locale messages and translation helpers
  - `model/`, `storage/` — schema, validation and persistence
  - `page/`, `widgets/`, `quotes/`, `search/` — Svelte UI
  - `backup/`, `import/` — JSON backup and bookmark import
  - `bg/`, `scene/`, `contrast/`, `weather/`, `platform/` — supporting modules
- `tests/` — unit tests
- `assets/` — source artwork

## Development

### Tech Stack

| Layer     | Stack                                           |
| --------- | ----------------------------------------------- |
| UI        | Svelte 5, TypeScript, Vite 6                    |
| Extension | WebExtension MV3, `chrome_url_overrides.newtab` |
| Storage   | `browser.storage.local`, IndexedDB              |
| Tests     | `bun test`                                      |

### Localisation

UI strings live in `src/i18n/locales/en.json`. The build copies every locale file to `_locales/<locale>/messages.json`, and the manifest uses `__MSG_*__` keys. Missing keys fall back to English. Quote texts stay in their published language; only the UI chrome is translated.

#### Contributing translations

1. Copy `src/i18n/locales/en.json` to `src/i18n/locales/<locale>.json` using the WebExtension locale code (`de`, `fr`, `pt_BR`, `zh_CN`), or edit the existing file.
2. Translate every `message` value, keeping keys, JSON structure and `$1`, `$2` placeholders unchanged.
3. Leave brand and service names untranslated.
4. For `linkCount`, `folderCount`, `groupCount` and `daysLeft`, provide one variant per plural category for the language (`Intl.PluralRules(<locale>).resolvedOptions().pluralCategories`) using the `_zero`, `_one`, `_two`, `_few`, `_many` and `_other` suffixes.
5. Add any new right-to-left language code to `RTL_LANGUAGES` in `src/i18n/index.ts`, and use logical CSS properties for layout changes.
6. Run `just run` to test in Firefox, load `dist/chrome` in Chrome for Chrome checks, and run `just check` before submitting.

### Build & Run

#### Quick Start

`just check` needs `bun`, `typos`, `shfmt`, `taplo`, `yamlfmt`, `actionlint` and `zizmor`; `just setup` also needs `lefthook`.

Common recipes:

- `just typecheck` — check TypeScript and Svelte component types.
- `just dev` — Vite dev server without extension APIs.
- `just build` — build both browsers to `dist/firefox/` and `dist/chrome/` plus `dist/jambo-firefox.zip` and `dist/jambo-chrome.zip`.
- `just icons` — regenerate the PNG icons from `assets/logo.svg`.
- `just run` — build and load a temporary add-on in Firefox.
- `just package` — write the unsigned Firefox zip `dist/jambo-firefox.zip`, the Chrome zip `dist/jambo-chrome.zip` and the AMO source archive `dist/jambo-source.zip`.
- `just sign` — submit the build to AMO when `WEB_EXT_API_KEY` and `WEB_EXT_API_SECRET` are set.

Upload `dist/jambo-firefox.zip` to AMO with `dist/jambo-source.zip`; AMO signs it and returns the installable `.xpi`. Chrome users install `dist/chrome/` or the packaged `dist/jambo-chrome.zip` with *Load unpacked*.

#### Run from source

To run the current source in a temporary Firefox profile:

```bash
git clone https://github.com/dcog989/jambo.git
cd jambo
just init
just doctor    # report missing tools
just setup     # install git hooks
just run
```

For Chrome, run `just build-chrome`, open `chrome://extensions`, enable *Developer mode*, click *Load unpacked* and choose `dist/chrome`.

### Building from source

The source archive holds every tracked file plus the lockfile, so a reviewer can rebuild the upload:

```bash
bun install --frozen-lockfile
just package
```

Both browser builds take their version from `package.json` when `just build` runs.

---

## License

[GNU GPL v3](LICENSE).
