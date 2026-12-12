import { describe, expect, it } from "bun:test";
import {
  apcaLc,
  NEAR_BLACK,
  NEAR_WHITE,
  parseHex,
  readableAccent,
  readableForeground,
  rgbCss,
  widgetStyle,
} from "../src/contrast/apca";
import { uiTheme, uiThemeStyle } from "../src/contrast/theme";

describe("apcaLc", () => {
  it("is positive for dark text on a light background", () => {
    expect(apcaLc(NEAR_BLACK, parseHex("#ffffff"))).toBeGreaterThan(75);
  });

  it("is negative for light text on a dark background", () => {
    expect(apcaLc(NEAR_WHITE, parseHex("#000000"))).toBeLessThan(-75);
  });

  it("reports no contrast for identical colours", () => {
    expect(apcaLc(parseHex("#777777"), parseHex("#777777"))).toBe(0);
  });
});

describe("readableForeground", () => {
  it("picks dark text on white", () => {
    expect(readableForeground(parseHex("#ffffff"))).toEqual(NEAR_BLACK);
  });

  it("picks light text on black", () => {
    expect(readableForeground(parseHex("#000000"))).toEqual(NEAR_WHITE);
  });

  it("picks the stronger side on mid grey", () => {
    expect(readableForeground(parseHex("#777777"))).toEqual(NEAR_WHITE);
    expect(readableForeground(parseHex("#dddddd"))).toEqual(NEAR_BLACK);
  });

  it("parses an invalid colour as the default surface", () => {
    expect(parseHex("nope")).toEqual({ r: 27, g: 27, b: 31 });
  });
});

describe("widgetStyle", () => {
  it("leaves the background untouched", () => {
    expect(widgetStyle(parseHex("#777777"))).not.toContain("background");
  });

  it("puts the shadow on the far side of the text", () => {
    expect(widgetStyle(parseHex("#000000"))).toContain("rgb(0 0 0 /");
    expect(widgetStyle(parseHex("#ffffff"))).toContain("rgb(255 255 255 /");
  });
});

describe("readableAccent", () => {
  it("leaves an accent that already reaches the target", () => {
    expect(readableAccent(parseHex("#eab308"), parseHex("#181818"))).toEqual(parseHex("#eab308"));
  });

  it("lightens a dark accent until it is readable", () => {
    const surface = parseHex("#181818");
    const result = readableAccent(parseHex("#000000"), surface);
    expect(Math.abs(apcaLc(result, surface))).toBeGreaterThanOrEqual(60);
  });

  it("darkens a light accent on a light page", () => {
    const surface = parseHex("#f5f5f5");
    const result = readableAccent(parseHex("#ffff00"), surface);
    expect(Math.abs(apcaLc(result, surface))).toBeGreaterThanOrEqual(60);
    expect(result.r).toBeLessThan(parseHex("#ffff00").r);
  });
});

describe("uiTheme", () => {
  it("uses the picked colour as the page background", () => {
    expect(uiTheme("#ff0000").background).toEqual(parseHex("#ff0000"));
    expect(uiTheme("#123abc").background).toEqual(parseHex("#123abc"));
  });

  it("keeps text readable on a dark page", () => {
    const theme = uiTheme("#1b1b1b");
    expect(theme.scheme).toBe("dark");
    expect(Math.abs(apcaLc(theme.text, theme.background))).toBeGreaterThanOrEqual(90);
    expect(Math.abs(apcaLc(theme.textMuted, theme.background))).toBeGreaterThanOrEqual(75);
    expect(Math.abs(apcaLc(theme.textFaint, theme.background))).toBeGreaterThanOrEqual(35);
    expect(Math.abs(apcaLc(theme.text, theme.surface))).toBeGreaterThanOrEqual(
      Math.abs(apcaLc(theme.text, theme.background)),
    );
    expect(Math.abs(apcaLc(theme.text, theme.surfaceActive))).toBeLessThanOrEqual(
      Math.abs(apcaLc(theme.text, theme.background)),
    );
  });

  it("keeps text readable on a light page", () => {
    const theme = uiTheme("#f5f5f5");
    expect(theme.scheme).toBe("light");
    expect(apcaLc(theme.text, theme.background)).toBeGreaterThanOrEqual(90);
    expect(apcaLc(theme.textMuted, theme.background)).toBeGreaterThanOrEqual(75);
    expect(Math.abs(apcaLc(theme.textFaint, theme.background))).toBeGreaterThanOrEqual(35);
    expect(Math.abs(apcaLc(theme.text, theme.surface))).toBeGreaterThanOrEqual(
      Math.abs(apcaLc(theme.text, theme.background)),
    );
    expect(Math.abs(apcaLc(theme.text, theme.surfaceActive))).toBeLessThanOrEqual(
      Math.abs(apcaLc(theme.text, theme.background)),
    );
  });

  it("keeps the picked hue on the surfaces", () => {
    const red = uiTheme("#ff0000");
    const blue = uiTheme("#0000ff");

    expect(red.surface.r).toBeGreaterThan(red.surface.b);
    expect(blue.surface.b).toBeGreaterThan(blue.surface.r);
  });

  it("keeps the hue on a mid-tone page that caps contrast", () => {
    const theme = uiTheme("#cdab8f");
    expect(theme.text.r).toBeGreaterThan(theme.text.b);
    expect(theme.danger.r).toBeGreaterThan(theme.danger.b);
  });

  it("gives the strongest contrast it can on a mid-tone page", () => {
    const theme = uiTheme("#808080");
    expect(Math.abs(apcaLc(theme.text, theme.background))).toBeGreaterThan(30);
  });

  it("gives the shell the page text colour", () => {
    const theme = uiTheme("#cdab8f");
    expect(uiThemeStyle(theme)).toContain(`color: ${rgbCss(theme.text)};`);
    expect(apcaLc(theme.text, theme.background)).toBeGreaterThan(0);
  });

  it("leaves a neutral pick neutral", () => {
    const theme = uiTheme("#1b1b1b");
    for (const color of [theme.background, theme.surface, theme.text]) {
      const channels = [color.r, color.g, color.b];
      expect(Math.max(...channels) - Math.min(...channels)).toBeLessThanOrEqual(3);
    }
  });

  it("falls back without throwing on an invalid colour", () => {
    expect(() => uiTheme("nope")).not.toThrow();
  });
});
