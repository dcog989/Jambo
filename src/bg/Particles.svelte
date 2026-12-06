<script lang="ts">
import { createParticles, type Particle, particleCount, stepParticles } from "./particles";

/** Drift this slow reads the same at 30 fps, and a 240 Hz panel would otherwise draw it 8×. */
const FRAME_SECONDS = 1 / 30;
/** Longest gap folded into one step, so a stalled tab does not teleport particles. */
const MAX_STEP_SECONDS = 0.1;
const SPRITE_PIXELS = 64;
/** Radial falloff of the disc: a short core, then a wide soft tail that blends into the wallpaper. */
const SPRITE_STOPS: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.2, 0.85],
  [0.5, 0.4],
  [0.8, 0.1],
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
  const context = element.getContext("2d");
  if (!context) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let particles: Particle[] = [];
  let frame = 0;
  let last = 0;
  let pending = 0;
  let resizeFrame = 0;

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    // The discs are soft, so device pixels buy nothing but a larger surface to clear.
    element.width = Math.round(width);
    element.height = Math.round(height);
    particles = createParticles(particleCount(width, height), width, height);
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
    stepParticles(particles, dt, width, height);

    for (const particle of particles) {
      const size = particle.radius * 2;
      context.globalAlpha = particle.alpha;
      context.drawImage(sprite(particle.color), particle.x - particle.radius, particle.y - particle.radius, size, size);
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
