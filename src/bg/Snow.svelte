<script lang="ts">
import { createSnow, snowCount, stepSnow } from "./snow";

/** 30 fps matches the other ambient effects and keeps the soft sprites cheap. */
const FRAME_SECONDS = 1 / 30;
const MAX_STEP_SECONDS = 0.1;
const SPRITE_PIXELS = 32;

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;
  const context = element.getContext("2d");
  if (!context) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let flakes = createSnow(1, 1, 1);
  let sprite: HTMLCanvasElement | null = null;
  let frame = 0;
  let last = 0;
  let pending = 0;
  let resizeFrame = 0;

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

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    element.width = Math.round(width);
    element.height = Math.round(height);
    flakes = createSnow(snowCount(width, height), width, height);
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
    stepSnow(flakes, dt, width, height);
    if (!sprite) return;

    for (const flake of flakes) {
      const size = flake.radius * 2;
      context.globalAlpha = flake.alpha;
      context.drawImage(sprite, flake.x - flake.radius, flake.y - flake.radius, size, size);
    }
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
      sprite = createSprite();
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
