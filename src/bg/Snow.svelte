<script lang="ts">
import { runCanvasLoop } from "./loop";
import { createSnow, type Flake, snowCount, stepSnow } from "./snow";

const SPRITE_PIXELS = 32;

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;
  const context = element.getContext("2d");
  if (!context) return;

  let width = 0;
  let height = 0;
  let flakes: Flake[] = [];
  let sprite: HTMLCanvasElement | null = null;

  /** One soft disc reused for every flake, so each is a single drawImage. */
  function createSprite(): HTMLCanvasElement {
    const dot = document.createElement("canvas");
    dot.width = SPRITE_PIXELS;
    dot.height = SPRITE_PIXELS;
    const painter = dot.getContext("2d");
    if (painter) {
      const centre = SPRITE_PIXELS / 2;
      const gradient = painter.createRadialGradient(centre, centre, 0, centre, centre, centre);
      gradient.addColorStop(0, "rgb(255 255 255 / 1)");
      gradient.addColorStop(0.45, "rgb(255 255 255 / 0.8)");
      gradient.addColorStop(1, "rgb(255 255 255 / 0)");
      painter.fillStyle = gradient;
      painter.fillRect(0, 0, SPRITE_PIXELS, SPRITE_PIXELS);
    }
    return dot;
  }

  return runCanvasLoop(element, {
    init() {
      sprite = createSprite();
    },
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      flakes = createSnow(snowCount(width, height), width, height);
    },
    draw(dt) {
      context.clearRect(0, 0, width, height);
      stepSnow(flakes, dt, width, height);
      if (!sprite) return;

      for (const flake of flakes) {
        const size = flake.radius * 2;
        context.globalAlpha = flake.alpha;
        context.drawImage(sprite, flake.x - flake.radius, flake.y - flake.radius, size, size);
      }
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
