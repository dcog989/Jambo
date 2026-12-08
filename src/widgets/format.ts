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

/** Intl formatters are costly to build, and the sweeping clock asks for one every frame. */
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

export function formatTime(date: Date, clock: ClockSettings, locale = uiLocale()): string {
  const options: Intl.DateTimeFormatOptions = {
    hour: "2-digit",
    minute: "2-digit",
    hour12: clock.hour12,
  };
  if (clock.seconds !== "none") options.second = "2-digit";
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
  if (format === "weekdayDayMonth") {
    const { weekday, day, month } = parts({ ...LONG_MONTH_DAY_OPTIONS, weekday: "long" });
    return `${weekday} ${day} of ${month}`;
  }
  const { weekday, day } = parts({ ...LONG_MONTH_DAY_OPTIONS, weekday: "long" });
  return `${weekday} ${day}`;
}

export function clockAngles(date: Date, sweep = false): ClockAngles {
  const second = date.getSeconds() + (sweep ? date.getMilliseconds() / 1000 : 0);
  const minute = date.getMinutes() + second / 60;
  const hour = (date.getHours() % 12) + minute / 60;
  return { hour: hour * 30, minute: minute * 6, second: second * 6 };
}
