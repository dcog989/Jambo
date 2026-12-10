import { describe, expect, it } from "bun:test";
import { clockMoon, clockPosition, moonPhase, moonPosition, solarPosition, sunAngles } from "../src/scene/solar";

function expectNear(actual: number, expected: number, tolerance: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

describe("solarPosition", () => {
  it("reaches the summer and winter noon heights in London", () => {
    const summer = solarPosition(51.5074, -0.1278, new Date("2024-06-21T12:00:00Z"));
    expectNear(summer.elevation, 61.9, 0.5);
    expectNear(summer.azimuth, 180, 2);

    const winter = solarPosition(51.5074, -0.1278, new Date("2024-12-21T12:00:00Z"));
    expectNear(winter.elevation, 15.1, 0.5);
  });

  it("puts the sun in the north at Sydney noon", () => {
    const sun = solarPosition(-33.8688, 151.2093, new Date("2024-06-21T02:00:00Z"));
    expectNear(sun.elevation, 32.7, 0.5);
    expect(sun.azimuth < 5 || sun.azimuth > 355).toBe(true);
  });

  it("goes below the horizon at night", () => {
    expect(solarPosition(51.5074, -0.1278, new Date("2024-06-21T00:00:00Z")).elevation).toBeLessThan(-10);
  });

  it("moves east in the morning and west in the afternoon", () => {
    const morning = solarPosition(51.5074, -0.1278, new Date("2026-06-21T06:00:00Z"));
    const afternoon = solarPosition(51.5074, -0.1278, new Date("2026-06-21T16:00:00Z"));
    expect(morning.azimuth).toBeLessThan(180);
    expect(afternoon.azimuth).toBeGreaterThan(180);
    expect(morning.hourAngle).toBeLessThan(0);
    expect(afternoon.hourAngle).toBeGreaterThan(0);
  });
});

describe("clockPosition", () => {
  it("puts the sun overhead at local noon", () => {
    const noon = clockPosition(new Date(2026, 0, 1, 12, 0));
    expectNear(noon.elevation, 70, 0.5);
    expectNear(noon.azimuth, 180, 0.5);
  });

  it("is below the horizon at night", () => {
    expect(clockPosition(new Date(2026, 0, 1, 2, 0)).elevation).toBeLessThan(-10);
  });
});

describe("sunAngles", () => {
  it("finds the day's highest even at night", () => {
    const angles = sunAngles(51.5074, -0.1278, new Date("2024-06-21T00:00:00Z"));
    expect(angles.elevation).toBeLessThan(0);
    expectNear(angles.highest, 61.9, 0.5);
  });
});

describe("moonPosition", () => {
  it("crosses the horizon at the reported rise and set", () => {
    const rise = moonPosition(51.5074, -0.1278, new Date("2026-12-07T06:42:00Z"));
    const set = moonPosition(51.5074, -0.1278, new Date("2026-12-07T14:15:00Z"));
    expectNear(rise.elevation, 0, 1);
    expectNear(set.elevation, 0, 1);
    expect(moonPosition(51.5074, -0.1278, new Date("2026-12-07T20:00:00Z")).elevation).toBeLessThan(-10);
  });
});

describe("clockMoon", () => {
  it("is up at night and down by day", () => {
    expect(clockMoon(new Date(2026, 0, 1, 0, 0)).elevation).toBeGreaterThan(10);
    expect(clockMoon(new Date(2026, 0, 1, 12, 0)).elevation).toBeLessThan(-10);
  });

  it("keeps the hour angle inside ±180, so the moon rises in the east and sets in the west", () => {
    expect(clockMoon(new Date(2026, 0, 1, 21, 0)).hourAngle).toBeCloseTo(-45, 5);
    expect(clockMoon(new Date(2026, 0, 1, 3, 0)).hourAngle).toBeCloseTo(45, 5);
  });
});

describe("moonPhase", () => {
  it("runs from new to full to new", () => {
    expect(moonPhase(new Date("2000-01-06T18:14:00Z"))).toBeCloseTo(0, 2);
    expect(moonPhase(new Date("2000-01-21T04:00:00Z"))).toBeCloseTo(0.5, 1);
    expect(moonPhase(new Date("2000-02-05T06:56:00Z"))).toBeCloseTo(1, 2);
  });
});
