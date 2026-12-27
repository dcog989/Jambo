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
  /** Two sprites, both tilted and squashed per flake, so the fall is not uniform dots. */
  let sprites: { dot: HTMLCanvasElement; crystal: HTMLCanvasElement } | null = null;

  function spriteCanvas(): { canvas: HTMLCanvasElement; painter: CanvasRenderingContext2D | null } {
    const canvas = document.createElement("canvas");
    canvas.width = SPRITE_PIXELS;
    canvas.height = SPRITE_PIXELS;
    return { canvas, painter: canvas.getContext("2d") };
  }

  /** Soft disc for distant flakes; the wide falloff blends into the sky. */
  function createDot(): HTMLCanvasElement {
    const { canvas, painter } = spriteCanvas();
    if (painter) {
      const centre = SPRITE_PIXELS / 2;
      const gradient = painter.createRadialGradient(centre, centre, 0, centre, centre, centre);
      gradient.addColorStop(0, "rgb(255 255 255 / 1)");
      gradient.addColorStop(0.45, "rgb(255 255 255 / 0.85)");
      gradient.addColorStop(0.75, "rgb(255 255 255 / 0.4)");
      gradient.addColorStop(1, "rgb(255 255 255 / 0)");
      painter.fillStyle = gradient;
      painter.fillRect(0, 0, SPRITE_PIXELS, SPRITE_PIXELS);
    }
    return canvas;
  }

  /** Six-pointed crystal: three crossing arms, softened by the scale-down at draw time. */
  function createCrystal(): HTMLCanvasElement {
    const { canvas, painter } = spriteCanvas();
    if (painter) {
      const centre = SPRITE_PIXELS / 2;
      painter.translate(centre, centre);
      painter.lineCap = "round";
      for (let arm = 0; arm < 3; arm += 1) {
        painter.rotate(Math.PI / 3);
        painter.strokeStyle = "rgb(255 255 255 / 0.25)";
        painter.lineWidth = 4;
        painter.beginPath();
        painter.moveTo(0, -centre * 0.7);
        painter.lineTo(0, centre * 0.7);
        painter.stroke();
        painter.strokeStyle = "rgb(255 255 255 / 0.85)";
        painter.lineWidth = 1.6;
        painter.stroke();
      }
    }
    return canvas;
  }

  return runCanvasEffect(element, {
    init() {
      sprites = { dot: createDot(), crystal: createCrystal() };
    },
    resize(_context, nextWidth, nextHeight) {
      width = nextWidth;
      skyHeight = Math.max(1, Math.round(ground ? ground(nextWidth, nextHeight) : nextHeight));
      flakes = createSnow(snowCount(width, skyHeight), width, skyHeight);
      tilts = flakes.map((flake) => ({ cos: Math.cos(flake.angle), sin: Math.sin(flake.angle) }));
    },
    draw(context, dt) {
      stepSnow(flakes, dt, width, skyHeight);
      if (!sprites) return;

      for (let index = 0; index < flakes.length; index += 1) {
        const flake = flakes[index];
        const tilt = tilts[index];
        if (!flake || !tilt) continue;
        const sprite = flake.crystal ? sprites.crystal : sprites.dot;
        const size = flake.radius * 2;
        // Save the backing scale, then rotate and squash on one axis for a tilted soft ellipse.
        context.save();
        context.globalAlpha = flake.alpha;
        context.transform(tilt.cos, tilt.sin, -tilt.sin * flake.aspect, tilt.cos * flake.aspect, flake.x, flake.y);
        context.drawImage(sprite, -flake.radius, -flake.radius, size, size);
        context.restore();
      }
    },
  });
});
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
