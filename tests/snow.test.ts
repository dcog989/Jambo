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
    aspect: 1,
    angle: 0,
    crystal: false,
    gust: 0,
    gustPhase: 0,
    alpha: 1,
    ...overrides,
  };
}

function sequence(values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
}

describe("snowCount", () => {
  it("keeps the count between 60 and 400", () => {
    expect(snowCount(320, 200)).toBe(60);
    expect(snowCount(3840, 2160)).toBe(400);
  });
});

describe("snow", () => {
  /** size, light, x, y, drift, sway, phase, aspect, angle, gust roll, gust phase, alpha, crystal. */
  const fields = [0, 0, 0.5, 0.5, 0, 0, 0, 0.5, 0, 1, 0, 0];

  it("makes larger flakes fall faster and brighter", () => {
    const small = createSnow(1, 100, 100, sequence(fields))[0] as Flake;
    const large = createSnow(1, 100, 100, sequence([1, ...fields.slice(1)]))[0] as Flake;

    expect(large.radius / small.radius).toBeGreaterThan(3);
    expect(large.speed).toBeGreaterThan(small.speed);
    expect(large.alpha).toBeGreaterThan(small.alpha);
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
