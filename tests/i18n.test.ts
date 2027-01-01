import { afterEach, describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isRtl, plural, t } from "../src/i18n";

interface MessageEntry {
  message: string;
}

type Catalogue = Record<string, MessageEntry>;

const LOCALES_DIR = join(import.meta.dir, "../src/i18n/locales");
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const PLURAL_BASES = ["linkCount", "folderCount", "groupCount", "daysLeft"] as const;

function readCatalogue(name: string): Catalogue {
  return JSON.parse(readFileSync(join(LOCALES_DIR, name), "utf8")) as Catalogue;
}

function placeholders(message: string): string[] {
  return [...message.matchAll(/\$(\d+)/g)].map((match) => match[1] ?? "").sort();
}

describe("i18n", () => {
  afterEach(() => {
    delete (globalThis as { browser?: unknown }).browser;
  });

  it("falls back to the bundled English messages", () => {
    expect(t("settings")).toBe("Settings");
    expect(t("errorLinkUnsupported", ["Bad"])).toBe('link "Bad" has an unsupported address');
  });

  it("selects the plural form for the locale", () => {
    expect(plural("linkCount", 1)).toBe("1 link");
    expect(plural("linkCount", 3)).toBe("3 links");
  });

  it("uses the active UI language's plural category", () => {
    const stub = (locale: string) => {
      (globalThis as { browser?: unknown }).browser = {
        i18n: {
          getUILanguage: () => locale,
          getMessage: (key: string) => key,
        },
      };
    };

    stub("ar");
    expect(plural("linkCount", 2)).toBe("linkCount_two");
    stub("fr");
    expect(plural("linkCount", 1_000_000)).toBe("linkCount_many");
  });

  it("marks the right-to-left UI languages", () => {
    expect(isRtl("ar")).toBe(true);
    expect(isRtl("ar-SA")).toBe(true);
    expect(isRtl("ur_PK")).toBe(true);
    expect(isRtl("de")).toBe(false);
  });
});

describe("locale catalogues", () => {
  const english = readCatalogue("en.json");
  const localeFiles = readdirSync(LOCALES_DIR).filter((file) => file.endsWith(".json") && file !== "en.json");

  it("keeps every non-plural key and placeholder aligned with English", () => {
    const englishKeys = Object.keys(english)
      .filter((key) => !PLURAL_SUFFIX.test(key))
      .sort();

    for (const file of localeFiles) {
      const catalogue = readCatalogue(file);
      expect(
        Object.keys(catalogue)
          .filter((key) => !PLURAL_SUFFIX.test(key))
          .sort(),
      ).toEqual(englishKeys);
      for (const key of englishKeys) {
        expect(placeholders(catalogue[key]?.message ?? "")).toEqual(placeholders(english[key]?.message ?? ""));
      }
    }
  });

  it("provides the CLDR plural categories for each locale", () => {
    for (const file of ["en.json", ...localeFiles]) {
      const catalogue = readCatalogue(file);
      const locale = file.replace(/\.json$/, "").replace("_", "-");
      const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;

      for (const base of PLURAL_BASES) {
        const expectedPlaceholders = placeholders(english[`${base}_other`]?.message ?? "");
        for (const category of categories) {
          expect(catalogue[`${base}_${category}`]).toBeDefined();
        }
        for (const key of Object.keys(catalogue).filter((name) => name.startsWith(`${base}_`))) {
          expect(placeholders(catalogue[key]?.message ?? "")).toEqual(expectedPlaceholders);
        }
      }
    }
  });
});
