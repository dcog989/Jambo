<script lang="ts">
import { runCanvasEffect } from "./canvas";
import { createSnow, type Flake, snowCount, stepSnow } from "./snow";

const SPRITE_PIXELS = 32;

let {
  floor,
}: {
  /** Ground line in px; flakes recycle there rather than at the viewport bottom. */
  floor?: (width: number, height: number) => number;
} = $props();

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;

  const ground = floor;

  let width = 0;
  let skyHeight = 0;
  let flakes: Flake[] = [];
  /** Tilt of each flake; its angle never changes, so the trig is done once. */
  let tilts: { cos: number; sin: number }[] = [];
  let sprite: HTMLCanvasElement | null = null;

  /** One soft sprite reused for every flake, tilted and squashed per flake. */
  function createSprite(): HTMLCanvasElement {
    const dot = document.createElement("canvas");
    dot.width = SPRITE_PIXELS;
    dot.height = SPRITE_PIXELS;
    const painter = dot.getContext("2d");
    if (painter) {
      const centre = SPRITE_PIXELS / 2;
      const gradient = painter.createRadialGradient(centre, centre, 0, centre, centre, centre);
      // Baked soft edge; each flake squashes and tilts it, so no two flakes match.
      gradient.addColorStop(0, "rgb(255 255 255 / 1)");
      gradient.addColorStop(0.45, "rgb(255 255 255 / 0.85)");
      gradient.addColorStop(0.75, "rgb(255 255 255 / 0.4)");
      gradient.addColorStop(1, "rgb(255 255 255 / 0)");
      painter.fillStyle = gradient;
      painter.fillRect(0, 0, SPRITE_PIXELS, SPRITE_PIXELS);
    }
    return dot;
  }

  return runCanvasEffect(element, {
    init() {
      sprite = createSprite();
    },
    resize(_context, nextWidth, nextHeight) {
      width = nextWidth;
      skyHeight = Math.max(1, Math.round(ground ? ground(nextWidth, nextHeight) : nextHeight));
      flakes = createSnow(snowCount(width, skyHeight), width, skyHeight);
      tilts = flakes.map((flake) => ({ cos: Math.cos(flake.angle), sin: Math.sin(flake.angle) }));
    },
    draw(context, dt) {
      stepSnow(flakes, dt, width, skyHeight);
      if (!sprite) return;

      for (let index = 0; index < flakes.length; index += 1) {
        const flake = flakes[index];
        const tilt = tilts[index];
        if (!flake || !tilt) continue;
        const size = flake.radius * 2;
        context.globalAlpha = flake.alpha;
        // Rotate then squash on one axis, giving a tilted soft ellipse.
        context.setTransform(tilt.cos, tilt.sin, -tilt.sin * flake.aspect, tilt.cos * flake.aspect, flake.x, flake.y);
        context.drawImage(sprite, -flake.radius, -flake.radius, size, size);
      }
    },
  });
});
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
