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
/** An icon over this size cannot be worth the download; a large image can decode to hundreds of MB. */
export const MAX_ICON_BYTES = 1024 * 1024;
/** Larger dimension than any icon is drawn at; the header is checked before the image is decoded. */
const MAX_ICON_DIMENSION = 1024;
/** Enough of the file to reach a JPEG frame header after its metadata segments. */
const HEADER_BYTES = 4096;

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

/** What one candidate URL produced. */
export interface IconLoad {
  image?: IconImage;
  /** Served from the local cache, so it can replace the monogram without a fade. */
  cached?: boolean;
  /** The request never reached the server, so an image element may still load the URL. */
  unreachable?: boolean;
}

/** Larger dimension of the stored blob; unbounded for vector images. */
export async function iconPixelSize(blob: Blob): Promise<number> {
  if (await isSvg(blob)) return Number.POSITIVE_INFINITY;

  try {
    if (await oversized(blob)) return 0;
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
    if (await oversized(blob)) return { blob, pixels: 0 };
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

/** Reads an icon body, giving up as soon as it grows past the size cap. */
export async function readIcon(response: Response): Promise<Blob | undefined> {
  if (Number(response.headers.get("content-length")) > MAX_ICON_BYTES) return undefined;

  const reader = response.body?.getReader();
  if (!reader) return undefined;

  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_ICON_BYTES) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value.slice());
  }
  return new Blob(chunks, { type: response.headers.get("content-type") ?? "" });
}

/**
 * Larger dimension from the start of a raster image, or undefined for a header that is not read.
 * shortcut: a favicon can be PNG, GIF, JPEG or WebP; an AVIF or BMP served in its place decodes at
 * full size, so add a parser if such a bomb shows up.
 */
export function imageHeaderPixels(bytes: Uint8Array): number | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.length >= 24 && startsWith(bytes, "\u0089PNG")) {
    return Math.max(view.getUint32(16), view.getUint32(20));
  }
  // GIF87a and GIF89a share this prefix and these dimensions.
  if (bytes.length >= 10 && startsWith(bytes, "GIF8")) {
    return Math.max(view.getUint16(6, true), view.getUint16(8, true));
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) return jpegPixels(view);
  if (bytes.length >= 30 && startsWith(bytes, "RIFF") && startsWith(bytes, "WEBP", 8)) {
    if (startsWith(bytes, "VP8X", 12)) return Math.max(uint24(view, 24) + 1, uint24(view, 27) + 1);
    if (startsWith(bytes, "VP8L", 12)) {
      const header = view.getUint32(21, true);
      return Math.max((header & 0x3fff) + 1, ((header >> 14) & 0x3fff) + 1);
    }
    if (startsWith(bytes, "VP8 ", 12)) {
      return Math.max(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    }
  }
  return undefined;
}

function startsWith(bytes: Uint8Array, text: string, offset = 0): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

/** Walks the JPEG segments to the frame header, which carries the dimensions. */
function jpegPixels(view: DataView): number | undefined {
  let offset = 2;
  while (offset + 9 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) return undefined;
    const marker = view.getUint8(offset + 1);
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // Start of image, end of image and the restart markers carry no length.
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    // Start-of-frame markers, except the Huffman and arithmetic tables at c4, c8 and cc.
    const frame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (frame) return Math.max(view.getUint16(offset + 5), view.getUint16(offset + 7));
    const length = view.getUint16(offset + 2);
    if (length < 2) return undefined;
    offset += 2 + length;
  }
  return undefined;
}

function uint24(view: DataView, offset: number): number {
  return view.getUint8(offset) | (view.getUint8(offset + 1) << 8) | (view.getUint8(offset + 2) << 16);
}

/** True for an image too large to decode for an icon. */
async function oversized(blob: Blob): Promise<boolean> {
  if (blob.size > MAX_ICON_BYTES) return true;
  const pixels = imageHeaderPixels(new Uint8Array(await blob.slice(0, HEADER_BYTES).arrayBuffer()));
  return pixels !== undefined && pixels > MAX_ICON_DIMENSION;
}

/**
 * Walks the candidate URLs in order and reports each image sharper than the last, so a cached icon
 * paints at once and a better one replaces it. Returns the first URL that could not be reached, for
 * an image element to try directly, and nothing once an image has been shown.
 */
export async function resolveIcons(
  urls: readonly string[],
  neededPixels: number,
  load: (url: string) => Promise<IconLoad>,
  pick: (url: string, image: IconImage, cached: boolean) => void,
  cancelled: () => boolean,
): Promise<string | undefined> {
  let bestPixels = -1;
  let unreachable: string | undefined;

  for (const url of urls) {
    const { image, cached, unreachable: blocked } = await load(url);
    if (cancelled()) return undefined;
    if (blocked) unreachable ??= url;
    if (!image || image.pixels <= bestPixels) continue;

    bestPixels = image.pixels;
    pick(url, image, cached === true);
    if (bestPixels >= neededPixels) return undefined;
  }

  return bestPixels >= 0 ? undefined : unreachable;
}

function maxIconPixels(): number {
  return Math.ceil(ICON_SIZE_MAX * 0.75 * rootPixels() * MAX_DPR * HOVER_SCALE);
}

function encodeWebp(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", WEBP_QUALITY));
}
