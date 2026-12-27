import { describe, expect, it } from "bun:test";
import { rainCount, stepRain } from "../src/bg/rain";

describe("rainCount", () => {
  it("keeps the count between 60 and 800", () => {
    expect(rainCount(320, 200)).toBe(60);
    expect(rainCount(4000, 3000)).toBe(800);
  });
});

describe("rain", () => {
  it("wraps a drop that falls past the bottom back to the top", () => {
    const drops = [{ x: 100, y: 805, length: 10, width: 1, speed: 100, wind: 100, alpha: 1 }];

    stepRain(drops, 0.1, 1000, 800, () => 0.25);

    expect(drops[0]?.y).toBe(-10);
    expect(drops[0]?.x).toBe(250);
  });

  it("wraps a drop that drifts off the left edge to the right", () => {
    const drops = [{ x: -10, y: 400, length: 10, width: 1, speed: 0, wind: 100, alpha: 1 }];

    stepRain(drops, 1, 1000, 800);

    expect(drops[0]?.x).toBe(1010);
  });

  it("drifts each drop by its own wind", () => {
    const drops = [{ x: 500, y: 400, length: 10, width: 1, speed: 100, wind: 250, alpha: 1 }];

    stepRain(drops, 1, 1000, 800);

    expect(drops[0]?.x).toBe(250);
  });
});
