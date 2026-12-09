import { isRecord } from "../model/value";
import { LOCAL_KEYS, readJsonLocal, removeLocal, writeJsonLocal } from "../platform/local";

/** Sampled widget colours by wallpaper id then region; synchronous so the first frame can use them. */
type SampleCache = Record<string, Record<string, string>>;

/** Parsed samples held for the session; every write goes through these helpers. */
let sampleCache: SampleCache | undefined;

function samples(): SampleCache {
  sampleCache ??= readSamples();
  return sampleCache;
}

export function cachedWallpaperSample(id: string, region: string): string | undefined {
  return samples()[id]?.[region];
}

export function rememberWallpaperSample(id: string, region: string, colour: string): void {
  const stored = samples();
  const colours = stored[id] ?? {};
  colours[region] = colour;
  stored[id] = colours;
  writeSamples(stored);
}

export function forgetWallpaperSample(id: string): void {
  const stored = samples();
  if (!(id in stored)) return;
  delete stored[id];
  writeSamples(stored);
}

export function clearWallpaperSamples(): void {
  sampleCache = undefined;
  removeLocal(LOCAL_KEYS.wallpaperSamples);
}

function readSamples(): SampleCache {
  const parsed = readJsonLocal(LOCAL_KEYS.wallpaperSamples);
  if (!isRecord(parsed)) return {};

  const result: SampleCache = {};
  for (const [id, regions] of Object.entries(parsed)) {
    if (!isRecord(regions)) continue;
    const colours: Record<string, string> = {};
    for (const [region, colour] of Object.entries(regions)) {
      if (typeof colour === "string") colours[region] = colour;
    }
    if (Object.keys(colours).length > 0) result[id] = colours;
  }
  return result;
}

function writeSamples(value: SampleCache): void {
  writeJsonLocal(LOCAL_KEYS.wallpaperSamples, value);
}
