<script lang="ts">
import type { WallpaperSample } from "../contrast/sample";
import { HORIZON, sceneState } from "./scene";
import { clockPosition, moonPhase, solarPosition } from "./solar";

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 560;
const MINUTE_MS = 60_000;
const MOON_RADIUS = 15;
const STAR_COUNT = 54;
const STAR_FIELD_HEIGHT = 340;
/** Brick red reads as a house against both the day ground and the night silhouette. */
const HOUSE_COLOUR = "#5f2b26";
/** A shade of the house wall, dark enough to read as the door. */
const DOOR_COLOUR = "#3f1b18";
/** Precipitation falls this far before the pair of copies loops seamlessly. */
const PRECIP_FALL = 200;
const PRECIP_TOP = 184;
const RAIN_DROPS = 28;
const SNOW_FLAKES = 20;
const COPY_OFFSETS = [0, 1];

interface Flyer {
  id: number;
  delay: number;
  duration: number;
  y: number;
}

const BIRDS: Flyer[] = [
  { id: 0, delay: 0, duration: 46, y: 108 },
  { id: 1, delay: -12, duration: 39, y: 172 },
  { id: 2, delay: -24, duration: 52, y: 132 },
  { id: 3, delay: -33, duration: 43, y: 212 },
];

const BATS: Flyer[] = [
  { id: 0, delay: -4, duration: 26, y: 100 },
  { id: 1, delay: -15, duration: 33, y: 156 },
  { id: 2, delay: -22, duration: 29, y: 214 },
];

interface Star {
  x: number;
  y: number;
  r: number;
  delay: number;
}

interface Cloud {
  id: number;
  x: number;
  y: number;
  scale: number;
  duration: number;
  delay: number;
}

interface Drop {
  x: number;
  y: number;
  length: number;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  delay: number;
}

const CLOUDS: Cloud[] = [
  { id: 0, x: 150, y: 128, scale: 0.9, duration: 62, delay: 0 },
  { id: 1, x: 420, y: 84, scale: 0.7, duration: 78, delay: 9 },
  { id: 2, x: 720, y: 138, scale: 1, duration: 70, delay: 21 },
  { id: 3, x: 860, y: 150, scale: 0.7, duration: 84, delay: 33 },
];

let {
  latitude,
  longitude,
  overSky = false,
  code,
  onsample,
}: {
  latitude?: number;
  longitude?: number;
  /** Widgets parked top-right read the sky; the other corners read the ground. */
  overSky?: boolean;
  /** Current Open-Meteo weather code; absent draws clear weather. */
  code?: number;
  onsample: (sample: WallpaperSample) => void;
} = $props();

let at = $state(new Date());
let reduced = $state(false);

const scene = $derived.by(() => {
  const position =
    latitude !== undefined && longitude !== undefined ? solarPosition(latitude, longitude, at) : clockPosition(at);
  return sceneState(position, moonPhase(at), overSky, code);
});

const stars = seededStars(STAR_COUNT);
const rain = seededRain(RAIN_DROPS);
const snow = seededSnow(SNOW_FLAKES);

/** Offset of the shadow disc; the lit fraction follows the synodic cycle. */
const moonShadow = $derived.by(() => {
  const lit = (1 - Math.cos(2 * Math.PI * scene.moon.phase)) / 2;
  return 2 * MOON_RADIUS * lit * (scene.moon.phase < 0.5 ? -1 : 1);
});

$effect(() => {
  onsample({ widgets: scene.widgets });
});

$effect(() => {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = () => {
    if (timer !== undefined) clearTimeout(timer);
    if (document.visibilityState !== "visible") return;
    timer = setTimeout(
      () => {
        at = new Date();
        schedule();
      },
      MINUTE_MS - (Date.now() % MINUTE_MS),
    );
  };

  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      at = new Date();
      schedule();
    } else if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  schedule();
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    if (timer !== undefined) clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisibility);
  };
});

$effect(() => {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  const update = () => (reduced = query.matches);
  update();
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
});

/** Fixed pseudo-random stream, so the scene looks the same on every load. */
function seeded(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function seededStars(count: number): Star[] {
  const random = seeded(0x5eed);
  return Array.from({ length: count }, () => ({
    x: random() * VIEW_WIDTH,
    y: random() * STAR_FIELD_HEIGHT,
    r: 0.5 + random() * 1.1,
    delay: random() * 6,
  }));
}

function seededRain(count: number): Drop[] {
  const random = seeded(0x7a1);
  return Array.from({ length: count }, () => ({
    x: random() * VIEW_WIDTH,
    y: random() * PRECIP_FALL,
    length: 10 + random() * 8,
  }));
}

function seededSnow(count: number): Flake[] {
  const random = seeded(0x5f10);
  return Array.from({ length: count }, () => ({
    x: random() * VIEW_WIDTH,
    y: random() * PRECIP_FALL,
    r: 1.2 + random() * 1.8,
    delay: random() * 4,
  }));
}
</script>

<svg class="scene" viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs>
    <linearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color={scene.top} />
      <stop offset={HORIZON} stop-color={scene.bottom} />
      <stop offset="1" stop-color={scene.bottom} />
    </linearGradient>
    <radialGradient id="scene-sun">
      <stop offset="0" stop-color="#fff6cf" />
      <stop offset="0.45" stop-color="#ffd76a" />
      <stop offset="1" stop-color="#ffb340" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="scene-fog" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.25" stop-color="#c7d2dc" stop-opacity="0" />
      <stop offset="0.52" stop-color="#c7d2dc" stop-opacity="0.9" />
      <stop offset="0.78" stop-color="#c7d2dc" stop-opacity="0.45" />
      <stop offset="1" stop-color="#c7d2dc" stop-opacity="0" />
    </linearGradient>
  </defs>

  <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="url(#scene-sky)" />

  {#if scene.stars > 0}
    <g class="stars" style:opacity={scene.stars}>
      {#each stars as star, index (index)}
        <circle class:twinkle={!reduced} cx={star.x} cy={star.y} r={star.r} style:animation-delay={`-${star.delay}s`} />
      {/each}
    </g>
  {/if}

  <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill={scene.cloudShade} style:opacity={scene.cloudSheet * 0.9} />

  <g style:opacity={scene.sun.opacity}>
    <circle cx={scene.sun.x * VIEW_WIDTH} cy={scene.sun.y * VIEW_HEIGHT} r="64" fill="url(#scene-sun)" />
    <circle cx={scene.sun.x * VIEW_WIDTH} cy={scene.sun.y * VIEW_HEIGHT} r="24" fill="#fff1b8" />
  </g>

  <mask id="scene-moon" maskUnits="userSpaceOnUse" x="0" y="0" width={VIEW_WIDTH} height={VIEW_HEIGHT}>
    <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="#fff" />
    <circle
      cx={scene.moon.x * VIEW_WIDTH}
      cy={scene.moon.y * VIEW_HEIGHT}
      r={MOON_RADIUS}
      fill="#000"
      transform={`translate(${moonShadow} 0)`}
    />
  </mask>
  <circle
    cx={scene.moon.x * VIEW_WIDTH}
    cy={scene.moon.y * VIEW_HEIGHT}
    r={MOON_RADIUS}
    fill="#e9e4d0"
    mask="url(#scene-moon)"
    style:opacity={scene.moon.opacity}
  />

  {#if scene.clouds > 0}
    <g class="clouds" fill={scene.cloudColour} style:opacity={scene.clouds}>
      {#each CLOUDS as cloud (cloud.id)}
        <g transform={`translate(${cloud.x} ${cloud.y}) scale(${cloud.scale})`}>
          <g class="drift" style:animation-duration={`${cloud.duration}s`} style:animation-delay={`-${cloud.delay}s`}>
            <path
              d="M -68 18 C -84 18 -88 0 -72 -8 C -78 -30 -52 -42 -36 -28 C -30 -50 2 -56 14 -34 C 24 -52 56 -46 58 -24 C 80 -28 90 -6 74 4 C 82 10 76 18 64 18 C 28 23 -32 23 -68 18 Z"
            />
          </g>
        </g>
      {/each}
    </g>
  {/if}

  <path d="M0 384 C 160 362 320 402 520 384 S 820 358 1000 386 L1000 560 L0 560 Z" fill={scene.ground} />

  <g transform="translate(540 258)" fill={HOUSE_COLOUR}>
    <rect x="101" y="14" width="13" height="34" />
    <rect x="0" y="62" width="130" height="64" />
    <path d="M-12 62 L65 4 L142 62 Z" />
    <rect x="52" y="100" width="26" height="26" fill={DOOR_COLOUR} />
    <rect x="16" y="78" width="24" height="18" fill="#ffce6b" style:opacity={scene.window} />
    <rect x="90" y="78" width="24" height="18" fill="#ffce6b" style:opacity={scene.window} />
  </g>

  <g transform="translate(790 240)" fill={scene.silhouette}>
    <rect x="-6" y="98" width="14" height="46" />
    <circle cx="1" cy="82" r="44" />
    <circle cx="-26" cy="104" r="28" />
    <circle cx="28" cy="106" r="30" />
    <circle cx="0" cy="50" r="30" />
  </g>

  {#if scene.fog > 0}
    <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="url(#scene-fog)" style:opacity={scene.fog} />
  {/if}

  {#if scene.rain}
    <g class="rain">
      {#each COPY_OFFSETS as copy (copy)}
        <g transform={`translate(0 ${PRECIP_TOP - copy * PRECIP_FALL})`}>
          <g class="fall">
            {#each rain as drop, index (index)}
              <line x1={drop.x} y1={drop.y} x2={drop.x - 4} y2={drop.y + drop.length} />
            {/each}
          </g>
        </g>
      {/each}
    </g>
  {/if}

  {#if scene.snow}
    <g class="snow">
      {#each COPY_OFFSETS as copy (copy)}
        <g transform={`translate(0 ${PRECIP_TOP - copy * PRECIP_FALL})`}>
          <g class="fall">
            {#each snow as flake, index (index)}
              <circle class="flake" cx={flake.x} cy={flake.y} r={flake.r} style:animation-delay={`-${flake.delay}s`} />
            {/each}
          </g>
        </g>
      {/each}
    </g>
  {/if}

  {#if scene.birds && !reduced}
    <g class="birds">
      {#each BIRDS as bird (bird.id)}
        <g transform={`translate(0 ${bird.y})`}>
          <g class="flyer" style:animation-duration={`${bird.duration}s`} style:animation-delay={`${bird.delay}s`}>
            <path class="bird" d="M-11 0 Q -5 -8 0 0 Q 5 -8 11 0" />
          </g>
        </g>
      {/each}
    </g>
  {/if}

  {#if scene.bats && !reduced}
    <g class="bats">
      {#each BATS as bat (bat.id)}
        <g transform={`translate(0 ${bat.y})`}>
          <g class="flyer" style:animation-duration={`${bat.duration}s`} style:animation-delay={`${bat.delay}s`}>
            <path class="bat" d="M-10 0 q 5 -8 10 -2 q 5 -6 10 2 q -5 4 -10 0 q -5 4 -10 0 z" />
          </g>
        </g>
      {/each}
    </g>
  {/if}
</svg>

<style>
.scene {
  position: fixed;
  inset: 0;
  z-index: var(--layer-background);
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.stars circle {
  fill: #f5f1e6;
}

.stars circle.twinkle {
  animation: twinkle 5s ease-in-out infinite;
}

.flyer {
  animation-name: fly;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}

.bird {
  fill: none;
  stroke: #263238;
  stroke-width: 2;
  stroke-linecap: round;
  animation: flap 0.9s ease-in-out infinite alternate;
  transform-box: fill-box;
  transform-origin: center;
}

.bat {
  fill: #b9c2d6;
  animation: flap 0.45s ease-in-out infinite alternate;
  transform-box: fill-box;
  transform-origin: center;
}

.clouds .drift {
  animation: drift 60s ease-in-out infinite alternate;
}

.rain line {
  stroke: #cfe3f5;
  stroke-width: 1.2;
  stroke-linecap: round;
  opacity: 0.6;
}

.snow .flake {
  fill: #f4f8ff;
  opacity: 0.85;
  animation: sway 4s ease-in-out infinite alternate;
}

.fall {
  animation-name: fall;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}

.rain .fall {
  animation-duration: 0.9s;
}

.snow .fall {
  animation-duration: 9s;
}

@keyframes fly {
  from {
    transform: translate(-160px, 0);
  }
  to {
    transform: translate(1160px, 0);
  }
}

@keyframes flap {
  from {
    transform: scaleY(1);
  }
  to {
    transform: scaleY(0.35);
  }
}

@keyframes twinkle {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}

@keyframes drift {
  from {
    transform: translateX(-18px);
  }
  to {
    transform: translateX(18px);
  }
}

/* Must match PRECIP_FALL, so the pair of copies loops without a seam. */
@keyframes fall {
  from {
    transform: translateY(0);
  }
  to {
    transform: translateY(200px);
  }
}

@keyframes sway {
  from {
    transform: translateX(-6px);
  }
  to {
    transform: translateX(6px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .stars circle.twinkle,
  .flyer,
  .bird,
  .bat,
  .clouds .drift,
  .fall,
  .snow .flake {
    animation: none;
  }
}
</style>
