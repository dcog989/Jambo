<script lang="ts">
import { runCanvasEffect } from "./canvas";
import { createEmbers, type Ember, emberCount, stepEmbers } from "./embers";
import { glowSprite } from "./glow";

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;

  let width = 0;
  let height = 0;
  let embers: Ember[] = [];

  return runCanvasEffect(element, {
    resize(_context, nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      embers = createEmbers(emberCount(width, height), width, height);
    },
    draw(context, dt) {
      stepEmbers(embers, dt, width, height);

      for (const ember of embers) {
        const size = ember.radius * 4;
        context.globalAlpha = ember.alpha;
        context.drawImage(glowSprite(ember.color), ember.x - size / 2, ember.y - size / 2, size, size);
      }
    },
  });
});
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
