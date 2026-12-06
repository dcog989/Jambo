<script lang="ts">
import { runCanvasLoop } from "./loop";
import { columnCount, createColumns, stepColumns } from "./matrix";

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

  let width = 0;
  let height = 0;
  let rows = 0;
  let columns = createColumns(1, 1);

  return runCanvasLoop(element, {
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      rows = Math.max(1, Math.ceil(height / CELL));
      columns = createColumns(columnCount(width, CELL), rows);
    },
    draw(dt) {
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
    },
  });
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
