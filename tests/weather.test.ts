import { describe, expect, it } from "bun:test";
import {
  describeCode,
  fetchWeather,
  formatAge,
  formatTemperature,
  geocodeCity,
  isStale,
  REFRESH_MS,
  requestDue,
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

  it("describes known and unknown codes", () => {
    expect(describeCode(0)).toBe("Clear");
    expect(describeCode(61)).toBe("Light rain");
    expect(describeCode(999)).toBe("Unknown");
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
