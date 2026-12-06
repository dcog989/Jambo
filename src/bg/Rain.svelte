<script lang="ts">
import { createRain, rainCount, SLANT, stepRain } from "./rain";

/** 30 fps matches the other ambient effects and keeps hundreds of sprites cheap. */
const FRAME_SECONDS = 1 / 30;
const MAX_STEP_SECONDS = 0.1;
const STREAK_WIDTH = 4;
const STREAK_HEIGHT = 64;

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;
  const context = element.getContext("2d");
  if (!context) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let drops = createRain(1, 1, 1);
  let streak: HTMLCanvasElement | null = null;
  let frame = 0;
  let last = 0;
  let pending = 0;
  let resizeFrame = 0;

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

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    element.width = Math.round(width);
    element.height = Math.round(height);
    drops = createRain(rainCount(width, height), width, height);
  }

  function queueResize() {
    if (resizeFrame !== 0) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      resize();
    });
  }

  function draw(dt: number) {
    if (!context) return;
    context.clearRect(0, 0, width, height);
    stepRain(drops, dt, width, height);
    if (!streak) return;

    const cos = Math.cos(SLANT);
    const sin = Math.sin(SLANT);
    for (const drop of drops) {
      context.globalAlpha = drop.alpha;
      // Rotate the sprite to the shared lean, then stretch it to the drop's length.
      context.setTransform(cos, sin, -sin, cos, drop.x, drop.y);
      context.drawImage(streak, -drop.width / 2, -drop.length, drop.width, drop.length);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
  }

  function tick(now: number) {
    const delta = last === 0 ? 0 : (now - last) / 1000;
    last = now;
    pending += Math.min(MAX_STEP_SECONDS, delta);

    if (pending >= FRAME_SECONDS) {
      draw(pending);
      pending = 0;
    }
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    pending = 0;
  }

  function start() {
    if (reduced.matches || document.visibilityState !== "visible" || frame !== 0) return;
    last = 0;
    pending = 0;
    frame = requestAnimationFrame(tick);
  }

  function onVisibility() {
    if (document.visibilityState === "visible") start();
    else stop();
  }

  function onReduced() {
    if (reduced.matches) stop();
    else start();
  }

  const idle = requestIdleCallback(
    () => {
      streak = createStreak();
      resize();
      start();
    },
    { timeout: 2000 },
  );

  window.addEventListener("resize", queueResize);
  document.addEventListener("visibilitychange", onVisibility);
  reduced.addEventListener("change", onReduced);

  return () => {
    cancelIdleCallback(idle);
    stop();
    cancelAnimationFrame(resizeFrame);
    window.removeEventListener("resize", queueResize);
    document.removeEventListener("visibilitychange", onVisibility);
    reduced.removeEventListener("change", onReduced);
  };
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
