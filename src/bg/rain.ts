export interface Raindrop {
  x: number;
  y: number;
  /** Streak length in px, scaled with depth. */
  length: number;
  /** Streak thickness in px; sub-pixel widths blur into a soft line. */
  width: number;
  /** Fall speed in px/s. */
  speed: number;
  alpha: number;
}

/** Sideways drift in px/s; each streak leans by the ratio of this to its fall speed. */
export const WIND = 100;

const MIN_SPEED = 900;
const MAX_SPEED = 1400;
const MIN_LENGTH = 18;
const LENGTH_RANGE = 64;
const MIN_ALPHA = 0.15;
const ALPHA_RANGE = 0.22;
const MIN_WIDTH = 0.7;
const WIDTH_RANGE = 0.9;

/** Cap on drops, so a large window cannot turn the effect into a resource drain. */
export const MAX_RAIN = 420;

export function rainCount(width: number, height: number): number {
  return Math.round(Math.min(MAX_RAIN, Math.max(60, (width * height) / 20_000)));
}

export function createRain(count: number, width: number, height: number, random = Math.random): Raindrop[] {
  return Array.from({ length: count }, () => {
    // Near drops are faster, longer, thicker and brighter than far ones.
    const depth = random();
    return {
      x: random() * width,
      y: random() * height,
      speed: MIN_SPEED + depth * (MAX_SPEED - MIN_SPEED),
      length: MIN_LENGTH + depth * LENGTH_RANGE * (0.5 + random() * 0.5),
      width: MIN_WIDTH + depth * WIDTH_RANGE,
      alpha: MIN_ALPHA + depth * ALPHA_RANGE * (0.55 + random() * 0.45),
    };
  });
}

export function stepRain(drops: Raindrop[], dt: number, width: number, height: number, random = Math.random): void {
  for (const drop of drops) {
    drop.y += drop.speed * dt;
    drop.x -= WIND * dt;

    // The streak hangs above the head, so it clears the ground the moment the head reaches it.
    if (drop.y > height) {
      drop.y = -drop.length;
      drop.x = random() * width;
    } else if (drop.x < -drop.length) {
      drop.x = width + drop.length;
    }
  }
}
