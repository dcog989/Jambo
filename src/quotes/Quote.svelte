<script lang="ts">
import { onDestroy } from "svelte";
import { t } from "../i18n";
import type { QuoteSettings } from "../model/types";
import { loadQuotes, type Quote } from "./corpus";
import { pickQuote, readLastQuote, rememberQuote, stepQuote } from "./select";

let { settings }: { settings: QuoteSettings } = $props();

let quote = $state<Quote | null>(null);
let pool = $state<Quote[]>([]);
/** Sources already shown; a rebuilt settings object with the same sources must not repick. */
let sourceKey = "";
/** Bumped when the sources change or the widget goes away, to drop an older load. */
let loadRun = 0;

onDestroy(() => {
  loadRun += 1;
});

$effect(() => {
  const sources = [...settings.sources];
  const key = sources.join("\n");
  if (key === sourceKey) return;
  sourceKey = key;

  const id = ++loadRun;
  quote = null;
  pool = [];
  if (sources.length === 0) return;

  void loadQuotes(sources).then((loaded) => {
    if (id !== loadRun) return;
    const picked = pickQuote(loaded, readLastQuote());
    if (!picked) return;
    pool = loaded;
    quote = picked;
    rememberQuote(picked.id);
  });
});

function move(step: number) {
  const picked = quote ? stepQuote(pool, quote.id, step) : null;
  if (!picked) return;
  quote = picked;
  rememberQuote(picked.id);
}
</script>

{#if quote}
  <aside class={["quote fade-in", { verse: quote.text.includes("\n") }]}>
    <header>
      <cite>{quote.attribution}</cite>
      {#if quote.note}
        <span class="note" title={quote.note}>{quote.note}</span>
      {/if}
      <div class="steps">
        <button
          type="button"
          aria-label={t("previousQuote")}
          title={t("previousQuote")}
          onclick={() => move(-1)}
          disabled={pool.length < 2}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 4 6 8l4 4" /></svg>
        </button>
        <button
          type="button"
          aria-label={t("nextQuote")}
          title={t("nextQuote")}
          onclick={() => move(1)}
          disabled={pool.length < 2}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4 10 8l-4 4" /></svg>
        </button>
      </div>
    </header>
    <blockquote aria-live="polite" aria-atomic="true">{quote.text}</blockquote>
  </aside>
{/if}

<style>
.quote {
  position: fixed;
  top: var(--quote-top, auto);
  right: var(--quote-right, auto);
  bottom: var(--quote-bottom, var(--page-inset));
  left: var(--quote-left, var(--page-inset));
  z-index: var(--layer-widget);
  box-sizing: border-box;
  /* Prose keeps the reading column; verse grows to its longest line without breaking it. */
  --quote-min: min(30rem, calc(100vw - 6rem));
  --quote-max: min(40rem, calc(100vw - 6rem));
  width: var(--quote-min);
  padding: 0.75em;
  font-size: calc(1rem * var(--quote-size, 1));
  border: 1px solid var(--border);
  border-radius: var(--radius-large);
  background: var(--surface);
  --reveal: var(--reveal-quote, 1);
  opacity: var(--reveal);
  transform-origin: var(--quote-origin, left bottom);
  transition:
    opacity var(--fade-duration) ease,
    transform var(--hover-duration) ease;
}

/* A click on a step button focuses it but must not hold the hover state; only keyboard focus does. */
.quote:hover,
.quote:has(:focus-visible) {
  opacity: max(0.9, var(--reveal));
  transform: scale(1.15);
}

.quote.verse {
  width: max-content;
  min-width: var(--quote-min);
  max-width: var(--quote-max);
}

header {
  display: flex;
  align-items: baseline;
  gap: 0.5em;
}

.steps {
  display: flex;
  gap: 0.25em;
  margin-inline-start: auto;
  align-self: center;
}

.steps button {
  display: grid;
  place-items: center;
  width: 1.5em;
  height: 1.5em;
  padding: 0;
}

.steps svg {
  width: 1em;
  height: 1em;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* The desktop buttons are 24px; a finger needs the larger target. */
@media (pointer: coarse) {
  .steps button {
    width: 2.75em;
    height: 2.75em;
  }
}

cite {
  font-size: 0.85em;
  font-style: normal;
  font-weight: 600;
}

.note {
  overflow: hidden;
  color: var(--text-muted);
  font-size: 0.75em;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

blockquote {
  margin: 0.5em 0 0;
  font-family: serif;
  font-size: 1em;
  line-height: 1.5;
  white-space: pre-line;
}

/* The fixed chrome stacks below 2000px, where a wide quote would reach the centred search. */
@media (max-width: 2000px) {
  .quote {
    position: static;
    inset: auto;
    flex: 0 0 auto;
    --quote-min: min(30rem, 100%);
    --quote-max: min(40rem, 100%);
    transform-origin: left bottom;
    pointer-events: auto;
  }

  :global(html[dir="rtl"]) .quote {
    transform-origin: right bottom;
  }
}

@media (prefers-reduced-motion: reduce) {
  .quote {
    transition: none;
  }
}
</style>
