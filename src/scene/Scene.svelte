<script lang="ts">
import type { WallpaperSample } from "../contrast/sample";
import {
  BILLOWY_CLOUD,
  type CloudShape,
  HUGE_CLOUD,
  LONG_CLOUD,
  PUFFY_CLOUD,
  ROUND_CLOUD,
  SHORT_CLOUD,
  SMALL_CLOUD,
  STRETCH_CLOUD,
  WIDE_CLOUD,
} from "./clouds";
import { HORIZON, sceneState, VIEW_HEIGHT, VIEW_WIDTH } from "./scene";
import { clockMoon, clockPosition, moonPhase, moonPosition, solarPosition } from "./solar";
import { crestY, GROUND_CREST, TREES } from "./trees";

const MINUTE_MS = 60_000;
const MOON_RADIUS = 15;
const STAR_COUNT = 54;
const STAR_FIELD_HEIGHT = 340;
/** Preview starts from London when no weather city is set, so a chosen date moves the sun. */
const PREVIEW_LOCATION = { latitude: 51.5, longitude: -0.13 };
const PREVIEW_WEATHER = [
  { code: 0, label: "Clear" },
  { code: 1, label: "Mainly clear" },
  { code: 2, label: "Partly cloudy" },
  { code: 3, label: "Overcast" },
  { code: 45, label: "Fog" },
  { code: 51, label: "Drizzle" },
  { code: 61, label: "Rain" },
  { code: 71, label: "Snow" },
  { code: 80, label: "Showers" },
  { code: 95, label: "Storm" },
];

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

interface Cloud {
  id: number;
  y: number;
  width: number;
  shape: CloudShape;
  /** Start along the wrap path, 0–1, so the puffs stay spread. */
  phase: number;
}

const CLOUD_UNITS = 100;
/** Wrap path across the view, in view units; clouds re-enter from the left. */
const CLOUD_START = -200;
const CLOUD_TRAVEL = 1400;
/** Drift in view units per second: a barely-there breeze at a standstill. */
const CLOUD_BREEZE = 1;
/**
 * Wind adds speed on a 1.5 power curve, so light air stays slow while strong wind
 * keeps a clear lead; a linear scale made 5 km/h race the same as a gale.
 */
const CLOUD_WIND_FACTOR = 0.1;
const CLOUD_WIND_EXPONENT = 1.5;

/** View units per second: 5 km/h takes minutes to cross, 40 km/h under one. */
function cloudSpeed(windKph: number): number {
  return CLOUD_BREEZE + CLOUD_WIND_FACTOR * Math.max(0, windKph) ** CLOUD_WIND_EXPONENT;
}

/** Screen y of the ground crest for a viewport, matching the scene's bottom-aligned slice. */
const groundLine = (width: number, height: number) =>
  height - (VIEW_HEIGHT - HORIZON * VIEW_HEIGHT) * Math.max(width / VIEW_WIDTH, height / VIEW_HEIGHT);

/** Slots in reveal order; phases follow a binary sequence, so any count spreads evenly round the wrap. */
const CLOUDS: Cloud[] = [
  { id: 0, y: 62, width: 100, shape: SMALL_CLOUD, phase: 0.5 },
  { id: 1, y: 55, width: 130, shape: BILLOWY_CLOUD, phase: 0.25 },
  { id: 2, y: 70, width: 145, shape: PUFFY_CLOUD, phase: 0.75 },
  { id: 3, y: 118, width: 145, shape: WIDE_CLOUD, phase: 0.125 },
  { id: 4, y: 135, width: 100, shape: SHORT_CLOUD, phase: 0.625 },
  { id: 5, y: 182, width: 95, shape: ROUND_CLOUD, phase: 0.375 },
  { id: 6, y: 132, width: 125, shape: LONG_CLOUD, phase: 0.875 },
  { id: 7, y: 95, width: 150, shape: HUGE_CLOUD, phase: 0.0625 },
  { id: 8, y: 150, width: 120, shape: STRETCH_CLOUD, phase: 0.5625 },
];

let {
  latitude,
  longitude,
  overSky = false,
  code,
  wind,
  onsample,
}: {
  latitude?: number;
  longitude?: number;
  /** Widgets parked top-right read the sky; the other corners read the ground. */
  overSky?: boolean;
  /** Current Open-Meteo weather code; absent draws clear weather. */
  code?: number;
  /** Wind speed in km/h, setting how fast the clouds drift. */
  wind?: number;
  onsample: (sample: WallpaperSample) => void;
} = $props();

let at = $state(new Date());
let reduced = $state(false);
/** Dev-only overrides; null follows the real clock and weather. */
let previewMinutes = $state<number | null>(null);
let previewCode = $state<number | null>(null);
let previewWind = $state<number | null>(null);

const dev = import.meta.env.DEV;
const previewing = $derived(previewMinutes !== null);
const liveMinutes = $derived(at.getHours() * 60 + at.getMinutes());
const shownMinutes = $derived(previewMinutes ?? liveMinutes);
const shownCode = $derived(previewCode ?? code);
const shownWind = $derived(previewWind ?? wind ?? 0);
/** Seconds for a cloud to cross the wrap path. */
const cloudDuration = $derived(CLOUD_TRAVEL / cloudSpeed(shownWind));

const scene = $derived.by(() => {
  const when =
    previewMinutes === null
      ? at
      : new Date(at.getFullYear(), at.getMonth(), at.getDate(), Math.floor(previewMinutes / 60), previewMinutes % 60);
  const previewLatitude = previewing && dev ? PREVIEW_LOCATION.latitude : undefined;
  const previewLongitude = previewing && dev ? PREVIEW_LOCATION.longitude : undefined;
  const latitudeUsed = latitude ?? previewLatitude;
  const longitudeUsed = longitude ?? previewLongitude;
  const sun =
    latitudeUsed !== undefined && longitudeUsed !== undefined
      ? solarPosition(latitudeUsed, longitudeUsed, when)
      : clockPosition(when);
  const moon =
    latitudeUsed !== undefined && longitudeUsed !== undefined
      ? moonPosition(latitudeUsed, longitudeUsed, when)
      : clockMoon(when);
  return sceneState(sun, moon, moonPhase(when), overSky, shownCode);
});

const stars = seededStars(STAR_COUNT);

/** The slice crops the viewBox sides when the window is narrower than 16:9. */
let viewportAspect = $state(VIEW_WIDTH / VIEW_HEIGHT);

$effect(() => {
  const update = () => {
    const root = document.documentElement;
    viewportAspect = root.clientWidth / root.clientHeight;
  };
  update();
  window.addEventListener("resize", update);
  return () => window.removeEventListener("resize", update);
});

/** Width of the viewBox the slice shows: the full width on 16:9 and wider, less when the window is narrow. */
const visibleWidth = $derived(Math.min(VIEW_WIDTH, VIEW_HEIGHT * viewportAspect));
/** Keeps the treeline spread across the visible slice, so narrow windows do not crop it. */
const treeline = $derived(
  TREES.map((tree) => ({
    ...tree,
    x: (VIEW_WIDTH - visibleWidth) / 2 + (tree.x / VIEW_WIDTH) * visibleWidth,
  })),
);

/** The diorama owns the weather, so the effect layer is off while it is showing. */
const showRain = $derived(scene.rain !== "none");
const showSnow = $derived(scene.snow);
const rainDensity = $derived(scene.rain === "drizzle" ? 0.8 : 1.7);
/** The scene is bright from dawn to dusk, so the shared effect needs dark rain. */
const paleScene = $derived(scene.window < 0.5);

/**
 * Terminator as a half-ellipse: its semi-minor axis shrinks to nothing at the
 * quarters (straight edge) and matches the disc at new and full.
 */
const moonShape = $derived.by(() => {
  const lit = (1 - Math.cos(2 * Math.PI * scene.moon.phase)) / 2;
  return {
    rx: MOON_RADIUS * Math.abs(2 * lit - 1),
    /** A gibbous moon fills past the centre; a crescent stops short of it. */
    sweep: lit > 0.5 ? 1 : 0,
    /** Waxing nights light the right limb, waning nights the left. */
    waxing: scene.moon.phase <= 0.5,
  };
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
  return Array.from({ length: count }, () => {
    const x = random() * VIEW_WIDTH;
    const y = random() * STAR_FIELD_HEIGHT;
    const roll = random() ** 2;
    return {
      x,
      y,
      d: sparkle(0.5 + roll),
      brightness: 0.45 + roll * 0.55,
      delay: random() * 6,
      duration: 4 + random() * 4,
    };
  });
}

/** Four-point sparkle with thin arms; at this size a circle reads as a blob. */
function sparkle(radius: number): string {
  const waist = radius * 0.22;
  return `M 0 ${-radius} L ${waist} ${-waist} L ${radius} 0 L ${waist} ${waist} L 0 ${radius} L ${-waist} ${waist} L ${-radius} 0 L ${-waist} ${-waist} Z`;
}

function clockLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
</script>

<svg
  class="backdrop scene"
  viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
  preserveAspectRatio="xMidYMax slice"
  aria-hidden="true"
>
  <defs>
    <linearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color={scene.top} />
      <stop offset={HORIZON} stop-color={scene.bottom} />
      <stop offset="1" stop-color={scene.bottom} />
    </linearGradient>
    <radialGradient id="scene-sun">
      <stop offset="0" stop-color={scene.sun.core} />
      <stop offset="0.45" stop-color={scene.sun.glow} />
      <stop offset="1" stop-color={scene.sun.glow} stop-opacity="0" />
    </radialGradient>
    <linearGradient id="scene-fog" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.1" stop-color={scene.fogColour} stop-opacity="0" />
      <stop offset="0.45" stop-color={scene.fogColour} stop-opacity="0.95" />
      <stop offset="0.75" stop-color={scene.fogColour} stop-opacity="0.6" />
      <stop offset="1" stop-color={scene.fogColour} stop-opacity="0.15" />
    </linearGradient>
    <filter id="scene-snow-soft" x="-5%" y="-200%" width="110%" height="500%">
      <feGaussianBlur stdDeviation="1.6" />
    </filter>
  </defs>

  <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="url(#scene-sky)" />

  {#if scene.stars > 0}
    <g class="stars" style:opacity={scene.stars}>
      {#each stars as star, index (index)}
        <path
          class:twinkle={!reduced}
          d={star.d}
          transform={`translate(${star.x} ${star.y})`}
          fill-opacity={star.brightness}
          style:animation-delay={`-${star.delay}s`}
          style:animation-duration={`${star.duration}s`}
        />
      {/each}
    </g>
  {/if}

  <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill={scene.cloudShade} style:opacity={scene.cloudSheet * 0.9} />

  <g style:opacity={scene.sun.opacity}>
    <circle cx={scene.sun.x * VIEW_WIDTH} cy={scene.sun.y * VIEW_HEIGHT} r="64" fill="url(#scene-sun)" />
    <circle cx={scene.sun.x * VIEW_WIDTH} cy={scene.sun.y * VIEW_HEIGHT} r="24" fill={scene.sun.core} />
  </g>

  <mask id="scene-moon" maskUnits="userSpaceOnUse" x="0" y="0" width={VIEW_WIDTH} height={VIEW_HEIGHT}>
    <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="#000" />
    <g
      transform={`translate(${scene.moon.x * VIEW_WIDTH} ${scene.moon.y * VIEW_HEIGHT}) scale(${moonShape.waxing ? 1 : -1} 1)`}
    >
      <path
        d={`M 0 ${-MOON_RADIUS} A ${MOON_RADIUS} ${MOON_RADIUS} 0 0 1 0 ${MOON_RADIUS} A ${moonShape.rx} ${MOON_RADIUS} 0 0 ${moonShape.sweep} 0 ${-MOON_RADIUS} Z`}
        fill="#fff"
      />
    </g>
  </mask>
  <circle
    cx={scene.moon.x * VIEW_WIDTH}
    cy={scene.moon.y * VIEW_HEIGHT}
    r={MOON_RADIUS}
    fill={scene.moon.core}
    mask="url(#scene-moon)"
    style:opacity={scene.moon.opacity}
  />

  {#if scene.clouds > 0}
    <g class="clouds">
      {#each CLOUDS.slice(0, scene.cloudCount) as cloud (cloud.id)}
        <g transform={`translate(${CLOUD_START + (reduced ? cloud.phase * CLOUD_TRAVEL : 0)} ${cloud.y})`}>
          <g
            class="drift"
            style={`--cloud-travel: ${CLOUD_TRAVEL}px; animation-duration: ${cloudDuration}s; animation-delay: ${-cloud.phase * cloudDuration}s`}
          >
            <g transform={`scale(${cloud.width / CLOUD_UNITS})`}>
              <path d={cloud.shape.shade} fill={scene.cloudUnder} />
              <path d={cloud.shape.body} fill={scene.cloudColour} />
              {#each cloud.shape.details as detail, index (index)}
                <path d={detail} fill={scene.cloudUnder} />
              {/each}
            </g>
          </g>
        </g>
      {/each}
    </g>
  {/if}

  {#if scene.rain === "storm"}
    <rect class="flash" width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="#dfe6ff" />
  {/if}

  <path d={`${GROUND_CREST} L${VIEW_WIDTH} ${VIEW_HEIGHT} L0 ${VIEW_HEIGHT} Z`} fill={scene.ground} />

  {#if scene.snow}
    <path class="snow-cap" d={GROUND_CREST} filter="url(#scene-snow-soft)" />
  {/if}

  <!-- Firs and spruce on the left, broadleaves on the right; each trunk sits on the crest. -->
  {#each treeline as tree (tree.x)}
    <g transform={`translate(${tree.x} ${crestY(tree.x)}) scale(${tree.scale})`}>
      <path d={tree.trunk} fill={scene.trunk} />
      {#each tree.foliage as d, index (index)}
        <path {d} fill={scene.foliage} />
      {/each}
    </g>
  {/each}

  {#if scene.fog > 0}
    <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="url(#scene-fog)" style:opacity={scene.fog} />
  {/if}
</svg>

{#if showRain}
  {#await import("../bg/Rain.svelte") then { default: Rain }}
    <Rain density={rainDensity} light={paleScene} floor={groundLine} />
  {/await}
{/if}

{#if showSnow}
  {#await import("../bg/Snow.svelte") then { default: Snow }}
    <Snow floor={groundLine} />
  {/await}
{/if}

{#if dev}
  <details class="preview">
    <summary>Scene preview</summary>
    <label>
      Time
      <input
        type="range"
        min="0"
        max="1435"
        step="5"
        value={shownMinutes}
        oninput={(event) => (previewMinutes = Number((event.currentTarget as HTMLInputElement).value))}
      >
      <output>{clockLabel(shownMinutes)}</output>
    </label>
    <label>
      Weather
      <select
        value={previewCode === null ? "" : String(previewCode)}
        onchange={(event) => {
          const value = (event.currentTarget as HTMLSelectElement).value;
          previewCode = value === "" ? null : Number(value);
        }}
      >
        <option value="">Live</option>
        {#each PREVIEW_WEATHER as item (item.code)}
          <option value={String(item.code)}>{item.label}</option>
        {/each}
      </select>
    </label>
    <label>
      Wind
      <input
        type="range"
        min="0"
        max="80"
        step="5"
        value={shownWind}
        oninput={(event) => (previewWind = Number((event.currentTarget as HTMLInputElement).value))}
      >
      <output>{shownWind} km/h</output>
    </label>
    <button
      type="button"
      onclick={() => {
        previewMinutes = null;
        previewCode = null;
        previewWind = null;
      }}
    >
      Live
    </button>
  </details>
{/if}

<style>
.scene {
  display: block;
}

.preview {
  position: fixed;
  bottom: 1rem;
  left: 1rem;
  z-index: var(--layer-settings);
  max-width: calc(100vw - var(--page-inset));
  padding: 0.4rem 0.6rem;
  border-radius: var(--radius-medium);
  background: rgb(0 0 0 / 0.65);
  color: #f2f2f2;
  font-size: 0.75rem;
  opacity: 0.55;
  transition: opacity var(--hover-duration) ease;
}

.preview[open],
.preview:hover,
.preview:focus-within {
  opacity: 1;
}

.preview summary {
  cursor: pointer;
}

.preview[open] summary {
  margin-bottom: 0.4rem;
}

.preview label {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.35rem;
}

.preview input,
.preview select {
  padding: 0.1rem 0.25rem;
  font-size: 0.75rem;
  color-scheme: dark;
}

.preview input[type="range"] {
  width: 8rem;
  padding: 0;
}

.preview output {
  min-width: 2.6em;
  font-variant-numeric: tabular-nums;
}

.preview button {
  margin-top: 0.45rem;
  padding: 0.15rem 0.5rem;
  font-size: 0.75rem;
}

.stars path {
  fill: #f5f1e6;
}

.stars path.twinkle {
  animation-name: twinkle;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}

.clouds .drift {
  animation-name: drift;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}

.snow-cap {
  fill: none;
  stroke: #f6faff;
  stroke-width: 10;
  stroke-linecap: round;
  stroke-opacity: 0.85;
  animation: settle 50s ease-out forwards;
}

.flash {
  opacity: 0;
  animation: flash 9s linear infinite;
}

@keyframes twinkle {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.2;
  }
}

@keyframes drift {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(var(--cloud-travel));
  }
}

@keyframes settle {
  from {
    stroke-width: 0;
  }
}

@keyframes flash {
  0%,
  86%,
  89%,
  93%,
  100% {
    opacity: 0;
  }
  87% {
    opacity: 0.55;
  }
  88% {
    opacity: 0.1;
  }
  90% {
    opacity: 0.35;
  }
  92% {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .stars path.twinkle,
  .clouds .drift,
  .snow-cap,
  .flash {
    animation: none;
  }
}
</style>
