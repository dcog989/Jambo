import { describe, expect, it } from "bun:test";
import { defaultSettings, emptyBoard, SCHEMA_VERSION } from "../src/model/types";
import { parseBoard } from "../src/model/validate";
import { MemoryStorage } from "../src/platform/memory";
import {
  clearState,
  loadProfiles,
  loadState,
  STORAGE_KEYS,
  saveBoard,
  saveProfiles,
  saveSettings,
  saveState,
} from "../src/storage/state";

describe("storage", () => {
  it("persists defaults on first load", async () => {
    const area = new MemoryStorage();
    const loaded = await loadState(area);
    const stored = await area.get([STORAGE_KEYS.meta, STORAGE_KEYS.board]);

    expect(loaded.errors).toEqual([]);
    expect(loaded.firstRun).toBe(true);
    expect(stored[STORAGE_KEYS.meta]).toEqual({ schema: SCHEMA_VERSION });
    expect(stored[STORAGE_KEYS.board]).toEqual(emptyBoard());
  });

  it("round-trips settings and board", async () => {
    const area = new MemoryStorage();
    const settings = defaultSettings();
    settings.clock.seconds = "tick";
    const board = parseBoard({
      groups: [
        {
          id: "c1",
          name: "Docs",
          links: [{ id: "l1", title: "Jambo", href: "https://example.com" }],
        },
      ],
    });

    await saveState(area, settings, board);
    const loaded = await loadState(area);

    expect(loaded.errors).toEqual([]);
    expect(loaded.firstRun).toBe(false);
    expect(loaded.settings.clock.seconds).toBe("tick");
    expect(loaded.board).toEqual(board);
  });

  it("saves and loads numbered profiles with their boards", async () => {
    const area = new MemoryStorage();
    const one = defaultSettings();
    one.clock.seconds = "tick";
    const board = emptyBoard();
    await saveProfiles(area, { 1: { settings: one, board }, 3: { settings: defaultSettings() } });

    const profiles = await loadProfiles(area);

    expect(profiles[1]?.settings.clock.seconds).toBe("tick");
    expect(profiles[1]?.board).toEqual(board);
    expect(profiles[2]).toBeUndefined();
    expect(profiles[3]).toEqual({ settings: defaultSettings() });
  });

  it("saves restored profiles in the same write as the state", async () => {
    const area = new MemoryStorage();
    const profile = defaultSettings();
    profile.clock.seconds = "sweep";

    await saveState(area, defaultSettings(), emptyBoard(), { 2: { settings: profile } });

    expect((await loadProfiles(area))[2]?.settings.clock.seconds).toBe("sweep");
  });

  it("skips a profile that is not an object and upgrades a legacy settings snapshot", async () => {
    const area = new MemoryStorage();
    await area.set({ [STORAGE_KEYS.profiles]: { 1: "nope", 2: defaultSettings() } });

    const profiles = await loadProfiles(area);

    expect(profiles[1]).toBeUndefined();
    expect(profiles[2]).toEqual({ settings: defaultSettings() });
  });

  it("saves proxied state from the UI", async () => {
    const area = new MemoryStorage();
    const settings = new Proxy(defaultSettings(), {});
    const board = new Proxy(emptyBoard(), {});

    await saveState(area, settings, board);

    const stored = await area.get([STORAGE_KEYS.settings, STORAGE_KEYS.board]);
    expect(stored[STORAGE_KEYS.settings]).toEqual(defaultSettings());
    expect(stored[STORAGE_KEYS.board]).toEqual(emptyBoard());
  });

  it("keeps settings when the board is corrupt", async () => {
    const area = new MemoryStorage();
    const settings = defaultSettings();
    settings.iconSize = 4;
    await saveSettings(area, settings);
    await area.set({ [STORAGE_KEYS.board]: { groups: "nope" } });

    const loaded = await loadState(area);
    const stored = await area.get([STORAGE_KEYS.board, STORAGE_KEYS.boardRecovery]);

    expect(loaded.settings.iconSize).toBe(4);
    expect(loaded.board.groups).toEqual([]);
    expect(loaded.boardFailed).toBe(true);
    expect(loaded.errors).toHaveLength(1);
    expect(stored[STORAGE_KEYS.board]).toEqual({ groups: "nope" });
    expect(stored[STORAGE_KEYS.boardRecovery]).toEqual({ groups: "nope" });
  });

  it("refuses to read or overwrite a newer schema", async () => {
    const area = new MemoryStorage();
    await area.set({
      [STORAGE_KEYS.meta]: { schema: 99 },
      [STORAGE_KEYS.settings]: { iconSize: 4 },
    });

    const loaded = await loadState(area);
    await expect(saveSettings(area, defaultSettings())).rejects.toThrow();
    await expect(saveBoard(area, emptyBoard())).rejects.toThrow();

    expect(loaded.errors[0]).toContain("schema 99");
    expect(loaded.boardFailed).toBe(true);
    expect(loaded.settings.iconSize).toBe(2);

    const stored = await area.get([STORAGE_KEYS.meta, STORAGE_KEYS.settings]);
    expect(stored[STORAGE_KEYS.meta]).toEqual({ schema: 99 });
    expect(stored[STORAGE_KEYS.settings]).toEqual({ iconSize: 4 });

    await clearState(area);
    await saveBoard(area, emptyBoard());
    expect((await area.get([STORAGE_KEYS.meta]))[STORAGE_KEYS.meta]).toEqual({ schema: SCHEMA_VERSION });
  });

  it("blocks saves after a read keeps failing", async () => {
    class UnreadableStorage extends MemoryStorage {
      writes = 0;

      async get(): Promise<Record<string, unknown>> {
        throw new Error("An unexpected error occurred");
      }

      async set(): Promise<void> {
        this.writes += 1;
      }
    }

    const area = new UnreadableStorage();
    const loaded = await loadState(area);
    await expect(saveSettings(area, defaultSettings())).rejects.toThrow();
    await expect(saveState(area, defaultSettings(), emptyBoard())).rejects.toThrow();

    expect(loaded.errors).toEqual(["stored data could not be read; reload the page"]);
    // Nothing was overwritten, so no recovery copy is offered.
    expect(loaded.boardFailed).toBe(false);
    expect(area.writes).toBe(0);
  });

  it("retries a transient read failure instead of blocking saves", async () => {
    class FlakyStorage extends MemoryStorage {
      reads = 0;

      async get(keys: string[]): Promise<Record<string, unknown>> {
        this.reads += 1;
        if (this.reads === 1) throw new Error("An unexpected error occurred");
        return super.get(keys);
      }
    }

    const area = new FlakyStorage();
    const settings = defaultSettings();
    settings.iconSize = 4;
    await saveSettings(area, settings);

    const loaded = await loadState(area);

    expect(loaded.errors).toEqual([]);
    expect(loaded.boardFailed).toBe(false);
    expect(loaded.settings.iconSize).toBe(4);
    await expect(saveBoard(area, emptyBoard())).resolves.toBeUndefined();
  });

  it("writes the schema with a board save", async () => {
    const area = new MemoryStorage();
    await saveBoard(area, emptyBoard());
    expect((await area.get([STORAGE_KEYS.meta]))[STORAGE_KEYS.meta]).toEqual({ schema: SCHEMA_VERSION });
  });
});
