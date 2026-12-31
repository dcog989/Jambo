import { describe, expect, it } from "bun:test";
import { describeAirQuality, fetchAirQuality } from "../src/weather/air";
import {
  type Fetcher,
  fetchWeather,
  formatAngle,
  formatAstroTime,
  formatDayLength,
  formatHour,
  formatTemperature,
  formatTemperatureShort,
  formatWeekday,
  formatWind,
  geocodeCity,
  needsRefresh,
  pollInterval,
  REFRESH_MS,
  requestDue,
} from "../src/weather/client";

function fetcher(body: unknown, ok = true): Fetcher {
  return async () => ({ ok, json: async () => body });
}

const current = {
  time: "2026-12-06T09:30",
  temperature_2m: 4.2,
  weather_code: 3,
  is_day: 0,
  wind_speed_10m: 42,
  apparent_temperature: 1.1,
  uv_index: 0.4,
  wind_gusts_10m: 61,
};

describe("fetchWeather", () => {
  it("reads the current reading, astronomy and outlook", async () => {
    const cache = await fetchWeather(
      1,
      2,
      1,
      fetcher({
        timezone: "Europe/London",
        current,
        hourly: {
          time: ["2026-12-06T08:00", "2026-12-06T09:00", "2026-12-06T10:00"],
          temperature_2m: [1.5, 2.5, 3.5],
          weather_code: [1, 2, 3],
          is_day: [0, 1, 1],
        },
        daily: {
          time: ["2026-12-06"],
          sunrise: ["2026-12-06T09:12"],
          sunset: ["2026-12-06T14:03"],
          daylight_duration: [17460],
          moonrise: ["2026-12-06T21:04"],
          moonset: ["2026-12-06T07:12"],
          weather_code: [3],
          temperature_2m_max: [5.4],
          temperature_2m_min: [-1.2],
          precipitation_probability_max: [70],
        },
      }),
    );

    expect(cache).toMatchObject({
      temperatureC: 4.2,
      code: 3,
      isDay: false,
      windKph: 42,
      apparentC: 1.1,
      uvIndex: 0.4,
      precipitationChance: 70,
      windGustKph: 61,
      sunrise: "2026-12-06T09:12",
      sunset: "2026-12-06T14:03",
      daylightSeconds: 17460,
      moonrise: "2026-12-06T21:04",
      moonset: "2026-12-06T07:12",
      daily: [{ date: "2026-12-06", code: 3, minC: -1.2, maxC: 5.4 }],
      timezone: "Europe/London",
      hourly: [
        { time: "2026-12-06T09:00", code: 2, temperatureC: 2.5, isDay: true },
        { time: "2026-12-06T10:00", code: 3, temperatureC: 3.5, isDay: true },
      ],
    });
  });

  it("asks for the requested outlook days", async () => {
    let requested = new URL("https://example.test");
    const capture: Fetcher = async (url) => {
      requested = url;
      return { ok: true, json: async () => ({ current, daily: {} }) };
    };

    await fetchWeather(1, 2, 5, capture);
    expect(requested.searchParams.get("forecast_days")).toBe("5");
    expect(requested.searchParams.get("current")).toContain("apparent_temperature");
    expect(requested.searchParams.get("hourly")).toContain("temperature_2m");
    expect(requested.searchParams.get("daily")).toContain("moonrise");
    expect(requested.searchParams.get("daily")).toContain("precipitation_probability_max");
  });

  it("rejects a response without a current reading", async () => {
    await expect(fetchWeather(1, 2, 0, fetcher({ daily: {} }))).rejects.toThrow();
  });

  it("rejects a failed request", async () => {
    await expect(fetchWeather(1, 2, 0, fetcher({}, false))).rejects.toThrow();
  });
});

describe("fetchAirQuality", () => {
  it("reads the European AQI", async () => {
    const quality = await fetchAirQuality(1, 2, fetcher({ current: { european_aqi: 42 } }));
    expect(quality).toEqual({ europeanAqi: 42 });
  });

  it("returns nothing when the place has no index", async () => {
    expect(await fetchAirQuality(1, 2, fetcher({ current: {} }))).toBeUndefined();
    expect(await fetchAirQuality(1, 2, fetcher({}))).toBeUndefined();
  });

  it("rejects a failed request", async () => {
    await expect(fetchAirQuality(1, 2, fetcher({}, false))).rejects.toThrow();
  });
});

const topshams = [
  {
    latitude: 43.92,
    longitude: -69.97,
    name: "Topsham",
    country: "United States",
    country_code: "US",
    admin1: "Maine",
  },
  {
    latitude: 50.68,
    longitude: -3.46,
    name: "Topsham",
    country: "United Kingdom",
    country_code: "GB",
    admin1: "England",
    admin2: "Devon",
  },
];

describe("geocodeCity", () => {
  /** The real API only matches the place name, so the stub answers by exact name. */
  const byName =
    (results: Record<string, unknown>): Fetcher =>
    async (url) => ({
      ok: true,
      json: async () => ({ results: results[url.searchParams.get("name") ?? ""] ?? [] }),
    });

  it("reads the first result", async () => {
    const place = await geocodeCity(
      "Oslo",
      fetcher({ results: [{ latitude: 59.91, longitude: 10.75, name: "Oslo", country: "Norway" }] }),
    );

    expect(place).toEqual({ latitude: 59.91, longitude: 10.75, place: "Oslo, Norway" });
  });

  it("picks the result in the named region", async () => {
    const place = await geocodeCity("Topsham, Devon, UK", byName({ Topsham: topshams }));

    expect(place).toEqual({ latitude: 50.68, longitude: -3.46, place: "Topsham, United Kingdom" });
  });

  it("retries without trailing words that are not part of the name", async () => {
    expect(await geocodeCity("Topsham Devon", byName({ Topsham: topshams }))).toEqual({
      latitude: 50.68,
      longitude: -3.46,
      place: "Topsham, United Kingdom",
    });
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
    apparentC: 0,
    uvIndex: 1,
    precipitationChance: 10,
    windGustKph: 20,
    sunrise: "2026-12-06T09:12",
    sunset: "2026-12-06T14:03",
    daylightSeconds: 17460,
    moonrise: "2026-12-06T21:04",
    moonset: "2026-12-06T07:12",
    daily: [{ date: "2026-12-06", code: 0, minC: 0, maxC: 1 }],
    hourly: [{ time: "2026-12-06T09:00", code: 0, temperatureC: 1 }],
    airQualityAt: 1,
    timezone: "Europe/London",
    fetchedAt: Date.now(),
  };
  const needs = {
    sunTimes: false,
    moon: false,
    dayLength: false,
    extras: false,
    hourly: false,
    airQuality: false,
    outlookDays: 0,
  };

  it("keeps a fresh complete reading", () => {
    expect(needsRefresh(fresh, needs)).toBe(false);
  });

  it("refreshes a missing or stale reading", () => {
    expect(needsRefresh(undefined, needs)).toBe(true);
    expect(needsRefresh({ ...fresh, fetchedAt: 0 }, needs)).toBe(true);
  });

  it("refreshes a reading without day or night", () => {
    expect(needsRefresh({ ...fresh, isDay: undefined }, needs)).toBe(true);
  });

  it("refreshes a reading cached before the location timezone was stored", () => {
    expect(needsRefresh({ ...fresh, timezone: undefined }, needs)).toBe(true);
  });

  it("asks for sun times only when they are shown and missing", () => {
    const withoutSun = { ...fresh, sunrise: undefined, sunset: undefined };
    expect(needsRefresh(withoutSun, { ...needs, sunTimes: true })).toBe(true);
    expect(needsRefresh(withoutSun, needs)).toBe(false);
  });

  it("asks for day length and moon times only when they are shown", () => {
    const partial = { ...fresh, daylightSeconds: undefined, moonrise: undefined, moonset: undefined };
    expect(needsRefresh(partial, { ...needs, dayLength: true })).toBe(true);
    expect(needsRefresh(partial, { ...needs, moon: true })).toBe(true);
    expect(needsRefresh(partial, needs)).toBe(false);
  });

  it("asks for extra readings only when they are shown and all missing", () => {
    const legacy = {
      ...fresh,
      apparentC: undefined,
      uvIndex: undefined,
      precipitationChance: undefined,
      windGustKph: undefined,
    };
    expect(needsRefresh(legacy, { ...needs, extras: true })).toBe(true);
    expect(needsRefresh(legacy, needs)).toBe(false);
    expect(needsRefresh(fresh, { ...needs, extras: true })).toBe(false);
  });

  it("asks for hourly and air quality only when they are shown and missing", () => {
    const legacy = { ...fresh, hourly: undefined, airQualityAt: undefined };
    expect(needsRefresh(legacy, { ...needs, hourly: true })).toBe(true);
    expect(needsRefresh(legacy, { ...needs, airQuality: true })).toBe(true);
    expect(needsRefresh(legacy, needs)).toBe(false);
    expect(needsRefresh(fresh, { ...needs, hourly: true, airQuality: true })).toBe(false);
  });

  it("asks for more outlook days than the cache holds", () => {
    expect(needsRefresh(fresh, { ...needs, outlookDays: 2 })).toBe(true);
    expect(needsRefresh(fresh, { ...needs, outlookDays: 1 })).toBe(false);
  });
});

describe("requestDue", () => {
  it("allows one request per interval", () => {
    expect(requestDue(Date.now())).toBe(false);
    expect(requestDue(Date.now() - REFRESH_MS)).toBe(true);
  });
});

describe("pollInterval", () => {
  it("polls Europe and North America twice as often", () => {
    expect(pollInterval(52.52, 13.4)).toBe(REFRESH_MS / 2); // Berlin
    expect(pollInterval(40.71, -74.01)).toBe(REFRESH_MS / 2); // New York
    expect(pollInterval(21.31, -157.86)).toBe(REFRESH_MS / 2); // Honolulu
  });

  it("polls the rest hourly", () => {
    expect(pollInterval(35.68, 139.69)).toBe(REFRESH_MS); // Tokyo
    expect(pollInterval(-33.87, 151.21)).toBe(REFRESH_MS); // Sydney
    expect(pollInterval(-23.55, -46.63)).toBe(REFRESH_MS); // São Paulo
  });
});

describe("formatAstroTime", () => {
  it("keeps the location's wall-clock time", () => {
    expect(formatAstroTime("2026-12-06T09:12", false, "en-GB")).toBe("09:12");
  });

  it("follows the 12-hour setting", () => {
    expect(formatAstroTime("2026-12-06T21:12", true, "en-GB")).toBe("09:12 pm");
  });

  it("treats 00:00 as no sunrise or sunset", () => {
    expect(formatAstroTime("2026-12-06T00:00", false, "en-GB")).toBeUndefined();
  });

  it("rejects malformed values", () => {
    expect(formatAstroTime("nonsense", false, "en-GB")).toBeUndefined();
    expect(formatAstroTime(undefined, false, "en-GB")).toBeUndefined();
  });
});

describe("formatHour", () => {
  it("shows the location's wall-clock hour", () => {
    expect(formatHour("2026-12-06T09:00", false, "en-GB")).toBe("09");
    expect(formatHour("2026-12-06T21:00", true, "en-GB")).toBe("9 pm");
  });

  it("returns the raw value when the time is malformed", () => {
    expect(formatHour("nonsense", false, "en-GB")).toBe("nonsense");
  });
});

describe("describeAirQuality", () => {
  it("maps the European index to its band", () => {
    expect(describeAirQuality(20)).toBe("Good");
    expect(describeAirQuality(21)).toBe("Fair");
    expect(describeAirQuality(40)).toBe("Fair");
    expect(describeAirQuality(60)).toBe("Moderate");
    expect(describeAirQuality(80)).toBe("Poor");
    expect(describeAirQuality(100)).toBe("Very poor");
    expect(describeAirQuality(101)).toBe("Extremely poor");
  });
});

describe("units", () => {
  it("converts temperature", () => {
    expect(formatTemperature(0, "c", "en-GB")).toBe("0°C");
    expect(formatTemperature(100, "f", "en-GB")).toBe("212°F");
    expect(formatTemperature(0, "k", "en-GB")).toBe("273K");
  });

  it("does not show a minus sign on a value that rounds to zero", () => {
    expect(formatTemperature(-0.4, "c", "en-GB")).toBe("0°C");
    expect(formatTemperatureShort(-17.79, "f", "en-GB")).toBe("0°");
  });

  it("formats compact temperatures for the outlook", () => {
    expect(formatTemperatureShort(4.2, "c", "en-GB")).toBe("4°");
    expect(formatTemperatureShort(4.2, "f", "en-GB")).toBe("40°");
    expect(formatTemperatureShort(4.2, "k", "en-GB")).toBe("277K");
  });

  it("converts wind and follows the temperature unit when set to auto", () => {
    expect(formatWind(30, "auto", "f", "en-GB")).toBe("19 mph");
    expect(formatWind(30, "auto", "c", "en-GB")).toBe("30 km/h");
    expect(formatWind(36, "ms", "c", "en-GB")).toBe("10 m/s");
    expect(formatWind(30, "kn", "c", "en-GB")).toBe("16 kn");
  });

  it("formats daylight length", () => {
    expect(formatDayLength(9 * 3600 + 42 * 60, "en-GB")).toBe("9h 42m");
    expect(formatDayLength(42 * 60, "en-GB")).toBe("42m");
    expect(formatDayLength(10 * 3600, "en-GB")).toBe("10h");
  });

  it("formats whole-degree angles", () => {
    expect(formatAngle(45.4, "en-GB")).toBe("45°");
    expect(formatAngle(-15.4, "en-GB")).toBe("-15°");
  });
});

describe("formatWeekday", () => {
  it("reads the outlook date without shifting timezones", () => {
    expect(formatWeekday("2026-12-06", "en-GB")).toBe("Sun");
  });

  it("labels today and tomorrow as Today and Tomorrow", () => {
    expect(formatWeekday("2026-12-06", "en-GB", new Date(2026, 11, 6, 12))).toBe("Today");
    expect(formatWeekday("2026-12-07", "en-GB", new Date(2026, 11, 6, 12))).toBe("Tomorrow");
    expect(formatWeekday("2026-12-08", "en-GB", new Date(2026, 11, 6, 12))).toBe("Tue");
  });

  it("handles month and year rollover for tomorrow", () => {
    expect(formatWeekday("2027-01-01", "en-GB", new Date(2026, 11, 31, 12))).toBe("Tomorrow");
  });

  it("uses the location timezone for Today and Tomorrow", () => {
    const now = new Date("2026-12-31T16:00:00Z");
    expect(formatWeekday("2027-01-01", "en-GB", now, "Asia/Tokyo")).toBe("Today");
    expect(formatWeekday("2027-01-02", "en-GB", now, "Asia/Tokyo")).toBe("Tomorrow");
    expect(formatWeekday("2026-12-31", "en-GB", now, "Asia/Tokyo")).toBe("Thu");
  });

  it("returns the raw value when the date is malformed", () => {
    expect(formatWeekday("nonsense", "en-GB")).toBe("nonsense");
  });
});
