import { describe, expect, it } from "bun:test";
import { createParticles, type Particle, particleCount, stepParticles } from "../src/bg/particles";

function particle(overrides: Partial<Particle> = {}): Particle {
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

describe("particleCount", () => {
  it("keeps the count between 40 and 120", () => {
    expect(particleCount(320, 200)).toBe(40);
    expect(particleCount(3840, 2160)).toBe(120);
  });
});

describe("particles", () => {
  it("creates particles inside the viewport", () => {
    const particles = createParticles(10, 1000, 800, () => 0.5);
    expect(particles).toHaveLength(10);
    for (const created of particles) {
      expect(created.x).toBe(500);
      expect(created.y).toBe(400);
      expect(created.alpha).toBe(0);
    }
  });

  it("varies brightness between particles", () => {
    let call = 0;
    const random = () => {
      call += 1;
      if (call === 2) return 0.05;
      if (call === 10) return 0.95;
      return 0.5;
    };
    const particles = createParticles(2, 1000, 800, random);
    expect(particles[1]?.peak).toBeGreaterThan(particles[0]?.peak ?? 0);
  });

  it("lets particles drift off the edges instead of wrapping", () => {
    const particles = [particle({ x: 999, vx: 100 })];
    stepParticles(particles, 1, 1000, 800);
    expect(particles[0]?.x).toBe(1099);
  });

  it("moves particles by velocity and time", () => {
    const particles = [particle({ vx: 10, vy: -4 })];
    stepParticles(particles, 0.5, 1000, 800);
    expect(particles[0]).toMatchObject({ x: 105, y: 98 });
  });

  it("fades in, then out, then is reborn", () => {
    const particles = [particle({ peak: 0.5 })];
    const target = particles[0] as Particle;

    stepParticles(particles, 2, 1000, 800);
    expect(target.alpha).toBeCloseTo(0.5);

    stepParticles(particles, 7.99, 1000, 800);
    expect(target.alpha).toBeCloseTo(0);

    stepParticles(particles, 0.2, 1000, 800);
    expect(target.age).toBeLessThan(1);
    expect(target.alpha).toBe(0);
  });
});
