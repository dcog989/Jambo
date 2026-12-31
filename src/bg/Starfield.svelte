<script lang="ts">
import { createStars, starCount, type Star, stepStars } from "./starfield";
import { runCanvasLoop } from "./loop";

/** Seconds for a star to travel from the far plane to the camera. */
const CROSSING_SECONDS = 4.5;
/** Fraction of a previous frame left after one 60 fps frame; lower makes longer trails. */
const TRAIL_KEEP = 0.75;
const MAX_RADIUS = 2.5;
const MIN_RADIUS = 0.5;

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;

  let width = 0;
  let height = 0;
  let context: CanvasRenderingContext2D | null = null;
  let stars: Star[] = [];

  return runCanvasLoop(element, {
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      context = element.getContext("2d");
      if (context) context.setTransform(element.width / width, 0, 0, element.height / height, 0, 0);
      stars = createStars(starCount(width, height));
    },
    draw(dt) {
      if (!context) return;

      // Fade earlier frames instead of clearing, so fast stars leave a trail behind them.
      const fade = 1 - Math.pow(TRAIL_KEEP, dt * 60);
      context.globalCompositeOperation = "destination-out";
      context.fillStyle = `rgba(0, 0, 0, ${fade})`;
      context.fillRect(0, 0, width, height);
      context.globalCompositeOperation = "source-over";

      const previous = stars.map((star) => ({ x: star.x, y: star.y, z: star.z }));
      stepStars(stars, dt / CROSSING_SECONDS);
      context.lineCap = "round";

      for (let index = 0; index < stars.length; index += 1) {
        const star = stars[index];
        const prior = previous[index];
        if (!star || !prior) continue;

        const sx = (star.x / star.z) * (width / 2) + width / 2;
        const sy = (star.y / star.z) * (height / 2) + height / 2;
        const radius = Math.max(MIN_RADIUS, (1 - star.z) * MAX_RADIUS);
        const alpha = 1 - star.z;
        if (alpha <= 0) continue;

        // Connect the last position to this one so fast stars form a continuous streak at 30 fps.
        if (star.z < prior.z) {
          const px = (prior.x / prior.z) * (width / 2) + width / 2;
          const py = (prior.y / prior.z) * (height / 2) + height / 2;
          context.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
          context.lineWidth = radius * 1.4;
          context.beginPath();
          context.moveTo(px, py);
          context.lineTo(sx, sy);
          context.stroke();
        }

        context.beginPath();
        context.arc(sx, sy, radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        context.fill();
      }
    },
  });
});
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
