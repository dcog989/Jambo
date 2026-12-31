import { describe, expect, it } from "bun:test";
import { createEmbers, type Ember, emberCount, stepEmbers } from "../src/bg/embers";

function ember(overrides: Partial<Ember> = {}): Ember {
  return {
    x: 100,
    y: 500,
    vy: -40,
    radius: 1,
    age: 1,
    life: 6,
    sway: 0,
    driftRate: 0,
    phase: 0,
    flickerRate: 0,
    flicker: 0,
    alpha: 0,
    color: "255 180 70",
    ...overrides,
  };
}

describe("emberCount", () => {
  it("keeps the count between 24 and 140", () => {
    expect(emberCount(320, 200)).toBe(24);
    expect(emberCount(3840, 2160)).toBe(140);
  });
});

describe("embers", () => {
  it("spawns under the bottom edge", () => {
    const embers = createEmbers(4, 1000, 800, () => 0.5);
    expect(embers).toHaveLength(4);
    for (const created of embers) {
      expect(created.x).toBe(500);
      expect(created.y).toBeGreaterThanOrEqual(800);
      expect(created.vy).toBeLessThan(0);
    }
  });

  it("rises and fades out before rebirthing", () => {
    const embers = [ember({ y: 500, vy: -40, life: 6, age: 1 })];
    stepEmbers(embers, 1, 1000, 800);
    expect(embers[0]?.y).toBeCloseTo(460);
    expect(embers[0]?.alpha).toBeGreaterThan(0);

    embers[0] = ember({ age: 5.5, life: 6 });
    stepEmbers(embers, 1, 1000, 800, () => 0.5);
    expect(embers[0]?.age).toBe(0);
    expect(embers[0]?.alpha).toBe(0);
  });
});
