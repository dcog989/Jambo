import { t } from "../i18n";
import { type Board, defaultSettings, type Profiles, SCHEMA_VERSION, type Settings } from "../model/types";
import { parseBoard, parseProfiles, parseSettings } from "../model/validate";
import { isRecord } from "../model/value";
import { logger } from "../platform/log";
import type { StorageArea } from "./area";

export const STORAGE_KEYS = {
  meta: "meta",
  settings: "settings",
  board: "board",
  boardRecovery: "boardRecovery",
  profiles: "profiles",
} as const;

const LOADED_KEYS: string[] = [STORAGE_KEYS.meta, STORAGE_KEYS.settings, STORAGE_KEYS.board];

/**
 * Firefox can reject the first storage.local read after start-up while it opens the
 * IndexedDB behind it; retrying beats telling the user their data is unreadable.
 */
const READ_RETRY_DELAYS_MS = [250, 1000];

export interface LoadedState {
  settings: Settings;
  board: Board;
  errors: string[];
  boardFailed: boolean;
  /** The store held no data, so this is a fresh install. */
  firstRun: boolean;
}

/**
 * Areas whose data could not be read or was written by a newer schema. Saving
 * over data we could not understand would destroy it, so writes stay off until
 * an explicit reset.
 */
const blockedAreas = new WeakSet<StorageArea>();

export async function loadState(area: StorageArea): Promise<LoadedState> {
  blockedAreas.delete(area);

  let stored: Record<string, unknown>;
  try {
    stored = await readStored(area);
  } catch (error) {
    blockedAreas.add(area);
    logger.warn("storage", "could not read the stored data", error);
    return {
      settings: defaultSettings(),
      board: { groups: [] },
      // Nothing was overwritten, so the fix is a reload, not a recovery download.
      errors: [t("errorStorageUnavailable")],
      boardFailed: false,
      firstRun: false,
    };
  }

  const errors: string[] = [];

  const meta = stored[STORAGE_KEYS.meta];
  let schema: number = SCHEMA_VERSION;
  if (isRecord(meta) && typeof meta.schema === "number" && Number.isInteger(meta.schema)) {
    schema = meta.schema;
  }

  if (schema > SCHEMA_VERSION) {
    blockedAreas.add(area);
    errors.push(t("errorStoredSchema", [String(schema), String(SCHEMA_VERSION)]));
    await keepUnreadableBoard(area, stored[STORAGE_KEYS.board]);
    return { settings: defaultSettings(), board: { groups: [] }, errors, boardFailed: true, firstRun: false };
  }

  let settings = defaultSettings();
  if (stored[STORAGE_KEYS.settings] !== undefined) {
    try {
      settings = parseSettings(stored[STORAGE_KEYS.settings]);
    } catch (error) {
      errors.push(describe(error, "settings"));
    }
  }

  let board: Board = { groups: [] };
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
  const firstRun = meta === undefined && errors.length === 0;
  if (firstRun) {
    try {
      await saveState(area, settings, board);
    } catch {
      errors.push(t("errorCouldNotPersist"));
    }
  }

  return { settings, board, errors, boardFailed, firstRun };
}

/** A write while the store holds data this build could not read would destroy it. */
class StorageBlockedError extends Error {
  constructor() {
    super(t("errorStorageBlocked"));
    this.name = "StorageBlockedError";
  }
}

/** A skipped write must reach the caller: silence reads as success. */
function assertWritable(area: StorageArea): void {
  if (blockedAreas.has(area)) throw new StorageBlockedError();
}

export async function saveState(
  area: StorageArea,
  settings: Settings,
  board: Board,
  profiles?: Profiles,
): Promise<void> {
  assertWritable(area);
  const state: Record<string, unknown> = {
    [STORAGE_KEYS.meta]: { schema: SCHEMA_VERSION },
    [STORAGE_KEYS.settings]: storable(settings),
    [STORAGE_KEYS.board]: storable(board),
  };
  if (profiles !== undefined) state[STORAGE_KEYS.profiles] = storable(profiles);
  await area.set(state);
}

export async function saveSettings(area: StorageArea, settings: Settings): Promise<void> {
  assertWritable(area);
  await area.set({ [STORAGE_KEYS.meta]: { schema: SCHEMA_VERSION }, [STORAGE_KEYS.settings]: storable(settings) });
}

export async function saveBoard(area: StorageArea, board: Board): Promise<void> {
  assertWritable(area);
  await area.set({ [STORAGE_KEYS.meta]: { schema: SCHEMA_VERSION }, [STORAGE_KEYS.board]: storable(board) });
}

export async function loadProfiles(area: StorageArea): Promise<Profiles> {
  const stored = await area.get([STORAGE_KEYS.profiles]);
  return parseProfiles(stored[STORAGE_KEYS.profiles]);
}

export async function saveProfiles(area: StorageArea, profiles: Profiles): Promise<void> {
  assertWritable(area);
  await area.set({ [STORAGE_KEYS.profiles]: storable(profiles) });
}

/** Svelte state values are Proxies, which structured clone (and so extension storage) rejects. */
function storable<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function clearState(area: StorageArea): Promise<void> {
  await area.remove(Object.values(STORAGE_KEYS));
  // Unblock only once the data the block protects is gone, or a failed erase lets a save overwrite it.
  blockedAreas.delete(area);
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

const READ_ERRORS = {
  settings: ["errorSettingsRead", "errorSettingsUnreadable"],
  board: ["errorBoardRead", "errorBoardUnreadable"],
} as const;

function describe(error: unknown, part: keyof typeof READ_ERRORS): string {
  const [read, unreadable] = READ_ERRORS[part];
  return error instanceof Error ? t(read, [error.message]) : t(unreadable);
}

/** Reads the stored state, retrying a failure that only Firefox's start-up storage can explain. */
async function readStored(area: StorageArea): Promise<Record<string, unknown>> {
  const delays = [...READ_RETRY_DELAYS_MS];
  for (;;) {
    try {
      return await area.get(LOADED_KEYS);
    } catch (error) {
      const delay = delays.shift();
      if (delay === undefined) throw error;
      logger.warn("storage", "retrying the stored data read", error);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
