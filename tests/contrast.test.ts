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
