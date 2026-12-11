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

export interface ReadableForeground {
  text: Rgb;
  scrim: number;
  scrimColor: Rgb;
}

/**
 * Picks near-black or near-white text and raises a scrim over the background
 * until the pair reaches the APCA target. The scrim never exceeds 0.9.
 */
export function readableForeground(background: Rgb, target = 75): ReadableForeground {
  const lightLc = Math.abs(apcaLc(NEAR_WHITE, background));
  const darkLc = Math.abs(apcaLc(NEAR_BLACK, background));
  const useLight = lightLc >= darkLc;
  const text = useLight ? NEAR_WHITE : NEAR_BLACK;
  const scrimColor = useLight ? BLACK : WHITE;

  if (Math.max(lightLc, darkLc) >= target) return { text, scrim: 0, scrimColor };

  for (let step = 1; step <= 18; step += 1) {
    const scrim = Math.round(step * 5) / 100;
    const adjusted = blend(background, scrimColor, scrim);
    if (Math.abs(apcaLc(text, adjusted)) >= target) return { text, scrim, scrimColor };
  }

  return { text, scrim: 0.9, scrimColor };
}

/** Inline colour and scrim for text drawn over a sampled background colour. */
export function widgetStyle(background: Rgb, target = 75): string {
  const readable = readableForeground(background, target);
  const scrim = scrimBackground(readable);
  return `color: ${rgbCss(readable.text)};${scrim ? ` ${scrim}` : ""}`;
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

/** Scrim declaration for text over a sampled background; empty when no scrim is needed. */
function scrimBackground(readable: ReadableForeground): string {
  return readable.scrim > 0 ? `background-color: ${rgbaCss(readable.scrimColor, readable.scrim)};` : "";
}

function screenY(color: Rgb): number {
  const y = 0.2126729 * (color.r / 255) ** 2.4 + 0.7151522 * (color.g / 255) ** 2.4 + 0.072175 * (color.b / 255) ** 2.4;
  // biome-ignore lint/suspicious/noApproximativeNumericConstant: APCA specifies 1.414 for the soft clamp.
  return y < BLACK_CLAMP ? y + (BLACK_CLAMP - y) ** 1.414 : y;
}
