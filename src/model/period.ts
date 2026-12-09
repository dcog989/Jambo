/** Short periods are raised to the minimum, for fairness to image hosts. */
export const MIN_PERIOD_MINUTES = 5;
export const MAX_PERIOD_MINUTES = 1440;

/** 0 means a fixed image. */
export function normalisePeriodMinutes(value: number): number {
  const raw = Math.min(MAX_PERIOD_MINUTES, Math.max(0, Math.trunc(value)));
  return raw > 0 && raw < MIN_PERIOD_MINUTES ? MIN_PERIOD_MINUTES : raw;
}
