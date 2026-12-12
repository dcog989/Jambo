<script lang="ts">
import { runCanvasEffect } from "./canvas";
import { columnCount, createColumns, stepColumns } from "./matrix";

const CELL = 36;
const FONT_SIZE = 32;
/** Seconds a trail cell holds its brightness before it starts to fade. */
const TRAIL_HOLD_SECONDS = 0.5;
/** Seconds until a trail cell is removed from the frame. */
const TRAIL_LIFE_SECONDS = 2.2;
/** Farthest columns blur and dim, so the rain gains depth. */
const MAX_BLUR = 1.2;
const FAR_ALPHA = 0.5;
const TRAIL_GLOW = 10;
const HEAD_GLOW = 16;
const GLOW_COLOUR = "rgb(70 255 140)";
const TRAIL_COLOUR = "rgb(90 255 150)";
const HEAD_COLOUR = "rgb(190 255 215)";
/** Bundled subset of Noto Sans Mono CJK JP with exactly the matrix glyphs. */
const MATRIX_FONT = "Jambo Matrix";
const FONT = `${FONT_SIZE}px "${MATRIX_FONT}", monospace`;

interface TrailCell {
  x: number;
  y: number;
  glyph: string;
  depth: number;
  brightness: number;
  age: number;
}

function depthBlur(depth: number): string {
  const blur = (1 - depth) * MAX_BLUR;
  return blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "none";
}

function depthAlpha(depth: number): number {
  return FAR_ALPHA + depth * (1 - FAR_ALPHA);
}

function trailAlpha(age: number): number {
  if (age <= TRAIL_HOLD_SECONDS) return 1;
  return Math.max(0, 1 - (age - TRAIL_HOLD_SECONDS) / (TRAIL_LIFE_SECONDS - TRAIL_HOLD_SECONDS));
}

let canvas: HTMLCanvasElement | undefined = $state();
let fontReady = $state(false);

$effect(() => {
  let cancelled = false;
  void document.fonts.load(FONT).finally(() => {
    if (!cancelled) fontReady = true;
  });
  return () => {
    cancelled = true;
  };
});

$effect(() => {
  if (!canvas || !fontReady) return;
  const element = canvas;

  let width = 0;
  let height = 0;
  let rows = 0;
  let columns = createColumns(1, 1);
  let trails: TrailCell[] = [];

  return runCanvasEffect(element, {
    resize(_context, nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      rows = Math.max(1, Math.ceil(height / CELL));
      columns = createColumns(columnCount(width, CELL), rows);
      trails = [];
    },
    draw(context, dt) {
      stepColumns(columns, dt, rows);

      // Each vacated cell becomes a trail glyph; its age controls the hold and fade.
      for (let index = 0; index < columns.length; index += 1) {
        const column = columns[index];
        if (!column?.fresh) continue;
        trails.push({
          x: index * CELL,
          y: (column.row - 1) * CELL,
          glyph: column.glyph,
          depth: column.depth,
          brightness: column.brightness,
          age: 0,
        });
        column.fresh = false;
      }

      // Fade the glyph by age, then drop expired cells so none linger.
      let kept = 0;
      for (const cell of trails) {
        cell.age += dt;
        if (cell.age >= TRAIL_LIFE_SECONDS) continue;
        trails[kept] = cell;
        kept += 1;
      }
      trails.length = kept;

      context.font = FONT;
      context.textBaseline = "top";
      context.fillStyle = TRAIL_COLOUR;
      context.shadowColor = GLOW_COLOUR;
      context.shadowBlur = TRAIL_GLOW;
      for (const cell of trails) {
        context.filter = depthBlur(cell.depth);
        context.globalAlpha = trailAlpha(cell.age) * cell.brightness * depthAlpha(cell.depth);
        context.fillText(cell.glyph, cell.x, cell.y);
      }

      // The head is redrawn every frame at full brightness, with a stronger glow.
      context.fillStyle = HEAD_COLOUR;
      context.shadowBlur = HEAD_GLOW;
      for (let index = 0; index < columns.length; index += 1) {
        const column = columns[index];
        if (!column) continue;
        context.filter = depthBlur(column.depth);
        context.globalAlpha = depthAlpha(column.depth);
        context.fillText(column.glyph, index * CELL, column.row * CELL);
      }
      context.shadowBlur = 0;
      context.filter = "none";
      context.globalAlpha = 1;
    },
  });
});
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>

<style>
@font-face {
  font-family: "Jambo Matrix";
  font-style: normal;
  font-weight: 400;
  font-display: block;
  src: url("/fonts/noto-sans-mono-cjk-jp-matrix.woff2") format("woff2");
}

/* A second glow pass over the whole layer, so the bright glyphs bloom outwards. */
canvas {
  filter: drop-shadow(0 0 5px rgb(60 255 130 / 0.9)) drop-shadow(0 0 14px rgb(60 255 130 / 0.55));
}
</style>
