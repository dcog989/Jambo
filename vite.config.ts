import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite";
import manifest from "./src/manifest.json";
import { DEFAULT_BACKGROUND } from "./src/model/types";

const LOCALES_DIR = fileURLToPath(new URL("./src/i18n/locales", import.meta.url));
const JSON_SUFFIX = ".json";

// The manifest lives with the source; Firefox needs it at the root of dist.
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

// The first-paint colour lives in the model; fill the inline style from that one source.
function defaultBackground(): Plugin {
  return {
    name: "jambo-default-background",
    transformIndexHtml(html) {
      return html.replaceAll("__DEFAULT_BACKGROUND__", DEFAULT_BACKGROUND);
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [svelte(), copyManifest(), copyLocales(), defaultBackground()],
});
