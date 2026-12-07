import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import("@sveltejs/vite-plugin-svelte").SvelteConfig} */
export default {
  preprocess: vitePreprocess(),
  compilerOptions: {
    // Avoids the runtime innerHTML template clone, which AMO flags as an unsafe assignment.
    fragments: "tree",
  },
};
