import { describe, expect, it } from "bun:test";
import { mixHex, sceneState, weatherLook } from "../src/scene/scene";
import { solarPosition } from "../src/scene/solar";

const LONDON = { latitude: 51.5074, longitude: -0.1278 };

function stateAt(iso: string, phase = 0.5, overSky = false, code?: number) {
  return sceneState(solarPosition(LONDON.latitude, LONDON.longitude, new Date(iso)), phase, overSky, code);
}

describe("sceneState", () => {
  it("shows the sun and birds by day", () => {
    const day = stateAt("2026-06-21T12:00:00Z");
    expect(day.sun.opacity).toBe(1);
    expect(day.moon.opacity).toBe(0);
    expect(day.birds).toBe(true);
    expect(day.bats).toBe(false);
    expect(day.stars).toBe(0);
  });

  it("shows the moon, stars and bats at night", () => {
    const night = stateAt("2026-06-21T00:00:00Z");
    expect(night.sun.opacity).toBe(0);
    expect(night.moon.opacity).toBe(1);
    expect(night.stars).toBe(1);
    expect(night.bats).toBe(true);
    expect(night.birds).toBe(false);
    expect(night.window).toBe(1);
  });

  it("fades the sun out and the moon in at twilight", () => {
    const dusk = stateAt("2026-03-20T18:10:00Z");
    expect(dusk.sun.opacity).toBeGreaterThan(0);
    expect(dusk.sun.opacity).toBeLessThan(1);
    expect(dusk.moon.opacity).toBeGreaterThan(0);
    expect(dusk.moon.opacity).toBeLessThan(1);
  });

  it("moves the moon east to west across the night", () => {
    const position = { elevation: -15, azimuth: 0, hourAngle: 90 };
    const evening = sceneState(position, 0.5);
    const morning = sceneState({ ...position, hourAngle: -90 }, 0.5);
    expect(morning.moon.x).toBeGreaterThan(evening.moon.x);
  });

  it("reports the ground under bottom widgets and the sky under top-right widgets", () => {
    const bottom = stateAt("2026-06-21T12:00:00Z");
    const top = stateAt("2026-06-21T12:00:00Z", 0.5, true);
    expect(bottom.widgets).toBe(bottom.ground);
    expect(top.widgets).not.toBe(bottom.ground);
  });

  it("lights the night sky and ground differently from noon", () => {
    const day = stateAt("2026-06-21T12:00:00Z");
    const night = stateAt("2026-06-21T00:00:00Z");
    expect(day.top).not.toBe(night.top);
    expect(day.ground).not.toBe(night.ground);
    expect(day.widgets).not.toBe(night.widgets);
  });

  it("dims the sun and hides birds under overcast and rain", () => {
    const clear = stateAt("2026-06-21T12:00:00Z");
    const overcast = stateAt("2026-06-21T12:00:00Z", 0.5, false, 3);
    const rain = stateAt("2026-06-21T12:00:00Z", 0.5, false, 61);

    expect(overcast.clouds).toBeGreaterThan(0.8);
    expect(overcast.sun.opacity).toBeLessThan(clear.sun.opacity);
    expect(overcast.birds).toBe(false);
    expect(rain.rain).toBe("rain");
    expect(rain.snow).toBe(false);
  });

  it("dims stars under cloud and shows snow", () => {
    const clearNight = stateAt("2026-06-21T00:00:00Z");
    const cloudyNight = stateAt("2026-06-21T00:00:00Z", 0.5, false, 2);
    const snow = stateAt("2026-06-21T00:00:00Z", 0.5, false, 71);

    expect(clearNight.stars).toBe(1);
    expect(cloudyNight.stars).toBeLessThan(1);
    expect(cloudyNight.stars).toBeGreaterThan(0);
    expect(snow.snow).toBe(true);
    expect(snow.bats).toBe(false);
  });

  it("darkens the sky for storms", () => {
    const overcast = stateAt("2026-06-21T12:00:00Z", 0.5, false, 3);
    const storm = stateAt("2026-06-21T12:00:00Z", 0.5, false, 95);

    expect(storm.rain).toBe("storm");
    expect(storm.top).not.toBe(overcast.top);
  });
});

describe("weatherLook", () => {
  it("maps the WMO groups", () => {
    expect(weatherLook(undefined)).toEqual({ cloud: 0, rain: "none", snow: false, fog: 0 });
    expect(weatherLook(0).cloud).toBe(0);
    expect(weatherLook(3).cloud).toBeGreaterThan(0.8);
    expect(weatherLook(45).fog).toBeGreaterThan(0.5);
    expect(weatherLook(48).fog).toBeGreaterThan(weatherLook(45).fog);
    expect(weatherLook(51).rain).toBe("drizzle");
    expect(weatherLook(61).rain).toBe("rain");
    expect(weatherLook(71).snow).toBe(true);
    expect(weatherLook(81).rain).toBe("showers");
    expect(weatherLook(86).snow).toBe(true);
    expect(weatherLook(95).rain).toBe("storm");
    expect(weatherLook(4).cloud).toBe(0);
  });
});

describe("mixHex", () => {
  it("blends channel-wise and keeps equal colours", () => {
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixHex("#102030", "#102030", 0.7)).toBe("#102030");
  });
});
