<script lang="ts">
const VIEW_WIDTH = 1600;
const VIEW_HEIGHT = 900;
const STAR_COUNT = 120;
/** Stars stop above the horizon, where the afterglow washes them out. */
const STAR_FIELD = 0.82;
/** Biases the field upwards, so the glow keeps a clearer band of sky. */
const STAR_FIELD_BIAS = 1.35;
/** Off-centre, so a portrait slice still keeps the moon in view and clear of top-right widgets. */
const MOON_X = VIEW_WIDTH * 0.62;
const MOON_Y = VIEW_HEIGHT * 0.17;
const MOON_RADIUS = 32;
const MOON_GLOW_RADIUS = MOON_RADIUS * 2;
/** Offset of the cutting disc; the lit limb stays on the left. */
const MOON_CUT_X = 12;
const MOON_CUT_Y = -6;
/** One streak appears per cycle; unequal cycles keep the showers occasional without a slow streak. */
const METEOR_DURATIONS = [37, 47, 59] as const;
/** ViewBox units of softness, so a meteor reads as a glow rather than a hard line. */
const METEOR_BLUR = 1;

interface Star {
  x: number;
  y: number;
  /** Four-point sparkle, so a star reads as a point of light rather than a disc. */
  d: string;
  /** Fill opacity, so a few stars read brighter than the rest. */
  brightness: number;
  delay: number;
  duration: number;
}

interface Meteor {
  x: number;
  y: number;
  delay: number;
  duration: number;
  scale: number;
}

const stars = seededStars(STAR_COUNT);
const meteors = seededMeteors();

/** Fixed pseudo-random stream, so the sky looks the same on every load. */
function seeded(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function seededStars(count: number): Star[] {
  const random = seeded(0x1a2b3c);
  return Array.from({ length: count }, () => {
    const roll = random() ** 2;
    return {
      x: random() * VIEW_WIDTH,
      y: random() ** STAR_FIELD_BIAS * VIEW_HEIGHT * STAR_FIELD,
      d: sparkle(0.5 + roll),
      brightness: 0.35 + roll * 0.65,
      delay: random() * 8,
      duration: 3 + random() * 5,
    };
  });
}

/** Four-point sparkle with thin arms; at this size a circle reads as a blob. */
function sparkle(radius: number): string {
  const waist = radius * 0.22;
  return `M 0 ${-radius} L ${waist} ${-waist} L ${radius} 0 L ${waist} ${waist} L 0 ${radius} L ${-waist} ${waist} L ${-radius} 0 L ${-waist} ${-waist} Z`;
}

function seededMeteors(): Meteor[] {
  const random = seeded(0x7a11);
  return METEOR_DURATIONS.map((duration) => ({
    x: 700 + random() * 680,
    y: 90 + random() * 240,
    delay: random() * duration,
    duration,
    scale: 0.6 + random() * 0.4,
  }));
}
</script>

<div class="backdrop night" aria-hidden="true">
  <svg viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id="night-moon-glow">
        <stop offset="0" stop-color="#f5eeda" stop-opacity="0.12" />
        <stop offset="1" stop-color="#f5eeda" stop-opacity="0" />
      </radialGradient>
      <mask id="night-moon" maskUnits="userSpaceOnUse" x="0" y="0" width={VIEW_WIDTH} height={VIEW_HEIGHT}>
        <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="#000" />
        <circle cx={MOON_X} cy={MOON_Y} r={MOON_RADIUS} fill="#fff" />
        <circle cx={MOON_X + MOON_CUT_X} cy={MOON_Y + MOON_CUT_Y} r={MOON_RADIUS} fill="#000" />
      </mask>
      <linearGradient id="night-meteor">
        <stop offset="0" stop-color="#fff8e6" stop-opacity="0.95" />
        <stop offset="0.35" stop-color="#fff8e6" stop-opacity="0.4" />
        <stop offset="1" stop-color="#fff8e6" stop-opacity="0" />
      </linearGradient>
      <filter id="night-meteor-blur" x="-10%" y="-20%" width="120%" height="140%">
        <feGaussianBlur stdDeviation={METEOR_BLUR} />
      </filter>
    </defs>

    {#each stars as star, index (index)}
      <path
        class="twinkle"
        d={star.d}
        transform={`translate(${star.x} ${star.y})`}
        fill-opacity={star.brightness}
        style:animation-delay={`-${star.delay}s`}
        style:animation-duration={`${star.duration}s`}
      />
    {/each}

    <circle cx={MOON_X} cy={MOON_Y} r={MOON_GLOW_RADIUS} fill="url(#night-moon-glow)" />
    <circle cx={MOON_X} cy={MOON_Y} r={MOON_RADIUS} fill="#f3ecd8" mask="url(#night-moon)" />

    {#each meteors as meteor, index (index)}
      <g transform={`translate(${meteor.x} ${meteor.y}) scale(${meteor.scale})`}>
        <g
          class="shoot"
          filter="url(#night-meteor-blur)"
          style:animation-delay={`-${meteor.delay}s`}
          style:animation-duration={`${meteor.duration}s`}
        >
          <line x1="0" y1="0" x2="104" y2="-44" stroke="url(#night-meteor)" stroke-width="1.4" stroke-linecap="round" />
          <circle r="1.2" fill="#fff8e6" />
        </g>
      </g>
    {/each}
  </svg>
</div>

<style>
.night {
  --sky-top: #04060e;
  --sky-deep: #070b18;
  --sky-low: #0c1224;
  --sky-horizon: #131726;
  /* In an SVG transform these px are viewBox units, so every meteor crosses the same diagonal. */
  --meteor-x: -520px;
  --meteor-y: 220px;
  background:
    radial-gradient(ellipse 130% 30% at 50% 103%, rgb(255 122 56 / 0.2) 0%, rgb(214 90 42 / 0.1) 38%, transparent 72%),
    linear-gradient(180deg, var(--sky-top) 0%, var(--sky-deep) 45%, var(--sky-low) 78%, var(--sky-horizon) 100%);
}

.night svg {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.twinkle {
  fill: #f4f2ea;
  animation-name: twinkle;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}

.shoot {
  opacity: 0;
  animation-name: shoot;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}

@keyframes twinkle {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.25;
  }
}

/* Crosses the sky in the last few per cent of a long cycle, then waits out the rest. */
@keyframes shoot {
  0%,
  96% {
    opacity: 0;
    transform: translate(0, 0);
  }
  97%,
  98% {
    opacity: 1;
  }
  99%,
  100% {
    opacity: 0;
    transform: translate(var(--meteor-x), var(--meteor-y));
  }
}

@media (prefers-reduced-motion: reduce) {
  .twinkle,
  .shoot {
    animation: none;
  }
}
</style>
