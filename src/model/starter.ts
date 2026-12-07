import { t } from "../i18n";
import { type Board, defaultSettings, type Group, type Settings } from "./types";
import { parseLink } from "./validate";

/** Warm near-black hue, chosen so the dust fairies read well on a fresh page. */
export const STARTER_UI_COLOR = "#200a00";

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

/** The default page: a warm background, dust fairies, clock and one quote source. */
export function starterSettings(): Settings {
  const settings = defaultSettings();
  return {
    ...settings,
    uiColor: STARTER_UI_COLOR,
    background: { type: "none" },
    effect: "dust",
    quote: { ...settings.quote, sources: ["wisdom"] },
  };
}
