import { afterEach, describe, expect, it } from "bun:test";
import { loadEngines, runSearch, type SearchEngine } from "../src/search/engines";

interface SearchCall {
  query: string;
  engine?: string;
  disposition?: string;
}

interface ChromeQueryCall {
  text: string;
  disposition?: string;
}

const calls: SearchCall[] = [];
const queries: ChromeQueryCall[] = [];

function stubSearch(
  options: { get?: () => Promise<SearchEngine[]>; search?: (details: SearchCall) => Promise<void> } = {},
) {
  (globalThis as { browser?: unknown }).browser = {
    search: {
      get: options.get ?? (async () => []),
      search: async (details: SearchCall) => {
        calls.push(details);
        await options.search?.(details);
      },
    },
  };
}

function stubChromeSearch(query: () => Promise<void> = async () => {}) {
  (globalThis as { browser?: unknown }).browser = {
    search: {
      query: async (details: ChromeQueryCall) => {
        queries.push(details);
        await query();
      },
    },
  };
}

afterEach(() => {
  delete (globalThis as { browser?: unknown }).browser;
  calls.length = 0;
  queries.length = 0;
});

describe("loadEngines", () => {
  it("puts the Firefox default first and sorts the rest by name", async () => {
    stubSearch({
      get: async () => [{ name: "Zeta" }, { name: "Beta", isDefault: true }, { name: "Alpha" }],
    });

    expect((await loadEngines()).map((engine) => engine.name)).toEqual(["Beta", "Alpha", "Zeta"]);
  });
});

describe("runSearch", () => {
  it("retries with the default engine when the stored engine is gone", async () => {
    stubSearch({
      search: async ({ engine }) => {
        if (engine) throw new Error("Invalid search engine");
      },
    });

    expect(await runSearch("cats", "Gone")).toBe(true);
    expect(calls).toEqual([
      { query: "cats", engine: "Gone", disposition: "CURRENT_TAB" },
      { query: "cats", disposition: "CURRENT_TAB" },
    ]);
  });

  it("does nothing for an empty query", async () => {
    stubSearch();

    expect(await runSearch("   ")).toBe(true);
    expect(calls).toEqual([]);
  });
});

describe("Chrome search", () => {
  it("has no engine list", async () => {
    stubChromeSearch();
    expect(await loadEngines()).toEqual([]);
  });

  it("queries the default engine in the current tab", async () => {
    stubChromeSearch();

    expect(await runSearch("cats", "Google")).toBe(true);
    expect(queries).toEqual([{ text: "cats", disposition: "CURRENT_TAB" }]);
  });

  it("reports a failed query", async () => {
    stubChromeSearch(async () => {
      throw new Error("no default engine");
    });

    expect(await runSearch("cats")).toBe(false);
  });
});
