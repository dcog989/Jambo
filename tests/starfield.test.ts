import { describe, expect, it } from "bun:test";
import { createStars, starCount, stepStars } from "../src/bg/starfield";

describe("starCount", () => {
  it("keeps the count between 140 and 350", () => {
    expect(starCount(320, 200)).toBe(140);
    expect(starCount(3840, 2160)).toBe(350);
  });
});

describe("starfield", () => {
  it("spawns stars across the view volume", () => {
    const stars = createStars(20, () => 0.5);
    expect(stars).toHaveLength(20);
    for (const star of stars) {
      expect(star.x).toBe(0);
      expect(star.y).toBe(0);
      expect(star.z).toBe(0.5);
    }
  });

  it("moves stars closer and resets them far away with a fresh lane", () => {
    const stars = createStars(1, () => 0.5);
    const star = stars[0];
    if (!star) throw new Error("expected a star");

    stepStars([star], 0.2);
    expect(star.z).toBeCloseTo(0.3);

    stepStars([star], 0.5, () => 0.25);
    expect(star.z).toBeCloseTo(0.8);
    expect(star.x).toBe(-0.25);
    expect(star.y).toBe(-0.25);
  });
});
