<script lang="ts">
import type { Component } from "svelte";
import type { Effect } from "../model/types";

let { effect }: { effect: Effect } = $props();

/**
 * Loaded on demand: most boards run no effect, so the canvases and their sprites stay
 * out of the entry bundle.
 */
const component = $derived(load(effect));

function load(name: Effect): Promise<{ default: Component }> | null {
  switch (name) {
    case "dust":
      return import("./Dust.svelte");
    case "spotlights":
      return import("./Spotlights.svelte");
    case "matrix":
      return import("./Matrix.svelte");
    case "rain":
      return import("./Rain.svelte");
    case "snow":
      return import("./Snow.svelte");
    default:
      return null;
  }
}
</script>

{#if component}
  {#await component then { default: Layer }}
    <Layer />
  {/await}
{/if}
