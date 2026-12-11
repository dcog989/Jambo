import { describe, expect, it } from "bun:test";

const STORAGE_KEY = "jambo.usage";
const stored = new Map<string, string>();

// The store is a rune module that reads localStorage at import time; stand both in before importing it.
(globalThis as Record<string, unknown>).$state = <T>(value: T): T => value;
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => {
      stored.set(key, value);
    },
    removeItem: (key: string) => {
      stored.delete(key);
    },
  },
});

stored.set(
  STORAGE_KEY,
  JSON.stringify({
    good: { visits: 2, lastUsed: 5 },
    negative: { visits: -1, lastUsed: 5 },
    text: { visits: "3", lastUsed: 5 },
  }),
);

// Bun shares one module cache across test files, so whichever file is read first may have
// loaded the store before the fixture exists. The query gives this file its own instance.
const loadFresh = (specifier: string) => import(specifier) as Promise<typeof import("../src/model/usage.svelte")>;
const { pruneUsage, recordUse, resetUsage, usage } = await loadFresh("../src/model/usage.svelte?usage-test");

describe("usage", () => {
  it("keeps valid entries and drops corrupt ones", () => {
    expect(usage).toEqual({ good: { visits: 2, lastUsed: 5 } });
  });

  it("counts a click and writes it through", () => {
    recordUse("good");
    expect(usage.good).toEqual({ visits: 3, lastUsed: expect.any(Number) });
    expect(JSON.parse(stored.get(STORAGE_KEY) ?? "{}").good.visits).toBe(3);
  });

  it("starts a new link at one visit", () => {
    recordUse("fresh");
    expect(usage.fresh?.visits).toBe(1);
  });

  it("forgets counts for links the board no longer has", () => {
    pruneUsage(new Set(["good"]));
    expect(Object.keys(usage)).toEqual(["good"]);
    expect(JSON.parse(stored.get(STORAGE_KEY) ?? "{}")).not.toHaveProperty("fresh");
  });

  it("clears memory and storage on reset", () => {
    resetUsage();
    expect(usage).toEqual({});
    expect(stored.has(STORAGE_KEY)).toBe(false);
  });
});
