export const FOG_SPRITE_WIDTH = 320;
export const FOG_SPRITE_HEIGHT = 192;

const COLOR = [200, 214, 224] as const;
const BASE_CELLS_X = 4;
const BASE_CELLS_Y = 3;
const OCTAVES = 4;
const PERSISTENCE = 0.55;
/** Values below this stay clear, so the cloud has wispy gaps rather than a uniform wash. */
const CUTOFF = 0.3;
const ALPHA_CURVE = 1.5;
const MAX_ALPHA = 190;

/**
 * Soft cloud sprite pixels: periodic value noise stretched horizontally, masked by
 * an elliptical falloff so the puff's edges fade out instead of showing a rectangle.
 */
export function createFogPixels(
  width = FOG_SPRITE_WIDTH,
  height = FOG_SPRITE_HEIGHT,
  random = Math.random,
): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const octaves: { cellsX: number; cellsY: number; lattice: number[]; amplitude: number }[] = [];
  let amplitude = 1;
  let total = 0;
  for (let octave = 0; octave < OCTAVES; octave += 1) {
    const cellsX = BASE_CELLS_X * 2 ** octave;
    const cellsY = BASE_CELLS_Y * 2 ** octave;
    const lattice = Array.from({ length: cellsX * cellsY }, () => random());
    octaves.push({ cellsX, cellsY, lattice, amplitude });
    total += amplitude;
    amplitude *= PERSISTENCE;
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let value = 0;
      for (const octave of octaves) {
        value += samplePeriodic(octave, x / width, y / height) * octave.amplitude;
      }
      value /= total;
      const shaped = Math.max(0, (value - CUTOFF) / (1 - CUTOFF));
      const dx = (x / Math.max(1, width - 1)) * 2 - 1;
      const dy = (y / Math.max(1, height - 1)) * 2 - 1;
      const radial = smoothstep(Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy)));
      const alpha = Math.round(shaped ** ALPHA_CURVE * radial * MAX_ALPHA);
      const index = (y * width + x) * 4;
      pixels[index] = COLOR[0];
      pixels[index + 1] = COLOR[1];
      pixels[index + 2] = COLOR[2];
      pixels[index + 3] = alpha;
    }
  }
  return pixels;
}

function samplePeriodic(octave: { cellsX: number; cellsY: number; lattice: number[] }, u: number, v: number): number {
  const fx = u * octave.cellsX;
  const fy = v * octave.cellsY;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = smoothstep(fx - x0);
  const ty = smoothstep(fy - y0);
  const x1 = (x0 + 1) % octave.cellsX;
  const y1 = (y0 + 1) % octave.cellsY;
  const a = octave.lattice[(y0 % octave.cellsY) * octave.cellsX + (x0 % octave.cellsX)] ?? 0;
  const b = octave.lattice[(y0 % octave.cellsY) * octave.cellsX + x1] ?? 0;
  const c = octave.lattice[y1 * octave.cellsX + (x0 % octave.cellsX)] ?? 0;
  const d = octave.lattice[y1 * octave.cellsX + x1] ?? 0;
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

function smoothstep(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped * clamped * (3 - 2 * clamped);
}

/** Builds a canvas from the fog pixels, ready to be drawn as a cloud puff. */
export function createFogCanvas(
  pixels: Uint8ClampedArray<ArrayBuffer>,
  width = FOG_SPRITE_WIDTH,
  height = FOG_SPRITE_HEIGHT,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) {
    context.putImageData(new ImageData(pixels, width, height), 0, 0);
  }
  return canvas;
}
