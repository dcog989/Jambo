import { parseHex, type Rgb } from "../contrast/apca";
import type { SkyPosition } from "./solar";

/** Fraction of the view height where the ground meets the sky. */
export const HORIZON = 0.68;
/** Highest the sun climbs, as a fraction of the view height. */
const SUN_PEAK = 0.12;
/** How high the moon arcs above the horizon. */
const MOON_PEAK = 0.52;
const DAY_ELEVATION = 8;
const NIGHT_ELEVATION = -6;

export interface SceneState {
  top: string;
  bottom: string;
  /** Tone behind the widgets, for their APCA text colour. */
  widgets: string;
  ground: string;
  silhouette: string;
  sun: { x: number; y: number; opacity: number };
  moon: { x: number; y: number; opacity: number; phase: number };
  stars: number;
  birds: boolean;
  bats: boolean;
  window: number;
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
export function sceneState(position: SkyPosition, phase: number, overSky = false): SceneState {
  const { elevation, azimuth, hourAngle } = position;
  const colours = skyColours(elevation);
  const stars = clamp((-elevation - 2) / 10);
  const sunOpacity = clamp((elevation + 1) / 3);
  // The moon fades in as the sun reaches the horizon and is brightest deep into the night.
  const moonOpacity = clamp((1 - elevation) / 5);

  return {
    ...colours,
    widgets: overSky ? colours.widgets : colours.ground,
    sun: {
      x: skyX(azimuth),
      y: HORIZON - clamp(elevation / 90) * (HORIZON - SUN_PEAK),
      opacity: sunOpacity,
    },
    moon: { ...moonPosition(hourAngle), opacity: moonOpacity, phase },
    stars,
    birds: elevation > DAY_ELEVATION,
    bats: elevation < NIGHT_ELEVATION,
    window: stars,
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

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}
