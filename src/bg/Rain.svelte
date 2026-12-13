<script lang="ts">
import { runCanvasEffect } from "./canvas";
import { createRain, MAX_RAIN, type Raindrop, rainCount, stepRain, WIND } from "./rain";

const STREAK_WIDTH = 4;
const STREAK_HEIGHT = 64;
/** The diorama is a distant view on a bright sky, so its streaks are shorter. */
const PALE_LENGTH = 0.7;
/** The per-drop alpha alone is too faint to read over a picture, so every streak is boosted. */
const ALPHA_BOOST = 2.4;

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
  // Read the props here so a change restarts the loop with the new count and tone.
  const amount = density;
  const pale = light;
  const ground = floor;

  let width = 0;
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
        // White streaks against the diorama's bright sky; dark ones read as soot.
        gradient.addColorStop(0, "rgb(238 238 238 / 0)");
        gradient.addColorStop(0.72, "rgb(238 238 238 / 0.4)");
        gradient.addColorStop(1, "rgb(238 238 238 / 0.65)");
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

  return runCanvasEffect(element, {
    init() {
      streak = createStreak();
    },
    resize(_context, nextWidth, nextHeight) {
      width = nextWidth;
      skyHeight = Math.max(1, Math.round(ground ? ground(nextWidth, nextHeight) : nextHeight));
      const count = Math.min(MAX_RAIN, Math.max(1, Math.round(rainCount(width, skyHeight) * amount)));
      drops = createRain(count, width, skyHeight);
      tilts = drops.map((drop) => {
        // A streak leans by its own path angle, then stretches to the drop's length.
        const slant = Math.atan2(WIND, drop.speed);
        return { cos: Math.cos(slant), sin: Math.sin(slant) };
      });
    },
    draw(context, dt) {
      stepRain(drops, dt, width, skyHeight);
      if (!streak) return;

      const lengthScale = pale ? PALE_LENGTH : 1;
      for (let index = 0; index < drops.length; index += 1) {
        const drop = drops[index];
        const tilt = tilts[index];
        if (!drop || !tilt) continue;
        const length = drop.length * lengthScale;
        context.globalAlpha = Math.min(1, drop.alpha * ALPHA_BOOST);
        context.setTransform(tilt.cos, tilt.sin, -tilt.sin, tilt.cos, drop.x, drop.y);
        context.drawImage(streak, -drop.width / 2, -length, drop.width, length);
      }
    },
  });
});
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
