import { describe, expect, it } from "bun:test";
import { createFairies, type Fairy, fairyCount, stepFairies } from "../src/bg/dust";

function fairy(overrides: Partial<Fairy> = {}): Fairy {
  return {
    x: 100,
    y: 100,
    vx: 0,
    vy: 0,
    radius: 1,
    age: 0,
    life: 10,
    peak: 0.5,
    alpha: 0,
    sway: 0,
    phase: 0,
    color: "255 255 255",
    ...overrides,
  };
}

describe("fairyCount", () => {
  it("keeps the count between 40 and 120", () => {
    expect(fairyCount(320, 200)).toBe(40);
    expect(fairyCount(3840, 2160)).toBe(120);
  });
});

describe("dust fairies", () => {
  it("creates fairies inside the viewport", () => {
    const fairies = createFairies(10, 1000, 800, () => 0.5);
    expect(fairies).toHaveLength(10);
    for (const created of fairies) {
      expect(created.x).toBe(500);
      expect(created.y).toBe(400);
      expect(created.alpha).toBe(0);
    }
  });

  it("varies brightness between fairies", () => {
    let call = 0;
    const random = () => {
      call += 1;
      if (call === 2) return 0.05;
      if (call === 10) return 0.95;
      return 0.5;
    };
    const fairies = createFairies(2, 1000, 800, random);
    expect(fairies[1]?.peak).toBeGreaterThan(fairies[0]?.peak ?? 0);
  });

  it("lets fairies drift off the edges instead of wrapping", () => {
    const fairies = [fairy({ x: 999, vx: 100 })];
    stepFairies(fairies, 1, 1000, 800);
    expect(fairies[0]?.x).toBe(1099);
  });

  it("moves fairies by velocity and time", () => {
    const fairies = [fairy({ vx: 10, vy: -4 })];
    stepFairies(fairies, 0.5, 1000, 800);
    expect(fairies[0]).toMatchObject({ x: 105, y: 98 });
  });

  it("fades in, then out, then is reborn", () => {
    const fairies = [fairy({ peak: 0.5 })];
    const target = fairies[0] as Fairy;

    stepFairies(fairies, 2, 1000, 800);
    expect(target.alpha).toBeCloseTo(0.5);

    stepFairies(fairies, 7.99, 1000, 800);
    expect(target.alpha).toBeCloseTo(0);

    stepFairies(fairies, 0.2, 1000, 800);
    expect(target.age).toBeLessThan(1);
    expect(target.alpha).toBe(0);
  });
});
