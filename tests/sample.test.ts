import { describe, expect, it } from "bun:test";
import { applyWallpaperEffects, coverRect } from "../src/contrast/sample";

const SIZE = 64;

describe("applyWallpaperEffects", () => {
  it("leaves a neutral sample untouched", () => {
    const sample = { widgets: "#336699" };
    expect(applyWallpaperEffects(sample, { dim: 0, blur: 12, grayscale: 0 })).toBe(sample);
  });

  it("dims towards black", () => {
    const sample = { widgets: "#ffffff" };
    expect(applyWallpaperEffects(sample, { dim: 0.5, blur: 0, grayscale: 0 })).toEqual({ widgets: "#808080" });
  });

  it("desaturates towards Rec. 709 luma", () => {
    const sample = { widgets: "#ff0000" };
    expect(applyWallpaperEffects(sample, { dim: 0, blur: 0, grayscale: 1 })).toEqual({ widgets: "#363636" });
  });
});

describe("coverRect", () => {
  it("fills the canvas for a square image", () => {
    const rect = coverRect(100, 100, SIZE);
    expect(rect.x).toBeCloseTo(0);
    expect(rect.y).toBeCloseTo(0);
    expect(rect.width).toBeCloseTo(SIZE);
    expect(rect.height).toBeCloseTo(SIZE);
  });

  it("crops the sides of a wide image", () => {
    const rect = coverRect(200, 100, SIZE);
    expect(rect.x).toBeCloseTo(-32);
    expect(rect.y).toBeCloseTo(0);
    expect(rect.width).toBeCloseTo(128);
    expect(rect.height).toBeCloseTo(SIZE);
  });

  it("crops the top and bottom of a tall image", () => {
    const rect = coverRect(100, 200, SIZE);
    expect(rect.x).toBeCloseTo(0);
    expect(rect.y).toBeCloseTo(-32);
    expect(rect.width).toBeCloseTo(SIZE);
    expect(rect.height).toBeCloseTo(128);
  });
});
