import { describe, expect, it } from "bun:test";
import { createLeaves, type Leaf, leafCount, stepLeaves } from "../src/bg/leaves";

function leaf(overrides: Partial<Leaf> = {}): Leaf {
  return {
    x: 100,
    y: 100,
    radius: 8,
    speed: 50,
    drift: 0,
    sway: 0,
    phase: 0,
    angle: 0,
    spin: 1,
    aspect: 0.7,
    flipRate: 1,
    flip: 0,
    color: "196 108 42",
    variant: 0,
    ...overrides,
  };
}

describe("leafCount", () => {
  it("keeps the count between 20 and 120", () => {
    expect(leafCount(320, 200)).toBe(20);
    expect(leafCount(3840, 2160)).toBe(120);
  });
});

describe("leaves", () => {
  it("creates leaves inside the viewport", () => {
    const leaves = createLeaves(5, 1000, 800, () => 0.5);
    expect(leaves).toHaveLength(5);
    for (const created of leaves) {
      expect(created.x).toBe(500);
      expect(created.y).toBe(400);
    }
  });

  it("falls, spins and wraps to the top", () => {
    const leaves = [leaf()];
    stepLeaves(leaves, 1, 1000, 800);
    expect(leaves[0]?.y).toBeCloseTo(150);
    expect(leaves[0]?.angle).toBeCloseTo(1);

    leaves[0] = leaf({ y: 800 });
    stepLeaves(leaves, 1, 1000, 800, () => 0.5);
    expect(leaves[0]?.y).toBeLessThan(0);
    expect(leaves[0]?.x).toBe(500);
  });
});
