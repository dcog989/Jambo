import type { StorageArea } from "../storage/area";
import { browserApi } from "./browser-api";
import { datedFilename } from "./filename";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  at: number;
  level: LogLevel;
  scope: string;
  message: string;
  detail?: string;
}

const LOG_STORAGE_KEY = "log";

const MAX_ENTRIES = 200;
const MAX_TEXT = 500;
const URL_PATTERN = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi;
const QUOTED_PATTERN = /"[^"]*"/g;

let enabled = false;
let configured = false;
let memory: LogEntry[] = [];
/** Entries written before settings load; flushed if debug logging is turned on later. */
let startup: LogEntry[] = [];
let pending: Promise<void> = Promise.resolve();

export function setLoggingEnabled(value: boolean): void {
  enabled = value;
  configured = true;
  if (!value || startup.length === 0) return;

  const entries = startup;
  startup = [];
  append(entries);
}

export function isLoggingEnabled(): boolean {
  return enabled;
}

/** Removes URLs and quoted names so a shared log never carries browsing data. */
export function redactLogText(value: string): string {
  return value.replace(URL_PATTERN, "[url]").replace(QUOTED_PATTERN, '"[redacted]"').slice(0, MAX_TEXT);
}

export const logger = {
  debug(scope: string, message: string, error?: unknown): void {
    write("debug", scope, message, describe(error));
  },
  info(scope: string, message: string, detail?: string): void {
    write("info", scope, message, detail);
  },
  warn(scope: string, message: string, error?: unknown): void {
    write("warn", scope, message, describe(error));
  },
  error(scope: string, message: string, error?: unknown): void {
    write("error", scope, message, describe(error));
  },
};

export async function readLog(): Promise<LogEntry[]> {
  const store = storage();
  if (!store) return [...memory];

  await pending.catch(() => {});
  try {
    const values = await store.get([LOG_STORAGE_KEY]);
    return readEntries(values[LOG_STORAGE_KEY]);
  } catch {
    return [];
  }
}

export async function clearLog(): Promise<void> {
  memory = [];
  startup = [];
  const store = storage();
  if (!store) return;

  pending = pending.catch(() => {}).then(() => store.remove([LOG_STORAGE_KEY]));
  await pending;
}

export function logFilename(date = new Date()): string {
  return datedFilename("jambo-log", date);
}

function write(level: LogLevel, scope: string, message: string, detail?: string): void {
  const entry: LogEntry = {
    at: Date.now(),
    level,
    scope,
    message: redactLogText(message),
    ...(detail ? { detail: redactLogText(detail) } : {}),
  };

  if (!enabled) {
    if (!configured) startup = [...startup, entry].slice(-MAX_ENTRIES);
    return;
  }

  console[level](`[jambo:${scope}] ${entry.message}`, ...(entry.detail ? [entry.detail] : []));
  append([entry]);
}

function append(entries: LogEntry[]): void {
  const store = storage();
  if (!store) {
    memory = [...memory, ...entries].slice(-MAX_ENTRIES);
    return;
  }

  pending = pending
    .catch(() => {})
    .then(async () => {
      const values = await store.get([LOG_STORAGE_KEY]);
      const all = [...readEntries(values[LOG_STORAGE_KEY]), ...entries].slice(-MAX_ENTRIES);
      await store.set({ [LOG_STORAGE_KEY]: all });
    })
    .catch(() => {});
}

function describe(error: unknown): string | undefined {
  if (error === undefined) return undefined;
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

function storage(): StorageArea | undefined {
  return browserApi<{ storage?: { local?: StorageArea } }>()?.storage?.local;
}

function readEntries(value: unknown): LogEntry[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isEntry).slice(-MAX_ENTRIES);
}

function isEntry(value: unknown): value is LogEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.at === "number" &&
    typeof entry.scope === "string" &&
    typeof entry.message === "string" &&
    (entry.level === "debug" || entry.level === "info" || entry.level === "warn" || entry.level === "error") &&
    (entry.detail === undefined || typeof entry.detail === "string")
  );
}
