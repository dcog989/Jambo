import { describe, expect, it } from "bun:test";
import { visibleLinks } from "../src/model/sort";
import {
  BEDTIME_LAST_MINUTE,
  DEFAULT_ACCENT,
  DEFAULT_UI_COLOR,
  defaultSettings,
  GROUP_WIDTH_MAX,
  HOURLY_HOURS,
  ICON_COLUMNS_MAX,
  QUOTE_SOURCES,
  SCHEMA_VERSION,
  WALLPAPER_BLUR_MAX,
  WIDGET_SIZE_MAX,
  WIDGET_SIZE_MIN,
} from "../src/model/types";
import { parseBackup, parseBoard, parseLink, parseSettings } from "../src/model/validate";

describe("parseLink", () => {
  it("normalises the href and derives a title", () => {
    const link = parseLink({ href: "HTTPS://Example.COM" });
    expect(link.href).toBe("https://example.com/");
    expect(link.title).toBe("example.com");
    expect(link.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("rejects an unsafe address and names the link", () => {
    expect(() => parseLink({ title: "Bad", href: "javascript:alert(1)" })).toThrow(/Bad/);
  });

  it("names an untitled local path after its file", () => {
    const link = parseLink({ href: "/home/bubba/my notes.md" });
    expect(link.title).toBe("my notes.md");
    expect(link.href).toBe("file:///home/bubba/my%20notes.md");
  });

  it("keeps a pasted SVG icon within the cap and drops anything else", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>';
    expect(parseLink({ href: "https://example.com", icon: svg }).icon).toBe(svg);
    expect(parseLink({ href: "https://example.com", icon: "<div>no</div>" }).icon).toBeUndefined();
    expect(parseLink({ href: "https://example.com", icon: `<svg>${"x".repeat(6000)}</svg>` }).icon).toBeUndefined();
  });

  it("keeps an SVG that starts with an XML declaration or a comment", () => {
    const declared = '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>';
    const commented = '<!-- icon -->\n<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>';
    expect(parseLink({ href: "https://example.com", icon: declared }).icon).toBe(declared);
    expect(parseLink({ href: "https://example.com", icon: commented }).icon).toBe(commented);
  });
});

describe("parseBoard", () => {
  it("repairs duplicate group and link ids", () => {
    const board = parseBoard({
      groups: [
        {
          id: "group",
          name: "First",
          links: [
            { id: "link", title: "One", href: "https://one.test" },
            { id: "link", title: "Two", href: "https://two.test" },
          ],
        },
        {
          id: "group",
          name: "Second",
          links: [{ id: "link", title: "Three", href: "https://three.test" }],
        },
      ],
    });

    expect(new Set(board.groups.map((group) => group.id)).size).toBe(2);
    expect(new Set(board.groups.flatMap((group) => group.links.map((link) => link.id))).size).toBe(3);
  });

  it("replaces ids that could inject into HTML or CSS", () => {
    const board = parseBoard({
      groups: [
        {
          id: "group; position: fixed; inset: 0",
          name: "Crafted",
          links: [{ id: "link; z-index: 9", title: "One", href: "https://one.test" }],
        },
      ],
    });

    expect(board.groups[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(board.groups[0]?.links[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("rejects a group whose links are not a list", () => {
    expect(() => parseBoard({ groups: [{ name: "Broken", links: "nope" }] })).toThrow(/links must be a list/);
  });

  it("keeps valid bookmark folder sync metadata and drops invalid ids", () => {
    const board = parseBoard({
      groups: [
        { name: "Synced", bookmarkFolderId: "menu_1", links: [] },
        { name: "Invalid", bookmarkFolderId: "bad id", links: [] },
      ],
    });

    expect(board.groups[0]?.bookmarkFolderId).toBe("menu_1");
    expect(board.groups[1]?.bookmarkFolderId).toBeUndefined();
    expect(parseSettings({ bookmarkFolder: "toolbar_____" }).bookmarkFolder).toBe("toolbar_____");
    expect(parseSettings({ bookmarkFolder: "bad id" }).bookmarkFolder).toBe("");
    expect(parseSettings({ bookmarkElidePaths: "yes" }).bookmarkElidePaths).toBe(false);
    expect(parseSettings({ bookmarkElidePaths: true }).bookmarkElidePaths).toBe(true);
  });
});

describe("sort", () => {
  const board = parseBoard({
    groups: [
      {
        name: "Docs",
        links: [
          { title: "Zulu", href: "https://a.test" },
          { title: "alpha", href: "https://b.test" },
        ],
      },
    ],
  });
  const group = board.groups[0];

  it("sorts alpha without touching stored order", () => {
    const sorted = visibleLinks(group, "alpha");
    expect(sorted.map((link) => link.title)).toEqual(["alpha", "Zulu"]);
    expect(group.links.map((link) => link.title)).toEqual(["Zulu", "alpha"]);
  });

  it("keeps the stored order in manual mode", () => {
    expect(visibleLinks(group, "manual").map((link) => link.title)).toEqual(["Zulu", "alpha"]);
  });

  it("sorts by usage without touching stored order", () => {
    const [zulu, alpha] = group.links;
    const usage = {
      [zulu.id]: { visits: 1, lastUsed: 10 },
      [alpha.id]: { visits: 3, lastUsed: 5 },
    };

    expect(visibleLinks(group, "most", usage).map((link) => link.title)).toEqual(["alpha", "Zulu"]);
    expect(visibleLinks(group, "recent", usage).map((link) => link.title)).toEqual(["Zulu", "alpha"]);
  });

  it("keeps the stored order for equal usage", () => {
    const [zulu, alpha] = group.links;
    const tied = {
      [zulu.id]: { visits: 2, lastUsed: 10 },
      [alpha.id]: { visits: 2, lastUsed: 10 },
    };

    expect(visibleLinks(group, "most", tied).map((link) => link.title)).toEqual(["Zulu", "alpha"]);
    expect(visibleLinks(group, "recent", tied).map((link) => link.title)).toEqual(["Zulu", "alpha"]);
  });
});

describe("parseSettings", () => {
  it("clamps values to their allowed ranges", () => {
    const settings = parseSettings({
      alignment: { horizontal: "diagonal", vertical: "up" },
      sort: "bogus",
      iconSize: 9,
      iconColumns: 99,
      groupWidth: 999,
      reveal: { groups: 0.05, clock: -1, search: 2 },
      effect: "bogus",
      clock: { face: "bogus", seconds: "sometimes", date: "bogus" },
    });

    expect(settings.alignment).toEqual({ horizontal: "left", vertical: "top" });
    expect(settings.sort).toBe("manual");
    expect(settings.iconSize).toBe(6);
    expect(settings.iconColumns).toBe(ICON_COLUMNS_MAX);
    expect(settings.groupWidth).toBe(GROUP_WIDTH_MAX);
    expect(settings.reveal.groups).toBe(0.05);
    expect(settings.reveal.clock).toBe(0);
    expect(settings.reveal.search).toBe(1);
    expect(settings.effect).toBe("none");
    expect(settings.clock.face).toBe("digital");
    expect(settings.clock.seconds).toBe("none");
    expect(settings.clock.date).toBe("none");
  });

  it("keeps an ambient effect it knows", () => {
    expect(parseSettings({ effect: "bubbles" }).effect).toBe("bubbles");
    expect(parseSettings({ effect: "dust" }).effect).toBe("dust");
    expect(parseSettings({ effect: "embers" }).effect).toBe("embers");
    expect(parseSettings({ effect: "fireworks" }).effect).toBe("fireworks");
    expect(parseSettings({ effect: "fog" }).effect).toBe("fog");
    expect(parseSettings({ effect: "leaves" }).effect).toBe("leaves");
    expect(parseSettings({ effect: "spotlights" }).effect).toBe("spotlights");
    expect(parseSettings({ effect: "matrix" }).effect).toBe("matrix");
    expect(parseSettings({ effect: "rain" }).effect).toBe("rain");
    expect(parseSettings({ effect: "snow" }).effect).toBe("snow");
    expect(parseSettings({ effect: "starfield" }).effect).toBe("starfield");
  });

  it("keeps a valid accent colour and falls back otherwise", () => {
    expect(parseSettings({ accent: "#123abc" }).accent).toBe("#123abc");
    expect(parseSettings({ accent: "orange" }).accent).toBe(DEFAULT_ACCENT);
    expect(parseSettings({ accent: "#12345" }).accent).toBe(DEFAULT_ACCENT);
  });

  it("keeps a valid UI colour and falls back otherwise", () => {
    expect(parseSettings({ uiColor: "#123abc" }).uiColor).toBe("#123abc");
    expect(parseSettings({ uiColor: "orange" }).uiColor).toBe(DEFAULT_UI_COLOR);
    expect(parseSettings({ uiColor: "#12345" }).uiColor).toBe(DEFAULT_UI_COLOR);
  });

  it("defaults bedtime mode off and clamps its times", () => {
    expect(parseSettings({}).bedtime).toEqual({ enabled: false, start: 22 * 60, end: 7 * 60 });
    expect(parseSettings({ bedtime: { enabled: true, start: 1300, end: 300 } }).bedtime).toEqual({
      enabled: true,
      start: 1300,
      end: 300,
    });
    expect(parseSettings({ bedtime: { enabled: "yes", start: -5, end: 5000 } }).bedtime).toEqual({
      enabled: false,
      start: 0,
      end: BEDTIME_LAST_MINUTE,
    });
  });

  it("accepts only the current settings shapes", () => {
    expect(parseSettings({ effect: "particles" }).effect).toBe("none");
    expect(parseSettings({ clock: { date: true, seconds: true } }).clock).toMatchObject({
      date: "none",
      seconds: "none",
    });
    expect(parseSettings({ clock: { date: "weekdayDayMonth" } }).clock.date).toBe("weekdayDay");
    expect(parseSettings({ background: { type: "color", color: "#200a00" } })).toMatchObject({
      uiColor: DEFAULT_UI_COLOR,
      background: { type: "none" },
    });
  });

  it("keeps a valid weather link and drops insecure ones", () => {
    expect(parseSettings({ weather: { link: " https://example.com/weather " } }).weather.link).toBe(
      "https://example.com/weather",
    );
    expect(parseSettings({ weather: { link: "http://example.com" } }).weather.link).toBeUndefined();
    expect(parseSettings({ weather: { link: "nonsense" } }).weather.link).toBeUndefined();
  });

  it("keeps a valid clock link and drops insecure ones", () => {
    expect(parseSettings({ clock: { link: " https://example.com/clock " } }).clock.link).toBe(
      "https://example.com/clock",
    );
    expect(parseSettings({ clock: { link: "http://example.com" } }).clock.link).toBeUndefined();
    expect(parseSettings({ clock: { link: "nonsense" } }).clock.link).toBeUndefined();
  });

  it("keeps a daily picture source and drops an unsafe cached URL", () => {
    const settings = parseSettings({
      background: {
        type: "image",
        source: "wikimedia",
        cached: { url: "http://x.test/a.jpg", credit: { text: "Someone" }, fetchedAt: 1_766_000_000_000 },
      },
    });

    expect(settings.background).toEqual({ type: "image", source: "wikimedia" });
  });

  it("keeps a daily picture's credit and rejects a non-https link", () => {
    const settings = parseSettings({
      background: {
        type: "image",
        source: "wikimedia",
        cached: {
          url: "https://upload.wikimedia.org/a.jpg",
          credit: { text: "Someone", href: "http://commons.wikimedia.org/wiki/File:A.jpg" },
          fetchedAt: 1_766_000_000_000,
        },
      },
    });

    expect(settings.background).toEqual({
      type: "image",
      source: "wikimedia",
      cached: {
        url: "https://upload.wikimedia.org/a.jpg",
        credit: { text: "Someone" },
        fetchedAt: 1_766_000_000_000,
      },
    });
  });

  it("treats the removed custom-URL background as an empty local one", () => {
    const settings = parseSettings({
      background: {
        type: "image",
        source: "remote",
        imageUrls: ["https://x.test/a.png"],
        periodMinutes: 30,
      },
    });

    expect(settings.background).toEqual({ type: "image", source: "local", imageIds: [], periodMinutes: 0 });
  });

  it("keeps an image service background", () => {
    const valid = parseSettings({ background: { type: "image", source: "earth" } });
    expect(valid.background).toEqual({ type: "image", source: "earth" });

    const invalid = parseSettings({ background: { type: "image", source: "apod" } });
    expect(invalid.background).toEqual({ type: "image", source: "local", imageIds: [], periodMinutes: 0 });
  });

  it("keeps the diorama and logo backgrounds", () => {
    expect(parseSettings({ background: { type: "diorama" } }).background).toEqual({ type: "diorama" });
    expect(parseSettings({ background: { type: "logo" } }).background).toEqual({ type: "logo" });
  });

  it("keeps wallpaper adjustments in range and drops a neutral set", () => {
    const settings = parseSettings({
      background: {
        type: "image",
        source: "local",
        imageIds: [],
        periodMinutes: 0,
        effects: { dim: 2, blur: 99, grayscale: 4 },
      },
    });
    expect(settings.background).toMatchObject({
      effects: { dim: 1, blur: WALLPAPER_BLUR_MAX, grayscale: 1 },
    });

    const neutral = parseSettings({
      background: { type: "image", source: "bing", effects: { dim: 0, blur: 0, grayscale: 0 } },
    });
    expect(neutral.background).toEqual({ type: "image", source: "bing" });
  });

  it("raises short rotation periods to five minutes", () => {
    const settings = parseSettings({
      background: { type: "image", source: "local", imageIds: [], periodMinutes: 2 },
    });
    expect(settings.background).toMatchObject({ periodMinutes: 5 });
  });

  it("deduplicates local image ids", () => {
    const settings = parseSettings({
      background: {
        type: "image",
        source: "local",
        imageIds: ["one", "one", "two"],
        periodMinutes: 0,
      },
    });
    expect(settings.background).toMatchObject({ imageIds: ["one", "two"] });
  });

  it("keeps every quote source", () => {
    const settings = parseSettings({ quote: { sources: [...QUOTE_SOURCES] } });
    expect(settings.quote.sources).toEqual([...QUOTE_SOURCES]);
  });

  it("clamps clock, weather and quote sizes", () => {
    const settings = parseSettings({ clock: { size: 9 }, weather: { size: 0 }, quote: { size: 0.1 } });
    expect(settings.clock.size).toBe(WIDGET_SIZE_MAX);
    expect(settings.weather.size).toBe(WIDGET_SIZE_MIN);
    expect(settings.quote.size).toBe(WIDGET_SIZE_MIN);
    expect(settings.weather.showSunTimes).toBe(false);
  });

  it("keeps the extra weather reading fields", () => {
    const settings = parseSettings({
      weather: {
        showSunTimes: true,
        cached: {
          temperatureC: 5,
          code: 71,
          windKph: 35,
          apparentC: 1.5,
          uvIndex: 1.2,
          precipitationChance: 40,
          windGustKph: 50,
          isDay: false,
          sunrise: "2026-12-05T07:42",
          sunset: "2026-12-05T16:03",
          daylightSeconds: 30000,
          moonrise: "2026-12-05T22:10",
          moonset: "2026-12-05T09:05",
          daily: [
            { date: "2026-12-05", code: 71, minC: -2, maxC: 3 },
            { date: "bad", code: 71, minC: -2, maxC: 3 },
          ],
          hourly: [
            { time: "2026-12-05T07:00", code: 71, temperatureC: -1, isDay: false },
            { time: "bad", code: 71, temperatureC: -1 },
          ],
          airQuality: { europeanAqi: 42 },
          airQualityAt: 2,
          fetchedAt: 1,
        },
      },
    });

    expect(settings.weather.showSunTimes).toBe(true);
    expect(settings.weather.cached).toMatchObject({
      windKph: 35,
      apparentC: 1.5,
      uvIndex: 1.2,
      precipitationChance: 40,
      windGustKph: 50,
      isDay: false,
      sunrise: "2026-12-05T07:42",
      daylightSeconds: 30000,
      moonrise: "2026-12-05T22:10",
      moonset: "2026-12-05T09:05",
      daily: [{ date: "2026-12-05", code: 71, minC: -2, maxC: 3 }],
      hourly: [{ time: "2026-12-05T07:00", code: 71, temperatureC: -1, isDay: false }],
      airQuality: { europeanAqi: 42 },
      airQualityAt: 2,
    });

    const invalid = parseSettings({
      weather: {
        cached: {
          temperatureC: 5,
          code: 0,
          windKph: -5,
          uvIndex: -1,
          precipitationChance: 120,
          windGustKph: -5,
          hourly: "no",
          airQuality: { europeanAqi: -1 },
          fetchedAt: 1,
        },
      },
    });
    expect(invalid.weather.cached?.windKph).toBeUndefined();
    expect(invalid.weather.cached?.uvIndex).toBeUndefined();
    expect(invalid.weather.cached?.precipitationChance).toBeUndefined();
    expect(invalid.weather.cached?.windGustKph).toBeUndefined();
    expect(invalid.weather.cached?.hourly).toBeUndefined();
    expect(invalid.weather.cached?.airQuality).toBeUndefined();
  });

  it("caps the cached hourly strip", () => {
    const hourly = Array.from({ length: HOURLY_HOURS + 2 }, (_, index) => ({
      time: `2026-12-05T${String(index).padStart(2, "0")}:00`,
      code: 0,
      temperatureC: index,
    }));
    const settings = parseSettings({
      weather: { cached: { temperatureC: 1, code: 0, hourly, fetchedAt: 1 } },
    });

    expect(settings.weather.cached?.hourly).toHaveLength(HOURLY_HOURS);
  });

  it("defaults and clamps the weather display options", () => {
    const defaults = parseSettings({});
    expect(defaults.weather).toMatchObject({
      showPlace: true,
      showDayLength: true,
      showMoon: true,
      showExtras: false,
      showHourly: false,
      showAirQuality: false,
      outlookDays: 3,
      wind: "strong",
      windUnit: "auto",
    });
    expect(defaults.weather.showSunAngle).toBe(false);

    const settings = parseSettings({
      weather: {
        showPlace: false,
        showDayLength: false,
        showSunAngle: true,
        showMoon: false,
        showExtras: true,
        showHourly: true,
        showAirQuality: true,
        outlookDays: 99,
        wind: "always",
        windUnit: "kn",
      },
    });
    expect(settings.weather).toMatchObject({
      showPlace: false,
      showDayLength: false,
      showSunAngle: true,
      showMoon: false,
      showExtras: true,
      showHourly: true,
      showAirQuality: true,
      outlookDays: 7,
      wind: "always",
      windUnit: "kn",
    });

    expect(parseSettings({ weather: { wind: "sometimes", windUnit: "furlongs" } }).weather).toMatchObject({
      wind: "strong",
      windUnit: "auto",
    });
  });

  it("defaults to titles with monograms and keeps the remote choice", () => {
    expect(parseSettings({})).toMatchObject({ showIcons: false, iconSource: "monogram" });
    expect(parseSettings({ showIcons: true, iconSource: "remote" })).toMatchObject({
      showIcons: true,
      iconSource: "remote",
    });
    // Files and storage written before schema 2 used the service name.
    expect(parseSettings({ iconSource: "duckduckgo" }).iconSource).toBe("remote");
  });

  it("adds a prefixed icon only in the icon + text format", () => {
    expect(parseSettings({}).showIconPrefix).toBe(false);
    expect(parseSettings({ showIconPrefix: true }).showIconPrefix).toBe(true);
    // The icon grid owns the whole tile, so a stored prefix never applies to it.
    expect(parseSettings({ showIcons: true, showIconPrefix: true }).showIconPrefix).toBe(false);
  });

  it("defaults the search bar off and keeps a chosen engine", () => {
    expect(parseSettings({}).search).toEqual({ enabled: false, size: 1 });
    expect(parseSettings({ search: { enabled: true, engine: "Wikipedia (en)" } }).search).toEqual({
      enabled: true,
      engine: "Wikipedia (en)",
      size: 1,
    });
    expect(parseSettings({ search: { enabled: "yes", engine: "  " } }).search).toEqual({ enabled: false, size: 1 });
    expect(parseSettings({ search: { size: 9 } }).search.size).toBe(WIDGET_SIZE_MAX);
    expect(parseSettings({ search: { size: 0 } }).search.size).toBe(WIDGET_SIZE_MIN);
  });
});

describe("parseBackup", () => {
  const board = parseBoard({
    groups: [{ name: "Docs", links: [{ title: "Jambo", href: "https://example.com" }] }],
  });

  it("round-trips settings and board", () => {
    const backup = parseBackup({ app: "jambo", schema: SCHEMA_VERSION, settings: defaultSettings(), board });
    expect(backup.app).toBe("jambo");
    expect(backup.schema).toBe(SCHEMA_VERSION);
    expect(backup.board.groups[0].links[0].href).toBe("https://example.com/");
  });

  it("restores saved profiles and treats files without them as having none", () => {
    const profile = defaultSettings();
    profile.clock.seconds = "tick";
    const backup = parseBackup({
      app: "jambo",
      schema: SCHEMA_VERSION,
      settings: defaultSettings(),
      profiles: { 1: { settings: profile, board } },
      board,
    });
    const older = parseBackup({ app: "jambo", schema: SCHEMA_VERSION, settings: defaultSettings(), board });

    expect(backup.profiles).toEqual({ 1: { settings: profile, board } });
    expect(older.profiles).toEqual({});
  });

  it("accepts a board larger than one import run", () => {
    const links = Array.from({ length: 5_001 }, (_, index) => ({
      title: `Link ${index}`,
      href: `https://example.com/${index}`,
    }));
    const backup = parseBackup({
      app: "jambo",
      schema: SCHEMA_VERSION,
      settings: defaultSettings(),
      board: { groups: [{ name: "Big", links }] },
    });

    expect(backup.board.groups[0]?.links).toHaveLength(5_001);
  });

  it("rejects a foreign file, a newer schema or a bad schema", () => {
    expect(() => parseBackup({ app: "other", schema: 1, settings: defaultSettings(), board })).toThrow(/not a Jambo/);
    expect(() => parseBackup({ app: "jambo", schema: 99, settings: defaultSettings(), board })).toThrow(/newer/);
    for (const schema of [undefined, 0, 1.5, "1"]) {
      expect(() => parseBackup({ app: "jambo", schema, settings: defaultSettings(), board })).toThrow(/schema/);
    }
  });

  it("rejects an invalid link with its title", () => {
    const badBoard = { groups: [{ name: "Docs", links: [{ title: "Bad", href: "javascript:x" }] }] };
    expect(() => parseBackup({ app: "jambo", schema: 1, settings: defaultSettings(), board: badBoard })).toThrow(/Bad/);
  });
});
