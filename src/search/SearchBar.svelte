<script lang="ts">
import { t } from "../i18n";
import type { SearchSettings } from "../model/types";
import { loadEngines, runSearch, type SearchEngine } from "../search/engines";

let {
  settings,
  onchange,
}: {
  settings: SearchSettings;
  onchange: (next: SearchSettings) => void;
} = $props();

let engines = $state<SearchEngine[]>([]);
let query = $state("");
let busy = $state(false);
let error = $state<string | null>(null);

const selected = $derived(settings.engine ?? "");
const selectedMissing = $derived(selected !== "" && !engines.some((engine) => engine.name === selected));

$effect(() => {
  let cancelled = false;
  void loadEngines().then((list) => {
    if (!cancelled) engines = list;
  });
  return () => {
    cancelled = true;
  };
});

function focusOnMount(node: HTMLInputElement) {
  // Enabling the bar from the modal settings panel must not pull focus out of the dialog.
  if (document.querySelector("dialog[open]")) return;
  node.focus();
}

function chooseEngine(event: Event) {
  const engine = (event.currentTarget as HTMLSelectElement).value;
  const next = { ...settings };
  if (engine) next.engine = engine;
  else delete next.engine;
  onchange(next);
}

async function submit(event: SubmitEvent) {
  event.preventDefault();
  if (!query.trim() || busy) return;

  busy = true;
  error = null;
  try {
    if (await runSearch(query, settings.engine)) query = "";
    else error = t("searchFailed");
  } finally {
    busy = false;
  }
}
</script>

<div class="search-bar fade-in">
  <form role="search" aria-label={t("searchBar")} onsubmit={submit}>
    {#if engines.length > 0}
      <select class="engine" aria-label={t("searchEngine")} onchange={chooseEngine}>
        <option value="" selected={!selected}>{t("defaultSearchEngine")}</option>
        {#if selectedMissing}
          <option value={selected} selected>{selected}</option>
        {/if}
        {#each engines as engine (engine.name)}
          <option value={engine.name} selected={selected === engine.name}>{engine.name}</option>
        {/each}
      </select>
    {/if}
    <input
      class="query"
      type="search"
      bind:value={query}
      placeholder={t("searchPlaceholder")}
      aria-label={t("search")}
      autocomplete="off"
      spellcheck="false"
      use:focusOnMount
    >
    <button type="submit" disabled={busy} aria-label={t("search")} title={t("search")}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="m10.5 10.5 3 3" />
      </svg>
    </button>
  </form>
  {#if error}
    <p class="error" role="alert">{error}</p>
  {/if}
</div>

<style>
.search-bar {
  position: fixed;
  top: var(--search-top, auto);
  right: var(--search-right, auto);
  bottom: var(--search-bottom, 2rem);
  left: var(--search-left, 50%);
  z-index: var(--layer-widget);
  box-sizing: border-box;
  width: min(36rem, calc(100vw - 4rem));
  font-size: calc(1rem * var(--search-size, 1));
  opacity: var(--reveal-search, 1);
  transform: var(--search-shift, translateX(-50%));
  transition: opacity var(--fade-duration) ease;
}

.search-bar:hover,
.search-bar:focus-within {
  opacity: max(0.9, var(--reveal-search, 1));
}

form {
  display: flex;
  align-items: center;
  gap: 0.2em;
  padding: 0.25em 0.3em 0.25em 0.75em;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--surface);
  box-shadow: var(--shadow-large);
}

form:focus-within {
  border-color: var(--accent-text, var(--accent));
}

form:has(:focus-visible) {
  outline: 2px solid var(--accent-text, var(--accent));
  outline-offset: 2px;
}

.engine {
  flex: 0 1 auto;
  max-width: 10em;
  padding: 0.25em 0.375em;
  border: 1px solid transparent;
  border-radius: var(--radius-small);
  background: transparent;
  color: var(--text-muted);
  font-size: 0.85em;
}

.engine:hover,
.engine:focus-visible {
  border-color: var(--border);
  background: var(--overlay-hover);
  color: var(--text);
}

.search-bar .query {
  flex: 1;
  min-width: 0;
  padding: 0.45em 0.5em;
  border: 0;
  background: transparent;
  font-size: 1em;
  line-height: 1.2;
}

.search-bar .query:focus-visible {
  outline: none;
}

button {
  display: grid;
  flex: none;
  place-items: center;
  width: 2.5em;
  height: 2.5em;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--control-surface);
}

button svg {
  width: 1em;
  height: 1em;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
}

button:hover:not(:disabled) {
  background: var(--surface-active);
}

.error {
  margin: 0.5em 0 0;
  color: var(--danger);
  text-align: center;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
}

/* The fixed chrome stacks below 1500px, where this bar no longer owns the centre. */
@media (max-width: 1500px) {
  .search-bar {
    position: static;
    inset: auto;
    width: min(36rem, 100%);
    transform: none;
    pointer-events: auto;
  }
}

@media (max-width: 720px) {
  .engine {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .search-bar {
    transition: none;
  }
}
</style>
