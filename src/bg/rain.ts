export interface Raindrop {
  x: number;
  y: number;
  /** Streak length in px, scaled with depth. */
  length: number;
  /** Streak thickness in px; sub-pixel widths blur into a soft line. */
  width: number;
  /** Fall speed in px/s. */
  speed: number;
  /** Sideways drift in px/s, varied per drop so streaks do not share one lean. */
  wind: number;
  alpha: number;
}

/** Any drop's base sideways drift in px/s is a fraction of this. */
export const WIND = 100;

const MIN_SPEED = 650;
const MAX_SPEED = 1600;
/** Skews depth towards distant drops, leaving a few bold near streaks. */
const DEPTH_SKEW = 1.6;
const MIN_LENGTH = 14;
const LENGTH_RANGE = 90;
const MIN_ALPHA = 0.08;
const ALPHA_RANGE = 0.34;
/** Share of drops that catch the light, reading much brighter than the rest. */
const GLINT_SHARE = 0.18;
const GLINT_MIN = 0.35;
const GLINT_RANGE = 0.45;
const MIN_WIDTH = 0.55;
const WIDTH_RANGE = 1.35;
const MIN_WIND = 0.65;
const WIND_RANGE = 0.7;

/** Cap on drops, so a large window cannot turn the effect into a resource drain. */
export const MAX_RAIN = 800;

export function rainCount(width: number, height: number): number {
  return Math.round(Math.min(MAX_RAIN, Math.max(60, (width * height) / 10_000)));
}

export function createRain(count: number, width: number, height: number, random = Math.random): Raindrop[] {
  return Array.from({ length: count }, () => {
    // Near drops are faster, longer, thicker and brighter than far ones.
    const depth = random() ** DEPTH_SKEW;
    return {
      x: random() * width,
      y: random() * height,
      speed: MIN_SPEED + depth * (MAX_SPEED - MIN_SPEED),
      length: MIN_LENGTH + depth * LENGTH_RANGE * (0.35 + random() * 0.65),
      width: MIN_WIDTH + depth * WIDTH_RANGE * (0.5 + random() * 0.5),
      alpha:
        MIN_ALPHA +
        depth * ALPHA_RANGE * (0.35 + random() * 0.65) +
        (random() < GLINT_SHARE ? GLINT_MIN + random() * GLINT_RANGE : 0),
      wind: WIND * (MIN_WIND + random() * WIND_RANGE),
    };
  });
}

export function stepRain(drops: Raindrop[], dt: number, width: number, height: number, random = Math.random): void {
  for (const drop of drops) {
    drop.y += drop.speed * dt;
    drop.x -= drop.wind * dt;

    // The streak hangs above the head, so it clears the ground the moment the head reaches it.
    if (drop.y > height) {
      drop.y = -drop.length;
      drop.x = random() * width;
    } else if (drop.x < -drop.length) {
      drop.x = width + drop.length;
    }
  }
}
