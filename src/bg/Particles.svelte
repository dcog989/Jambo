<script lang="ts">
import { createParticles, type Particle, particleCount, stepParticles } from "./particles";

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

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    width = window.innerWidth;
    height = window.innerHeight;
    element.width = Math.round(width * ratio);
    element.height = Math.round(height * ratio);
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
    particles = createParticles(particleCount(width, height), width, height);
  }

  function draw(dt: number) {
    if (!context) return;
    context.clearRect(0, 0, width, height);
    stepParticles(particles, dt, width, height);

    for (const particle of particles) {
      context.fillStyle = `rgb(${particle.color} / ${particle.alpha})`;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      context.fill();
    }
  }

  function tick(now: number) {
    const dt = last === 0 ? 0 : Math.min(0.05, (now - last) / 1000);
    last = now;
    draw(dt);
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }

  function start() {
    if (reduced.matches || document.visibilityState !== "visible" || frame !== 0) return;
    last = 0;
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

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibility);
  reduced.addEventListener("change", onReduced);

  return () => {
    cancelIdleCallback(idle);
    stop();
    window.removeEventListener("resize", resize);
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
  filter: blur(2px);
  pointer-events: none;
}
</style>
