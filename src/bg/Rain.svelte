<script lang="ts">
import { runCanvasLoop } from "./loop";
import { createRain, MAX_RAIN, type Raindrop, rainCount, stepRain, WIND } from "./rain";

const STREAK_WIDTH = 4;
const STREAK_HEIGHT = 64;

let {
  density = 1,
  light = false,
  floor,
}: {
  density?: number;
  light?: boolean;
  /** Ground line in px; drops recycle there rather than at the viewport bottom. */
  floor?: (width: number, height: number) => number;
} = $props();

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;
  const context = element.getContext("2d");
  if (!context) return;
  // Read the props here so a change restarts the loop with the new count and tone.
  const amount = density;
  const pale = light;
  const ground = floor;

  let width = 0;
  let height = 0;
  let skyHeight = 0;
  let drops: Raindrop[] = [];
  /** Lean of each drop's streak; its speed never changes, so the trig is done once. */
  let tilts: { cos: number; sin: number }[] = [];
  let streak: HTMLCanvasElement | null = null;

  /** One tapered sprite reused for every drop: transparent tail, bright head. */
  function createStreak(): HTMLCanvasElement {
    const sprite = document.createElement("canvas");
    sprite.width = STREAK_WIDTH;
    sprite.height = STREAK_HEIGHT;
    const painter = sprite.getContext("2d");
    if (painter) {
      const gradient = painter.createLinearGradient(0, 0, 0, STREAK_HEIGHT);
      if (pale) {
        // Dark streaks for a bright diorama sky; light streaks vanish against it.
        gradient.addColorStop(0, "rgb(32 44 58 / 0)");
        gradient.addColorStop(0.72, "rgb(38 52 68 / 0.55)");
        gradient.addColorStop(1, "rgb(46 62 80 / 1)");
      } else {
        gradient.addColorStop(0, "rgb(210 228 255 / 0)");
        gradient.addColorStop(0.72, "rgb(210 228 255 / 0.5)");
        gradient.addColorStop(1, "rgb(234 242 255 / 1)");
      }
      painter.fillStyle = gradient;
      painter.fillRect(0, 0, STREAK_WIDTH, STREAK_HEIGHT);
    }
    return sprite;
  }

  return runCanvasLoop(element, {
    init() {
      streak = createStreak();
    },
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      skyHeight = Math.max(1, Math.round(ground ? ground(nextWidth, nextHeight) : nextHeight));
      const count = Math.min(MAX_RAIN, Math.max(1, Math.round(rainCount(width, skyHeight) * amount)));
      drops = createRain(count, width, skyHeight);
      tilts = drops.map((drop) => {
        // A streak leans by its own path angle, then stretches to the drop's length.
        const slant = Math.atan2(WIND, drop.speed);
        return { cos: Math.cos(slant), sin: Math.sin(slant) };
      });
    },
    draw(dt) {
      context.clearRect(0, 0, width, height);
      stepRain(drops, dt, width, skyHeight);
      if (!streak) return;

      for (let index = 0; index < drops.length; index += 1) {
        const drop = drops[index];
        const tilt = tilts[index];
        if (!drop || !tilt) continue;
        context.globalAlpha = Math.min(1, drop.alpha * (pale ? 2.6 : 1));
        context.setTransform(tilt.cos, tilt.sin, -tilt.sin, tilt.cos, drop.x, drop.y);
        context.drawImage(streak, -drop.width / 2, -drop.length, drop.width, drop.length);
      }
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalAlpha = 1;
    },
  });
});
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
