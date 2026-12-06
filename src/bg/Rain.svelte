<script lang="ts">
import { runCanvasLoop } from "./loop";
import { createRain, type Raindrop, rainCount, stepRain, WIND } from "./rain";

const STREAK_WIDTH = 4;
const STREAK_HEIGHT = 64;

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;
  const context = element.getContext("2d");
  if (!context) return;

  let width = 0;
  let height = 0;
  let drops: Raindrop[] = [];
  let streak: HTMLCanvasElement | null = null;

  /** One tapered sprite reused for every drop: transparent tail, bright head. */
  function createStreak(): HTMLCanvasElement {
    const sprite = document.createElement("canvas");
    sprite.width = STREAK_WIDTH;
    sprite.height = STREAK_HEIGHT;
    const painter = sprite.getContext("2d");
    if (painter) {
      const gradient = painter.createLinearGradient(0, 0, 0, STREAK_HEIGHT);
      gradient.addColorStop(0, "rgb(210 228 255 / 0)");
      gradient.addColorStop(0.72, "rgb(210 228 255 / 0.5)");
      gradient.addColorStop(1, "rgb(234 242 255 / 1)");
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
      drops = createRain(rainCount(width, height), width, height);
    },
    draw(dt) {
      context.clearRect(0, 0, width, height);
      stepRain(drops, dt, width, height);
      if (!streak) return;

      for (const drop of drops) {
        // A streak leans by its own path angle, then stretches to the drop's length.
        const slant = Math.atan2(WIND, drop.speed);
        const cos = Math.cos(slant);
        const sin = Math.sin(slant);
        context.globalAlpha = drop.alpha;
        context.setTransform(cos, sin, -sin, cos, drop.x, drop.y);
        context.drawImage(streak, -drop.width / 2, -drop.length, drop.width, drop.length);
      }
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalAlpha = 1;
    },
  });
});
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
canvas {
  position: fixed;
  inset: 0;
  z-index: var(--layer-background);
  width: 100vw;
  height: 100vh;
  pointer-events: none;
}
</style>
