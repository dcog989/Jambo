import { describe, expect, it } from "bun:test";
import { createFogPixels, FOG_SPRITE_HEIGHT, FOG_SPRITE_WIDTH } from "../src/bg/fog";

describe("fog cloud sprite", () => {
  it("creates RGBA pixels with transparent edges and visible interior", () => {
    const pixels = createFogPixels(FOG_SPRITE_WIDTH, FOG_SPRITE_HEIGHT, mulberry(3));
    expect(pixels).toHaveLength(FOG_SPRITE_WIDTH * FOG_SPRITE_HEIGHT * 4);
    const corner = pixels[3] ?? 0;
    expect(corner).toBe(0);
    let max = 0;
    for (let index = 3; index < pixels.length; index += 4) {
      max = Math.max(max, pixels[index] ?? 0);
    }
    expect(max).toBeGreaterThan(0);
  });

  it("is deterministic for a fixed random source", () => {
    const first = createFogPixels(32, 16, mulberry(7));
    const second = createFogPixels(32, 16, mulberry(7));
    expect([...first]).toEqual([...second]);
  });
});

function mulberry(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
