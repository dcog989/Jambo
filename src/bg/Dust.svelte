<script lang="ts">
import { runCanvasEffect } from "./canvas";
import { createFairies, type Fairy, fairyCount, stepFairies } from "./dust";

const SPRITE_PIXELS = 64;
/** Radial falloff of the disc: a short core, then a wide soft tail that blends into the wallpaper. */
const SPRITE_STOPS: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.15, 0.9],
  [0.4, 0.55],
  [0.7, 0.22],
  [0.9, 0.05],
  [1, 0],
];

const sprites = new Map<string, HTMLCanvasElement>();

/** One pre-blurred disc per colour, so each frame is a single drawImage instead of an arc and fill. */
function sprite(color: string): HTMLCanvasElement {
  const cached = sprites.get(color);
  if (cached) return cached;
  const element = document.createElement("canvas");
  element.width = SPRITE_PIXELS;
  element.height = SPRITE_PIXELS;
  const context = element.getContext("2d");
  if (context) {
    const centre = SPRITE_PIXELS / 2;
    const gradient = context.createRadialGradient(centre, centre, 0, centre, centre, centre);
    for (const [offset, alpha] of SPRITE_STOPS) gradient.addColorStop(offset, `rgb(${color} / ${alpha})`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, SPRITE_PIXELS, SPRITE_PIXELS);
  }
  sprites.set(color, element);
  return element;
}

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;

  let width = 0;
  let height = 0;
  let fairies: Fairy[] = [];

  return runCanvasEffect(element, {
    resize(_context, nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      fairies = createFairies(fairyCount(width, height), width, height);
    },
    draw(context, dt) {
      stepFairies(fairies, dt, width, height);

      for (const fairy of fairies) {
        const size = fairy.radius * 2;
        context.globalAlpha = fairy.alpha;
        context.drawImage(sprite(fairy.color), fairy.x - fairy.radius, fairy.y - fairy.radius, size, size);
      }
    },
  });
});
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
