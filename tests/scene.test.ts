import { describe, expect, it } from "bun:test";
import { weatherLook } from "../src/model/weather";
import { mixHex, sceneState, VIEW_HEIGHT, VIEW_WIDTH } from "../src/scene/scene";
import { moonPosition, solarPosition } from "../src/scene/solar";

const LONDON = { latitude: 51.5074, longitude: -0.1278 };

function stateAt(iso: string, phase = 0.5, overSky = false, code?: number) {
  const at = new Date(iso);
  return sceneState(
    solarPosition(LONDON.latitude, LONDON.longitude, at),
    moonPosition(LONDON.latitude, LONDON.longitude, at),
    phase,
    overSky,
    code,
  );
}

describe("sceneState", () => {
  it("shows the sun by day", () => {
    const day = stateAt("2026-06-21T12:00:00Z");
    expect(day.sun.opacity).toBe(1);
    expect(day.stars).toBe(0);
  });

  it("keeps the moon faint while it is up by day", () => {
    const day = sceneState(
      { elevation: 40, azimuth: 180, hourAngle: 0 },
      { elevation: 30, azimuth: 180, hourAngle: 0 },
      0.5,
    );
    expect(day.moon.opacity).toBeGreaterThan(0);
    expect(day.moon.opacity).toBeLessThan(0.5);
  });

  it("shows the moon and stars at night", () => {
    const night = stateAt("2026-12-24T00:00:00Z");
    expect(night.sun.opacity).toBe(0);
    expect(night.moon.opacity).toBe(1);
    expect(night.stars).toBe(1);
    expect(night.window).toBe(1);
  });

  it("fades the sun out and the moon in at twilight", () => {
    const dusk = stateAt("2026-03-20T18:10:00Z");
    expect(dusk.sun.opacity).toBeGreaterThan(0);
    expect(dusk.sun.opacity).toBeLessThan(1);
    expect(dusk.moon.opacity).toBeGreaterThan(0);
    expect(dusk.moon.opacity).toBeLessThan(1);
  });

  it("hides the moon below the horizon", () => {
    const below = sceneState(
      { elevation: -20, azimuth: 0, hourAngle: 180 },
      { elevation: -5, azimuth: 270, hourAngle: 0 },
      0.5,
    );
    expect(below.moon.opacity).toBe(0);
  });

  it("moves the moon east to west across the night", () => {
    const sun = { elevation: -15, azimuth: 0, hourAngle: 90 };
    const evening = sceneState(sun, { elevation: 20, azimuth: 120, hourAngle: -60 }, 0.5);
    const morning = sceneState(sun, { elevation: 20, azimuth: 240, hourAngle: 60 }, 0.5);
    expect(morning.moon.x).toBeGreaterThan(evening.moon.x);
  });

  it("places the sun by its hour angle, so a body north of the observer still runs left to right", () => {
    const moon = { elevation: -20, azimuth: 0, hourAngle: 90 };
    const noon = sceneState({ elevation: 32, azimuth: 0, hourAngle: 0 }, moon, 0.5);
    const morning = sceneState({ elevation: 20, azimuth: 40, hourAngle: -45 }, moon, 0.5);
    const afternoon = sceneState({ elevation: 20, azimuth: 320, hourAngle: 45 }, moon, 0.5);

    expect(noon.sun.x).toBeCloseTo(0.5, 2);
    expect(morning.sun.x).toBeLessThan(noon.sun.x);
    expect(afternoon.sun.x).toBeGreaterThan(noon.sun.x);
  });

  it("keeps the bodies inside the slice a wide or narrow window shows", () => {
    const slice = { width: 448, top: 142 };
    const state = sceneState(
      { elevation: 90, azimuth: 90, hourAngle: -90 },
      { elevation: 90, azimuth: 270, hourAngle: 90 },
      0.5,
      false,
      undefined,
      slice,
    );
    const left = (VIEW_WIDTH - slice.width) / 2 / VIEW_WIDTH;
    const right = ((VIEW_WIDTH - slice.width) / 2 + slice.width) / VIEW_WIDTH;

    expect(state.sun.x).toBeGreaterThan(left);
    expect(state.moon.x).toBeLessThan(right);
    expect(state.sun.y).toBeGreaterThan(142 / VIEW_HEIGHT);
    expect(state.moon.y).toBeGreaterThan(142 / VIEW_HEIGHT);
  });

  it("reports the cloud sheet tone behind the widgets when it covers the sky", () => {
    const brightness = (hex: string) => [1, 3, 5].reduce((sum, at) => sum + parseInt(hex.slice(at, at + 2), 16), 0);
    const clear = stateAt("2026-06-21T12:00:00Z", 0.5, true);
    const overcast = stateAt("2026-06-21T12:00:00Z", 0.5, true, 3);

    expect(brightness(overcast.widgets)).toBeGreaterThan(brightness(clear.widgets));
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

  it("dims the sun under overcast and rain", () => {
    const clear = stateAt("2026-06-21T12:00:00Z");
    const overcast = stateAt("2026-06-21T12:00:00Z", 0.5, false, 3);
    const rain = stateAt("2026-06-21T12:00:00Z", 0.5, false, 61);

    expect(overcast.clouds).toBeGreaterThan(0.8);
    expect(overcast.sun.opacity).toBeLessThan(clear.sun.opacity);
    expect(rain.rain).toBe("rain");
    expect(rain.snow).toBe(false);
  });

  it("greys the sun out instead of hiding it under cloud", () => {
    const chroma = (hex: string) => {
      const channels = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
      return Math.max(...channels) - Math.min(...channels);
    };
    const clear = stateAt("2026-06-21T12:00:00Z");
    const overcast = stateAt("2026-06-21T12:00:00Z", 0.5, false, 3);

    expect(overcast.sun.opacity).toBeGreaterThan(0.5);
    expect(chroma(overcast.sun.core)).toBeLessThan(chroma(clear.sun.core));
    expect(overcast.sun.core).not.toBe(clear.sun.core);
  });

  it("keeps the moon visible through overcast", () => {
    const clear = stateAt("2026-12-24T00:00:00Z");
    const overcast = stateAt("2026-12-24T00:00:00Z", 0.5, false, 3);

    expect(overcast.moon.opacity).toBeGreaterThan(0.5);
    expect(overcast.moon.opacity).toBeLessThan(clear.moon.opacity);
    expect(overcast.moon.core).not.toBe(clear.moon.core);
  });

  it("dims stars under cloud and shows snow", () => {
    const clearNight = stateAt("2026-06-21T00:00:00Z");
    const cloudyNight = stateAt("2026-06-21T00:00:00Z", 0.5, false, 2);
    const snow = stateAt("2026-06-21T00:00:00Z", 0.5, false, 71);

    expect(clearNight.stars).toBe(1);
    expect(cloudyNight.stars).toBeLessThan(1);
    expect(cloudyNight.stars).toBeGreaterThan(0);
    expect(snow.snow).toBe(true);
  });

  it("darkens the sky for storms", () => {
    const overcast = stateAt("2026-06-21T12:00:00Z", 0.5, false, 3);
    const storm = stateAt("2026-06-21T12:00:00Z", 0.5, false, 95);

    expect(storm.rain).toBe("storm");
    expect(storm.top).not.toBe(overcast.top);
  });

  it("washes the sky grey as the fog thickens", () => {
    const chroma = (hex: string) => {
      const channels = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
      return Math.max(...channels) - Math.min(...channels);
    };
    const clear = stateAt("2026-06-21T12:00:00Z");
    const mist = stateAt("2026-06-21T12:00:00Z", 0.5, false, 45);
    const dense = stateAt("2026-06-21T12:00:00Z", 0.5, false, 48);

    expect(mist.fog).toBeGreaterThan(0.5);
    expect(chroma(mist.top)).toBeLessThan(chroma(clear.top));
    expect(chroma(dense.bottom)).toBeLessThan(chroma(mist.bottom));
  });

  it("darkens the clouds from overcast through drizzle and rain to storm", () => {
    const brightness = (hex: string) => [1, 3, 5].reduce((sum, at) => sum + parseInt(hex.slice(at, at + 2), 16), 0);
    const tone = (code: number) => brightness(stateAt("2026-06-21T12:00:00Z", 0.5, false, code).cloudColour);

    expect(tone(51)).toBeLessThan(tone(3));
    expect(tone(61)).toBeLessThan(tone(51));
    expect(tone(95)).toBeLessThan(tone(61));
  });

  it("fills more cloud slots as the cover and rain worsen", () => {
    const count = (code: number) => stateAt("2026-06-21T12:00:00Z", 0.5, false, code).cloudCount;

    expect(count(0)).toBe(0);
    expect(count(1)).toBeGreaterThan(0);
    expect(count(2)).toBeGreaterThan(count(1));
    expect(count(3)).toBeGreaterThan(count(2));
    expect(count(51)).toBeGreaterThan(count(3));
    expect(count(95)).toBeLessThanOrEqual(9);
    expect(count(95)).toBeGreaterThan(count(51));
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
