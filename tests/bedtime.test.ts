import { describe, expect, it } from "bun:test";
import { isBedtime, minutesOfDay, nextBedtimeChange, parseTimeValue, timeValue } from "../src/model/bedtime";
import type { BedtimeSettings } from "../src/model/types";

const MINUTE_MS = 60_000;
const NIGHT: BedtimeSettings = { enabled: true, start: 22 * 60, end: 7 * 60 };
const at = (hours: number, minutes = 0) => new Date(2026, 11, 12, hours, minutes);

describe("isBedtime", () => {
  it("wraps a window over midnight", () => {
    expect(isBedtime(NIGHT, at(21, 59))).toBe(false);
    expect(isBedtime(NIGHT, at(22))).toBe(true);
    expect(isBedtime(NIGHT, at(2, 30))).toBe(true);
    expect(isBedtime(NIGHT, at(6, 59))).toBe(true);
    expect(isBedtime(NIGHT, at(7))).toBe(false);
    expect(isBedtime(NIGHT, at(12))).toBe(false);
  });

  it("keeps a same-day window between its bounds", () => {
    const day: BedtimeSettings = { enabled: true, start: 8 * 60, end: 17 * 60 };
    expect(isBedtime(day, at(7, 59))).toBe(false);
    expect(isBedtime(day, at(8))).toBe(true);
    expect(isBedtime(day, at(16, 59))).toBe(true);
    expect(isBedtime(day, at(17))).toBe(false);
  });

  it("stays off when disabled or empty", () => {
    expect(isBedtime({ ...NIGHT, enabled: false }, at(23))).toBe(false);
    expect(isBedtime({ ...NIGHT, start: 10 * 60, end: 10 * 60 }, at(10))).toBe(false);
  });
});

describe("nextBedtimeChange", () => {
  it("measures to the next start or end", () => {
    expect(nextBedtimeChange(NIGHT, at(21, 30))).toBe(30 * MINUTE_MS);
    expect(nextBedtimeChange(NIGHT, at(23))).toBe(8 * 60 * MINUTE_MS);
    expect(nextBedtimeChange(NIGHT, at(7))).toBe(15 * 60 * MINUTE_MS);
  });

  it("never returns a zero delay at the boundary itself", () => {
    expect(nextBedtimeChange(NIGHT, at(22))).toBe(9 * 60 * MINUTE_MS);
  });
});

describe("time input values", () => {
  it("round-trips minutes through the input format", () => {
    for (const minutes of [0, 5 * 60 + 5, 22 * 60, 23 * 60 + 59]) {
      expect(parseTimeValue(timeValue(minutes))).toBe(minutes);
    }
  });

  it("reads local minutes and rejects cleared or malformed values", () => {
    expect(minutesOfDay(at(9, 5))).toBe(545);
    expect(parseTimeValue("")).toBeUndefined();
    expect(parseTimeValue("24:00")).toBeUndefined();
    expect(parseTimeValue("9:05")).toBeUndefined();
    expect(parseTimeValue("23:60")).toBeUndefined();
  });
});
