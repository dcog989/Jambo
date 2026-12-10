export interface Flake {
  x: number;
  y: number;
  radius: number;
  /** Fall speed in px/s; larger flakes fall faster, as aggregates do in air. */
  speed: number;
  /** Peak sideways speed in px/s. */
  drift: number;
  /** Sway rate in rad/s, varied so flakes do not move in lockstep. */
  sway: number;
  /** Current sway angle in radians. */
  phase: number;
  /** Squash on one axis, so flakes are ellipses rather than circles. */
  aspect: number;
  /** Tilt in radians. */
  angle: number;
  /** Branched crystal sprite, so the field is not all soft dots. */
  crystal: boolean;
  /** Extra sideways speed in px/s for flakes the wind catches; 0 for calm flakes. */
  gust: number;
  /** Gust angle offset, out of step with the sway so buffeted flakes wander. */
  gustPhase: number;
  alpha: number;
}

const MIN_SPEED = 48;
const MAX_SPEED = 110;
const MIN_RADIUS = 1.6;
const RADIUS_RANGE = 5.4;
/** Skews the size roll small, so most flakes are specks and a few are broad. */
const SIZE_SKEW = 1.5;
const MIN_ASPECT = 0.35;
const ASPECT_RANGE = 0.65;
/** Share of flakes drawn as branched crystals rather than soft dots. */
const CRYSTAL_CHANCE = 0.3;
const MIN_DRIFT = 5;
const DRIFT_RANGE = 12;
const SWAY_RATE = 0.5;
const SWAY_RATE_RANGE = 0.4;
/** Share of flakes caught by gusts; the rest keep a steady sway. */
const GUST_CHANCE = 0.35;
const MIN_GUST = 6;
const GUST_RANGE = 18;
/** Gusts oscillate faster than the base sway so the two beat against each other. */
const GUST_RATE = 2.3;
const MIN_ALPHA = 0.15;
const ALPHA_RANGE = 0.85;
/** Flakes nearer the camera are both larger and brighter. */
const ALPHA_SIZE_WEIGHT = 0.4;

export function snowCount(width: number, height: number): number {
  return Math.round(Math.min(400, Math.max(60, (width * height) / 14_000)));
}

export function createSnow(count: number, width: number, height: number, random = Math.random): Flake[] {
  return Array.from({ length: count }, () => {
    // size drives both the flake and its fall speed, so the big ones outpace the small ones.
    const size = random() ** SIZE_SKEW;
    const light = random();
    return {
      x: random() * width,
      y: random() * height,
      radius: MIN_RADIUS + size * RADIUS_RANGE,
      speed: MIN_SPEED + size * (MAX_SPEED - MIN_SPEED),
      drift: MIN_DRIFT + random() * DRIFT_RANGE,
      sway: SWAY_RATE + random() * SWAY_RATE_RANGE,
      phase: random() * Math.PI * 2,
      // Squared roll keeps most flakes as tilted slivers rather than round blobs.
      aspect: MIN_ASPECT + random() ** 2 * ASPECT_RANGE,
      angle: random() * Math.PI,
      gust: random() < GUST_CHANCE ? MIN_GUST + random() * GUST_RANGE : 0,
      gustPhase: random() * Math.PI * 2,
      alpha: MIN_ALPHA + (ALPHA_SIZE_WEIGHT * size + (1 - ALPHA_SIZE_WEIGHT) * light) * ALPHA_RANGE,
      crystal: random() < CRYSTAL_CHANCE,
    };
  });
}

export function stepSnow(flakes: Flake[], dt: number, width: number, height: number, random = Math.random): void {
  for (const flake of flakes) {
    flake.phase += flake.sway * dt;
    flake.y += flake.speed * dt;

    let sideways = Math.sin(flake.phase) * flake.drift;
    if (flake.gust !== 0) sideways += Math.sin(flake.phase * GUST_RATE + flake.gustPhase) * flake.gust;
    flake.x += sideways * dt;

    // The flake melts when its lower edge touches the ground.
    if (flake.y + flake.radius > height) {
      flake.y = -flake.radius;
      flake.x = random() * width;
    } else if (flake.x < -flake.radius) {
      flake.x = width + flake.radius;
    } else if (flake.x > width + flake.radius) {
      flake.x = -flake.radius;
    }
  }
}
