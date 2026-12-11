import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { tiffToWebp, toRgba } from "../src/platform/tiff";

// 2×2 red, PackBits-compressed TIFF.
const RED_TIFF =
  "SUkqABYAAAAD/wAA//8AA/8AAP//AA8AAAEDAAEAAAACAAAAAQEDAAEAAAACAAAAAgEDAAMAAADQAAAAAwEDAAEAAAAFgAAABgEDAAEAAAACAAAACgEDAAEAAAABAAAAEQEEAAEAAAAIAAAAEgEDAAEAAAABAAAAFQEDAAEAAAADAAAAFgEDAAEAAAACAAAAFwEEAAEAAAAOAAAAHAEDAAEAAAABAAAAKQEDAAIAAAAAAAEAPgEFAAIAAAAGAQAAPwEFAAYAAADWAAAAAAAAAAgACAAIAIXrUQAAAIAAw/WoAAAAAALNzEwAAAAAAc3MTAAAAIAAzcxMAAAAAAKPwvUAAAAAEDcaoAAAAAACK4cKAAAAIAA=";

const runtime = globalThis as unknown as { document?: unknown; ImageData?: unknown };
const originalDocument = runtime.document;
const originalImageData = runtime.ImageData;

let canvas: Record<string, unknown> | undefined;
let pixels: Uint8ClampedArray | undefined;

beforeAll(() => {
  runtime.document = {
    createElement: () => {
      const element = {
        width: 0,
        height: 0,
        getContext: () => ({
          putImageData: (image: { data: Uint8ClampedArray }) => {
            pixels = image.data;
          },
        }),
        toBlob: (callback: (blob: Blob | null) => void, type: string) => callback(new Blob([""], { type })),
      };
      canvas = element;
      return element;
    },
  };
  runtime.ImageData = class {
    data: Uint8ClampedArray;
    width: number;
    height: number;

    constructor(data: Uint8ClampedArray, width: number, height: number) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  };
});

afterAll(() => {
  runtime.document = originalDocument;
  runtime.ImageData = originalImageData;
});

describe("tiffToWebp", () => {
  it("decodes a PackBits TIFF into RGBA canvas pixels", async () => {
    const file = new File([Buffer.from(RED_TIFF, "base64")], "red.tiff", { type: "image/tiff" });

    await expect(tiffToWebp(file)).resolves.toMatchObject({ type: "image/webp" });
    expect(canvas).toMatchObject({ width: 2, height: 2 });
    expect([...(pixels ?? [])]).toEqual([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255]);
  });
});

describe("toRgba", () => {
  it("scales 16-bit RGB samples and keeps alpha", () => {
    const samples = new Uint16Array([65_535, 0, 0, 65_535, 0, 65_535, 0, 32_768]);

    expect([...toRgba(samples, 2, 1, 65_535)]).toEqual([255, 0, 0, 255, 0, 255, 0, 128]);
  });
});
