<script lang="ts">
import { runCanvasEffect } from "./canvas";
import { createFogCanvas, createFogPixels, FOG_SPRITE_HEIGHT, FOG_SPRITE_WIDTH } from "./fog";

interface Puff {
  sprite: HTMLCanvasElement;
  x: number;
  /** Duration in seconds for one grow-and-fade cycle. */
  duration: number;
  /** Start offset in 0–1 cycles. */
  phase: number;
  /** Peak opacity, varied so inner puffs stay behind brighter ones. */
  peak: number;
  /** Horizontal drift in px/s. */
  drift: number;
  wanderRate: number;
  wanderPhase: number;
}

const PUFF_COUNT = 12;

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;

  let width = 0;
  let height = 0;
  let sprites: HTMLCanvasElement[] = [];
  let puffs: Puff[] = [];
  let time = 0;

  function ensureSprites(): void {
    if (sprites.length > 0) return;
    sprites = [
      createFogCanvas(createFogPixels()),
      createFogCanvas(createFogPixels()),
      createFogCanvas(createFogPixels()),
    ];
  }

  return runCanvasEffect(element, {
    init() {
      ensureSprites();
    },
    resize(_context, nextWidth, nextHeight) {
      ensureSprites();
      width = nextWidth;
      height = nextHeight;
      time = 0;
      puffs = Array.from({ length: PUFF_COUNT }, (_, index) => createPuff(index, sprites));
    },
    draw(context, dt) {
      time += dt;
      const baseWidth = Math.max(width * 0.42, 420);
      const baseHeight = baseWidth * (FOG_SPRITE_HEIGHT / FOG_SPRITE_WIDTH);

      for (const puff of puffs) {
        const progress = (time / puff.duration + puff.phase) % 1;
        const alpha = puff.peak * envelope(progress);
        if (alpha <= 0.001) continue;

        const scale = 0.85 + progress * 2.2;
        const drawWidth = baseWidth * scale;
        const drawHeight = baseHeight * scale;
        const centreX =
          puff.x * width +
          puff.drift * progress * puff.duration +
          Math.sin(time * puff.wanderRate + puff.wanderPhase) * 28;
        // Bottom-anchored like a rising bank: the centre stays put and the puff expands around it.
        const centreY = height - baseHeight / 2;

        context.globalAlpha = alpha;
        context.drawImage(puff.sprite, centreX - drawWidth / 2, centreY - drawHeight / 2, drawWidth, drawHeight);
      }
    },
  });
});

function createPuff(index: number, sprites: HTMLCanvasElement[]): Puff {
  const sprite = sprites[index % sprites.length] ?? sprites[0];
  if (!sprite) throw new Error("Fog needs a sprite.");
  const duration = 16 + ((index * 11) % 18);
  return {
    sprite,
    x: -0.1 + ((index * 0.37) % 1.2),
    duration,
    phase: (index * 0.29) % 1,
    peak: 0.34 + ((index * 0.13) % 0.3),
    drift: (index % 2 === 0 ? 1 : -1) * (6 + (index % 5) * 3),
    wanderRate: 0.25 + (index % 4) * 0.12,
    wanderPhase: index * 1.7,
  };
}

/** Fades in over the first quarter, holds, then fades out over the last quarter. */
function envelope(progress: number): number {
  if (progress < 0.25) return progress / 0.25;
  if (progress > 0.75) return (1 - progress) / 0.25;
  return 1;
}
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
