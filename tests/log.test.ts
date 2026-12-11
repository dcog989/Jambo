import { afterEach, describe, expect, it } from "bun:test";
import { clearLog, logger, readLog, redactLogText, setLoggingEnabled } from "../src/platform/log";

function stubLogStorage(remove?: (keys: string[]) => Promise<void>): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  const local = {
    get: async (keys: string[]) => Object.fromEntries(keys.filter((key) => key in data).map((key) => [key, data[key]])),
    set: async (items: Record<string, unknown>) => {
      Object.assign(data, items);
    },
    remove:
      remove ??
      (async (keys: string[]) => {
        for (const key of keys) delete data[key];
      }),
  };
  (globalThis as { browser?: unknown }).browser = { storage: { local } };
  return data;
}

afterEach(() => {
  delete (globalThis as { browser?: unknown }).browser;
});

describe("redactLogText", () => {
  it("removes URLs", () => {
    expect(redactLogText("failed https://example.com/secret?q=1 now")).toBe("failed [url] now");
  });

  it("redacts quoted names", () => {
    expect(redactLogText('link "My Bank" failed')).toBe('link "[redacted]" failed');
  });

  it("caps long entries", () => {
    expect(redactLogText("a".repeat(1000))).toHaveLength(500);
  });
});

describe("logger", () => {
  it("stores a caught error as text instead of throwing", async () => {
    setLoggingEnabled(true);
    try {
      expect(() => logger.debug("test", "store failed", new Error("boom"))).not.toThrow();
      const entries = await readLog();
      expect(entries.at(-1)).toMatchObject({
        level: "debug",
        scope: "test",
        message: "store failed",
        detail: "Error: boom",
      });
    } finally {
      setLoggingEnabled(false);
    }
  });
});

describe("clearLog", () => {
  it("removes the stored entries", async () => {
    const data = stubLogStorage();
    setLoggingEnabled(true);
    try {
      logger.info("test", "stored");
      expect(await readLog()).toHaveLength(1);

      await clearLog();

      expect(data.log).toBeUndefined();
      expect(await readLog()).toEqual([]);
    } finally {
      setLoggingEnabled(false);
    }
  });

  it("reports a failed removal", async () => {
    stubLogStorage(async () => {
      throw new Error("boom");
    });
    setLoggingEnabled(true);
    try {
      await expect(clearLog()).rejects.toThrow("boom");
    } finally {
      setLoggingEnabled(false);
    }
  });
});
