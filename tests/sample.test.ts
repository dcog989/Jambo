import { describe, expect, it } from "bun:test";
import { coverRect } from "../src/contrast/sample";

const SIZE = 64;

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
