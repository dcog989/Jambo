import { afterEach, describe, expect, it } from "bun:test";
import { DAILY_ORIGINS } from "../src/bg/daily";
import { defaultSettings } from "../src/model/types";
import {
  hasIconAccess,
  releaseIconAccess,
  releaseUnusedAccess,
  releaseWeatherAccess,
  requestDailyAccess,
  requestIconAccess,
  requestSettingsAccess,
  requestWeatherAccess,
} from "../src/platform/browser";
import { browserApi } from "../src/platform/browser-api";

interface PermissionRequest {
  origins?: string[];
  data_collection?: string[];
  permissions?: string[];
}

interface StubOptions {
  firefox?: boolean;
  granted?: { origins?: string[]; data_collection?: string[] };
}

const requests: PermissionRequest[] = [];
const removals: PermissionRequest[] = [];

function stubBrowser(
  request: (permissions: PermissionRequest) => Promise<boolean> = async () => true,
  { firefox = true, granted = { origins: [] } }: StubOptions = {},
) {
  (globalThis as { browser?: unknown }).browser = {
    runtime: firefox ? { getBrowserInfo: async () => ({ name: "Firefox" }) } : {},
    permissions: {
      request,
      remove: async (permissions: PermissionRequest) => {
        removals.push(permissions);
        return true;
      },
      contains: async () => true,
      getAll: async () => granted,
    },
  };
}

afterEach(() => {
  delete (globalThis as { browser?: unknown }).browser;
  delete (globalThis as { chrome?: unknown }).chrome;
  requests.length = 0;
  removals.length = 0;
});

describe("browserApi", () => {
  it("uses browser when present and falls back to chrome", () => {
    (globalThis as { chrome?: unknown }).chrome = { marker: "chrome" };
    expect(browserApi<{ marker: string }>()?.marker).toBe("chrome");

    (globalThis as { browser?: unknown }).browser = { marker: "browser" };
    expect(browserApi<{ marker: string }>()?.marker).toBe("browser");
  });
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
    expect(await requestDailyAccess("earth")).toBe(false);
  });
});

describe("requestSettingsAccess", () => {
  it("asks for every needed host in one request", async () => {
    stubBrowser(async (permissions) => {
      requests.push(permissions);
      return true;
    });
    const settings = defaultSettings();
    settings.background = { type: "image", source: "bing" };
    settings.weather.latitude = 51.5;
    settings.weather.longitude = -0.1;

    expect(await requestSettingsAccess(settings, true)).toBe(true);
    const request = requests[0];
    expect(requests).toHaveLength(1);
    expect(request?.origins).toEqual(
      expect.arrayContaining([
        ...DAILY_ORIGINS.bing,
        "https://api.open-meteo.com/*",
        "https://geocoding-api.open-meteo.com/*",
        "https://icons.duckduckgo.com/*",
      ]),
    );
    expect(request?.data_collection).toEqual(["browsingActivity"]);
  });

  it("asks for nothing when the settings need no host", async () => {
    stubBrowser();
    expect(await requestSettingsAccess(defaultSettings())).toBe(true);
    expect(requests).toEqual([]);
  });

  it("adds the air-quality host when the reading is shown", async () => {
    stubBrowser(async (permissions) => {
      requests.push(permissions);
      return true;
    });
    const settings = defaultSettings();
    settings.weather.latitude = 51.5;
    settings.weather.longitude = -0.1;
    settings.weather.showAirQuality = true;

    expect(await requestSettingsAccess(settings)).toBe(true);
    expect(requests[0]?.origins).toEqual(expect.arrayContaining(["https://air-quality-api.open-meteo.com/*"]));
  });

  it("reports a declined prompt", async () => {
    stubBrowser(async () => false);
    expect(await requestSettingsAccess(defaultSettings(), true)).toBe(false);
  });
});

describe("requestWeatherAccess", () => {
  it("adds the air-quality host only when asked", async () => {
    stubBrowser(async (permissions) => {
      requests.push(permissions);
      return true;
    });

    await requestWeatherAccess();
    await requestWeatherAccess(true);

    expect(requests[0]?.origins).not.toContain("https://air-quality-api.open-meteo.com/*");
    expect(requests[1]?.origins).toContain("https://air-quality-api.open-meteo.com/*");
  });
});

describe("releaseIconAccess", () => {
  it("removes the browsing-activity consent and every icon host", async () => {
    stubBrowser();
    await releaseIconAccess();

    expect(removals).toHaveLength(1);
    expect(removals[0]?.data_collection).toEqual(["browsingActivity"]);
    expect(removals[0]?.origins).toEqual(
      expect.arrayContaining([
        "https://icons.duckduckgo.com/*",
        "https://www.google.com/*",
        "https://*.gstatic.com/*",
        "https://github.githubassets.com/*",
      ]),
    );
  });
});

describe("Chrome permissions", () => {
  it("requests icon hosts without the Firefox data-collection permission", async () => {
    stubBrowser(
      async (permissions) => {
        requests.push(permissions);
        return true;
      },
      { firefox: false },
    );

    expect(await requestIconAccess()).toBe(true);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.data_collection).toBeUndefined();
    expect(requests[0]?.origins).toContain("https://icons.duckduckgo.com/*");
  });

  it("reads icon access from granted hosts alone", async () => {
    stubBrowser(undefined, { firefox: false, granted: { origins: ["https://icons.duckduckgo.com/*"] } });
    expect(await hasIconAccess()).toBe(true);
  });

  it("releases icon hosts without data_collection", async () => {
    stubBrowser(undefined, { firefox: false });
    await releaseIconAccess();
    expect(removals[0]?.data_collection).toBeUndefined();
    expect(removals[0]?.origins).toContain("https://icons.duckduckgo.com/*");
  });

  it("requests settings access without data_collection for icons", async () => {
    stubBrowser(
      async (permissions) => {
        requests.push(permissions);
        return true;
      },
      { firefox: false },
    );

    expect(await requestSettingsAccess(defaultSettings(), true)).toBe(true);
    expect(requests[0]?.data_collection).toBeUndefined();
    expect(requests[0]?.origins).toContain("https://icons.duckduckgo.com/*");
  });
});

describe("releaseWeatherAccess", () => {
  it("removes the Open-Meteo hosts", async () => {
    stubBrowser();
    await releaseWeatherAccess();

    expect(removals).toEqual([
      {
        origins: [
          "https://api.open-meteo.com/*",
          "https://geocoding-api.open-meteo.com/*",
          "https://air-quality-api.open-meteo.com/*",
        ],
      },
    ]);
  });
});

describe("releaseUnusedAccess", () => {
  it("keeps an image service host after switching providers", async () => {
    stubBrowser();
    const previous = defaultSettings();
    previous.background = { type: "image", source: "bing" };
    const next = defaultSettings();
    next.background = { type: "image", source: "earth" };

    await releaseUnusedAccess(previous, next);

    expect(removals).toEqual([]);
  });

  it("keeps an image service host only the replaced profile used", async () => {
    stubBrowser();
    const settings = defaultSettings();
    const replaced = defaultSettings();
    replaced.background = { type: "image", source: "bing" };

    await releaseUnusedAccess(settings, settings, {}, { 1: { settings: replaced } });

    expect(removals).toEqual([]);
  });

  it("releases a weather host only the replaced profile used", async () => {
    stubBrowser();
    const settings = defaultSettings();
    const replaced = defaultSettings();
    replaced.weather.latitude = 51.5;
    replaced.weather.longitude = -0.1;

    await releaseUnusedAccess(settings, settings, {}, { 1: { settings: replaced } });

    expect(removals).toEqual([{ origins: ["https://api.open-meteo.com/*", "https://geocoding-api.open-meteo.com/*"] }]);
  });

  it("releases the air-quality host with the weather hosts", async () => {
    stubBrowser();
    const previous = defaultSettings();
    previous.weather.latitude = 51.5;
    previous.weather.longitude = -0.1;
    previous.weather.showAirQuality = true;

    await releaseUnusedAccess(previous, defaultSettings());

    expect(removals[0]?.origins).toEqual(expect.arrayContaining(["https://air-quality-api.open-meteo.com/*"]));
  });

  it("keeps a host the new settings still use", async () => {
    stubBrowser();
    const settings = defaultSettings();
    settings.background = { type: "image", source: "bing" };
    const replaced = defaultSettings();
    replaced.background = { type: "image", source: "bing" };

    await releaseUnusedAccess(settings, settings, {}, { 1: { settings: replaced } });

    expect(removals).toEqual([]);
  });
});
