import { apcaLc, parseHex, type Rgb, rgbaCss, rgbCss } from "./apca";

/** Lightness step from the page colour to the nearest surface, away from the text. */
const SURFACE_STEP = 0.015;
/** Lightness step from the page colour to an active control, towards the text. */
const SURFACE_ACTIVE_STEP = 0.061;
/** Lightness of the colour used, at low alpha, for borders and overlays. */
const EDGE_L = 0.92;
/** Base of the translucent control fill, on the far side of the page from the text. */
const SHADE_L = 0.08;

/** Inset extremes keep the pick's hue when a target is out of reach; pure black has no hue. */
const DARK_FALLBACK_L = 0.2;
const LIGHT_FALLBACK_L = 0.85;
/** How much APCA contrast a mid-tone page may trade to keep the hue visible. */
const HUE_LC_TRADE = 6;

/** Chroma caps keep a saturated pick from turning the chrome garish. */
const SURFACE_CHROMA = 0.045;
const EDGE_CHROMA = 0.02;
const TEXT_CHROMA = 0.03;
const SHADE_CHROMA = 0.03;
/** Chroma at which a pick counts as fully saturated for the roles above. */
const CHROMA_REFERENCE = 0.06;

/** APCA targets: body text, secondary text, and decoration only. */
const TEXT_LC = 90;
const MUTED_LC = 75;
const FAINT_LC = 35;

/** OKLCh hue of the error text: the UI hue, at a stronger chroma. */
const DANGER_CHROMA = 0.14;

const BORDER_ALPHA = 0.12;
const BORDER_STRONG_ALPHA = 0.2;
/** Stronger edge for opaque borders that must stay visible over a coloured fill. */
const BORDER_CONTRAST_ALPHA = 0.45;
const CONTROL_BORDER_ALPHA = 0.25;
const CONTROL_BORDER_HOVER_ALPHA = 0.35;
const CONTROL_SURFACE_ALPHA = 0.35;
const OVERLAY_ALPHA = 0.06;
const OVERLAY_HOVER_ALPHA = 0.1;
const OVERLAY_ACTIVE_ALPHA = 0.14;

export interface UiTheme {
  background: Rgb;
  surface: Rgb;
  surfaceRaised: Rgb;
  surfaceActive: Rgb;
  text: Rgb;
  textMuted: Rgb;
  textFaint: Rgb;
  /** Base for translucent borders and overlays; not used at full opacity. */
  edge: Rgb;
  /** Base for the translucent control fill. */
  shade: Rgb;
  /** Error text, raised until it clears its APCA target against the page. */
  danger: Rgb;
  /** Native control scheme derived from the page lightness, not the desktop. */
  scheme: "light" | "dark";
}

/**
 * A full UI palette from one page colour. The pick is used exactly; text, borders
 * and controls move away from it on whichever side clears the APCA targets, so the
 * same page colour works in both light and dark modes.
 */
export function uiTheme(uiColor: string): UiTheme {
  const background = parseHex(uiColor);
  const base = oklch(background);
  const hue = base.h;
  const saturation = Math.min(1, base.c / CHROMA_REFERENCE);
  const lightText = prefersLightText(background);
  const away = lightText ? -1 : 1;
  const shift = (delta: number) => tint(clampLightness(base.l + delta), surfaceChroma(base.c), hue);

  return {
    background,
    surface: shift(SURFACE_STEP * away),
    surfaceRaised: shift(0),
    surfaceActive: shift(-SURFACE_ACTIVE_STEP * away),
    text: readableTint(hue, TEXT_CHROMA * saturation, background, TEXT_LC),
    textMuted: readableTint(hue, TEXT_CHROMA * saturation, background, MUTED_LC),
    textFaint: readableTint(hue, TEXT_CHROMA * saturation, background, FAINT_LC),
    edge: tint(lightText ? EDGE_L : 1 - EDGE_L, EDGE_CHROMA * saturation, hue),
    shade: tint(lightText ? SHADE_L : 1 - SHADE_L, SHADE_CHROMA * saturation, hue),
    danger: readableTint(hue, DANGER_CHROMA * saturation, background, MUTED_LC),
    scheme: lightText ? "dark" : "light",
  };
}

/** CSS custom properties and page background for the shell. */
export function uiThemeStyle(theme: UiTheme): string {
  return [
    `color-scheme: ${theme.scheme};`,
    `background-color: ${rgbCss(theme.background)};`,
    `color: ${rgbCss(theme.text)};`,
    `--surface: ${rgbCss(theme.surface)};`,
    `--surface-raised: ${rgbCss(theme.surfaceRaised)};`,
    `--surface-active: ${rgbCss(theme.surfaceActive)};`,
    `--text: ${rgbCss(theme.text)};`,
    `--text-muted: ${rgbCss(theme.textMuted)};`,
    `--text-faint: ${rgbCss(theme.textFaint)};`,
    `--danger: ${rgbCss(theme.danger)};`,
    `--border: ${rgbaCss(theme.edge, BORDER_ALPHA)};`,
    `--border-strong: ${rgbaCss(theme.edge, BORDER_STRONG_ALPHA)};`,
    `--border-contrast-solid: ${rgbCss(blendRgb(controlSurface(theme), theme.edge, BORDER_CONTRAST_ALPHA))};`,
    `--control-border: ${rgbaCss(theme.edge, CONTROL_BORDER_ALPHA)};`,
    `--control-border-hover: ${rgbaCss(theme.edge, CONTROL_BORDER_HOVER_ALPHA)};`,
    `--control-surface: ${rgbaCss(theme.shade, CONTROL_SURFACE_ALPHA)};`,
    `--overlay: ${rgbaCss(theme.edge, OVERLAY_ALPHA)};`,
    `--overlay-hover: ${rgbaCss(theme.edge, OVERLAY_HOVER_ALPHA)};`,
    `--overlay-active: ${rgbaCss(theme.edge, OVERLAY_ACTIVE_ALPHA)};`,
  ].join(" ");
}

function controlSurface(theme: UiTheme): Rgb {
  return blendRgb(theme.surfaceRaised, theme.shade, CONTROL_SURFACE_ALPHA);
}

/** Opaque border colour, for controls whose fill must not show through the translucent border. */
function blendRgb(base: Rgb, top: Rgb, alpha: number): Rgb {
  return {
    r: Math.round(base.r + (top.r - base.r) * alpha),
    g: Math.round(base.g + (top.g - base.g) * alpha),
    b: Math.round(base.b + (top.b - base.b) * alpha),
  };
}

function surfaceChroma(chroma: number): number {
  return Math.min(chroma, SURFACE_CHROMA);
}

/** The text polarity with the most room to reach a target on this page colour. */
function prefersLightText(background: Rgb): boolean {
  return Math.abs(apcaLc(tint(1, 0, 0), background)) >= Math.abs(apcaLc(tint(0, 0, 0), background));
}

/**
 * The colour closest to the page that still reaches the APCA target, keeping the
 * pick's hue. A mid-tone page cannot reach every target, so it uses the strongest
 * contrast it can, biased inward only while the hue costs little contrast.
 */
function readableTint(hue: number, chroma: number, background: Rgb, target: number): Rgb {
  const backgroundL = oklch(background).l;
  const lightText = prefersLightText(background);
  const end = lightText ? 1 : 0;
  const strongest = tint(end, chroma, hue);
  const strongestLc = Math.abs(apcaLc(strongest, background));
  if (strongestLc < target) {
    const hued = tint(lightText ? LIGHT_FALLBACK_L : DARK_FALLBACK_L, chroma, hue);
    return strongestLc - Math.abs(apcaLc(hued, background)) <= HUE_LC_TRADE ? hued : strongest;
  }

  let near = 0;
  let far = 1;
  for (let step = 0; step < 20; step += 1) {
    const mid = (near + far) / 2;
    const candidate = tint(backgroundL + (end - backgroundL) * mid, chroma, hue);
    if (Math.abs(apcaLc(candidate, background)) >= target) far = mid;
    else near = mid;
  }
  return tint(backgroundL + (end - backgroundL) * far, chroma, hue);
}

function clampLightness(lightness: number): number {
  return Math.min(1, Math.max(0, lightness));
}

/** The largest in-gamut chroma at this lightness, up to the requested value. */
function tint(lightness: number, chroma: number, hue: number): Rgb {
  return oklchToRgb(lightness, gamutChroma(lightness, chroma, hue), hue);
}

function gamutChroma(lightness: number, chroma: number, hue: number): number {
  if (inGamut(lightness, chroma, hue)) return chroma;

  let low = 0;
  let high = chroma;
  for (let step = 0; step < 16; step += 1) {
    const mid = (low + high) / 2;
    if (inGamut(lightness, mid, hue)) low = mid;
    else high = mid;
  }
  return low;
}

function inGamut(lightness: number, chroma: number, hue: number): boolean {
  const rgb = oklchToLinearRgb(lightness, chroma, hue);
  const inRange = (channel: number) => channel >= -1e-4 && channel <= 1 + 1e-4;
  return inRange(rgb.r) && inRange(rgb.g) && inRange(rgb.b);
}

interface Oklch {
  l: number;
  c: number;
  h: number;
}

function oklch(color: Rgb): Oklch {
  const r = toLinear(color.r / 255);
  const g = toLinear(color.g / 255);
  const b = toLinear(color.b / 255);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  return { l: lightness, c: Math.hypot(a, bb), h: Math.atan2(bb, a) };
}

function oklchToRgb(lightness: number, chroma: number, hue: number): Rgb {
  const linear = oklchToLinearRgb(lightness, chroma, hue);
  return {
    r: toChannel(linear.r),
    g: toChannel(linear.g),
    b: toChannel(linear.b),
  };
}

function oklchToLinearRgb(lightness: number, chroma: number, hue: number): Rgb {
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);

  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return {
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  };
}

function toLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function toChannel(value: number): number {
  const clamped = Math.min(1, Math.max(0, value));
  const encoded = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
  return Math.round(encoded * 255);
}
