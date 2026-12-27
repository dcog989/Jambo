<script lang="ts">
import { runCanvasEffect } from "./canvas";
import { columnCount, createColumns, GLYPHS, stepColumns } from "./matrix";

const CELL = 36;
const FONT_SIZE = 32;
/** Seconds a trail cell holds its brightness before it starts to fade. */
const TRAIL_HOLD_SECONDS = 0.8;
/** Seconds until a trail cell is removed from the frame. */
const TRAIL_LIFE_SECONDS = 3.6;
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
/** Room around each baked glyph for its glow, so sprites never clip. */
const SPRITE_PAD = 24;
const SPRITE_SIZE = CELL + SPRITE_PAD * 2;
const GLYPHS_PER_ROW = 16;
const GLYPH_ROWS = Math.ceil(GLYPHS.length / GLYPHS_PER_ROW);
/** Three baked blur steps stand in for a per-cell context.filter pass. */
const DEPTH_LEVELS = 3;
const TRAIL_VARIANT = 0;
const HEAD_VARIANT = DEPTH_LEVELS;
const VARIANT_ROWS = DEPTH_LEVELS * 2;
const GLYPH_INDEX = new Map([...GLYPHS].map((glyph, index) => [glyph, index] as const));

interface GlyphVariant {
  glow: number;
  colour: string;
}

const VARIANTS: readonly GlyphVariant[] = [
  { glow: TRAIL_GLOW, colour: TRAIL_COLOUR },
  { glow: HEAD_GLOW, colour: HEAD_COLOUR },
];

interface TrailCell {
  x: number;
  y: number;
  glyph: string;
  depth: number;
  brightness: number;
  age: number;
}

function depthLevel(depth: number): number {
  return Math.round((1 - depth) * (DEPTH_LEVELS - 1));
}

function depthAlpha(depth: number): number {
  return FAR_ALPHA + depth * (1 - FAR_ALPHA);
}

function trailAlpha(age: number): number {
  if (age <= TRAIL_HOLD_SECONDS) return 1;
  return Math.max(0, 1 - (age - TRAIL_HOLD_SECONDS) / (TRAIL_LIFE_SECONDS - TRAIL_HOLD_SECONDS));
}

/** Bakes every glyph with its glow and blur once, so drawing a cell is a single drawImage. */
function buildAtlas(): HTMLCanvasElement | null {
  const atlas = document.createElement("canvas");
  atlas.width = GLYPHS_PER_ROW * SPRITE_SIZE;
  atlas.height = VARIANT_ROWS * GLYPH_ROWS * SPRITE_SIZE;
  const painter = atlas.getContext("2d");
  if (!painter) return null;

  painter.font = FONT;
  painter.textBaseline = "top";
  painter.shadowColor = GLOW_COLOUR;
  for (let variantIndex = 0; variantIndex < VARIANTS.length; variantIndex += 1) {
    const variant = VARIANTS[variantIndex];
    if (!variant) continue;
    painter.fillStyle = variant.colour;
    painter.shadowBlur = variant.glow;
    for (let level = 0; level < DEPTH_LEVELS; level += 1) {
      const blur = (level / (DEPTH_LEVELS - 1)) * MAX_BLUR;
      painter.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "none";
      const rowOffset = (variantIndex * DEPTH_LEVELS + level) * GLYPH_ROWS;
      for (let glyphIndex = 0; glyphIndex < GLYPHS.length; glyphIndex += 1) {
        const glyph = GLYPHS[glyphIndex];
        if (!glyph) continue;
        const x = (glyphIndex % GLYPHS_PER_ROW) * SPRITE_SIZE + SPRITE_PAD;
        const y = (rowOffset + Math.floor(glyphIndex / GLYPHS_PER_ROW)) * SPRITE_SIZE + SPRITE_PAD;
        painter.fillText(glyph, x, y);
      }
    }
  }
  painter.filter = "none";
  painter.shadowBlur = 0;
  return atlas;
}

function drawGlyph(
  context: CanvasRenderingContext2D,
  atlas: HTMLCanvasElement,
  glyph: string,
  x: number,
  y: number,
  variantRow: number,
  depth: number,
): void {
  const index = GLYPH_INDEX.get(glyph) ?? 0;
  const sx = (index % GLYPHS_PER_ROW) * SPRITE_SIZE;
  const row = (variantRow + depthLevel(depth)) * GLYPH_ROWS + Math.floor(index / GLYPHS_PER_ROW);
  const sy = row * SPRITE_SIZE;
  context.drawImage(
    atlas,
    sx,
    sy,
    SPRITE_SIZE,
    SPRITE_SIZE,
    x - SPRITE_PAD,
    y - SPRITE_PAD,
    SPRITE_SIZE,
    SPRITE_SIZE,
  );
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
  let atlas: HTMLCanvasElement | null = null;

  return runCanvasEffect(element, {
    init() {
      atlas = buildAtlas();
    },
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

      if (!atlas) return;
      for (const cell of trails) {
        context.globalAlpha = trailAlpha(cell.age) * cell.brightness * depthAlpha(cell.depth);
        drawGlyph(context, atlas, cell.glyph, cell.x, cell.y, TRAIL_VARIANT, cell.depth);
      }

      // The head is redrawn every frame at full brightness, with a stronger glow.
      for (let index = 0; index < columns.length; index += 1) {
        const column = columns[index];
        if (!column) continue;
        context.globalAlpha = depthAlpha(column.depth);
        drawGlyph(context, atlas, column.glyph, index * CELL, column.row * CELL, HEAD_VARIANT, column.depth);
      }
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
</style>
