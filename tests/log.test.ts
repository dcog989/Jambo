import { describe, expect, it } from "bun:test";
import { logger, readLog, redactLogText, setLoggingEnabled } from "../src/platform/log";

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
