export interface Flake {
  x: number;
  y: number;
  radius: number;
  /** Fall speed in px/s. */
  speed: number;
  /** Sideways swing in px/s. */
  drift: number;
  /** Current sway angle in radians. */
  phase: number;
  alpha: number;
}

const MIN_SPEED = 18;
const MAX_SPEED = 55;
const MIN_RADIUS = 0.8;
const RADIUS_RANGE = 2.6;
const MIN_DRIFT = 8;
const DRIFT_RANGE = 22;
const SWAY_RATE = 0.5;
const MIN_ALPHA = 0.35;
const ALPHA_RANGE = 0.45;

export function snowCount(width: number, height: number): number {
  return Math.round(Math.min(240, Math.max(40, (width * height) / 26_000)));
}

export function createSnow(count: number, width: number, height: number, random = Math.random): Flake[] {
  return Array.from({ length: count }, () => ({
    x: random() * width,
    y: random() * height,
    radius: MIN_RADIUS + random() * RADIUS_RANGE,
    speed: MIN_SPEED + random() * (MAX_SPEED - MIN_SPEED),
    drift: MIN_DRIFT + random() * DRIFT_RANGE,
    phase: random() * Math.PI * 2,
    alpha: MIN_ALPHA + random() * ALPHA_RANGE,
  }));
}

export function stepSnow(flakes: Flake[], dt: number, width: number, height: number, random = Math.random): void {
  for (const flake of flakes) {
    flake.phase += SWAY_RATE * dt;
    flake.y += flake.speed * dt;
    flake.x += Math.sin(flake.phase) * flake.drift * dt;

    if (flake.y > height + flake.radius) {
      flake.y = -flake.radius;
      flake.x = random() * width;
    } else if (flake.x < -flake.radius) {
      flake.x = width + flake.radius;
    } else if (flake.x > width + flake.radius) {
      flake.x = -flake.radius;
    }
  }
}
