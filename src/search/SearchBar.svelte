<script lang="ts">
import { t } from "../i18n";
import type { SearchSettings } from "../model/types";
import { focusOnMount } from "../page/focus";
import { loadEngines, runSearch, type SearchEngine } from "../search/engines";

let {
  settings,
  reveal,
  onchange,
}: {
  settings: SearchSettings;
  reveal: number;
  onchange: (next: SearchSettings) => void;
} = $props();

/** The floor `.reveal:hover, .reveal:focus-within` applies in app.css. */
const FOCUS_REVEAL_FLOOR = 0.9;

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

function chooseEngine(event: Event) {
  const engine = (event.currentTarget as HTMLSelectElement).value;
  const next = { ...settings };
  if (engine) next.engine = engine;
  else delete next.engine;
  error = null;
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

<div class="search-bar fade-in reveal">
  <form role="search" aria-label={t("searchBar")} onsubmit={submit}>
    {#if engines.length > 0}
      <select class="engine" aria-label={t("searchEngine")} value={selected} onchange={chooseEngine}>
        <option value="">{t("defaultSearchEngine")}</option>
        {#if selectedMissing}
          <option value={selected}>{selected}</option>
        {/if}
        {#each engines as engine (engine.name)}
          <option value={engine.name}>{engine.name}</option>
        {/each}
      </select>
    {/if}
    <input
      class="query"
      type="search"
      bind:value={query}
      oninput={() => (error = null)}
      placeholder={t("searchPlaceholder")}
      aria-label={t("search")}
      autocomplete="off"
      spellcheck="false"
      {@attach focusOnMount({ skipInDialog: true, skip: reveal < FOCUS_REVEAL_FLOOR })}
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
  bottom: var(--search-bottom, var(--page-inset));
  left: var(--search-left, 50%);
  z-index: var(--layer-widget);
  box-sizing: border-box;
  width: min(36rem, calc(100vw - 4rem));
  font-size: calc(1rem * var(--search-size, 1));
  --reveal: var(--reveal-search, 1);
  transform: var(--search-shift, translateX(-50%));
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
  text-shadow: var(--text-shadow);
}

/* The fixed chrome stacks below 2000px, where a wide quote would reach this bar. */
@media (max-width: 2000px) {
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
