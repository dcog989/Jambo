import { describe, expect, it } from "bun:test";
import { plural, t } from "../src/i18n";

describe("i18n", () => {
  it("falls back to the bundled English messages", () => {
    expect(t("settings")).toBe("Settings");
    expect(t("errorLinkUnsupported", ["Bad"])).toBe('link "Bad" has an unsupported address');
  });

  it("selects the plural form for the locale", () => {
    expect(plural("linkCount", 1)).toBe("1 link");
    expect(plural("linkCount", 3)).toBe("3 links");
  });
});
