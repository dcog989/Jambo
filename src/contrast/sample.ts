import type { Rgb } from "./apca";

export interface WallpaperSample {
  widgets: string;
}

const SAMPLE_SIZE = 64;
const FALLBACK: Rgb = { r: 27, g: 27, b: 31 };

/** Averages the wallpaper in the widget region, on a 64×64 copy. */
export async function sampleWallpaper(blob: Blob): Promise<WallpaperSample> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    bitmap.close();
    throw new Error("Canvas is unavailable.");
  }

  context.drawImage(bitmap, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  bitmap.close();

  return {
    widgets: toHex(average(context, 0.6, 0.55, 0.4, 0.45)),
  };
}

function average(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): Rgb {
  const left = Math.floor(x * SAMPLE_SIZE);
  const top = Math.floor(y * SAMPLE_SIZE);
  const pixels = context.getImageData(left, top, Math.ceil(width * SAMPLE_SIZE), Math.ceil(height * SAMPLE_SIZE)).data;

  let r = 0;
  let g = 0;
  let b = 0;
  let alpha = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    const weight = (pixels[index + 3] ?? 0) / 255;
    r += (pixels[index] ?? 0) * weight;
    g += (pixels[index + 1] ?? 0) * weight;
    b += (pixels[index + 2] ?? 0) * weight;
    alpha += weight;
  }

  if (alpha === 0) return FALLBACK;
  return { r: Math.round(r / alpha), g: Math.round(g / alpha), b: Math.round(b / alpha) };
}

function toHex(color: Rgb): string {
  const channel = (value: number) => value.toString(16).padStart(2, "0");
  return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
}
