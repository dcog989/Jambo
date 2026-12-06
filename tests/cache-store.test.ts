import { describe, expect, it } from "bun:test";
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

  objectStore() {
    return {
      put: () => this.request,
      get: () => this.request,
      delete: () => this.request,
      clear: () => this.request,
    };
  }
}

class FakeDatabase {
  onversionchange: (() => void) | null = null;
  transactions: FakeTransaction[] = [];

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

const record = { id: "wallpaper", source: "local" as const, blob: new Blob(["image"]), fetchedAt: 1 };

describe("wallpaper storage", () => {
  it("retries a blocked open and resolves on the transaction, not the request", async () => {
    const opens: FakeRequest[] = [];
    const database = new FakeDatabase();
    (globalThis as { indexedDB?: unknown }).indexedDB = {
      open: () => {
        const request = new FakeRequest();
        opens.push(request);
        return request;
      },
    };

    const blocked = putWallpaper(record);
    opens[0].error = new Error("blocked");
    opens[0].onblocked?.();
    await expect(blocked).rejects.toThrow("blocked");
    expect(opens).toHaveLength(1);

    const saved = putWallpaper(record);
    expect(opens).toHaveLength(2);
    opens[1].result = database;
    opens[1].onsuccess?.();
    await flush();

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
