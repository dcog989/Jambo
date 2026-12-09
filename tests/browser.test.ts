import { afterEach, describe, expect, it } from "bun:test";
import { DAILY_ORIGINS } from "../src/bg/daily";
import { requestDailyAccess } from "../src/platform/browser";

interface PermissionRequest {
  origins?: string[];
}

const requests: PermissionRequest[] = [];

function stubBrowser(request: (permissions: PermissionRequest) => Promise<boolean>) {
  (globalThis as { browser?: unknown }).browser = {
    permissions: {
      request,
      remove: async () => true,
      contains: async () => true,
      getAll: async () => ({ origins: [] }),
    },
  };
}

afterEach(() => {
  delete (globalThis as { browser?: unknown }).browser;
  requests.length = 0;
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
