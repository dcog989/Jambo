import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite";
import chromeManifest from "./manifests/chrome.json";
import firefoxManifest from "./manifests/firefox.json";
import packageJson from "./package.json";
import { rgbCss } from "./src/contrast/apca";
import { uiTheme } from "./src/contrast/theme";
import { DEFAULT_UI_COLOR } from "./src/model/types";

const LOCALES_DIR = fileURLToPath(new URL("./src/i18n/locales", import.meta.url));
const JSON_SUFFIX = ".json";
const BROWSERS = ["firefox", "chrome"] as const;
type Browser = (typeof BROWSERS)[number];

const requested = process.env.JAMBO_BROWSER ?? "firefox";
if (!(BROWSERS as readonly string[]).includes(requested)) {
  throw new Error(`Unknown JAMBO_BROWSER "${requested}"; expected one of: ${BROWSERS.join(", ")}`);
}
const browser = requested as Browser;
const manifest = { ...(browser === "chrome" ? chromeManifest : firefoxManifest), version: packageJson.version };

// geotiff bundles a decoder per compression; wallpapers never use these two GIS codecs.
const TIFF_CODEC_STUB = fileURLToPath(new URL("./src/platform/tiff-codec-stub.ts", import.meta.url));
// pako's ESM entry exports deflate too, which the bundler no longer drops; TIFFs only need inflate.
const PAKO_INFLATE = fileURLToPath(new URL("./node_modules/pako/lib/inflate.js", import.meta.url));

// Each browser gets its own manifest at the root of its build directory.
function copyManifest(): Plugin {
  return {
    name: "jambo-manifest",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "manifest.json", source: JSON.stringify(manifest, null, 2) });
    },
  };
}

// _locales must follow the WebExtension layout; the JSON also feeds the dev fallback.
function copyLocales(): Plugin {
  return {
    name: "jambo-locales",
    apply: "build",
    generateBundle() {
      for (const file of readdirSync(LOCALES_DIR)) {
        if (!file.endsWith(JSON_SUFFIX)) continue;
        this.emitFile({
          type: "asset",
          fileName: `_locales/${file.slice(0, -JSON_SUFFIX.length)}/messages.json`,
          source: readFileSync(join(LOCALES_DIR, file), "utf8"),
        });
      }
    },
  };
}

// The first-paint colour is the theme background derived from the default uiColor.
function defaultUiColor(): Plugin {
  const firstPaint = rgbCss(uiTheme(DEFAULT_UI_COLOR).background);
  return {
    name: "jambo-default-ui-color",
    transformIndexHtml(html) {
      return html.replaceAll("__DEFAULT_UI_COLOR__", firstPaint);
    },
  };
}

export default defineConfig({
  base: "./",
  build: { outDir: `dist/${browser}`, emptyOutDir: true },
  plugins: [svelte(), copyManifest(), copyLocales(), defaultUiColor()],
  resolve: {
    alias: [
      { find: /^lerc$/, replacement: TIFF_CODEC_STUB },
      { find: /^zstddec(\/stream)?$/, replacement: TIFF_CODEC_STUB },
      { find: /^pako$/, replacement: PAKO_INFLATE },
    ],
  },
});
