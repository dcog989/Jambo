import type { WallpaperEffects } from "../model/types";
import type { Rgb } from "./apca";

export interface WallpaperSample {
  widgets: string;
  /** Average of the whole picture, for effects that need its overall tone. */
  background?: string;
}

/** Cache key for the whole-picture sample alongside the per-region widget samples. */
export const WHOLE_SAMPLE_KEY = "whole";

/** A rectangle of the image, in 0–1 fractions of its width and height. */
export interface SampleRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Stable key for a region, so a cached colour can be reused for the same corner. */
export function regionKey(region: SampleRegion): string {
  return `${region.x},${region.y},${region.width},${region.height}`;
}

export type WidgetCorner = "bottomLeft" | "bottomRight" | "topRight";

const SAMPLE_SIZE = 64;
const FALLBACK: Rgb = { r: 27, g: 27, b: 31 };

/** Where the clock and weather sit, as fractions of the visible image. */
const WIDGET_REGIONS: Record<WidgetCorner, SampleRegion> = {
  bottomRight: { x: 0.6, y: 0.55, width: 0.4, height: 0.45 },
  bottomLeft: { x: 0, y: 0.55, width: 0.4, height: 0.45 },
  topRight: { x: 0.6, y: 0, width: 0.4, height: 0.45 },
};

/** The region to sample for widgets parked in the given corner. */
export function widgetRegion(corner: WidgetCorner): SampleRegion {
  return WIDGET_REGIONS[corner];
}

/** Averages the wallpaper under the widgets, on a 64×64 copy. */
export async function sampleWallpaper(blob: Blob, region: SampleRegion): Promise<WallpaperSample> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    bitmap.close();
    throw new Error("Canvas is unavailable.");
  }

  const rect = coverRect(bitmap.width, bitmap.height, SAMPLE_SIZE);
  context.drawImage(bitmap, rect.x, rect.y, rect.width, rect.height);
  bitmap.close();

  return {
    widgets: toHex(average(context, region)),
    background: toHex(average(context, { x: 0, y: 0, width: 1, height: 1 })),
  };
}

/**
 * Applies the picture adjustments to a sampled colour, so contrast follows what is on screen.
 * The stored sample stays neutral, so changing a slider never decodes the image again.
 */
export function applyWallpaperEffects(sample: WallpaperSample, effects: WallpaperEffects): WallpaperSample {
  if (effects.dim === 0 && effects.grayscale === 0) return sample;

  const adjust = (hex: string): string => {
    const colour = fromHex(hex);
    // Rec. 709 luma, the basis of the CSS grayscale filter.
    const luma = 0.2126 * colour.r + 0.7152 * colour.g + 0.0722 * colour.b;
    const channel = (value: number) => Math.round((value + effects.grayscale * (luma - value)) * (1 - effects.dim));
    return toHex({ r: channel(colour.r), g: channel(colour.g), b: channel(colour.b) });
  };
  return {
    widgets: adjust(sample.widgets),
    ...(sample.background ? { background: adjust(sample.background) } : {}),
  };
}

/** Draw rect that fills a size×size canvas the way `background-size: cover` does. */
export function coverRect(
  width: number,
  height: number,
  size: number,
): { x: number; y: number; width: number; height: number } {
  const scale = Math.max(size / width, size / height);
  const drawnWidth = width * scale;
  const drawnHeight = height * scale;
  return {
    x: (size - drawnWidth) / 2,
    y: (size - drawnHeight) / 2,
    width: drawnWidth,
    height: drawnHeight,
  };
}

function average(context: CanvasRenderingContext2D, region: SampleRegion): Rgb {
  const left = Math.floor(region.x * SAMPLE_SIZE);
  const top = Math.floor(region.y * SAMPLE_SIZE);
  const width = Math.ceil(region.width * SAMPLE_SIZE);
  const height = Math.ceil(region.height * SAMPLE_SIZE);
  const pixels = context.getImageData(left, top, width, height).data;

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

function fromHex(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff };
}
