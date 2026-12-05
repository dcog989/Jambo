import { ICON_SIZE_MAX } from "./types";

const SVG_TYPE = "image/svg+xml";
const SVG_SNIFF_BYTES = 512;
const FALLBACK_ROOT_PX = 16;
const MAX_DPR = 3;
// Must match the hover scale on `.link:hover .icon-link`.
const HOVER_SCALE = 1.15;
const WEBP_QUALITY = 0.9;

let iconPixelFactor = 0;

/** Device pixels for an icon rendered at `rem` rem, including the display scale. */
export function iconPixels(rem: number): number {
  if (iconPixelFactor === 0) {
    const root = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || FALLBACK_ROOT_PX;
    iconPixelFactor = root * Math.min(MAX_DPR, globalThis.devicePixelRatio || 1);
  }
  return Math.ceil(rem * 0.75 * iconPixelFactor);
}

/** Device pixels needed to keep an icon sharp while its link is hovered. */
export function iconTargetPixels(rem: number): number {
  return Math.ceil(iconPixels(rem) * HOVER_SCALE);
}

export interface IconImage {
  blob: Blob;
  /** Larger natural dimension in pixels; unbounded for vector images. */
  pixels: number;
}

/** Larger natural dimension of a decoded image; unbounded for vector images. */
export async function iconPixelSize(blob: Blob): Promise<number> {
  if (await isSvg(blob)) return Number.POSITIVE_INFINITY;

  try {
    const bitmap = await createImageBitmap(blob);
    const pixels = Math.max(bitmap.width, bitmap.height);
    bitmap.close();
    return pixels;
  } catch {
    return 0;
  }
}

/**
 * Everything except SVG becomes WebP at the largest size the icon view can show. A failed decode or
 * encode keeps the original so a bad image cannot break the icon.
 */
export async function optimiseIcon(blob: Blob): Promise<IconImage> {
  if (await isSvg(blob)) return { blob, pixels: Number.POSITIVE_INFINITY };

  try {
    const bitmap = await createImageBitmap(blob);
    const pixels = Math.max(bitmap.width, bitmap.height);
    const limit = maxIconPixels();
    const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return { blob, pixels };
    }

    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const webp = await encodeWebp(canvas);
    return { blob: webp?.type === "image/webp" ? webp : blob, pixels };
  } catch {
    return { blob, pixels: 0 };
  }
}

async function isSvg(blob: Blob): Promise<boolean> {
  if (blob.type.toLowerCase() === SVG_TYPE) return true;

  try {
    const head = (await blob.slice(0, SVG_SNIFF_BYTES).text())
      .replace(/^\uFEFF/, "")
      .trimStart()
      .toLowerCase();
    return head.includes("<svg");
  } catch {
    return false;
  }
}

function maxIconPixels(): number {
  return iconTargetPixels(ICON_SIZE_MAX);
}

function encodeWebp(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", WEBP_QUALITY));
}
