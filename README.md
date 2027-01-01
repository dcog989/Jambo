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

- Add links manually, import from Firefox bookmarks or HTML file, or live-sync a bookmark folder and its subfolders.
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

- Optional search bar using Firefox's own search engines.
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

Coming soon!

### Homepage (optional)

Jambo sets the homepage on desktop. If Firefox does not keep it, set it manually:

1. Open a new tab and copy the `moz-extension://…/index.html` address from the address bar.
2. Open Settings → Home and set *Homepage and new windows* to that address.

## Usage

1. Open a new tab.
2. Add a link, import bookmark folders, or sync a bookmark folder on the first-run panel.
3. Use the top-right settings button for layout, backgrounds, clock, weather, quotes, backup and reset.

> [!NOTE]
> Jambo targets Firefox 153 or newer on desktop and Android. On desktop it sets the homepage and new tab. Firefox for Android has no homepage or new-tab override, so Jambo redirects a blank new tab to its page. Local file links also need file URL access granted in the add-on's permissions.

## Privacy

> [!NOTE]
> Fetching link icons asks for the optional *browsing activity* permission, which Firefox labels *“Share browsing activity with extension developer”*. The label is generic: only the host of each saved link is sent to DuckDuckGo, Google or the link's own site to fetch its icon, and never to the Jambo developer. Switch *Icon source* to monogram or revoke the permission in the add-on's permissions to turn it off.

---

## Project Structure

- `.github/` — CI, tag-driven release and Dependabot
- `.docs/` — local architecture and planning notes, not committed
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

UI strings live in `src/i18n/locales/en.json`. The build copies every locale file to `_locales/<locale>/messages.json`, and the manifest uses `__MSG_*__` keys. Copy the English file to add a language, adding plural variants for the language's CLDR categories; missing keys fall back to English. Arabic and Urdu set `dir="rtl"` on the root. Quote texts stay in their published language; only the UI chrome is translated.

### Build & Run

#### Quick Start

`just check` needs `bun`, `typos`, `shfmt`, `taplo`, `yamlfmt`, `actionlint` and `zizmor`; `just setup` also needs `lefthook`.

Common recipes:

- `just typecheck` — check TypeScript and Svelte component types.
- `just dev` — Vite dev server without extension APIs.
- `just icons` — regenerate the PNG icons from `assets/logo.svg`.
- `just run` — build and load a temporary add-on in Firefox.
- `just package` — write `dist/jambo-<version>.zip` and the AMO source archive `dist/jambo-source.zip`.
- `just sign` — submit the build to AMO when `WEB_EXT_API_KEY` and `WEB_EXT_API_SECRET` are set.

Upload the packaged zip to AMO with `dist/jambo-source.zip`; AMO signs it and returns the installable `.xpi`.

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

### Building from source

The source archive holds every tracked file plus the lockfile, so a reviewer can rebuild the upload:

```bash
bun install --frozen-lockfile
just package
```

---

## License

[GNU GPL v3](LICENSE).
