export interface Leaf {
  x: number;
  y: number;
  radius: number;
  /** Fall speed in px/s, varied by size. */
  speed: number;
  /** Peak sideways speed in px/s. */
  drift: number;
  /** Sway rate in rad/s, varied so leaves do not move in lockstep. */
  sway: number;
  /** Current sway phase in radians. */
  phase: number;
  /** Rotation angle in radians. */
  angle: number;
  /** Spin rate in rad/s. */
  spin: number;
  /** Squash on one axis as the leaf turns edge-on. */
  aspect: number;
  /** Aspect breathing rate in rad/s. */
  flipRate: number;
  /** Aspect phase offset. */
  flip: number;
  color: string;
  /** 0 = pointed oval leaf, 1 = lobed maple-like leaf. */
  variant: number;
}

const COLORS = ["196 108 42", "214 148 46", "164 74 38", "138 98 52", "182 138 48", "168 54 36", "224 168 54"];
const MIN_SPEED = 38;
const MAX_SPEED = 95;
const MIN_RADIUS = 7;
const RADIUS_RANGE = 12;
/** Skews the size roll small, so most leaves are small and a few are broad. */
const SIZE_SKEW = 1.4;
const MIN_DRIFT = 12;
const DRIFT_RANGE = 26;
const SWAY_RATE = 0.7;
const SWAY_RATE_RANGE = 0.6;
const MIN_SPIN = -2;
const SPIN_RANGE = 4;
const MIN_FLIP_RATE = 0.8;
const FLIP_RATE_RANGE = 1.6;

export function leafCount(width: number, height: number): number {
  return Math.round(Math.min(120, Math.max(20, (width * height) / 45_000)));
}

export function createLeaves(count: number, width: number, height: number, random = Math.random): Leaf[] {
  return Array.from({ length: count }, () => createLeaf(width, height, true, random));
}

export function stepLeaves(leaves: Leaf[], dt: number, width: number, height: number, random = Math.random): void {
  for (const leaf of leaves) {
    leaf.phase += leaf.sway * dt;
    leaf.angle += leaf.spin * dt;
    leaf.y += leaf.speed * dt;
    leaf.x += Math.sin(leaf.phase) * leaf.drift * dt;

    // Wrap down to up as it falls past the bottom edge.
    if (leaf.y - leaf.radius > height) {
      Object.assign(leaf, createLeaf(width, height, false, random));
    } else if (leaf.x < -leaf.radius * 2) {
      leaf.x = width + leaf.radius * 2;
    } else if (leaf.x > width + leaf.radius * 2) {
      leaf.x = -leaf.radius * 2;
    }
  }
}

function createLeaf(width: number, height: number, spread: boolean, random: () => number): Leaf {
  const size = random() ** SIZE_SKEW;
  const radius = MIN_RADIUS + size * RADIUS_RANGE;
  return {
    x: random() * width,
    y: spread ? random() * height : -radius * 2,
    radius,
    speed: MIN_SPEED + size * (MAX_SPEED - MIN_SPEED),
    drift: MIN_DRIFT + random() * DRIFT_RANGE,
    sway: SWAY_RATE + random() * SWAY_RATE_RANGE,
    phase: random() * Math.PI * 2,
    angle: random() * Math.PI * 2,
    spin: MIN_SPIN + random() * SPIN_RANGE,
    aspect: 0.45 + random() * 0.55,
    flipRate: MIN_FLIP_RATE + random() * FLIP_RATE_RANGE,
    flip: random() * Math.PI * 2,
    color: COLORS[Math.floor(random() * COLORS.length)] ?? COLORS[0] ?? "196 108 42",
    variant: random() < 0.5 ? 0 : 1,
  };
}
