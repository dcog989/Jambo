import { describe, expect, it } from "bun:test";
import { createSnow, type Flake, snowCount, stepSnow } from "../src/bg/snow";

function flake(overrides: Partial<Flake> = {}): Flake {
  return {
    x: 100,
    y: 100,
    radius: 2,
    speed: 0,
    drift: 0,
    sway: 0,
    phase: 0,
    gust: 0,
    gustPhase: 0,
    alpha: 1,
    ...overrides,
  };
}

describe("snowCount", () => {
  it("keeps the count between 60 and 400", () => {
    expect(snowCount(320, 200)).toBe(60);
    expect(snowCount(3840, 2160)).toBe(400);
  });
});

describe("snow", () => {
  it("makes larger flakes fall faster", () => {
    const small = createSnow(1, 100, 100, () => 0)[0] as Flake;
    const large = createSnow(1, 100, 100, () => 0.99)[0] as Flake;

    expect(large.radius).toBeGreaterThan(small.radius);
    expect(large.speed).toBeGreaterThan(small.speed);
  });

  it("wraps a flake that falls past the bottom back to the top", () => {
    const flakes = [flake({ y: 803, speed: 100 })];

    stepSnow(flakes, 0.1, 1000, 800, () => 0.25);

    expect(flakes[0]?.y).toBe(-2);
    expect(flakes[0]?.x).toBe(250);
  });

  it("wraps a flake that drifts off either side", () => {
    const right = [flake({ x: 1003 })];
    stepSnow(right, 0, 1000, 800);
    expect(right[0]?.x).toBe(-2);

    const left = [flake({ x: -3 })];
    stepSnow(left, 0, 1000, 800);
    expect(left[0]?.x).toBe(1002);
  });

  it("leaves a flake inside the frame alone", () => {
    const inside = [flake()];

    stepSnow(inside, 1, 1000, 800);

    expect(inside[0]).toMatchObject({ x: 100, y: 100 });
  });
});
