import { describe, expect, it } from "bun:test";
import { defaultSettings } from "../src/model/types";
import { clockAngles, formatDate, formatTextTime, formatTime, wallClockMinutes } from "../src/widgets/format";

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

  it("supports numeric day-first and month-first patterns", () => {
    expect(formatDate(date, "numericDmy", "en-GB")).toBe("05/12/2026");
    expect(formatDate(date, "numericDmyDot", "en-GB")).toBe("05.12.2026");
    expect(formatDate(date, "numericDmSlash", "en-GB")).toBe("05/12");
    expect(formatDate(date, "numericDmDot", "en-GB")).toBe("05.12");
    expect(formatDate(date, "numericMdy", "en-US")).toBe("12/05/2026");
  });

  it("supports long month names with and without the year", () => {
    expect(formatDate(date, "monthDayYear", "en-GB")).toBe("December 5, 2026");
    expect(formatDate(date, "monthDay", "en-GB")).toBe("December 5");
    expect(formatDate(date, "dayMonth", "en-GB")).toBe("5 December");
    expect(formatDate(date, "dayMonthYear", "en-GB")).toBe("5 December 2026");
    expect(formatDate(date, "weekdayDay", "en-GB")).toBe("Saturday 5");
  });

  it("counts the day of the year and the days left", () => {
    expect(formatDate(date, "dayOfYear", "en-GB")).toBe("Day 339 of 2026");
    expect(formatDate(date, "daysLeft", "en-GB")).toBe("26 days left of 2026");
    expect(formatDate(new Date(2028, 1, 29), "dayOfYear", "en-GB")).toBe("Day 60 of 2028");
    expect(formatDate(new Date(2028, 1, 29), "daysLeft", "en-GB")).toBe("306 days left of 2028");
  });

  it("uses the locale's month and weekday names", () => {
    const german = formatDate(date, "dmy", "de-DE");
    expect(german).toMatch(/^5 .+ 2026$/);
    expect(german).not.toContain("Dec");
  });
});

describe("formatTextTime", () => {
  const textTime = (hour: number, minute: number) => {
    const { head, tail } = formatTextTime(new Date(2026, 11, 5, hour, minute));
    return tail ? `${head} ${tail}` : head;
  };

  it("puts the minutes and the hour on separate lines", () => {
    expect(formatTextTime(new Date(2026, 11, 5, 16, 35))).toEqual({
      head: "twenty-five",
      tail: "to five",
    });
    expect(formatTextTime(new Date(2026, 11, 5, 14, 5))).toEqual({ head: "five", tail: "past two" });
    expect(formatTextTime(new Date(2026, 11, 5, 14, 0))).toEqual({ head: "two", tail: "o'clock" });
    expect(formatTextTime(new Date(2026, 11, 5, 12, 0))).toEqual({ head: "midday", tail: "" });
    expect(formatTextTime(new Date(2026, 11, 5, 0, 0))).toEqual({ head: "midnight", tail: "" });
  });

  it("spells the time in words", () => {
    expect(textTime(14, 5)).toBe("five past two");
    expect(textTime(14, 0)).toBe("two o'clock");
    expect(textTime(14, 30)).toBe("half past two");
    expect(textTime(14, 45)).toBe("quarter to three");
  });

  it("rounds to the nearest five minutes", () => {
    expect(textTime(14, 2)).toBe("two o'clock");
    expect(textTime(14, 3)).toBe("five past two");
    expect(textTime(14, 58)).toBe("three o'clock");
  });

  it("crosses midnight and noon", () => {
    expect(textTime(23, 50)).toBe("ten to twelve");
    expect(textTime(23, 59)).toBe("midnight");
    expect(textTime(0, 0)).toBe("midnight");
    expect(textTime(12, 0)).toBe("midday");
    expect(textTime(7, 10)).toBe("ten past seven");
    expect(textTime(18, 20)).toBe("twenty past six");
  });
});

describe("clockAngles", () => {
  it("points the hour hand between the hour marks", () => {
    const angles = clockAngles(new Date(2026, 11, 5, 15, 30, 45));
    expect(angles.hour).toBeCloseTo(105.375);
    expect(angles.minute).toBeCloseTo(184.5);
    expect(angles.second).toBe(270);
  });

  it("gives the 24-hour face one turn a day", () => {
    expect(clockAngles(new Date(2026, 11, 5, 15, 30), true).hour).toBeCloseTo(232.5);
  });
});

describe("wallClockMinutes", () => {
  it("reads the sun time from a wall-clock string", () => {
    expect(wallClockMinutes("2026-12-06T09:12")).toBe(552);
    expect(wallClockMinutes("2026-12-06T00:00")).toBeUndefined();
    expect(wallClockMinutes("bogus")).toBeUndefined();
    expect(wallClockMinutes(undefined)).toBeUndefined();
  });
});
