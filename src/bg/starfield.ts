export interface Star {
  /** Horizontal offset from the centre, in half-widths (range -0.5 to 0.5). */
  x: number;
  /** Vertical offset from the centre, in half-heights (range -0.5 to 0.5). */
  y: number;
  /** Normalised depth: 1 at the far plane, approaching 0 at the camera. */
  z: number;
}

export function starCount(width: number, height: number): number {
  return Math.round(Math.min(350, Math.max(140, (width * height) / 10_000)));
}

export function createStars(count: number, random = Math.random): Star[] {
  return Array.from({ length: count }, () => ({
    x: random() - 0.5,
    y: random() - 0.5,
    z: random(),
  }));
}

/** Moves stars toward the camera; those that pass the eye reset far away on a fresh lane. */
export function stepStars(stars: Star[], travel: number, random = Math.random): void {
  for (const star of stars) {
    star.z -= travel;
    while (star.z <= 0) {
      star.z += 1;
      star.x = random() - 0.5;
      star.y = random() - 0.5;
    }
  }
}
