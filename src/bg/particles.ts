export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** Seconds since (re)birth. */
  age: number;
  /** Total seconds before it fades out and is reborn elsewhere. */
  life: number;
  /** Brightness ceiling, so some particles glow brighter than others. */
  peak: number;
  /** Current opacity, derived from age and peak. */
  alpha: number;
  color: string;
}

const COLORS = ["249 115 22", "251 191 36", "253 224 71", "244 63 94", "168 85 247", "125 211 252", "255 255 255"];
const MARGIN = 6;
const MIN_LIFE = 8;
const MAX_LIFE = 22;
const MAX_FADE_IN = 2;
const MAX_FADE_OUT = 3;
const MIN_PEAK = 0.06;
const PEAK_RANGE = 0.55;
const MIN_RADIUS = 1;
const RADIUS_RANGE = 6;
const SPEED_X = 45;
const SPEED_Y = 35;

export function particleCount(width: number, height: number): number {
  return Math.round(Math.min(80, Math.max(30, (width * height) / 32_000)));
}

export function createParticles(count: number, width: number, height: number, random = Math.random): Particle[] {
  return Array.from({ length: count }, () => createParticle(width, height, random));
}

export function stepParticles(
  particles: Particle[],
  dt: number,
  width: number,
  height: number,
  random = Math.random,
): void {
  for (const particle of particles) {
    particle.age += dt;
    if (particle.age >= particle.life) {
      Object.assign(particle, createParticle(width, height, random));
    }

    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;

    if (particle.x < -MARGIN) particle.x = width + MARGIN;
    else if (particle.x > width + MARGIN) particle.x = -MARGIN;
    if (particle.y < -MARGIN) particle.y = height + MARGIN;
    else if (particle.y > height + MARGIN) particle.y = -MARGIN;

    particle.alpha = particle.peak * envelope(particle.age, particle.life);
  }
}

function createParticle(width: number, height: number, random: () => number): Particle {
  const life = MIN_LIFE + random() * (MAX_LIFE - MIN_LIFE);
  // Squaring skews most particles dim and leaves a few bright ones.
  const peak = MIN_PEAK + random() ** 2 * PEAK_RANGE;
  return {
    x: random() * width,
    y: random() * height,
    vx: (random() - 0.5) * SPEED_X,
    vy: (random() - 0.5) * SPEED_Y,
    // Squaring skews most spots small and leaves a few large ones.
    radius: MIN_RADIUS + random() ** 2 * RADIUS_RANGE,
    age: 0,
    life,
    peak,
    alpha: 0,
    color: COLORS[Math.floor(random() * COLORS.length)] ?? COLORS[0] ?? "255 255 255",
  };
}

/** 0 at birth and death, 1 in between, with the fades scaled to short lifetimes. */
function envelope(age: number, life: number): number {
  const fadeIn = Math.min(MAX_FADE_IN, life * 0.25);
  const fadeOut = Math.min(MAX_FADE_OUT, life * 0.3);
  return Math.max(0, Math.min(1, age / fadeIn, (life - age) / fadeOut));
}
