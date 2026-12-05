import { t } from "../i18n";
import { type Board, defaultSettings, SCHEMA_VERSION, type Settings } from "../model/types";
import { migrateSettings, parseBoard, parseSettings } from "../model/validate";
import type { StorageArea } from "./area";

export const STORAGE_KEYS = {
  meta: "meta",
  settings: "settings",
  board: "board",
  boardRecovery: "boardRecovery",
} as const;

const LOADED_KEYS: string[] = [STORAGE_KEYS.meta, STORAGE_KEYS.settings, STORAGE_KEYS.board];

export interface LoadedState {
  settings: Settings;
  board: Board;
  errors: string[];
  boardFailed: boolean;
}

export async function loadState(area: StorageArea): Promise<LoadedState> {
  const stored = await area.get(LOADED_KEYS);
  const errors: string[] = [];

  const meta = stored[STORAGE_KEYS.meta];
  let schema: number = SCHEMA_VERSION;
  if (isRecord(meta) && typeof meta.schema === "number" && Number.isInteger(meta.schema)) {
    schema = meta.schema;
  }

  if (schema > SCHEMA_VERSION) {
    errors.push(t("errorStoredSchema", [String(schema), String(SCHEMA_VERSION)]));
    await keepUnreadableBoard(area, stored[STORAGE_KEYS.board]);
    return { settings: defaultSettings(), board: { categories: [] }, errors, boardFailed: true };
  }

  let settings = defaultSettings();
  if (stored[STORAGE_KEYS.settings] !== undefined) {
    try {
      settings = migrateSettings(parseSettings(stored[STORAGE_KEYS.settings]), schema);
    } catch (error) {
      errors.push(describe(error, "settings"));
    }
  }

  let board: Board = { categories: [] };
  let boardFailed = false;
  if (stored[STORAGE_KEYS.board] !== undefined) {
    try {
      board = parseBoard(stored[STORAGE_KEYS.board]);
    } catch (error) {
      boardFailed = true;
      errors.push(describe(error, "board"));
      await keepUnreadableBoard(area, stored[STORAGE_KEYS.board]);
    }
  }

  // Never overwrite unreadable data: only persist when everything parsed.
  if ((meta === undefined || schema < SCHEMA_VERSION) && errors.length === 0) {
    try {
      await saveState(area, settings, board);
    } catch {
      errors.push(t("errorCouldNotPersist"));
    }
  }

  return { settings, board, errors, boardFailed };
}

export async function saveState(area: StorageArea, settings: Settings, board: Board): Promise<void> {
  await area.set({
    [STORAGE_KEYS.meta]: { schema: SCHEMA_VERSION },
    [STORAGE_KEYS.settings]: storable(settings),
    [STORAGE_KEYS.board]: storable(board),
  });
}

export async function saveSettings(area: StorageArea, settings: Settings): Promise<void> {
  await area.set({ [STORAGE_KEYS.meta]: { schema: SCHEMA_VERSION }, [STORAGE_KEYS.settings]: storable(settings) });
}

export async function saveBoard(area: StorageArea, board: Board): Promise<void> {
  await area.set({ [STORAGE_KEYS.meta]: { schema: SCHEMA_VERSION }, [STORAGE_KEYS.board]: storable(board) });
}

/** Svelte state values are Proxies, which structured clone (and so extension storage) rejects. */
function storable<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function clearState(area: StorageArea): Promise<void> {
  await area.remove(Object.values(STORAGE_KEYS));
}

/** Keeps a copy of an unreadable board so a later save cannot be its only fate. */
async function keepUnreadableBoard(area: StorageArea, raw: unknown): Promise<void> {
  if (raw === undefined) return;
  try {
    await area.set({ [STORAGE_KEYS.boardRecovery]: raw });
  } catch {
    // The board key still holds the value; the copy is best effort.
  }
}

function describe(error: unknown, part: "settings" | "board"): string {
  if (error instanceof Error) {
    return t(part === "settings" ? "errorSettingsRead" : "errorBoardRead", [error.message]);
  }
  return t(part === "settings" ? "errorSettingsUnreadable" : "errorBoardUnreadable");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
