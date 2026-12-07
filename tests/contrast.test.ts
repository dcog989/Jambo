import { describe, expect, it } from "bun:test";
import {
  apcaLc,
  blend,
  NEAR_BLACK,
  NEAR_WHITE,
  parseHex,
  readableAccent,
  readableForeground,
} from "../src/contrast/apca";
import { uiTheme } from "../src/contrast/theme";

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
  it("picks dark text on white without a scrim", () => {
    const result = readableForeground(parseHex("#ffffff"));
    expect(result.text).toEqual(NEAR_BLACK);
    expect(result.scrim).toBe(0);
  });

  it("picks light text on black without a scrim", () => {
    const result = readableForeground(parseHex("#000000"));
    expect(result.text).toEqual(NEAR_WHITE);
    expect(result.scrim).toBe(0);
  });

  it("raises a scrim until mid grey reaches the target", () => {
    const background = parseHex("#777777");
    const result = readableForeground(background, 75);

    expect(result.scrim).toBeGreaterThan(0);
    expect(result.scrim).toBeLessThanOrEqual(0.9);

    const adjusted = blend(background, result.scrimColor, result.scrim);
    expect(Math.abs(apcaLc(result.text, adjusted))).toBeGreaterThanOrEqual(75);
  });

  it("parses an invalid colour as the default surface", () => {
    expect(parseHex("nope")).toEqual({ r: 27, g: 27, b: 31 });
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
});

describe("uiTheme", () => {
  it("keeps the picked hue on every surface", () => {
    const red = uiTheme("#ff0000");
    const blue = uiTheme("#0000ff");

    expect(red.background.r).toBeGreaterThan(red.background.b);
    expect(blue.background.b).toBeGreaterThan(blue.background.r);
    expect(red.text.r).toBeGreaterThan(red.text.b);
    expect(blue.text.b).toBeGreaterThan(blue.text.r);
  });

  it("keeps surfaces dark and text readable at every hue", () => {
    for (const hex of ["#1b1b1b", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff"]) {
      const theme = uiTheme(hex);
      expect(Math.max(theme.background.r, theme.background.g, theme.background.b)).toBeLessThan(80);
      expect(Math.abs(apcaLc(theme.text, theme.background))).toBeGreaterThanOrEqual(90);
      expect(Math.abs(apcaLc(theme.textMuted, theme.background))).toBeGreaterThanOrEqual(75);
      expect(Math.abs(apcaLc(theme.textFaint, theme.background))).toBeGreaterThanOrEqual(35);
    }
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
