export interface Bubble {
  /** Horizontal start in percent of the viewport. */
  left: number;
  /** Static vertical position used when reduced motion is on. */
  top: number;
  /** Diameter in px. */
  size: number;
  /** Seconds for one rise from bottom to top. */
  duration: number;
  /** Negative start offset in seconds, so bubbles are spread through the viewport. */
  delay: number;
  /** Whether this bubble pops partway up instead of reaching the top. */
  pop: boolean;
  /** Travel in viewport heights (negative), shorter for bubbles that pop. */
  rise: number;
  /** Horizontal sway amplitude in px. */
  drift: number;
  /** Seconds for one sway half-cycle. */
  swayDuration: number;
  /** Main film hue in degrees. */
  hue: number;
  /** Secondary iridescent hue in degrees. */
  accentHue: number;
  opacity: number;
}

const MIN_SIZE = 8;
const SIZE_RANGE = 40;
/** Mild skew keeps most bubbles medium-sized with a few large ones. */
const SIZE_SKEW = 1.4;
const MIN_DURATION = 18;
const DURATION_RANGE = 30;
const MIN_DRIFT = 8;
const DRIFT_RANGE = 22;
const MIN_SWAY_DURATION = 3.5;
const SWAY_RANGE = 4;
const MIN_OPACITY = 0.45;
const OPACITY_RANGE = 0.4;
const POP_CHANCE = 0.65;
const MIN_POP_RISE = 40;
const POP_RISE_RANGE = 55;
const FULL_RISE = 115;

export function createBubbles(count = 34, random = Math.random): Bubble[] {
  return Array.from({ length: count }, () => {
    const baseDuration = MIN_DURATION + random() * DURATION_RANGE;
    const hue = random() * 360;
    const pop = random() < POP_CHANCE;
    const rise = pop ? -(MIN_POP_RISE + random() * POP_RISE_RANGE) : -FULL_RISE;
    // Popping bubbles keep the same rise speed over a shorter distance.
    const duration = pop ? (baseDuration * Math.abs(rise)) / FULL_RISE : baseDuration;
    return {
      left: random() * 100,
      top: random() * 100,
      size: MIN_SIZE + random() ** SIZE_SKEW * SIZE_RANGE,
      duration,
      delay: -random() * duration,
      pop,
      rise,
      drift: MIN_DRIFT + random() * DRIFT_RANGE,
      swayDuration: MIN_SWAY_DURATION + random() * SWAY_RANGE,
      hue,
      accentHue: (hue + 70 + random() * 120) % 360,
      opacity: MIN_OPACITY + random() * OPACITY_RANGE,
    };
  });
}
