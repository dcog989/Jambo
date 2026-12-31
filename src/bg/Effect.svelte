<script lang="ts">
import type { Component } from "svelte";
import type { Effect } from "../model/types";

let { effect, light = false }: { effect: Effect; light?: boolean } = $props();

/**
 * Loaded on demand: most boards run no effect, so the canvases and their sprites stay
 * out of the entry bundle.
 */
const component = $derived(load(effect));

function load(name: Effect): Promise<{ default: Component }> | null {
  switch (name) {
    case "bubbles":
      return import("./Bubbles.svelte");
    case "dust":
      return import("./Dust.svelte");
    case "embers":
      return import("./Embers.svelte");
    case "fireworks":
      return import("./Fireworks.svelte");
    case "fog":
      return import("./Fog.svelte");
    case "leaves":
      return import("./Leaves.svelte");
    case "spotlights":
      return import("./Spotlights.svelte");
    case "matrix":
      return import("./Matrix.svelte");
    case "snow":
      return import("./Snow.svelte");
    case "starfield":
      return import("./Starfield.svelte");
    default:
      return null;
  }
}
</script>

{#if effect === "rain"}
  {#await import("./Rain.svelte") then { default: Rain }}
    <Rain {light} />
  {/await}
{:else if component}
  {#await component then { default: Layer }}
    <Layer />
  {/await}
{/if}
