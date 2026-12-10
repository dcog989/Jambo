import { beforeEach, describe, expect, it } from "bun:test";
import { cachedIcon, pruneIcons, putIcon } from "../src/storage/icons";
import { putWallpaper } from "../src/storage/wallpapers";

class FakeRequest {
  result: unknown = undefined;
  error: Error | null = null;
  onsuccess: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onupgradeneeded: (() => void) | null = null;
  onblocked: (() => void) | null = null;
}

class FakeTransaction {
  oncomplete: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  error: Error | null = null;
  request = new FakeRequest();
  /** Keys passed to delete, in order. */
  deleted: string[] = [];

  objectStore() {
    return {
      put: () => this.request,
      get: () => this.request,
      delete: (key: IDBValidKey) => {
        this.deleted.push(String(key));
        return this.request;
      },
      clear: () => this.request,
      getAllKeys: () => this.request,
      count: () => this.request,
    };
  }
}

class FakeDatabase {
  onversionchange: (() => void) | null = null;
  transactions: FakeTransaction[] = [];

  close(): void {}

  transaction() {
    const transaction = new FakeTransaction();
    this.transactions.push(transaction);
    return transaction;
  }
}

/** Lets the awaited open and transaction callbacks run. */
async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

let opened: FakeDatabase | undefined;
let opens: FakeRequest[] = [];

/** Drops the connection the module caches, then installs a fresh fake for the next open. */
function installFake(): void {
  opened?.onversionchange?.();
  opened = undefined;
  opens = [];
  (globalThis as { indexedDB?: unknown }).indexedDB = {
    open: () => {
      const request = new FakeRequest();
      opens.push(request);
      return request;
    },
  };
}

/** Answers the pending open with a fresh connection. */
async function connect(): Promise<FakeDatabase> {
  const database = new FakeDatabase();
  const request = opens[opens.length - 1];
  if (!request) throw new Error("no pending open");
  request.result = database;
  request.onsuccess?.();
  await flush();
  opened = database;
  return database;
}

const record = { id: "wallpaper", blob: new Blob(["image"]), fetchedAt: 1 };

beforeEach(installFake);

describe("wallpaper storage", () => {
  it("retries a blocked open and resolves on the transaction, not the request", async () => {
    const blocked = putWallpaper(record);
    const request = opens[0];
    if (!request) throw new Error("no pending open");
    request.error = new Error("blocked");
    request.onblocked?.();
    await expect(blocked).rejects.toThrow("blocked");
    expect(opens).toHaveLength(1);

    const saved = putWallpaper(record);
    expect(opens).toHaveLength(2);
    const database = await connect();

    const transaction = database.transactions[0];
    let settled = false;
    void saved.then(() => {
      settled = true;
    });
    transaction.request.result = 7;
    transaction.request.onsuccess?.();
    await flush();
    expect(settled).toBe(false);

    transaction.oncomplete?.();
    await expect(saved).resolves.toBe(7);

    const aborted = putWallpaper(record);
    await flush();
    const aborting = database.transactions[1];
    aborting.error = new Error("aborted");
    aborting.onabort?.();
    await expect(aborted).rejects.toThrow("aborted");
  });
});

describe("icon storage", () => {
  it("prunes cached icons the board no longer uses", async () => {
    const keeping = "https://site.test/keep.ico";
    const saved = putIcon({ url: keeping, blob: new Blob(["keep"]) });
    const database = await connect();
    database.transactions[0].oncomplete?.();
    await saved;
    expect(cachedIcon(keeping)).toBeDefined();

    const pruning = pruneIcons(new Set([keeping]));
    await flush();
    const scan = database.transactions[1];
    scan.request.result = [keeping, "https://site.test/gone.ico"];
    scan.oncomplete?.();
    await flush();

    const write = database.transactions[2];
    expect(write.deleted).toEqual(["https://site.test/gone.ico"]);
    write.oncomplete?.();
    await expect(pruning).resolves.toBeUndefined();
    expect(cachedIcon(keeping)).toBeDefined();
  });
});
