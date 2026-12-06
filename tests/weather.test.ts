import { describe, expect, it } from "bun:test";
import { createRain, type Raindrop, rainCount, stepRain } from "../src/bg/rain";
import { createSnow, type Flake, snowCount, stepSnow } from "../src/bg/snow";

describe("rain", () => {
  it("scales the drop count with the viewport", () => {
    expect(rainCount(320, 200)).toBe(60);
    expect(rainCount(3840, 2160)).toBe(415);
  });

  it("recycles a drop that passes the bottom", () => {
    const drops: Raindrop[] = createRain(1, 100, 100, () => 0.5);
    const drop = drops[0] as Raindrop;
    drop.y = 150;

    stepRain(drops, 1, 100, 100, () => 0.25);
    expect(drop.y).toBeLessThan(0);
    expect(drop.x).toBe(25);
  });
});

describe("snow", () => {
  it("scales the flake count with the viewport", () => {
    expect(snowCount(320, 200)).toBe(60);
    expect(snowCount(3840, 2160)).toBe(400);
  });

  it("makes larger flakes fall faster", () => {
    const small = createSnow(1, 100, 100, () => 0)[0] as Flake;
    const large = createSnow(1, 100, 100, () => 0.99)[0] as Flake;
    expect(large.radius).toBeGreaterThan(small.radius);
    expect(large.speed).toBeGreaterThan(small.speed);
  });

  it("recycles a flake that passes the bottom", () => {
    const flakes: Flake[] = createSnow(1, 100, 100, () => 0.5);
    const flake = flakes[0] as Flake;
    flake.y = 150;

    stepSnow(flakes, 1, 100, 100, () => 0.25);
    expect(flake.y).toBeLessThan(0);
    expect(flake.x).toBe(25);
  });
});
