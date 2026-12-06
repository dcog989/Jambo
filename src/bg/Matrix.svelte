<script lang="ts">
import { columnCount, createColumns, stepColumns } from "./matrix";

/** 30 fps is enough for falling glyphs and keeps the fade pass cheap. */
const FRAME_SECONDS = 1 / 30;
const MAX_STEP_SECONDS = 0.1;
const CELL = 28;
const FONT_SIZE = 24;
/** Alpha removed from every glyph per frame; lower leaves longer trails. */
const FADE = 0.045;
const TRAIL_COLOUR = "rgb(60 230 120)";
const HEAD_COLOUR = "rgb(130 255 175)";
const FONT = `${FONT_SIZE}px "Noto Sans Mono CJK JP", "Noto Sans CJK JP", monospace`;

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;
  const context = element.getContext("2d");
  if (!context) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let rows = 0;
  let columns = createColumns(1, 1);
  let frame = 0;
  let last = 0;
  let pending = 0;
  let resizeFrame = 0;

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    // One device pixel per CSS pixel: text stays readable and the full-screen fade stays cheap.
    element.width = Math.round(width);
    element.height = Math.round(height);
    rows = Math.max(1, Math.ceil(height / CELL));
    columns = createColumns(columnCount(width, CELL), rows);
    context?.clearRect(0, 0, width, height);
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
    // Fade what is there towards transparent, leaving the wallpaper visible behind it.
    context.globalCompositeOperation = "destination-out";
    context.fillStyle = `rgb(0 0 0 / ${FADE})`;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "source-over";

    stepColumns(columns, dt, rows);

    context.font = FONT;
    context.textBaseline = "top";

    // Each vacated cell keeps one green glyph; the head is redrawn white every frame.
    context.fillStyle = TRAIL_COLOUR;
    for (let index = 0; index < columns.length; index += 1) {
      const column = columns[index];
      if (!column?.fresh) continue;
      context.globalAlpha = column.brightness;
      context.fillText(column.glyph, index * CELL, (column.row - 1) * CELL);
      column.fresh = false;
    }

    context.fillStyle = HEAD_COLOUR;
    context.shadowColor = "rgb(60 255 130)";
    context.shadowBlur = 10;
    context.globalAlpha = 1;
    for (let index = 0; index < columns.length; index += 1) {
      const column = columns[index];
      if (!column) continue;
      context.fillText(column.glyph, index * CELL, column.row * CELL);
    }
    context.shadowBlur = 0;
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
