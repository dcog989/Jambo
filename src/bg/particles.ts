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
  /** Peak sideways wander in px/s; 0 keeps a straight path. */
  sway: number;
  /** Phase offset for the wander, so no two motes drift in step. */
  phase: number;
  color: string;
}

const COLORS = ["249 115 22", "251 191 36", "253 224 71", "244 63 94", "168 85 247", "125 211 252", "255 255 255"];
const MIN_LIFE = 14;
const MAX_LIFE = 34;
const MAX_FADE_IN = 2;
const MAX_FADE_OUT = 5;
const MIN_PEAK = 0.05;
const PEAK_RANGE = 0.4;
const MIN_RADIUS = 0.5;
const RADIUS_RANGE = 8;
/** Dust drifts: a slow heading, most motes near the floor. */
const MIN_SPEED = 3;
const MAX_SPEED = 15;
/** A mote weaves around its heading instead of tracking a straight line. */
const SWAY_SPEED = 7;
const SWAY_RATE = 0.35;

export function particleCount(width: number, height: number): number {
  return Math.round(Math.min(120, Math.max(40, (width * height) / 40_000)));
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

    const wave = particle.age * SWAY_RATE + particle.phase;
    particle.x += (particle.vx + Math.sin(wave) * particle.sway) * dt;
    particle.y += (particle.vy + Math.cos(wave) * particle.sway) * dt;

    // Motes that leave the frame simply fade out; they are reborn elsewhere at the end of their life.
    particle.alpha = particle.peak * envelope(particle.age, particle.life);
  }
}

function createParticle(width: number, height: number, random: () => number): Particle {
  const life = MIN_LIFE + random() * (MAX_LIFE - MIN_LIFE);
  // Squaring skews most particles dim and leaves a few bright ones.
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
    // Squaring skews most motes tiny and leaves a few soft orbs.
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
