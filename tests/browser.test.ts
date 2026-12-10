import { afterEach, describe, expect, it } from "bun:test";
import { DAILY_ORIGINS } from "../src/bg/daily";
import { defaultSettings } from "../src/model/types";
import { releaseUnusedAccess, requestDailyAccess } from "../src/platform/browser";

interface PermissionRequest {
  origins?: string[];
}

const requests: PermissionRequest[] = [];
const removals: PermissionRequest[] = [];

function stubBrowser(request: (permissions: PermissionRequest) => Promise<boolean> = async () => true) {
  (globalThis as { browser?: unknown }).browser = {
    permissions: {
      request,
      remove: async (permissions: PermissionRequest) => {
        removals.push(permissions);
        return true;
      },
      contains: async () => true,
      getAll: async () => ({ origins: [] }),
    },
  };
}

afterEach(() => {
  delete (globalThis as { browser?: unknown }).browser;
  requests.length = 0;
  removals.length = 0;
});

describe("requestDailyAccess", () => {
  it("asks for the selected service's hosts", async () => {
    stubBrowser(async (permissions) => {
      requests.push(permissions);
      return true;
    });

    expect(await requestDailyAccess("bing")).toBe(true);
    expect(await requestDailyAccess("wikimedia")).toBe(true);
    expect(requests).toEqual([{ origins: DAILY_ORIGINS.bing }, { origins: DAILY_ORIGINS.wikimedia }]);
  });

  it("reports a declined prompt", async () => {
    stubBrowser(async () => false);
    expect(await requestDailyAccess("nasa")).toBe(false);
  });
});

describe("releaseUnusedAccess", () => {
  it("releases a host only the replaced profile used", async () => {
    stubBrowser();
    const settings = defaultSettings();
    const replaced = defaultSettings();
    replaced.background = { type: "image", source: "bing" };

    await releaseUnusedAccess(settings, settings, {}, { 1: replaced });

    expect(removals).toEqual([{ origins: DAILY_ORIGINS.bing }]);
  });

  it("keeps a host the new settings still use", async () => {
    stubBrowser();
    const settings = defaultSettings();
    settings.background = { type: "image", source: "bing" };
    const replaced = defaultSettings();
    replaced.background = { type: "image", source: "bing" };

    await releaseUnusedAccess(settings, settings, {}, { 1: replaced });

    expect(removals).toEqual([]);
  });
});
