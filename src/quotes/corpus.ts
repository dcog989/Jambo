import type { QuoteSource } from "../model/types";
import { logger } from "../platform/log";
import type { Quote } from "./quote";

export type { Quote } from "./quote";

/**
 * Bundled quotation corpora. Verses are quoted from the King James Version and
 * J. M. Rodwell's 1861 Qur'an translation; other entries name their source.
 * Each source is a separate chunk, cached by the module system after its first
 * import. A source that fails to load is logged and skipped.
 */
const LOADERS: Record<QuoteSource, () => Promise<Quote[]>> = {
  bible: () => import("./corpus/bible").then((module) => module.BIBLE_QUOTES),
  quran: () => import("./corpus/quran").then((module) => module.QURAN_QUOTES),
  wisdom: () => import("./corpus/wisdom").then((module) => module.WISDOM_QUOTES),
  poetry: () => import("./corpus/poetry").then((module) => module.POETRY_QUOTES),
  stoics: () => import("./corpus/stoics").then((module) => module.STOIC_QUOTES),
  eastern: () => import("./corpus/eastern").then((module) => module.EASTERN_QUOTES),
  tao: () => import("./corpus/tao").then((module) => module.TAO_QUOTES),
  persian: () => import("./corpus/persian").then((module) => module.PERSIAN_QUOTES),
  transcendental: () => import("./corpus/transcendental").then((module) => module.TRANSCENDENTAL_QUOTES),
  proverbs: () => import("./corpus/proverbs").then((module) => module.PROVERB_QUOTES),
  drama: () => import("./corpus/drama").then((module) => module.DRAMA_QUOTES),
  science: () => import("./corpus/science").then((module) => module.SCIENCE_QUOTES),
};

/** Translation or edition shared by a whole corpus, shown when an entry omits its note. */
const CORPUS_NOTE: Partial<Record<QuoteSource, string>> = {
  bible: "King James Version",
  quran: "trans. J. M. Rodwell, 1861",
  persian: "Rubaiyat, trans. Edward FitzGerald",
  tao: "Tao Te Ching, trans. James Legge",
};

async function loadSource(source: QuoteSource): Promise<Quote[]> {
  try {
    const list = await LOADERS[source]();
    const note = CORPUS_NOTE[source];
    return note ? list.map((quote) => (quote.note ? quote : { ...quote, note })) : list;
  } catch (error) {
    logger.warn("quotes", `could not load the ${source} corpus`, error);
    return [];
  }
}

/** Loads only the corpora in use; a source that fails contributes nothing. */
export async function loadQuotes(sources: QuoteSource[]): Promise<Quote[]> {
  const lists = await Promise.all(sources.map(loadSource));
  return lists.flat();
}
