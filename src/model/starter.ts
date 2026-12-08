import { t } from "../i18n";
import { type Board, defaultSettings, type Group, type Settings } from "./types";
import { parseLink } from "./validate";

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

/** The default page: a large logo, dust fairies, clock and two quote sources. */
export function starterSettings(): Settings {
  const settings = defaultSettings();
  return {
    ...settings,
    sort: "alpha",
    groupWidth: 20,
    reveal: {
      groups: 0.6,
      links: 0.8,
      clock: 0.8,
      weather: 0.8,
      settings: 0.8,
      settingsPanel: 0.8,
      quote: 0.8,
      search: 0.8,
    },
    background: { type: "logo" },
    effect: "dust",
    clock: { ...settings.clock, date: "dmy" },
    weather: {
      ...settings.weather,
      latitude: -3.35,
      longitude: 36.73333,
      place: "Kibwezi, Tanzania",
      showSunTimes: true,
      showDayLength: false,
      showMoon: false,
    },
    quote: { ...settings.quote, sources: ["wisdom", "poetry"] },
  };
}
