import { describe, expect, it } from "bun:test";
import { loadQuotes } from "../src/quotes/corpus";
import { pickQuote, stepQuote } from "../src/quotes/select";

describe("quote corpus", () => {
  it("has unique ids, unique texts and every source", async () => {
    const sources = [
      "bible",
      "quran",
      "wisdom",
      "poetry",
      "stoics",
      "eastern",
      "tao",
      "persian",
      "transcendental",
      "proverbs",
      "drama",
      "science",
    ] as const;
    const quotes = await loadQuotes([...sources]);
    const ids = new Set(quotes.map((quote) => quote.id));
    const texts = new Set(quotes.map((quote) => quote.text.trim().toLowerCase()));

    expect(ids.size).toBe(quotes.length);
    expect(texts.size).toBe(quotes.length);
    expect(new Set(quotes.map((quote) => quote.source))).toEqual(new Set(sources));
    for (const quote of quotes) {
      expect(quote.text.trim().length).toBeGreaterThan(0);
      expect(quote.attribution.trim().length).toBeGreaterThan(0);
    }
  });

  it("fills the corpus-wide note for entries that omit one", async () => {
    const expected = [
      ["bible", "King James Version"],
      ["quran", "trans. J. M. Rodwell, 1861"],
      ["persian", "Rubaiyat, trans. Edward FitzGerald"],
      ["tao", "Tao Te Ching, trans. James Legge"],
    ] as const;
    for (const [source, note] of expected) {
      const quotes = await loadQuotes([source]);
      expect(quotes.every((quote) => quote.note === note)).toBe(true);
    }
  });
});

describe("stepQuote", () => {
  const pool = ["a", "b", "c"].map((id) => ({ id, source: "poetry" as const, text: id, attribution: id }));

  it("moves both ways and wraps", () => {
    expect(stepQuote(pool, "a", 1)?.id).toBe("b");
    expect(stepQuote(pool, "c", 1)?.id).toBe("a");
    expect(stepQuote(pool, "a", -1)?.id).toBe("c");
  });

  it("returns null for an empty pool", () => {
    expect(stepQuote([], "a", 1)).toBeNull();
  });
});

describe("pickQuote", () => {
  it("loads only the enabled sources", async () => {
    const pool = await loadQuotes(["poetry"]);
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((quote) => quote.source === "poetry")).toBe(true);
  });

  it("returns null with an empty pool", () => {
    expect(pickQuote([], null)).toBeNull();
  });

  it("avoids the previous quote", async () => {
    const pool = await loadQuotes(["bible"]);
    const first = pickQuote(pool, null, () => 0);
    expect(first).not.toBeNull();

    const second = pickQuote(pool, first?.id ?? null, () => 0);
    expect(second).not.toBeNull();
    expect(second?.id).not.toBe(first?.id);
  });
});
