import { plural, t, uiLocale } from "../i18n";
import type { ClockSettings, DateFormat } from "../model/types";

const DATE_OPTIONS: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
const LONG_DATE_OPTIONS: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" };
const NUMERIC_DATE_OPTIONS: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" };
const NUMERIC_DAY_MONTH_OPTIONS: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit" };
const LONG_MONTH_DAY_OPTIONS: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" };
const LONG_MONTH_DAY_YEAR_OPTIONS: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };

const MILLISECONDS_PER_DAY = 86_400_000;

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

/** Intl formatters are costly to build, so cache one per locale and options. */
function dateFormatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  const cached = FORMATTERS.get(key);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat(locale, options);
  FORMATTERS.set(key, formatter);
  return formatter;
}

export interface ClockAngles {
  hour: number;
  minute: number;
  second: number;
}

function dateParts(
  date: Date,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Record<"weekday" | "day" | "month" | "year", string> {
  const parts = dateFormatter(locale, options).formatToParts(date);
  const find = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    weekday: find("weekday"),
    day: find("day"),
    month: find("month"),
    year: find("year"),
  };
}

function numericDate(date: Date, locale: string, order: "dmy" | "mdy", separator: string, withYear: boolean): string {
  const { day, month, year } = dateParts(date, locale, withYear ? NUMERIC_DATE_OPTIONS : NUMERIC_DAY_MONTH_OPTIONS);
  const values = order === "dmy" ? [day, month] : [month, day];
  if (withYear) values.push(year);
  return values.join(separator);
}

/** 1 on 1 January. */
function dayOfYear(date: Date): number {
  const yearStart = Date.UTC(date.getFullYear(), 0, 1);
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((today - yearStart) / MILLISECONDS_PER_DAY) + 1;
}

function daysLeftInYear(date: Date): number {
  const year = date.getFullYear();
  const yearLength = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / MILLISECONDS_PER_DAY);
  return yearLength - dayOfYear(date);
}

export function formatTime(date: Date, clock: ClockSettings, locale = uiLocale(), timeZone?: string): string {
  const options: Intl.DateTimeFormatOptions = {
    hour: "2-digit",
    minute: "2-digit",
    hour12: clock.hour12,
  };
  if (clock.seconds !== "none") options.second = "2-digit";
  if (timeZone) options.timeZone = timeZone;
  return dateFormatter(locale, options).format(date);
}

export function formatDate(date: Date, format: DateFormat, locale = uiLocale()): string {
  const parts = (options: Intl.DateTimeFormatOptions) => dateParts(date, locale, options);

  switch (format) {
    case "iso":
      return dateFormatter("en-CA", NUMERIC_DATE_OPTIONS).format(date);
    case "system":
      return dateFormatter(locale, DATE_OPTIONS).format(date);
    case "long":
      return dateFormatter(locale, LONG_DATE_OPTIONS).format(date);
    case "dayOfYear":
      return t("dayOfYear", [String(dayOfYear(date)), String(date.getFullYear())]);
    case "daysLeft":
      return plural("daysLeft", daysLeftInYear(date), [String(date.getFullYear())]);
    case "numericDmy":
      return numericDate(date, locale, "dmy", "/", true);
    case "numericDmyDot":
      return numericDate(date, locale, "dmy", ".", true);
    case "numericDmSlash":
      return numericDate(date, locale, "dmy", "/", false);
    case "numericDmDot":
      return numericDate(date, locale, "dmy", ".", false);
    case "numericMdy":
      return numericDate(date, locale, "mdy", "/", true);
  }

  if (format === "mdy" || format === "weekday") {
    const { weekday, day, month } = parts(format === "weekday" ? { ...DATE_OPTIONS, weekday: "short" } : DATE_OPTIONS);
    const short = format === "mdy" ? `${month} ${day}, ${date.getFullYear()}` : `${day} ${month} ${date.getFullYear()}`;
    return format === "weekday" ? `${weekday} ${short}` : short;
  }
  if (format === "dmy") {
    const { day, month, year } = parts(DATE_OPTIONS);
    return `${day} ${month} ${year}`;
  }
  if (format === "monthDayYear" || format === "monthDay") {
    const { month, day } = parts(format === "monthDayYear" ? LONG_MONTH_DAY_YEAR_OPTIONS : LONG_MONTH_DAY_OPTIONS);
    return format === "monthDayYear" ? `${month} ${day}, ${date.getFullYear()}` : `${month} ${day}`;
  }
  if (format === "dayMonth" || format === "dayMonthYear") {
    const options = format === "dayMonthYear" ? LONG_MONTH_DAY_YEAR_OPTIONS : LONG_MONTH_DAY_OPTIONS;
    const { day, month, year } = parts(options);
    return format === "dayMonthYear" ? `${day} ${month} ${year}` : `${day} ${month}`;
  }
  const { weekday, day } = parts({ ...LONG_MONTH_DAY_OPTIONS, weekday: "long" });
  return `${weekday} ${day}`;
}

const HOUR_WORDS = [
  "twelve",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
] as const;

const MINUTE_STEP = 5;

export interface TextTime {
  /** The first line: the minute words, or the hour for o'clock. */
  head: string;
  /** The second line: "past four", "to five" or "o'clock". */
  tail: string;
}

/** Spoken clock rounds to the nearest five minutes, so "five past two" covers 2:03 to 2:07. */
export function formatTextTime(date: Date): TextTime {
  let hour = date.getHours();
  let minutes = Math.round(date.getMinutes() / MINUTE_STEP) * MINUTE_STEP;
  if (minutes === 60) {
    minutes = 0;
    hour = (hour + 1) % 24;
  }

  const current = HOUR_WORDS[hour % 12];
  const next = HOUR_WORDS[(hour + 1) % 12];
  return spokenTime(hour, minutes, current, next);
}

function spokenTime(hour: number, minutes: number, current: string, next: string): TextTime {
  switch (minutes) {
    case 0:
      if (hour === 12) return { head: "midday", tail: "" };
      if (hour === 0) return { head: "midnight", tail: "" };
      return { head: current, tail: "o'clock" };
    case 5:
      return { head: "five", tail: `past ${current}` };
    case 10:
      return { head: "ten", tail: `past ${current}` };
    case 15:
      return { head: "quarter", tail: `past ${current}` };
    case 20:
      return { head: "twenty", tail: `past ${current}` };
    case 25:
      return { head: "twenty-five", tail: `past ${current}` };
    case 30:
      return { head: "half", tail: `past ${current}` };
    case 35:
      return { head: "twenty-five", tail: `to ${next}` };
    case 40:
      return { head: "twenty", tail: `to ${next}` };
    case 45:
      return { head: "quarter", tail: `to ${next}` };
    case 50:
      return { head: "ten", tail: `to ${next}` };
    default:
      return { head: "five", tail: `to ${next}` };
  }
}

/** Hour, minute and second angles; `fullDay` gives the hour hand one turn per 24 hours. */
export function clockAngles(date: Date, fullDay = false): ClockAngles {
  const second = date.getSeconds();
  const minute = date.getMinutes() + second / 60;
  const hour = (fullDay ? date.getHours() : date.getHours() % 12) + minute / 60;
  return { hour: hour * (fullDay ? 15 : 30), minute: minute * 6, second: second * 6 };
}

/** Minutes after local midnight from Open-Meteo's wall-clock time; 00:00 means no sunrise or sunset. */
export function wallClockMinutes(value: string | undefined): number | undefined {
  const match = value?.match(/T(\d{2}):(\d{2})/);
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours >= 24 || minutes >= 60 || (hours === 0 && minutes === 0)) return undefined;
  return hours * 60 + minutes;
}
