/**
 * Build-time stand-in for the LERC and Zstd decoders geotiff imports.
 * Both exist for GIS rasters, not wallpapers, and cost ~180 kB of the package.
 */
const UNSUPPORTED = "This TIFF uses LERC or Zstd compression, which is not supported.";

export class ZSTDDecoder {
  init(): never {
    throw new Error(UNSUPPORTED);
  }

  decode(): never {
    throw new Error(UNSUPPORTED);
  }
}

export const Lerc = {
  decode(): never {
    throw new Error(UNSUPPORTED);
  },
};

export default Lerc;
