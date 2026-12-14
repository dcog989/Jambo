export interface Fairy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** Seconds since (re)birth. */
  age: number;
  /** Total seconds before it fades out and is reborn elsewhere. */
  life: number;
  /** Brightness ceiling, so some fairies glow brighter than others. */
  peak: number;
  /** Current opacity, derived from age and peak. */
  alpha: number;
  /** Peak sideways wander in px/s; 0 keeps a straight path. */
  sway: number;
  /** Phase offset for the wander, so no two fairies drift in step. */
  phase: number;
  color: string;
}

const COLORS = ["182 128 91", "216 192 130", "233 221 160", "160 87 100", "136 103 167", "167 202 218", "255 255 255"];
const MIN_LIFE = 14;
const MAX_LIFE = 34;
const MAX_FADE_IN = 2;
const MAX_FADE_OUT = 5;
const MIN_PEAK = 0.1;
const PEAK_RANGE = 0.45;
const MIN_RADIUS = 0.5;
const RADIUS_RANGE = 12;
/** Dust drifts: a slow heading, most fairies near the floor. */
const MIN_SPEED = 3;
const MAX_SPEED = 15;
/** A fairy weaves around its heading instead of tracking a straight line. */
const SWAY_SPEED = 7;
const SWAY_RATE = 0.35;

export function fairyCount(width: number, height: number): number {
  return Math.round(Math.min(120, Math.max(40, (width * height) / 40_000)));
}

export function createFairies(count: number, width: number, height: number, random = Math.random): Fairy[] {
  return Array.from({ length: count }, () => createFairy(width, height, random));
}

export function stepFairies(fairies: Fairy[], dt: number, width: number, height: number, random = Math.random): void {
  for (const fairy of fairies) {
    fairy.age += dt;
    if (fairy.age >= fairy.life) {
      Object.assign(fairy, createFairy(width, height, random));
    }

    const wave = fairy.age * SWAY_RATE + fairy.phase;
    fairy.x += (fairy.vx + Math.sin(wave) * fairy.sway) * dt;
    fairy.y += (fairy.vy + Math.cos(wave) * fairy.sway) * dt;

    // Fairies that leave the frame simply fade out; they are reborn elsewhere at the end of their life.
    fairy.alpha = fairy.peak * envelope(fairy.age, fairy.life);
  }
}

function createFairy(width: number, height: number, random: () => number): Fairy {
  const life = MIN_LIFE + random() * (MAX_LIFE - MIN_LIFE);
  // Squaring skews most fairies dim and leaves a few bright ones.
  const peak = MIN_PEAK + random() ** 2 * PEAK_RANGE;
  const x = random() * width;
  const y = random() * height;
  // Any heading, so the field does not read as one shared diagonal.
  const heading = random() * Math.PI * 2;
  const speed = MIN_SPEED + random() ** 2 * (MAX_SPEED - MIN_SPEED);
  return {
    x,
    y,
    vx: Math.cos(heading) * speed,
    vy: Math.sin(heading) * speed,
    // Squaring skews most fairies tiny and leaves a few soft orbs.
    radius: MIN_RADIUS + random() ** 2 * RADIUS_RANGE,
    age: 0,
    life,
    peak,
    alpha: 0,
    sway: SWAY_SPEED,
    phase: heading,
    color: COLORS[Math.floor(random() * COLORS.length)] ?? COLORS[0] ?? "255 255 255",
  };
}

/** 0 at birth and death, 1 in between, with the fades scaled to short lifetimes. */
function envelope(age: number, life: number): number {
  const fadeIn = Math.min(MAX_FADE_IN, life * 0.25);
  const fadeOut = Math.min(MAX_FADE_OUT, life * 0.3);
  return Math.max(0, Math.min(1, age / fadeIn, (life - age) / fadeOut));
}
