import { describe, expect, it } from "bun:test";
import { defaultSettings } from "../src/model/types";
import { clockAngles, formatDate, formatTime } from "../src/widgets/format";

const date = new Date(2026, 11, 5, 14, 3, 9);

describe("formatTime", () => {
  it("uses 24-hour time by default", () => {
    expect(formatTime(date, { ...defaultSettings().clock, seconds: "tick" }, "en-GB")).toBe("14:03:09");
  });

  it("supports 12-hour time", () => {
    expect(formatTime(date, { ...defaultSettings().clock, hour12: true }, "en-US")).toBe("02:03 PM");
  });

  it("omits seconds unless enabled", () => {
    expect(formatTime(date, defaultSettings().clock, "en-GB")).toBe("14:03");
  });
});

describe("formatDate", () => {
  it("supports ISO, day-first, month-first, weekday and long", () => {
    expect(formatDate(date, "iso", "en-GB")).toBe("2026-12-05");
    expect(formatDate(date, "dmy", "en-GB")).toBe("5 Dec 2026");
    expect(formatDate(date, "mdy", "en-US")).toBe("Dec 5, 2026");
    expect(formatDate(date, "weekday", "en-GB")).toBe("Sat 5 Dec 2026");
    expect(formatDate(date, "long", "en-GB")).toBe("Saturday 5 December");
  });

  it("uses the locale's month and weekday names", () => {
    const german = formatDate(date, "dmy", "de-DE");
    expect(german).toMatch(/^5 .+ 2026$/);
    expect(german).not.toContain("Dec");
  });
});

describe("clockAngles", () => {
  it("points the hour hand between the hour marks", () => {
    const angles = clockAngles(new Date(2026, 11, 5, 15, 30, 45));
    expect(angles.hour).toBeCloseTo(105.375);
    expect(angles.minute).toBeCloseTo(184.5);
    expect(angles.second).toBe(270);
  });

  it("includes the milliseconds when sweeping", () => {
    const angles = clockAngles(new Date(2026, 11, 5, 15, 30, 45, 500), true);
    expect(angles.second).toBeCloseTo(273);
  });
});
