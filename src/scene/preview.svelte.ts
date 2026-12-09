/** Dev-only overrides; null follows the real clock and weather. */
export const PREVIEW_LOCATION = { latitude: 51.5, longitude: -0.13 };

export const PREVIEW_WEATHER = [
  { code: 0, label: "Clear" },
  { code: 1, label: "Mainly clear" },
  { code: 2, label: "Partly cloudy" },
  { code: 3, label: "Overcast" },
  { code: 45, label: "Fog" },
  { code: 51, label: "Drizzle" },
  { code: 61, label: "Rain" },
  { code: 71, label: "Snow" },
  { code: 80, label: "Showers" },
  { code: 95, label: "Storm" },
] as const;

export class ScenePreviewState {
  minutes = $state<number | null>(null);
  code = $state<number | null>(null);
  wind = $state<number | null>(null);

  reset(): void {
    this.minutes = null;
    this.code = null;
    this.wind = null;
  }
}
