import { describe, expect, it } from "bun:test";
import {
  type Fetcher,
  fetchWeather,
  formatSunTime,
  formatTemperature,
  formatWind,
  geocodeCity,
  needsRefresh,
  REFRESH_MS,
  requestDue,
} from "../src/weather/client";

function fetcher(body: unknown, ok = true): Fetcher {
  return async () => ({ ok, json: async () => body });
}

const current = { temperature_2m: 4.2, weather_code: 3, is_day: 0, wind_speed_10m: 42 };

describe("fetchWeather", () => {
  it("reads the current reading and sun times", async () => {
    const cache = await fetchWeather(
      1,
      2,
      fetcher({
        current,
        daily: { sunrise: ["2026-12-06T09:12"], sunset: ["2026-12-06T14:03"] },
      }),
    );

    expect(cache).toMatchObject({
      temperatureC: 4.2,
      code: 3,
      isDay: false,
      windKph: 42,
      sunrise: "2026-12-06T09:12",
      sunset: "2026-12-06T14:03",
    });
  });

  it("rejects a response without a current reading", async () => {
    await expect(fetchWeather(1, 2, fetcher({ daily: {} }))).rejects.toThrow();
  });

  it("rejects a failed request", async () => {
    await expect(fetchWeather(1, 2, fetcher({}, false))).rejects.toThrow();
  });
});

describe("geocodeCity", () => {
  it("reads the first result", async () => {
    const place = await geocodeCity(
      "Oslo",
      fetcher({ results: [{ latitude: 59.91, longitude: 10.75, name: "Oslo", country: "Norway" }] }),
    );

    expect(place).toEqual({ latitude: 59.91, longitude: 10.75, place: "Oslo, Norway" });
  });

  it("rejects an empty result", async () => {
    await expect(geocodeCity("Nowhere", fetcher({ results: [] }))).rejects.toThrow();
  });
});

describe("needsRefresh", () => {
  const fresh = {
    temperatureC: 1,
    code: 0,
    isDay: true,
    sunrise: "2026-12-06T09:12",
    sunset: "2026-12-06T14:03",
    fetchedAt: Date.now(),
  };

  it("keeps a fresh complete reading", () => {
    expect(needsRefresh(fresh)).toBe(false);
  });

  it("refreshes a missing or stale reading", () => {
    expect(needsRefresh(undefined)).toBe(true);
    expect(needsRefresh({ ...fresh, fetchedAt: 0 })).toBe(true);
  });

  it("refreshes a reading without day or night", () => {
    expect(needsRefresh({ ...fresh, isDay: undefined })).toBe(true);
  });

  it("asks for sun times only when they are shown and missing", () => {
    const withoutSun = { ...fresh, sunrise: undefined, sunset: undefined };
    expect(needsRefresh(withoutSun, true)).toBe(true);
    expect(needsRefresh(withoutSun, false)).toBe(false);
  });
});

describe("requestDue", () => {
  it("allows one request per interval", () => {
    expect(requestDue(Date.now())).toBe(false);
    expect(requestDue(Date.now() - REFRESH_MS)).toBe(true);
  });
});

describe("formatSunTime", () => {
  it("keeps the location's wall-clock time", () => {
    expect(formatSunTime("2026-12-06T09:12", false, "en-GB")).toBe("09:12");
  });

  it("follows the 12-hour setting", () => {
    expect(formatSunTime("2026-12-06T21:12", true, "en-GB")).toBe("09:12 pm");
  });

  it("treats 00:00 as no sunrise or sunset", () => {
    expect(formatSunTime("2026-12-06T00:00", false, "en-GB")).toBeUndefined();
  });

  it("rejects malformed values", () => {
    expect(formatSunTime("nonsense", false, "en-GB")).toBeUndefined();
    expect(formatSunTime(undefined, false, "en-GB")).toBeUndefined();
  });
});

describe("units", () => {
  it("converts temperature", () => {
    expect(formatTemperature(0, "c", "en-GB")).toBe("0°C");
    expect(formatTemperature(100, "f", "en-GB")).toBe("212°F");
    expect(formatTemperature(0, "k", "en-GB")).toBe("273K");
  });

  it("converts wind", () => {
    expect(formatWind(30, "f", "en-GB")).toBe("19 mph");
    expect(formatWind(30, "c", "en-GB")).toBe("30 km/h");
  });
});
