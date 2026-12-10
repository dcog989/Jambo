import { describe, expect, it } from "bun:test";
import { nextRotationDelay, wallpaperIndex } from "../src/bg/wallpaper";
import { MAX_PERIOD_MINUTES, MIN_PERIOD_MINUTES, normalisePeriodMinutes } from "../src/model/period";
import type { Background } from "../src/model/types";
import { unusedWallpaperKeys } from "../src/storage/wallpapers";

const PERIOD_MS = 60_000;

describe("wallpaperIndex", () => {
  it("keeps a single image", () => {
    expect(wallpaperIndex(1_000_000, 0, 3)).toBe(0);
    expect(wallpaperIndex(1_000_000, 30, 1)).toBe(0);
  });

  it("rotates deterministically on wall-clock boundaries", () => {
    const period = 5;
    expect(wallpaperIndex(0, period, 4)).toBe(0);
    expect(wallpaperIndex(period * PERIOD_MS, period, 4)).toBe(1);
    expect(wallpaperIndex(period * 3 * PERIOD_MS, period, 4)).toBe(3);
    expect(wallpaperIndex(period * 4 * PERIOD_MS, period, 4)).toBe(0);
  });

  it("returns -1 without images", () => {
    expect(wallpaperIndex(0, 5, 0)).toBe(-1);
  });
});

describe("nextRotationDelay", () => {
  it("counts to the next boundary", () => {
    expect(nextRotationDelay(0, 5)).toBe(5 * PERIOD_MS);
    expect(nextRotationDelay(PERIOD_MS, 5)).toBe(4 * PERIOD_MS);
  });

  it("has no timer for a fixed image", () => {
    expect(nextRotationDelay(123, 0)).toBe(0);
  });

  it("documents the period bounds", () => {
    expect(MIN_PERIOD_MINUTES).toBeLessThan(MAX_PERIOD_MINUTES);
  });

  it("normalises periods for both storage and the settings form", () => {
    expect(normalisePeriodMinutes(0)).toBe(0);
    expect(normalisePeriodMinutes(2)).toBe(MIN_PERIOD_MINUTES);
    expect(normalisePeriodMinutes(10.9)).toBe(10);
    expect(normalisePeriodMinutes(MAX_PERIOD_MINUTES + 1)).toBe(MAX_PERIOD_MINUTES);
  });
});

describe("unusedWallpaperKeys", () => {
  const local = (imageIds: string[]): Background => ({ type: "image", source: "local", imageIds, periodMinutes: 0 });
  const daily = (url: string): Background => ({ type: "image", source: "bing", cached: { url, fetchedAt: 1 } });

  it("deletes only the images the background stopped showing", () => {
    expect(unusedWallpaperKeys([local(["a", "b"])], [local(["b"])])).toEqual(["a"]);
  });

  it("keeps an image a saved profile still shows", () => {
    expect(unusedWallpaperKeys([local(["a", "b"])], [local(["b"]), local(["a"])])).toEqual([]);
  });

  it("deletes the cached picture a new day replaced", () => {
    expect(unusedWallpaperKeys([daily("https://img.test/old")], [daily("https://img.test/new")])).toEqual([
      "https://img.test/old",
    ]);
  });

  it("ignores backgrounds with no stored image", () => {
    expect(unusedWallpaperKeys([{ type: "none" }], [local(["a"])])).toEqual([]);
  });
});
