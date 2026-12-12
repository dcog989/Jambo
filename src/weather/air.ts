import { t } from "../i18n";
import type { AirQuality } from "../model/types";
import { isRecord } from "../model/value";
import { defaultFetcher, type Fetcher } from "./client";

export const AIR_QUALITY_ORIGIN = "https://air-quality-api.open-meteo.com/*";

/**
 * Reads the European AQI from Open-Meteo's air-quality service. Returns nothing where the
 * service has no coverage, so the widget can omit the line instead of showing a false zero.
 */
export async function fetchAirQuality(
  latitude: number,
  longitude: number,
  fetcher: Fetcher = defaultFetcher,
): Promise<AirQuality | undefined> {
  const url = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("current", "european_aqi");
  url.searchParams.set("timezone", "auto");

  const response = await fetcher(url);
  if (!response.ok) throw new Error(t("weatherRequestFailed"));

  const data = await response.json();
  const current = isRecord(data) ? data.current : undefined;
  const europeanAqi = isRecord(current) ? current.european_aqi : undefined;
  return typeof europeanAqi === "number" && europeanAqi >= 0 ? { europeanAqi } : undefined;
}

/** European AQI band, from good to extremely poor. */
export function describeAirQuality(aqi: number): string {
  if (aqi <= 20) return t("airQualityGood");
  if (aqi <= 40) return t("airQualityFair");
  if (aqi <= 60) return t("airQualityModerate");
  if (aqi <= 80) return t("airQualityPoor");
  if (aqi <= 100) return t("airQualityVeryPoor");
  return t("airQualityExtremelyPoor");
}
