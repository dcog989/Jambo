<script lang="ts">
import { runCanvasEffect } from "./canvas";
import { createRain, MAX_RAIN, type Raindrop, rainCount, stepRain } from "./rain";

/** The diorama is a distant view on a bright sky, so its streaks are shorter. */
const PALE_LENGTH = 0.7;
const LIGHT_COLOUR = "rgb(40 52 68)";
const DARK_COLOUR = "rgb(184 202 224)";
const LIGHT_ALPHA_BOOST = 2;
const DARK_ALPHA_BOOST = 1;
/** Few opacity steps, so drops in each step are batched into one path fill. */
const ALPHA_LEVELS = 8;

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
  /** Lean of each drop's streak; its speed and wind never change, so the trig is done once. */
  let tilts: { cos: number; sin: number }[] = [];

  return runCanvasEffect(element, {
    resize(_context, nextWidth, nextHeight) {
      width = nextWidth;
      skyHeight = Math.max(1, Math.round(ground ? ground(nextWidth, nextHeight) : nextHeight));
      const count = Math.min(MAX_RAIN, Math.max(1, Math.round(rainCount(width, skyHeight) * amount)));
      drops = createRain(count, width, skyHeight);
      // Sorting by alpha lets each opacity batch be filled in one path, far drops first.
      drops.sort((a, b) => a.alpha - b.alpha);
      tilts = drops.map((drop) => {
        // A streak leans by its own path angle, then stretches to the drop's length.
        const slant = Math.atan2(drop.wind, drop.speed);
        return { cos: Math.cos(slant), sin: Math.sin(slant) };
      });
    },
    draw(context, dt) {
      stepRain(drops, dt, width, skyHeight);

      const lengthScale = pale ? PALE_LENGTH : 1;
      const boost = pale ? LIGHT_ALPHA_BOOST : DARK_ALPHA_BOOST;
      context.fillStyle = pale ? LIGHT_COLOUR : DARK_COLOUR;

      let level = -1;
      for (let index = 0; index < drops.length; index += 1) {
        const drop = drops[index];
        const tilt = tilts[index];
        if (!drop || !tilt) continue;

        const next = Math.min(
          ALPHA_LEVELS - 1,
          Math.round(Math.min(1, drop.alpha * boost) * (ALPHA_LEVELS - 1)),
        );
        if (next !== level) {
          if (level >= 0) context.fill();
          context.beginPath();
          context.globalAlpha = next / (ALPHA_LEVELS - 1);
          level = next;
        }

        const length = drop.length * lengthScale;
        const halfWidth = drop.width / 2;
        const sideX = tilt.cos * halfWidth;
        const sideY = tilt.sin * halfWidth;
        context.moveTo(drop.x - sideX, drop.y - sideY);
        context.lineTo(drop.x + sideX, drop.y + sideY);
        context.lineTo(drop.x + tilt.sin * length, drop.y - tilt.cos * length);
        context.closePath();
      }
      if (level >= 0) context.fill();
    },
  });
});
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
