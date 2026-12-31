<script lang="ts">
import { PREVIEW_WEATHER, type ScenePreviewState } from "./preview.svelte.js";

let {
  preview,
  liveMinutes,
  wind,
}: {
  preview: ScenePreviewState;
  liveMinutes: number;
  wind?: number;
} = $props();

const shownMinutes = $derived(preview.minutes ?? liveMinutes);
const shownWind = $derived(preview.wind ?? wind ?? 0);

function clockLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
</script>

<details class="preview">
  <summary>Scene preview</summary>
  <label>
    Time
    <input
      type="range"
      min="0"
      max="1435"
      step="5"
      value={shownMinutes}
      oninput={(event) => (preview.minutes = Number((event.currentTarget as HTMLInputElement).value))}
    >
    <output>{clockLabel(shownMinutes)}</output>
  </label>
  <label>
    Weather
    <select
      value={preview.code === null ? "" : String(preview.code)}
      onchange={(event) => {
        const value = (event.currentTarget as HTMLSelectElement).value;
        preview.code = value === "" ? null : Number(value);
      }}
    >
      <option value="">Live</option>
      {#each PREVIEW_WEATHER as item (item.code)}
        <option value={String(item.code)}>{item.label}</option>
      {/each}
    </select>
  </label>
  <label>
    Wind
    <input
      type="range"
      min="0"
      max="80"
      step="5"
      value={shownWind}
      oninput={(event) => (preview.wind = Number((event.currentTarget as HTMLInputElement).value))}
    >
    <output>{shownWind} km/h</output>
  </label>
  <button type="button" onclick={() => preview.reset()}>Live</button>
</details>

<style>
.preview {
  position: fixed;
  bottom: 1rem;
  left: 1rem;
  z-index: var(--layer-settings);
  max-width: calc(100vw - var(--page-inset));
  padding: 0.4rem 0.6rem;
  border-radius: var(--radius-medium);
  background: rgb(0 0 0 / 0.65);
  color: var(--text);
  font-size: 0.75rem;
  opacity: 0.55;
  transition: opacity var(--hover-duration) ease;
}

.preview[open],
.preview:hover,
.preview:focus-within {
  opacity: 1;
}

.preview summary {
  cursor: pointer;
}

.preview[open] summary {
  margin-bottom: 0.4rem;
}

.preview label {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.35rem;
}

.preview input,
.preview select {
  padding: 0.1rem 0.25rem;
  font-size: 0.75rem;
  color-scheme: dark;
}

.preview input[type="range"] {
  width: 8rem;
  padding: 0;
}

.preview output {
  min-width: 2.6em;
  font-variant-numeric: tabular-nums;
}

.preview button {
  margin-top: 0.45rem;
  padding: 0.15rem 0.5rem;
  font-size: 0.75rem;
}
</style>
