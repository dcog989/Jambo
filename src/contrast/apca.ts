export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const BLACK: Rgb = { r: 0, g: 0, b: 0 };
const WHITE: Rgb = { r: 255, g: 255, b: 255 };
export const NEAR_BLACK: Rgb = { r: 17, g: 17, b: 17 };
export const NEAR_WHITE: Rgb = { r: 245, g: 245, b: 245 };

const FALLBACK: Rgb = { r: 27, g: 27, b: 31 };
const BLACK_CLAMP = 0.022;
const SHADOW_ALPHA = 0.65;
const SHADOW_HALO_ALPHA = 0.35;

export function parseHex(value: string): Rgb {
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (!match?.[1]) return FALLBACK;

  const int = Number.parseInt(match[1], 16);
  return { r: (int >> 16) & 255, g: (int >> 8) & 255, b: int & 255 };
}

export function blend(base: Rgb, overlay: Rgb, alpha: number): Rgb {
  const t = Math.min(1, Math.max(0, alpha));
  return {
    r: Math.round(base.r + (overlay.r - base.r) * t),
    g: Math.round(base.g + (overlay.g - base.g) * t),
    b: Math.round(base.b + (overlay.b - base.b) * t),
  };
}

export function rgbCss(color: Rgb): string {
  return `rgb(${color.r} ${color.g} ${color.b})`;
}

const LIGHT_LUMA = 128;

/** Rec. 709 luma above the midpoint, so decorative effects can pick a contrasting tone. */
export function isLightColour(color: Rgb): boolean {
  return 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b >= LIGHT_LUMA;
}

export function rgbaCss(color: Rgb, alpha: number): string {
  return `rgb(${color.r} ${color.g} ${color.b} / ${alpha})`;
}

/** APCA 0.1.9 lightness contrast. Positive for dark text, negative for light text. */
export function apcaLc(text: Rgb, background: Rgb): number {
  const textY = screenY(text);
  const bgY = screenY(background);

  if (bgY > textY) {
    const sapc = (bgY ** 0.56 - textY ** 0.57) * 1.14;
    return sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
  }

  const sapc = (bgY ** 0.65 - textY ** 0.62) * 1.14;
  return sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
}

/** Near-black or near-white: whichever is further from the background. */
export function readableForeground(background: Rgb): Rgb {
  const lightLc = Math.abs(apcaLc(NEAR_WHITE, background));
  const darkLc = Math.abs(apcaLc(NEAR_BLACK, background));
  return lightLc >= darkLc ? NEAR_WHITE : NEAR_BLACK;
}

/**
 * Inline colour and shadow for text drawn over a sampled background colour.
 * The shadow sits on the far side of the text, so it keeps the pair apart where
 * a mid-tone background caps the contrast the colour alone can reach.
 */
export function widgetStyle(background: Rgb): string {
  const text = readableForeground(background);
  const shadow = text === NEAR_WHITE ? BLACK : WHITE;
  return `color: ${rgbCss(text)}; text-shadow: ${widgetShadow(shadow)};`;
}

/** A tight edge shadow plus a soft halo, so small rows still read over a busy picture. */
function widgetShadow(color: Rgb): string {
  return `0 0.06em 0.2em ${rgbaCss(color, SHADOW_ALPHA)}, 0 0 0.75em ${rgbaCss(color, SHADOW_HALO_ALPHA)}`;
}

/**
 * Moves the accent towards the far end of the page until it reaches the target.
 * The direction follows the page, so a dark accent is lightened on a dark page
 * and darkened on a light one.
 */
export function readableAccent(accent: Rgb, background: Rgb, target = 60): Rgb {
  const towards = Math.abs(apcaLc(WHITE, background)) >= Math.abs(apcaLc(BLACK, background)) ? WHITE : BLACK;
  for (let step = 0; step <= 20; step += 1) {
    const candidate = step === 0 ? accent : blend(accent, towards, step * 0.05);
    if (Math.abs(apcaLc(candidate, background)) >= target) return candidate;
  }

  return towards;
}

function screenY(color: Rgb): number {
  const y = 0.2126729 * (color.r / 255) ** 2.4 + 0.7151522 * (color.g / 255) ** 2.4 + 0.072175 * (color.b / 255) ** 2.4;
  // biome-ignore lint/suspicious/noApproximativeNumericConstant: APCA specifies 1.414 for the soft clamp.
  return y < BLACK_CLAMP ? y + (BLACK_CLAMP - y) ** 1.414 : y;
}
