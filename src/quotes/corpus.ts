import type { QuoteSource } from "../model/types";
import type { Quote } from "./quote";

export type { Quote } from "./quote";

/**
 * Bundled public-domain texts. Verses are quoted from the King James Version
 * and J. M. Rodwell's 1861 Qur'an translation; attributions name the edition.
 * Each source is a separate chunk, loaded only when it is enabled.
 */
const LOADERS: Record<QuoteSource, () => Promise<Quote[]>> = {
  bible: () => import("./corpus/bible").then((module) => module.BIBLE_QUOTES),
  quran: () => import("./corpus/quran").then((module) => module.QURAN_QUOTES),
  wisdom: () => import("./corpus/wisdom").then((module) => module.WISDOM_QUOTES),
  poetry: () => import("./corpus/poetry").then((module) => module.POETRY_QUOTES),
};

const loaded = new Map<QuoteSource, Quote[]>();

/** Loads only the corpora in use; each source is fetched once per session. */
export async function loadQuotes(sources: QuoteSource[]): Promise<Quote[]> {
  const lists = await Promise.all(
    sources.map(async (source) => {
      let list = loaded.get(source);
      if (!list) {
        list = await LOADERS[source]();
        loaded.set(source, list);
      }
      return list;
    }),
  );
  return lists.flat();
}
