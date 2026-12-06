<script lang="ts">
import { onDestroy } from "svelte";
import type { QuoteSettings } from "../model/types";
import { logger } from "../platform/log";
import { loadQuotes, type Quote } from "./corpus";
import { pickQuote, readLastQuote, rememberQuote } from "./select";

let { settings }: { settings: QuoteSettings } = $props();

let quote = $state<Quote | null>(null);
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
  if (sources.length === 0) return;

  void loadQuotes(sources)
    .then((pool) => {
      if (id !== loadRun) return;
      const picked = pickQuote(pool, readLastQuote());
      quote = picked;
      if (picked) rememberQuote(picked.id);
    })
    .catch((error) => {
      if (id !== loadRun) return;
      sourceKey = "";
      logger.warn("quotes", "could not load the quote corpus", error);
    });
});
</script>

{#if quote}
  <aside class="quote fade-in">
    <header>
      <cite>{quote.attribution}</cite>
      {#if quote.note}
        <span class="note">{quote.note}</span>
      {/if}
    </header>
    <blockquote>{quote.text}</blockquote>
  </aside>
{/if}

<style>
.quote {
  position: fixed;
  top: var(--quote-top, auto);
  right: var(--quote-right, auto);
  bottom: var(--quote-bottom, 2rem);
  left: var(--quote-left, 2rem);
  z-index: var(--layer-widget);
  box-sizing: border-box;
  width: min(26rem, calc(100vw - 6rem));
  padding: 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-large);
  background: var(--surface);
  opacity: var(--reveal-quote, 1);
  transform-origin: var(--quote-origin, left bottom);
  transition:
    opacity var(--fade-duration) ease,
    transform var(--hover-duration) ease;
}

.quote:hover,
.quote:focus-within {
  opacity: max(0.9, var(--reveal-quote, 1));
  transform: scale(1.15);
}

header {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

cite {
  font-size: 0.85rem;
  font-style: normal;
  font-weight: 600;
}

.note {
  overflow: hidden;
  color: var(--text-faint);
  font-size: 0.75rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

blockquote {
  margin: 0.5rem 0 0;
  font-family: serif;
  font-size: 1rem;
  line-height: 1.5;
  white-space: pre-line;
}

@media (prefers-reduced-motion: reduce) {
  .quote {
    transition: none;
  }
}
</style>
