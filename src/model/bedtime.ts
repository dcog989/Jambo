import type { BedtimeSettings } from "./types";

const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const TIME_PATTERN = /^(\d{2}):(\d{2})(?::\d{2})?$/;

/** Local minutes since midnight. */
export function minutesOfDay(date: Date): number {
  return date.getHours() * MINUTES_PER_HOUR + date.getMinutes();
}

/**
 * True while the local clock sits inside the window. An end earlier than the
 * start wraps past midnight, so 22:00–07:00 covers the night.
 */
export function isBedtime(settings: BedtimeSettings, date: Date): boolean {
  if (!settings.enabled || settings.start === settings.end) return false;
  const minute = minutesOfDay(date);
  return settings.start < settings.end
    ? minute >= settings.start && minute < settings.end
    : minute >= settings.start || minute < settings.end;
}

/** Milliseconds until the next start or end, so the page can switch without a reload. */
export function nextBedtimeChange(settings: BedtimeSettings, date: Date): number {
  const now = date.getTime();
  const boundaries = [
    boundary(settings.start, date, 0),
    boundary(settings.end, date, 0),
    boundary(settings.start, date, 1),
    boundary(settings.end, date, 1),
  ].filter((at) => at > now);
  return Math.max(1, Math.min(...boundaries) - now);
}

/** The stored minutes as the value a time input reads. */
export function timeValue(minutes: number): string {
  const hour = Math.floor(minutes / MINUTES_PER_HOUR);
  const minute = minutes % MINUTES_PER_HOUR;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Minutes after midnight for a time input's value; undefined when cleared or malformed. */
export function parseTimeValue(value: string): number | undefined {
  const match = TIME_PATTERN.exec(value);
  if (!match) return undefined;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour < HOURS_PER_DAY && minute < MINUTES_PER_HOUR ? hour * MINUTES_PER_HOUR + minute : undefined;
}

/** Wall-clock time on a day offset from `date`; the constructor handles a next-day DST change. */
function boundary(minute: number, date: Date, dayOffset: number): number {
  const hour = Math.floor(minute / MINUTES_PER_HOUR);
  const day = date.getDate() + dayOffset;
  return new Date(date.getFullYear(), date.getMonth(), day, hour, minute % MINUTES_PER_HOUR).getTime();
}
