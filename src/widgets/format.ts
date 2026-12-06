import { uiLocale } from "../i18n";
import type { ClockSettings, DateFormat } from "../model/types";

const DATE_OPTIONS: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
const LONG_DATE_OPTIONS: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" };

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
  if (format === "iso") {
    return dateFormatter("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  }
  if (format === "system") return dateFormatter(locale, DATE_OPTIONS).format(date);
  if (format === "long") return dateFormatter(locale, LONG_DATE_OPTIONS).format(date);

  const options = format === "weekday" ? { ...DATE_OPTIONS, weekday: "short" as const } : DATE_OPTIONS;
  const parts = dateFormatter(locale, options).formatToParts(date);
  const find = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const day = find("day");
  const month = find("month");
  const year = find("year");

  if (format === "mdy") return `${month} ${day}, ${year}`;
  const core = `${day} ${month} ${year}`;
  return format === "weekday" ? `${find("weekday")} ${core}` : core;
}

export function clockAngles(date: Date, sweep = false): ClockAngles {
  const second = date.getSeconds() + (sweep ? date.getMilliseconds() / 1000 : 0);
  const minute = date.getMinutes() + second / 60;
  const hour = (date.getHours() % 12) + minute / 60;
  return { hour: hour * 30, minute: minute * 6, second: second * 6 };
}
