import { fromArrayBuffer, type GeoTIFFImage, type TypedArray } from "geotiff";

const WEBP_QUALITY = 0.9;
const MAX_BYTE = 255;
const RGB_COMPONENTS = 3;
const RGBA_COMPONENTS = 4;
const PHOTOMETRIC_RGB = 2;
const FLOAT_SAMPLE_FORMAT = 3;

/** Converts the first page of a TIFF to WebP; browsers cannot decode TIFF in an image element. */
export async function tiffToWebp(file: File): Promise<Blob> {
  const tiff = await fromArrayBuffer(await file.arrayBuffer());
  const image = await tiff.getImage();
  const width = image.getWidth();
  const height = image.getHeight();
  if (width <= 0 || height <= 0) throw new Error("The TIFF has no image.");

  const rgb = await image.readRGB({ interleave: true, enableAlpha: true });
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create a canvas for the TIFF.");

  context.putImageData(new ImageData(toRgba(rgb, width, height, sampleMax(image)), width, height), 0, 0);
  const webp = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", WEBP_QUALITY));
  if (!webp) throw new Error("Could not encode the TIFF as WebP.");
  return webp;
}

/** readRGB converts most photometric types to 8-bit, but leaves RGB at its source depth. */
function sampleMax(image: GeoTIFFImage): number {
  if (image.fileDirectory.getValue("PhotometricInterpretation") !== PHOTOMETRIC_RGB) return MAX_BYTE;
  if (image.getSampleFormat(0) === FLOAT_SAMPLE_FORMAT) return 1;
  return 2 ** image.getBitsPerSample(0) - 1;
}

/** Expands the interleaved RGB or RGBA samples to the 8-bit RGBA layout ImageData needs. */
export function toRgba(
  samples: TypedArray,
  width: number,
  height: number,
  max: number,
): Uint8ClampedArray<ArrayBuffer> {
  const pixels = width * height;
  const components = samples.length / pixels;
  if (components !== RGB_COMPONENTS && components !== RGBA_COMPONENTS) {
    throw new Error("Unsupported TIFF colour layout.");
  }

  const rgba = new Uint8ClampedArray(pixels * RGBA_COMPONENTS);
  const scale = MAX_BYTE / max;
  const toByte = (value: number): number => Math.round(Math.max(0, Math.min(max, value)) * scale);

  for (let pixel = 0; pixel < pixels; pixel++) {
    const source = pixel * components;
    const target = pixel * RGBA_COMPONENTS;
    rgba[target] = toByte(samples[source] ?? 0);
    rgba[target + 1] = toByte(samples[source + 1] ?? 0);
    rgba[target + 2] = toByte(samples[source + 2] ?? 0);
    rgba[target + 3] = components === RGBA_COMPONENTS ? toByte(samples[source + 3] ?? MAX_BYTE) : MAX_BYTE;
  }

  return rgba;
}
