import { describe, expect, it } from "bun:test";
import {
  describeCode,
  fetchWeather,
  formatAge,
  formatSunTime,
  formatTemperature,
  formatWind,
  geocodeCity,
  isDaytime,
  isStale,
  isWindy,
  needsRefresh,
  REFRESH_MS,
  requestDue,
  weatherIcon,
} from "../src/weather/client";

function jsonFetcher(payload: unknown): Parameters<typeof geocodeCity>[1] {
  return async () => ({ ok: true, json: async () => payload });
}

describe("geocodeCity", () => {
  it("returns the first match with a readable place", async () => {
    const place = await geocodeCity(
      "Berlin",
      jsonFetcher({ results: [{ name: "Berlin", country: "Germany", latitude: 52.52, longitude: 13.41 }] }),
    );
    expect(place).toEqual({ latitude: 52.52, longitude: 13.41, place: "Berlin, Germany" });
  });

  it("rejects an empty result", async () => {
    await expect(geocodeCity("Nowhere", jsonFetcher({ results: [] }))).rejects.toThrow(/No matching city/);
  });
});

describe("fetchWeather", () => {
  it("reads temperature and code", async () => {
    const reading = await fetchWeather(
      52.52,
      13.41,
      jsonFetcher({ current: { temperature_2m: 12.4, weather_code: 61 } }),
    );
    expect(reading.temperatureC).toBe(12.4);
    expect(reading.code).toBe(61);
    expect(reading.fetchedAt).toBeGreaterThan(0);
  });

  it("reads day, wind and sun times", async () => {
    const reading = await fetchWeather(
      52.52,
      13.41,
      jsonFetcher({
        current: { temperature_2m: 5, weather_code: 71, is_day: 0, wind_speed_10m: 35 },
        daily: { sunrise: ["2026-12-05T07:42"], sunset: ["2026-12-05T16:03"] },
      }),
    );

    expect(reading.isDay).toBe(false);
    expect(reading.windKph).toBe(35);
    expect(reading.sunrise).toBe("2026-12-05T07:42");
    expect(reading.sunset).toBe("2026-12-05T16:03");
  });

  it("rejects an unexpected shape", async () => {
    await expect(fetchWeather(0, 0, jsonFetcher({ current: {} }))).rejects.toThrow(/not understood/);
  });
});

describe("weather helpers", () => {
  it("treats a missing or old cache as stale", () => {
    expect(isStale(undefined)).toBe(true);
    expect(isStale({ temperatureC: 10, code: 0, fetchedAt: 0 }, REFRESH_MS)).toBe(true);
    expect(isStale({ temperatureC: 10, code: 0, fetchedAt: 0 }, REFRESH_MS - 1)).toBe(false);
  });

  it("refreshes readings that predate day/night or sun data", () => {
    expect(needsRefresh(undefined)).toBe(true);
    expect(needsRefresh({ temperatureC: 10, code: 0, fetchedAt: Date.now() })).toBe(true);
    const cached = { temperatureC: 10, code: 0, fetchedAt: Date.now(), isDay: false };
    expect(needsRefresh(cached)).toBe(false);
    expect(needsRefresh(cached, true)).toBe(true);
  });

  it("falls back to local night hours", () => {
    expect(isDaytime(new Date(2026, 0, 1, 12))).toBe(true);
    expect(isDaytime(new Date(2026, 0, 1, 23))).toBe(false);
  });

  it("describes known and unknown codes", () => {
    expect(describeCode(0)).toBe("Clear");
    expect(describeCode(61)).toBe("Light rain");
    expect(describeCode(999)).toBe("Unknown");
  });

  it("picks day, night and precipitation icons", () => {
    expect(weatherIcon(0, true)).toBe("☀️");
    expect(weatherIcon(0, false)).toBe("🌙");
    expect(weatherIcon(71)).toBe("🌨️");
    expect(weatherIcon(95)).toBe("⛈️");
  });

  it("flags strong wind and formats its speed", () => {
    expect(isWindy(undefined)).toBe(false);
    expect(isWindy(29)).toBe(false);
    expect(isWindy(30)).toBe(true);
    expect(formatWind(30, "c", "en-GB")).toBe("30 km/h");
    expect(formatWind(30, "f", "en-GB")).toBe("19 mph");
  });

  it("formats local sun times without shifting timezones", () => {
    expect(formatSunTime("2026-12-05T07:42", "en-GB")).toBe("07:42");
    expect(formatSunTime(undefined)).toBeUndefined();
    expect(formatSunTime("bad", "en-GB")).toBeUndefined();
  });

  it("formats Celsius, Fahrenheit and Kelvin", () => {
    expect(formatTemperature(20, "c", "en-GB")).toBe("20°C");
    expect(formatTemperature(20, "f", "en-GB")).toBe("68°F");
    expect(formatTemperature(20, "k", "en-GB")).toBe("293K");
  });

  it("allows one request per refresh interval", () => {
    expect(requestDue(0, REFRESH_MS - 1)).toBe(false);
    expect(requestDue(0, REFRESH_MS)).toBe(true);
  });

  it("formats the age of a cached reading", () => {
    const now = 1_000_000_000;
    expect(formatAge(now, now)).toBe("just now");
    expect(formatAge(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(formatAge(now - 2 * 3_600_000, now)).toBe("2 hr ago");
    expect(formatAge(now - 3 * 86_400_000, now)).toBe("3 d ago");
  });
});
