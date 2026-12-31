import { describe, expect, it } from "bun:test";
import { createBubbles } from "../src/bg/bubbles";

describe("bubbles", () => {
  it("creates the requested count with in-range properties", () => {
    const bubbles = createBubbles(20, () => 0.5);
    expect(bubbles).toHaveLength(20);
    for (const bubble of bubbles) {
      expect(bubble.left).toBe(50);
      expect(bubble.top).toBe(50);
      expect(bubble.size).toBeGreaterThanOrEqual(8);
      expect(bubble.size).toBeLessThanOrEqual(48);
      // At random 0.5 the bubble pops, so its rise is 67.5 of the full 115 and its duration shortens.
      expect(bubble.duration).toBeCloseTo((33 * 67.5) / 115);
      expect(bubble.delay).toBe(-bubble.duration / 2);
      expect(bubble.drift).toBe(19);
      expect(bubble.opacity).toBe(0.65);
    }
  });

  it("spreads delays through the cycle", () => {
    let seed = 9;
    const bubbles = createBubbles(10, () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    });
    const delays = new Set(bubbles.map((bubble) => bubble.delay.toFixed(3)));
    expect(delays.size).toBeGreaterThan(1);
    for (const bubble of bubbles) {
      expect(bubble.delay).toBeLessThanOrEqual(0);
      expect(bubble.delay).toBeGreaterThanOrEqual(-bubble.duration);
    }
  });
});
