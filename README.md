# Jambo

Jambo, the Firefox homepage: fat on features, slim on weight.

<!-- screenshots -->

## Features

- Groups with configurable widths and a global manual, A–Z, most-used or recently-used link order, with drag or keyboard group reordering.
- Nine-way board alignment; the quote, search, clock and weather dock opposite the groups.
- Links to URLs or local files, with edit, delete and move between groups.
- Optional icon view with adjustable size: local monograms by default, or remote favicons from DuckDuckGo and Google cached locally, with the site's own icon as fallback.
- Import Firefox bookmark folders or a Bonjourr backup, merged into existing groups without duplicates.
- Plain colour or image backgrounds: local image files or folders, or HTTPS URLs, with deterministic rotation.
- Optional dust, matrix, rain, snow or spotlights effect; canvas effects pause when the tab is hidden.
- Analog or digital clock, or none, with adjustable size, ticking or sweeping seconds, 12/24-hour time and six date formats.
- Weather from Open-Meteo, cached for offline display, with condition and wind icons, optional sunrise and sunset, in °C, °F or K, and adjustable size.
- Optional search bar using Firefox's installed search engines, focused on open, with adjustable size and opacity, docked between the quote and weather.
- Optional quotes from bundled public-domain sources.
- JSON backup export, merge or replace restore, and a full reset.
- UI text and manifest strings load from Firefox `_locales`, ready for translation.
- Optional local debug log with URL and title redaction; export or clear it in Settings.
- Local-first: no account, no telemetry, no remote code.

## Install

Install from [Add-ons for Firefox](https://addons.mozilla.org/) once published.

To run the current source in a temporary Firefox profile:

```bash
git clone https://github.com/dcog989/jambo.git
cd jambo
just init
just run
```

`just run` builds the extension and opens it with a temporary profile; the add-on is removed when Firefox closes.

> [!NOTE]
> Jambo targets Firefox 153 or newer on desktop and Android. On desktop it sets the homepage and new tab. Firefox for Android has no homepage or new-tab override, so Jambo redirects a blank new tab to its page. Local file links also need file URL access granted in the add-on's permissions.

### Homepage (optional)

Jambo sets the homepage on desktop. If Firefox does not keep it, set it manually:

1. Open a new tab and copy the `moz-extension://…/index.html` address from the address bar.
2. Open Settings → Home and set *Homepage and new windows* to that address.

## Usage

1. Open a new tab.
2. Add a link or import bookmark folders on the first-run panel.
3. Use the top-right settings button for layout, backgrounds, clock, weather, quotes, backup and reset.

---

## Development

### Tech Stack

| Layer     | Stack                                           |
| --------- | ----------------------------------------------- |
| UI        | Svelte 5, TypeScript, Vite 6                    |
| Extension | WebExtension MV3, `chrome_url_overrides.newtab` |
| Storage   | `browser.storage.local`, IndexedDB              |
| Tests     | `bun test`                                      |

### Localisation

UI strings live in `src/i18n/locales/en.json`. The build copies every locale file to `_locales/<locale>/messages.json`, and the manifest uses `__MSG_*__` keys. Copy the English file to add a language; missing keys fall back to English. Quote texts stay in their published language; only the UI chrome is translated.

### Build & Run

#### Quick Start

```bash
git clone https://github.com/dcog989/jambo.git
cd jambo
just init      # install or lock dependencies
just doctor    # report missing tools
just setup     # install git hooks
just check     # type check, lint, format check, tests, build and workflow lint
```

`just check` needs `bun`, `typos`, `shfmt`, `taplo`, `yamlfmt`, `actionlint` and `zizmor`; `just setup` also needs `lefthook`.

Common recipes:

- `just typecheck` — check TypeScript and Svelte component types.
- `just dev` — Vite preview without extension APIs.
- `just icons` — regenerate the PNG icons from `assets/logo.svg`.
- `just run` — build and load a temporary add-on in Firefox.
- `just package` — write `artifacts/jambo-<version>.zip` for AMO.
- `just sign` — submit the build to AMO when `WEB_EXT_API_KEY` and `WEB_EXT_API_SECRET` are set.

Upload the packaged zip to AMO; AMO signs it and returns the installable `.xpi`.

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
  - `bg/`, `contrast/`, `weather/`, `platform/` — supporting modules
- `tests/` — unit tests
- `assets/` — source artwork

---

## License

[GNU GPL v3](LICENSE).
