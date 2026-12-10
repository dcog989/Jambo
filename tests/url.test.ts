import { describe, expect, it } from "bun:test";
import { InvalidLinkError, normaliseHref, normaliseUrl, safeHref, titleFromHref } from "../src/model/url";

describe("normaliseHref", () => {
  it("lowercases scheme and host", () => {
    expect(normaliseHref("HTTPS://Example.COM/Path")).toBe("https://example.com/Path");
  });

  it("converts an absolute path to a file URL", () => {
    expect(normaliseHref("/home/bubba/my notes.md")).toBe("file:///home/bubba/my%20notes.md");
  });

  it("keeps query and fragment", () => {
    expect(normaliseHref("https://x.test/a?b=1#c")).toBe("https://x.test/a?b=1#c");
  });

  it("encodes URL syntax inside a file path", () => {
    expect(normaliseHref("/tmp/a#b?c%d")).toBe("file:///tmp/a%23b%3Fc%25d");
  });

  it("replaces a lone surrogate instead of throwing", () => {
    expect(normaliseHref("/tmp/\uD800")).toBe("file:///tmp/%EF%BF%BD");
  });

  it("converts a Windows absolute path to a file URL", () => {
    expect(normaliseHref("C:\\Users\\me\\My File.txt")).toBe("file:///C:/Users/me/My%20File.txt");
    expect(normaliseHref("C:/Users/me/My File.txt")).toBe("file:///C:/Users/me/My%20File.txt");
  });

  it("rejects unsupported schemes", () => {
    expect(() => normaliseHref("javascript:alert(1)")).toThrow(InvalidLinkError);
    expect(() => normaliseHref("data:text/html,x")).toThrow(InvalidLinkError);
  });

  it("rejects relative paths and empty input", () => {
    expect(() => normaliseHref("notes/file.md")).toThrow(InvalidLinkError);
    expect(() => normaliseHref("  ")).toThrow(InvalidLinkError);
  });
});

describe("safeHref", () => {
  it("returns null for a disallowed scheme and normalises the rest", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("HTTPS://Example.COM")).toBe("https://example.com/");
  });
});

describe("normaliseUrl", () => {
  it("drops a trailing slash without a query", () => {
    expect(normaliseUrl("https://Example.com/docs/")).toBe("https://example.com/docs");
  });

  it("keeps the slash when a query is present", () => {
    expect(normaliseUrl("https://example.com/docs/?x=1")).toBe("https://example.com/docs/?x=1");
  });

  it("keeps the root path", () => {
    expect(normaliseUrl("https://example.com/")).toBe("https://example.com/");
  });
});

describe("titleFromHref", () => {
  it("uses the host for URLs", () => {
    expect(titleFromHref("https://www.example.com/a")).toBe("example.com");
  });

  it("uses the filename for file URLs", () => {
    expect(titleFromHref("file:///home/bubba/notes.md")).toBe("notes.md");
  });

  it("keeps the raw name when a percent escape is malformed", () => {
    expect(titleFromHref("file:///tmp/100%.txt")).toBe("100%.txt");
    expect(() => titleFromHref("file:///tmp/a%zz")).not.toThrow();
  });
});
