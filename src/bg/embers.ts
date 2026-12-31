export interface Ember {
  x: number;
  y: number;
  /** Rise speed in px/s; negative moves up the screen. */
  vy: number;
  radius: number;
  /** Seconds since (re)birth. */
  age: number;
  /** Total seconds before it cools out and is reborn at the bottom. */
  life: number;
  /** Peak sideways drift in px/s. */
  sway: number;
  /** Drift rate in rad/s. */
  driftRate: number;
  /** Phase offset for the drift. */
  phase: number;
  /** Flicker rate in rad/s. */
  flickerRate: number;
  /** Flicker phase offset. */
  flicker: number;
  /** Current opacity, derived from age, envelope and flicker. */
  alpha: number;
  color: string;
}

const COLORS = ["255 180 70", "255 110 40", "255 220 140", "255 80 30"];
const MIN_LIFE = 5;
const MAX_LIFE = 12;
const MAX_FADE_IN = 0.4;
const MAX_FADE_OUT = 3;
const MIN_RADIUS = 0.8;
const RADIUS_RANGE = 2.6;
const MIN_SPEED = 140;
const MAX_SPEED = 420;
const SWAY_SPEED = 110;
const DRIFT_RATE = 1.4;
const DRIFT_RATE_RANGE = 1.8;
const MIN_FLICKER_RATE = 5;
const FLICKER_RATE_RANGE = 9;

export function emberCount(width: number, height: number): number {
  return Math.round(Math.min(140, Math.max(24, (width * height) / 40_000)));
}

export function createEmbers(count: number, width: number, height: number, random = Math.random): Ember[] {
  return Array.from({ length: count }, () => createEmber(width, height, random));
}

export function stepEmbers(
  embers: Ember[],
  dt: number,
  width: number,
  height: number,
  random = Math.random,
): void {
  for (const ember of embers) {
    ember.age += dt;
    if (ember.age >= ember.life) {
      Object.assign(ember, createEmber(width, height, random));
      continue;
    }

    ember.y += ember.vy * dt;
    ember.x += Math.sin(ember.age * ember.driftRate + ember.phase) * ember.sway * dt;

    const flicker = 0.55 + 0.45 * Math.sin(ember.age * ember.flickerRate + ember.flicker) ** 2;
    ember.alpha = envelope(ember.age, ember.life) * flicker;
  }
}

function createEmber(width: number, height: number, random: () => number): Ember {
  const life = MIN_LIFE + random() * (MAX_LIFE - MIN_LIFE);
  return {
    x: random() * width,
    // Start just under the bottom edge so embers enter from the floor.
    y: height + random() * height * 0.1,
    vy: -(MIN_SPEED + random() ** 2 * (MAX_SPEED - MIN_SPEED)),
    // Squaring skews most embers small and leaves a few bright flecks.
    radius: MIN_RADIUS + random() ** 2 * RADIUS_RANGE,
    age: 0,
    life,
    sway: SWAY_SPEED,
    driftRate: DRIFT_RATE + random() * DRIFT_RATE_RANGE,
    phase: random() * Math.PI * 2,
    flickerRate: MIN_FLICKER_RATE + random() * FLICKER_RATE_RANGE,
    flicker: random() * Math.PI * 2,
    alpha: 0,
    color: COLORS[Math.floor(random() * COLORS.length)] ?? COLORS[0] ?? "255 180 70",
  };
}

function envelope(age: number, life: number): number {
  const fadeIn = Math.min(MAX_FADE_IN, life * 0.15);
  const fadeOut = Math.min(MAX_FADE_OUT, life * 0.3);
  return Math.max(0, Math.min(1, age / fadeIn, (life - age) / fadeOut));
}
