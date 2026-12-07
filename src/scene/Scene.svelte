<script lang="ts">
import Rain from "../bg/Rain.svelte";
import Snow from "../bg/Snow.svelte";
import type { WallpaperSample } from "../contrast/sample";
import type { Effect } from "../model/types";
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
/** Unlit glass, so the windows read by day too. */
const WINDOW_GLASS = "#243742";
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
  ambient = "none",
  onsample,
}: {
  latitude?: number;
  longitude?: number;
  /** Widgets parked top-right read the sky; the other corners read the ground. */
  overSky?: boolean;
  /** Current Open-Meteo weather code; absent draws clear weather. */
  code?: number;
  /** The chosen ambient effect; its own rain or snow already covers the weather. */
  ambient?: Effect;
  onsample: (sample: WallpaperSample) => void;
} = $props();

let at = $state(new Date());
let reduced = $state(false);
/** Dev-only overrides; null follows the real clock and weather. */
let previewMinutes = $state<number | null>(null);
let previewCode = $state<number | null>(null);

const dev = import.meta.env.DEV;
const previewing = $derived(previewMinutes !== null);
const liveMinutes = $derived(at.getHours() * 60 + at.getMinutes());
const shownMinutes = $derived(previewMinutes ?? liveMinutes);
const shownCode = $derived(previewCode ?? code);

const scene = $derived.by(() => {
  const when =
    previewMinutes === null
      ? at
      : new Date(at.getFullYear(), at.getMonth(), at.getDate(), Math.floor(previewMinutes / 60), previewMinutes % 60);
  const previewLatitude = previewing && dev ? PREVIEW_LOCATION.latitude : undefined;
  const previewLongitude = previewing && dev ? PREVIEW_LOCATION.longitude : undefined;
  const latitudeUsed = latitude ?? previewLatitude;
  const longitudeUsed = longitude ?? previewLongitude;
  const position =
    latitudeUsed !== undefined && longitudeUsed !== undefined
      ? solarPosition(latitudeUsed, longitudeUsed, when)
      : clockPosition(when);
  return sceneState(position, moonPhase(when), overSky, shownCode);
});

const stars = seededStars(STAR_COUNT);

/** The app's own effects draw the precipitation; the diorama only supplies the weather. */
const showRain = $derived(scene.rain !== "none" && ambient !== "rain");
const showSnow = $derived(scene.snow && ambient !== "snow");
const rainDensity = $derived(scene.rain === "drizzle" ? 0.8 : 1.7);
/** The scene is bright from dawn to dusk, so the shared effect needs dark rain. */
const paleScene = $derived(scene.window < 0.5);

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

function clockLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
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

  {#if scene.rain === "storm"}
    <rect class="flash" width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="#dfe6ff" />
  {/if}

  <path d="M0 384 C 160 362 320 402 520 384 S 820 358 1000 386 L1000 560 L0 560 Z" fill={scene.ground} />

  <g transform="translate(540 258)" fill={HOUSE_COLOUR}>
    <rect x="101" y="14" width="13" height="34" />
    <rect x="0" y="62" width="130" height="64" />
    <path d="M-12 62 L65 4 L142 62 Z" />
    <rect x="52" y="100" width="26" height="26" fill={DOOR_COLOUR} />
    <rect x="16" y="78" width="24" height="18" fill={WINDOW_GLASS} />
    <rect x="90" y="78" width="24" height="18" fill={WINDOW_GLASS} />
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
            <g transform="scale(0.85)">
              <path
                class="bat"
                d="M -17 3 C -13 -5 -8 -8 -4 -3 C -2 -6 2 -6 4 -3 C 8 -8 13 -5 17 3 C 11 2 8 4 6 9 C 4 7 2 7 0 10 C -2 7 -4 7 -6 9 C -8 4 -11 2 -17 3 Z"
              />
            </g>
          </g>
        </g>
      {/each}
    </g>
  {/if}
</svg>

{#if showRain}
  <Rain density={rainDensity} light={paleScene} />
{/if}

{#if showSnow}
  <Snow />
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
    <button
      type="button"
      onclick={() => {
        previewMinutes = null;
        previewCode = null;
      }}
    >
      Live
    </button>
  </details>
{/if}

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

.preview {
  position: fixed;
  bottom: 1rem;
  left: 1rem;
  z-index: var(--layer-settings);
  max-width: calc(100vw - 2rem);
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
  fill: #2f3a52;
  animation: bat-flap 0.55s ease-in-out infinite alternate;
  transform-box: fill-box;
  transform-origin: center;
}

.clouds .drift {
  animation: drift 60s ease-in-out infinite alternate;
}

.flash {
  opacity: 0;
  animation: flash 9s linear infinite;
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

@keyframes bat-flap {
  from {
    transform: scaleY(1);
  }
  to {
    transform: scaleY(0.55);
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
  .stars circle.twinkle,
  .flyer,
  .bird,
  .bat,
  .clouds .drift,
  .flash {
    animation: none;
  }
}
</style>
