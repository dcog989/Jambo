import { t } from "../i18n";
import { type Board, defaultSettings, type Group, type Settings } from "./types";
import { parseLink } from "./validate";

/** Warm near-black, chosen so the particle field reads well on a fresh page. */
export const STARTER_BACKGROUND = "#200a00";

const DESTINATIONS: readonly (readonly [string, string])[] = [
  ["Bluesky", "https://bsky.app/"],
  ["Wikipedia", "https://www.wikipedia.org/"],
  ["Wiktionary", "https://www.wiktionary.org/"],
  ["DuckDuckGo", "https://duckduckgo.com/"],
  ["GitHub", "https://github.com/"],
];

export function starterBoard(): Board {
  const group: Group = {
    id: crypto.randomUUID(),
    name: t("starterGroupName"),
    links: DESTINATIONS.map(([title, href]) => parseLink({ title, href })),
  };
  return { groups: [group] };
}

/** The default page: a warm background, particles, clock, weather and one quote source. */
export function starterSettings(): Settings {
  const settings = defaultSettings();
  return {
    ...settings,
    background: { type: "color", color: STARTER_BACKGROUND },
    effect: "particles",
    weather: { ...settings.weather, enabled: true },
    quote: { ...settings.quote, sources: ["wisdom"] },
  };
}
