<script lang="ts">
import { runCanvasEffect } from "./canvas";
import {
  createRocket,
  type Rocket,
  type Spark,
  sparkAlpha,
  stepRockets,
  stepSparks,
} from "./fireworks";

const MIN_LAUNCH_GAP = 0.6;
const LAUNCH_GAP_RANGE = 1.6;
const MAX_ROCKETS = 3;
const STAR_LENGTH = 0.035;
const GLOW_WIDTH = 6;
const SPARK_WIDTH = 2.4;
const ROCKET_WIDTH = 3;

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;

  let width = 0;
  let height = 0;
  let rockets: Rocket[] = [];
  let sparks: Spark[] = [];
  let launchIn = 0;

  return runCanvasEffect(element, {
    resize(_context, nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      rockets = [];
      sparks = [];
      launchIn = 0.2;
    },
    draw(context, dt) {
      launchIn -= dt;
      if (launchIn <= 0 && rockets.length < MAX_ROCKETS) {
        rockets.push(createRocket(width, height));
        launchIn = MIN_LAUNCH_GAP + Math.random() * LAUNCH_GAP_RANGE;
      }

      stepRockets(rockets, sparks, dt);
      stepSparks(sparks, dt);

      context.lineCap = "round";
      for (const rocket of rockets) {
        const trailX = rocket.x - rocket.vx * STAR_LENGTH;
        const trailY = rocket.y - rocket.vy * STAR_LENGTH;
        context.strokeStyle = `rgb(${rocket.color})`;
        context.globalAlpha = 0.3;
        context.lineWidth = ROCKET_WIDTH * 2.5;
        drawTrail(context, rocket.x, rocket.y, trailX, trailY);
        context.globalAlpha = 1;
        context.lineWidth = ROCKET_WIDTH;
        drawTrail(context, rocket.x, rocket.y, trailX, trailY);
      }

      for (const spark of sparks) {
        const alpha = sparkAlpha(spark);
        const trailX = spark.x - spark.vx * STAR_LENGTH;
        const trailY = spark.y - spark.vy * STAR_LENGTH;
        context.strokeStyle = `rgb(${spark.color})`;
        context.globalAlpha = alpha * 0.35;
        context.lineWidth = GLOW_WIDTH;
        drawTrail(context, spark.x, spark.y, trailX, trailY);
        context.globalAlpha = alpha;
        context.lineWidth = SPARK_WIDTH;
        drawTrail(context, spark.x, spark.y, trailX, trailY);
      }
    },
  });
});

function drawTrail(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  trailX: number,
  trailY: number,
): void {
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(trailX, trailY);
  context.stroke();
}
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
