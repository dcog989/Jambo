import { describe, expect, it } from "bun:test";
import {
  createBurst,
  createRocket,
  type Rocket,
  type Spark,
  sparkAlpha,
  stepRockets,
  stepSparks,
} from "../src/bg/fireworks";

describe("fireworks", () => {
  it("launches rockets upward inside the viewport width", () => {
    const rocket = createRocket(1000, 800, () => 0.5);
    expect(rocket.x).toBe(500);
    expect(rocket.y).toBeGreaterThan(800);
    expect(rocket.vy).toBeLessThan(0);
    expect(rocket.targetY).toBeGreaterThan(0);
    expect(rocket.targetY).toBeLessThan(800);
  });

  it("bursts a rocket into sparks when it reaches its target", () => {
    const rocket: Rocket = {
      x: 100,
      y: 10,
      vx: 0,
      vy: -100,
      targetY: 200,
      color: "255 120 150",
      accent: "255 220 170",
    };
    const rockets = [rocket];
    const sparks: Spark[] = [];
    stepRockets(rockets, sparks, 0.1, () => 0.5);
    expect(rockets).toHaveLength(0);
    expect(sparks.length).toBeGreaterThan(40);
    expect(sparks.every((spark) => spark.x === 100 && spark.y <= 10)).toBe(true);
  });

  it("applies gravity, drag and fade to sparks", () => {
    const spark: Spark = { x: 0, y: 0, vx: 100, vy: 0, life: 1, maxLife: 1, color: "255 120 150" };
    const sparks = [spark];
    stepSparks(sparks, 0.1);
    expect(spark.x).toBeGreaterThan(0);
    expect(spark.vy).toBeGreaterThan(0);
    expect(spark.life).toBeCloseTo(0.9);
    expect(sparkAlpha(spark)).toBeLessThan(1);

    stepSparks(sparks, 1);
    expect(sparks).toHaveLength(0);
  });

  it("creates a bounded burst of sparks", () => {
    const rocket: Rocket = {
      x: 100,
      y: 100,
      vx: 0,
      vy: 0,
      targetY: 0,
      color: "255 120 150",
      accent: "255 220 170",
    };
    const sparks = createBurst(rocket, () => 0.5);
    expect(sparks.length).toBeGreaterThanOrEqual(55);
    expect(sparks.length).toBeLessThanOrEqual(90);
  });
});
