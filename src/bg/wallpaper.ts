/** Deterministic rotation: every tab agrees without timers or a background script. */
export function wallpaperIndex(now: number, periodMinutes: number, count: number): number {
  if (count <= 0) return -1;
  if (periodMinutes <= 0) return 0;
  return Math.floor(now / (periodMinutes * 60_000)) % count;
}

export function nextRotationDelay(now: number, periodMinutes: number): number {
  if (periodMinutes <= 0) return 0;
  const period = periodMinutes * 60_000;
  return period - (now % period);
}
