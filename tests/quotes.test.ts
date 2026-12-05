import { describe, expect, it } from "bun:test";
import { loadQuotes } from "../src/quotes/corpus";
import { pickQuote } from "../src/quotes/select";

describe("quote corpus", () => {
  it("has unique ids and every source", async () => {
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

    expect(ids.size).toBe(quotes.length);
    expect(new Set(quotes.map((quote) => quote.source))).toEqual(new Set(sources));
    for (const quote of quotes) {
      expect(quote.text.trim().length).toBeGreaterThan(0);
      expect(quote.attribution.trim().length).toBeGreaterThan(0);
    }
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
