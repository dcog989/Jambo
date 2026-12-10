import { afterAll, beforeEach, describe, expect, it } from "bun:test";
import type { Board } from "../src/model/types";

// The session is a rune class; stand in for $state before it loads.
(globalThis as Record<string, unknown>).$state = <T>(value: T): T => value;

interface PendingWrite {
  resolve: () => void;
  reject: (error: Error) => void;
}

const writes: PendingWrite[] = [];
let holdWrites = false;
let readGate: Promise<void> | undefined;
let listener: ((changes: Record<string, { newValue?: unknown }>, areaName: string) => void) | undefined;

const area = {
  get: async (): Promise<Record<string, unknown>> => {
    await readGate;
    return {};
  },
  set: (): Promise<void> => {
    if (!holdWrites) return Promise.resolve();
    return new Promise<void>((resolve, reject) => writes.push({ resolve, reject }));
  },
  remove: async (): Promise<void> => {},
};

(globalThis as Record<string, unknown>).browser = {
  storage: {
    local: area,
    onChanged: {
      addListener(next: typeof listener): void {
        listener = next;
      },
      removeListener(): void {
        listener = undefined;
      },
    },
  },
};

const { Session } = await import("../src/app/session.svelte");

// Other test files in the same process must see no extension API.
afterAll(() => {
  delete (globalThis as Record<string, unknown>).browser;
});

function board(name: string): Board {
  return { groups: [{ id: "g1", name, links: [] }] };
}

function tick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("Session", () => {
  beforeEach(() => {
    writes.length = 0;
    holdWrites = false;
    readGate = undefined;
    listener = undefined;
  });

  it("restores the old board when the save fails and it is still current", async () => {
    const session = new Session(null);
    const before = session.board;
    holdWrites = true;

    const saving = session.update(board("Changed"), { report: false });
    writes[0].reject(new Error("quota"));

    await expect(saving).resolves.toBe(false);
    expect(session.board).toBe(before);
  });

  it("keeps a newer board when an earlier save fails", async () => {
    const session = new Session(null);
    const first = board("First");
    const second = board("Second");
    holdWrites = true;

    const savingFirst = session.update(first, { report: false });
    const savingSecond = session.update(second, { report: false });
    writes[1].resolve();
    await expect(savingSecond).resolves.toBe(true);
    writes[0].reject(new Error("quota"));

    await expect(savingFirst).resolves.toBe(false);
    expect(session.board).toBe(second);
  });

  it("adopts a board written by another tab during the first read", async () => {
    let releaseRead = (): void => {};
    readGate = new Promise<void>((resolve) => {
      releaseRead = resolve;
    });

    const session = new Session(null);
    session.start();
    const pushed = board("Other tab");
    listener?.({ board: { newValue: pushed } }, "local");
    releaseRead();
    await tick();

    expect(session.board).toEqual(pushed);
  });
});
