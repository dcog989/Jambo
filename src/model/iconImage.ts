import { ICON_SIZE_MAX } from "./types";

const SVG_TYPE = "image/svg+xml";
// The comment scan is tempered: a comment cannot reach its own `-->`, so a run of comments cannot backtrack exponentially.
const SVG_HEAD = /^(?:<\?xml[^>]*>\s*)?(?:<!doctype[^>]*>\s*)?(?:<!--(?:(?!-->)[\s\S])*-->\s*)*<svg[\s/>]/;
const SVG_SNIFF_BYTES = 512;
const FALLBACK_ROOT_PX = 16;
const MAX_DPR = 3;
// Must match the hover scale on `.link:hover .icon-link`.
const HOVER_SCALE = 1.15;
const WEBP_QUALITY = 0.9;

let rootPixelSize = 0;

function rootPixels(): number {
  if (rootPixelSize === 0) {
    rootPixelSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || FALLBACK_ROOT_PX;
  }
  return rootPixelSize;
}

/** Device pixels for an icon rendered at `rem` rem at the display's current scale. */
function iconPixels(rem: number): number {
  return Math.ceil(rem * 0.75 * rootPixels() * Math.min(MAX_DPR, globalThis.devicePixelRatio || 1));
}

/** Device pixels needed to keep an icon sharp while its link is hovered. */
export function iconTargetPixels(rem: number): number {
  return Math.ceil(iconPixels(rem) * HOVER_SCALE);
}

export interface IconImage {
  blob: Blob;
  /** Larger dimension of the stored blob in pixels; unbounded for vector images. */
  pixels: number;
}

/** Larger dimension of the stored blob; unbounded for vector images. */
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

/** Fits a raster into `limit` device pixels while keeping its aspect ratio. */
export function scaleToLimit(width: number, height: number, limit: number): { width: number; height: number } {
  const largest = Math.max(width, height);
  const scale = Math.min(1, limit / largest);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Everything except SVG becomes WebP at the largest size any supported display scale can show. A
 * failed decode or encode keeps the original so a bad image cannot break the icon.
 */
export async function optimiseIcon(blob: Blob): Promise<IconImage> {
  if (await isSvg(blob)) return { blob, pixels: Number.POSITIVE_INFINITY };

  try {
    const bitmap = await createImageBitmap(blob);
    const sourcePixels = Math.max(bitmap.width, bitmap.height);
    const { width, height } = scaleToLimit(bitmap.width, bitmap.height, maxIconPixels());

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return { blob, pixels: sourcePixels };
    }

    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const webp = await encodeWebp(canvas);
    if (webp?.type !== "image/webp") return { blob, pixels: sourcePixels };
    return { blob: webp, pixels: Math.max(width, height) };
  } catch {
    return { blob, pixels: 0 };
  }
}

/** Detects SVG by declared type, or by the start of the document so an HTML page is not mistaken for one. */
export async function isSvg(blob: Blob): Promise<boolean> {
  if (blob.type.toLowerCase() === SVG_TYPE) return true;

  try {
    return isSvgMarkup(await blob.slice(0, SVG_SNIFF_BYTES).text());
  } catch {
    return false;
  }
}

/** True for SVG markup with an optional BOM, XML declaration, doctype or leading comments. */
export function isSvgMarkup(value: string): boolean {
  return SVG_HEAD.test(
    value
      .replace(/^\uFEFF/, "")
      .trimStart()
      .toLowerCase(),
  );
}

function maxIconPixels(): number {
  return Math.ceil(ICON_SIZE_MAX * 0.75 * rootPixels() * MAX_DPR * HOVER_SCALE);
}

function encodeWebp(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", WEBP_QUALITY));
}
