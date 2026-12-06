import { describe, expect, it } from "bun:test";
import { defaultSettings, emptyBoard, SCHEMA_VERSION } from "../src/model/types";
import { parseBoard } from "../src/model/validate";
import type { StorageArea } from "../src/storage/area";
import { loadState, STORAGE_KEYS, saveBoard, saveSettings, saveState } from "../src/storage/state";

class MemoryArea implements StorageArea {
  readonly values = new Map<string, unknown>();

  async get(keys: string[]): Promise<Record<string, unknown>> {
    const result: Record<string, unknown> = {};
    for (const key of keys) {
      if (this.values.has(key)) result[key] = structuredClone(this.values.get(key));
    }
    return result;
  }

  async set(items: Record<string, unknown>): Promise<void> {
    for (const [key, value] of Object.entries(items)) this.values.set(key, structuredClone(value));
  }

  async remove(keys: string[]): Promise<void> {
    for (const key of keys) this.values.delete(key);
  }
}

describe("storage", () => {
  it("persists defaults on first load", async () => {
    const area = new MemoryArea();
    const loaded = await loadState(area);

    expect(loaded.errors).toEqual([]);
    expect(area.values.get(STORAGE_KEYS.meta)).toEqual({ schema: SCHEMA_VERSION });
    expect(area.values.get(STORAGE_KEYS.board)).toEqual(emptyBoard());
  });

  it("treats a schema 1 zero reveal as fully visible", async () => {
    const area = new MemoryArea();
    await area.set({
      [STORAGE_KEYS.meta]: { schema: 1 },
      [STORAGE_KEYS.settings]: { reveal: { categories: 0, links: 0.4 } },
    });

    const loaded = await loadState(area);

    expect(loaded.errors).toEqual([]);
    expect(loaded.settings.reveal.groups).toBe(1);
    expect(loaded.settings.reveal.links).toBe(0.4);
  });

  it("rewrites a schema 3 category board as groups", async () => {
    const area = new MemoryArea();
    await area.set({
      [STORAGE_KEYS.meta]: { schema: 3 },
      [STORAGE_KEYS.board]: { categories: [{ id: "g1", name: "Docs", links: [] }] },
    });

    const loaded = await loadState(area);

    expect(loaded.errors).toEqual([]);
    expect(loaded.board.groups[0]?.name).toBe("Docs");
    const saved = area.values.get(STORAGE_KEYS.board) as Record<string, unknown>;
    expect(saved.groups).toHaveLength(1);
    expect(saved.categories).toBeUndefined();
  });

  it("round-trips settings and board", async () => {
    const area = new MemoryArea();
    const settings = defaultSettings();
    settings.clock.seconds = true;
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
    expect(loaded.settings.clock.seconds).toBe(true);
    expect(loaded.board).toEqual(board);
  });

  it("saves proxied state from the UI", async () => {
    const area = new MemoryArea();
    const settings = new Proxy(defaultSettings(), {});
    const board = new Proxy(emptyBoard(), {});

    await saveState(area, settings, board);

    expect(area.values.get(STORAGE_KEYS.settings)).toEqual(defaultSettings());
    expect(area.values.get(STORAGE_KEYS.board)).toEqual(emptyBoard());
  });

  it("keeps settings when the board is corrupt", async () => {
    const area = new MemoryArea();
    const settings = defaultSettings();
    settings.iconSize = 4;
    await saveSettings(area, settings);
    await area.set({ [STORAGE_KEYS.board]: { groups: "nope" } });

    const loaded = await loadState(area);

    expect(loaded.settings.iconSize).toBe(4);
    expect(loaded.board.groups).toEqual([]);
    expect(loaded.boardFailed).toBe(true);
    expect(loaded.errors).toHaveLength(1);
    expect(area.values.get(STORAGE_KEYS.board)).toEqual({ groups: "nope" });
    expect(area.values.get(STORAGE_KEYS.boardRecovery)).toEqual({ groups: "nope" });
  });

  it("refuses to read a newer schema", async () => {
    const area = new MemoryArea();
    await area.set({
      [STORAGE_KEYS.meta]: { schema: 99 },
      [STORAGE_KEYS.settings]: { iconSize: 4 },
    });

    const loaded = await loadState(area);

    expect(loaded.errors[0]).toContain("schema 99");
    expect(loaded.boardFailed).toBe(true);
    expect(loaded.settings.iconSize).toBe(2);
    expect(area.values.get(STORAGE_KEYS.settings)).toEqual({ iconSize: 4 });
  });

  it("writes the schema with a board save", async () => {
    const area = new MemoryArea();
    await saveBoard(area, emptyBoard());
    expect(area.values.get(STORAGE_KEYS.meta)).toEqual({ schema: SCHEMA_VERSION });
  });
});
