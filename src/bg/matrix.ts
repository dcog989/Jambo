export interface Column {
  /** Head position in rows, fractional so speed is smooth. */
  y: number;
  /** Rows per second. */
  speed: number;
  /** Integer row the glyph currently sits on. */
  row: number;
  glyph: string;
  /** Per-column glyph alpha, so the rain is not uniformly bright. */
  brightness: number;
  /** 0 is far and soft, 1 near and sharp. */
  depth: number;
  /** Set when the head steps down a row, so the vacated cell is painted green once. */
  fresh: boolean;
}

/** Half-width katakana, digits and Latin: the classic rain, covered by the bundled subset font. */
export const GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789ABCDEF";
const MIN_SPEED = 6;
const MAX_SPEED = 18;
/** Far columns drift slower, so the rain reads as layered. */
const MIN_DEPTH_SPEED = 0.55;

export function columnCount(width: number, cell: number): number {
  return Math.max(1, Math.floor(width / cell));
}

export function createColumns(count: number, rows: number, random = Math.random): Column[] {
  return Array.from({ length: count }, () => createColumn(rows, random, true));
}

/** A column starts anywhere on screen, but respawns just above it once it falls out. */
function createColumn(rows: number, random: () => number, spread: boolean, depth = random()): Column {
  const y = spread ? random() * rows : -random() * rows * 0.25;
  return {
    y,
    speed: (MIN_SPEED + random() * (MAX_SPEED - MIN_SPEED)) * (MIN_DEPTH_SPEED + depth * (1 - MIN_DEPTH_SPEED)),
    row: Math.floor(y),
    glyph: randomGlyph(random),
    brightness: 0.8 + random() * 0.2,
    depth,
    fresh: false,
  };
}

export function stepColumns(columns: Column[], dt: number, rows: number, random = Math.random): void {
  for (const column of columns) {
    column.y += column.speed * dt;
    if (column.y > rows) {
      // Keep the column's depth so a respawn does not pop between layers.
      Object.assign(column, createColumn(rows, random, false, column.depth));
    }

    const row = Math.floor(column.y);
    if (row !== column.row) {
      column.row = row;
      column.glyph = randomGlyph(random);
      column.fresh = true;
    }
  }
}

function randomGlyph(random: () => number): string {
  return GLYPHS[Math.floor(random() * GLYPHS.length)] ?? "0";
}
