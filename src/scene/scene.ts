import { parseHex, type Rgb } from "../contrast/apca";
import type { SkyPosition } from "./solar";

/** Fraction of the view height where the ground meets the sky. */
export const HORIZON = 0.68;
export const VIEW_WIDTH = 1000;
export const VIEW_HEIGHT = 560;
/** Highest the sun climbs, as a fraction of the view height. */
const SUN_PEAK = 0.12;
/** How high the moon arcs above the horizon. */
const MOON_PEAK = 0.52;

export interface SceneState {
  top: string;
  bottom: string;
  /** Tone behind the widgets, for their APCA text colour. */
  widgets: string;
  ground: string;
  silhouette: string;
  /** Tree trunk and foliage, warmed from the silhouette while the sun is up. */
  trunk: string;
  foliage: string;
  sun: { x: number; y: number; opacity: number; core: string; glow: string };
  moon: { x: number; y: number; opacity: number; phase: number; core: string };
  stars: number;
  window: number;
  clouds: number;
  /** How many of the cloud slots the current weather fills. */
  cloudCount: number;
  cloudColour: string;
  /** Shading under each cloud, darker than its body. */
  cloudUnder: string;
  cloudShade: string;
  cloudSheet: number;
  rain: Precipitation;
  snow: boolean;
  fog: number;
  /** Grey the fog washes the scene with, dark at night. */
  fogColour: string;
}

export type Precipitation = "none" | "drizzle" | "rain" | "showers" | "storm";

export interface WeatherLook {
  cloud: number;
  rain: Precipitation;
  snow: boolean;
  fog: number;
}

const CLEAR: WeatherLook = { cloud: 0, rain: "none", snow: false, fog: 0 };

/** Deep slate the puffs darken towards as the rain gets heavier. */
const STORM_CLOUD = "#121821";

/** The treeline warms to these while the sun is up. */
const LEAF_GREEN = "#2f6b3d";
const TRUNK_BROWN = "#7b5a3a";

/** How far each weather tier drags the cloud tone down. */
const RAIN_TONE: Record<Precipitation, number> = {
  none: 0,
  drizzle: 0.22,
  showers: 0.3,
  rain: 0.48,
  storm: 0.72,
};

/** Extra slots each rain tier fills on top of the cloud cover. */
const CLOUD_EXTRA: Record<Precipitation, number> = {
  none: 0,
  drizzle: 1,
  showers: 1,
  rain: 2,
  storm: 2,
};

/** Slots the scene can draw; the weather never asks for more. */
const CLOUD_SLOTS = 9;

/** Maps Open-Meteo's WMO codes to what the diorama draws. */
export function weatherLook(code: number | undefined): WeatherLook {
  if (code === undefined || code === 0) return CLEAR;
  if (code === 1) return { ...CLEAR, cloud: 0.2 };
  if (code === 2) return { ...CLEAR, cloud: 0.45 };
  if (code === 3) return { ...CLEAR, cloud: 0.9 };
  if (code === 45 || code === 48) return { ...CLEAR, cloud: 0.55, fog: code === 48 ? 1 : 0.85 };
  if (code >= 51 && code <= 57) return { ...CLEAR, cloud: 0.85, rain: "drizzle" };
  if (code >= 61 && code <= 67) return { ...CLEAR, cloud: 0.95, rain: "rain" };
  if (code >= 71 && code <= 77) return { ...CLEAR, cloud: 0.9, snow: true };
  if (code >= 80 && code <= 82) return { ...CLEAR, cloud: 0.75, rain: "showers" };
  if (code === 85 || code === 86) return { ...CLEAR, cloud: 0.8, snow: true };
  if (code >= 95) return { ...CLEAR, cloud: 1, rain: "storm" };
  return CLEAR;
}

interface SkyStop {
  elevation: number;
  top: string;
  bottom: string;
  widgets: string;
  ground: string;
  silhouette: string;
}

const SKY_STOPS: SkyStop[] = [
  {
    elevation: -18,
    top: "#060a18",
    bottom: "#0e1a33",
    widgets: "#0b1226",
    ground: "#0d1720",
    silhouette: "#08111a",
  },
  {
    elevation: -8,
    top: "#0b1330",
    bottom: "#26345c",
    widgets: "#16203a",
    ground: "#15202b",
    silhouette: "#0c141d",
  },
  {
    elevation: -2,
    top: "#2a3566",
    bottom: "#b96a5a",
    widgets: "#4a3a52",
    ground: "#1c2a2b",
    silhouette: "#101a1f",
  },
  {
    elevation: 4,
    top: "#4a7cba",
    bottom: "#f0b476",
    widgets: "#8b7a6b",
    ground: "#2b4234",
    silhouette: "#1b2c26",
  },
  {
    elevation: 12,
    top: "#3f7fd0",
    bottom: "#c3e2ff",
    widgets: "#6f9fd0",
    ground: "#3a664b",
    silhouette: "#254535",
  },
  {
    elevation: 30,
    top: "#2f6fc4",
    bottom: "#a9d6ff",
    widgets: "#5f94c9",
    ground: "#3f7355",
    silhouette: "#274b3c",
  },
  {
    elevation: 90,
    top: "#2a68bd",
    bottom: "#9fd0fc",
    widgets: "#5b90c6",
    ground: "#427858",
    silhouette: "#284e3e",
  },
];

/** Everything the SVG needs for one instant; `overSky` picks the tone behind the widgets. */
export function sceneState(position: SkyPosition, phase: number, overSky = false, code?: number): SceneState {
  const { elevation, azimuth, hourAngle } = position;
  const weather = weatherLook(code);
  const darkness = clamp((-elevation - 2) / 10);
  const colours = skyColours(elevation);
  // Overcast desaturates the sky towards a neutral grey for the current light level.
  const overcast = weather.cloud * 0.65;
  const greyTop = mixHex("#101620", "#77828d", 1 - darkness);
  const greyBottom = mixHex("#1a222d", "#a7b0b9", 1 - darkness);
  const stormGrey = mixHex("#151a20", "#3a414a", 1 - darkness);
  const storm = weather.rain === "storm" ? 0.4 : 0;
  const stars = darkness * Math.max(0, 1 - weather.cloud * 1.15);
  // Cloud veils the sun and drains it to grey, so its position still reads through the overcast.
  const sunOpacity = clamp((elevation + 1) / 3) * (1 - weather.cloud * 0.35);
  const sunCore = mixHex("#fff1b8", "#ccd1d6", weather.cloud);
  const sunGlow = mixHex("#ffd76a", "#aeb4ba", weather.cloud);
  // The moon fades in as the sun reaches the horizon and stays visible through cloud, greyed.
  const moonOpacity = clamp((1 - elevation) / 5) * (1 - weather.cloud * 0.35);
  const moonCore = mixHex("#e9e4d0", "#b9bfc6", weather.cloud);
  const cloudColour = mixHex("#eef2f7", "#1b2436", darkness);
  const cloudShade = mixHex(mixHex(cloudColour, greyTop, 0.5), stormGrey, storm);
  const cloudSheet = clamp((weather.cloud - 0.55) / 0.3);
  // Once the cover is solid, the puffs blend into the overcast sheet instead of floating on it.
  const puffColour = mixHex(cloudColour, cloudShade, cloudSheet * 0.85);
  const rainTone = mixHex(puffColour, STORM_CLOUD, RAIN_TONE[weather.rain]);
  const cloudUnder = shadeHex(rainTone);
  const cloudCount =
    weather.cloud === 0 ? 0 : Math.min(CLOUD_SLOTS, 2 + Math.floor(weather.cloud * 6) + CLOUD_EXTRA[weather.rain]);
  // Fog greys the whole sky as well as the band at the horizon, and darkens with the light.
  const fogColour = mixHex("#1b222b", "#c6cacf", 1 - darkness);
  const fogged = (colour: string) => mixHex(colour, fogColour, weather.fog * 0.6);

  // Trees leave the flat silhouette by day: bark goes brown, and leaves green up as noon approaches.
  const sunlit = clamp((elevation - 2) / 20);
  const noon = 1 - clamp(Math.abs(hourAngle) / 90);

  return {
    ...colours,
    trunk: mixHex(colours.silhouette, TRUNK_BROWN, sunlit),
    foliage: mixHex(colours.silhouette, LEAF_GREEN, sunlit * (0.4 + 0.6 * noon)),
    top: fogged(mixHex(mixHex(colours.top, greyTop, overcast), stormGrey, storm)),
    bottom: fogged(mixHex(mixHex(colours.bottom, greyBottom, overcast), stormGrey, storm)),
    widgets: mixHex(overSky ? colours.widgets : colours.ground, greyTop, overSky ? overcast : 0),
    sun: {
      x: skyX(azimuth),
      y: HORIZON - clamp(elevation / 90) * (HORIZON - SUN_PEAK),
      opacity: sunOpacity,
      core: sunCore,
      glow: sunGlow,
    },
    moon: { ...moonPosition(hourAngle), opacity: moonOpacity, phase, core: moonCore },
    stars,
    window: darkness,
    clouds: weather.cloud,
    cloudCount,
    cloudColour: rainTone,
    cloudUnder,
    cloudShade,
    cloudSheet,
    rain: weather.rain,
    snow: weather.snow,
    fog: weather.fog,
    fogColour,
  };
}

/** East-to-west travel as a 0–1 fraction of the view width. */
function skyX(azimuth: number): number {
  return 0.1 + 0.8 * clamp((azimuth - 90) / 180);
}

/** The moon rises at dusk in the east and sets at dawn in the west. */
function moonPosition(hourAngle: number): { x: number; y: number } {
  const hours = 12 + hourAngle / 15;
  const night = ((((hours - 18) % 24) + 24) % 24) / 12;
  const travel = clamp(night);
  return {
    x: 0.1 + 0.8 * travel,
    y: HORIZON - Math.sin(Math.PI * travel) * MOON_PEAK,
  };
}

function skyColours(elevation: number): Pick<SceneState, "top" | "bottom" | "widgets" | "ground" | "silhouette"> {
  const first = SKY_STOPS[0];
  const last = SKY_STOPS[SKY_STOPS.length - 1];
  if (elevation <= first.elevation) return colours(first);
  if (elevation >= last.elevation) return colours(last);

  for (let index = 1; index < SKY_STOPS.length; index += 1) {
    const upper = SKY_STOPS[index];
    const lower = SKY_STOPS[index - 1];
    if (elevation > upper.elevation) continue;

    const amount = (elevation - lower.elevation) / (upper.elevation - lower.elevation);
    return {
      top: mixHex(lower.top, upper.top, amount),
      bottom: mixHex(lower.bottom, upper.bottom, amount),
      widgets: mixHex(lower.widgets, upper.widgets, amount),
      ground: mixHex(lower.ground, upper.ground, amount),
      silhouette: mixHex(lower.silhouette, upper.silhouette, amount),
    };
  }

  return colours(last);
}

function colours(stop: SkyStop): Pick<SceneState, "top" | "bottom" | "widgets" | "ground" | "silhouette"> {
  return {
    top: stop.top,
    bottom: stop.bottom,
    widgets: stop.widgets,
    ground: stop.ground,
    silhouette: stop.silhouette,
  };
}

export function mixHex(from: string, to: string, amount: number): string {
  const mix = (left: number, right: number) => Math.round(left + (right - left) * amount);
  const a: Rgb = parseHex(from);
  const b: Rgb = parseHex(to);
  return `#${[mix(a.r, b.r), mix(a.g, b.g), mix(a.b, b.b)].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** Cloud shading: the body dimmed most in red, as the reference art does, so it stays blue-grey. */
function shadeHex(hex: string): string {
  const { r, g, b } = parseHex(hex);
  const channel = (value: number, factor: number) =>
    Math.round(value * factor)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(r, 0.88)}${channel(g, 0.93)}${channel(b, 0.96)}`;
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}
