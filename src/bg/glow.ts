export const SPRITE_PIXELS = 64;

/** Radial falloff of a soft glow: a bright core fading smoothly into the background. */
export const SOFT_GLOW: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.15, 0.9],
  [0.4, 0.55],
  [0.7, 0.22],
  [0.9, 0.05],
  [1, 0],
];

const sprites = new Map<string, HTMLCanvasElement>();

/** One pre-blurred disc per colour and falloff, so each frame is a single drawImage. */
export function glowSprite(
  color: string,
  stops: readonly (readonly [number, number])[] = SOFT_GLOW,
): HTMLCanvasElement {
  const key = `${color}|${stops.map(([offset, alpha]) => `${offset}:${alpha}`).join(",")}`;
  const cached = sprites.get(key);
  if (cached) return cached;
  const element = document.createElement("canvas");
  element.width = SPRITE_PIXELS;
  element.height = SPRITE_PIXELS;
  const context = element.getContext("2d");
  if (context) {
    const centre = SPRITE_PIXELS / 2;
    const gradient = context.createRadialGradient(centre, centre, 0, centre, centre, centre);
    for (const [offset, alpha] of stops) gradient.addColorStop(offset, `rgb(${color} / ${alpha})`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, SPRITE_PIXELS, SPRITE_PIXELS);
  }
  sprites.set(key, element);
  return element;
}
