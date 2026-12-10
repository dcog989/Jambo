import type { MessageKey } from "../i18n";

export type Precipitation = "none" | "drizzle" | "rain" | "showers" | "storm";

export interface WeatherLook {
  cloud: number;
  rain: Precipitation;
  snow: boolean;
  fog: number;
}

export interface WeatherCode {
  message: MessageKey;
  icon: string;
  /** Night icon; absent keeps the day icon. */
  nightIcon?: string;
  /** What the diorama draws for this code. */
  look: WeatherLook;
}

export const CLEAR_LOOK: WeatherLook = { cloud: 0, rain: "none", snow: false, fog: 0 };

function look(cloud: number, extra: Partial<Omit<WeatherLook, "cloud">> = {}): WeatherLook {
  return { ...CLEAR_LOOK, cloud, ...extra };
}

/** Open-Meteo's WMO codes: one entry per code, shared by the text, icon and diorama. */
export const WEATHER_CODES: Record<number, WeatherCode> = {
  0: { message: "weatherClear", icon: "☀️", nightIcon: "🌙", look: CLEAR_LOOK },
  1: { message: "weatherMainlyClear", icon: "🌤️", nightIcon: "🌙", look: look(0.15) },
  2: { message: "weatherPartlyCloudy", icon: "⛅", nightIcon: "☁️", look: look(0.45) },
  3: { message: "weatherOvercast", icon: "☁️", look: look(0.9) },
  45: { message: "weatherFog", icon: "🌫️", look: look(0.55, { fog: 0.85 }) },
  48: { message: "weatherRimeFog", icon: "🌫️", look: look(0.55, { fog: 1 }) },
  51: { message: "weatherLightDrizzle", icon: "🌦️", look: look(0.85, { rain: "drizzle" }) },
  53: { message: "weatherDrizzle", icon: "🌦️", look: look(0.85, { rain: "drizzle" }) },
  55: { message: "weatherDenseDrizzle", icon: "🌦️", look: look(0.85, { rain: "drizzle" }) },
  56: { message: "weatherLightFreezingDrizzle", icon: "🌦️", look: look(0.85, { rain: "drizzle" }) },
  57: { message: "weatherFreezingDrizzle", icon: "🌦️", look: look(0.85, { rain: "drizzle" }) },
  61: { message: "weatherLightRain", icon: "🌧️", look: look(0.95, { rain: "rain" }) },
  63: { message: "weatherRain", icon: "🌧️", look: look(0.95, { rain: "rain" }) },
  65: { message: "weatherHeavyRain", icon: "🌧️", look: look(0.95, { rain: "rain" }) },
  66: { message: "weatherLightFreezingRain", icon: "🌧️", look: look(0.95, { rain: "rain" }) },
  67: { message: "weatherFreezingRain", icon: "🌧️", look: look(0.95, { rain: "rain" }) },
  71: { message: "weatherLightSnow", icon: "🌨️", look: look(0.9, { snow: true }) },
  73: { message: "weatherSnow", icon: "🌨️", look: look(0.9, { snow: true }) },
  75: { message: "weatherHeavySnow", icon: "🌨️", look: look(0.9, { snow: true }) },
  77: { message: "weatherSnowGrains", icon: "🌨️", look: look(0.9, { snow: true }) },
  80: { message: "weatherLightShowers", icon: "🌧️", look: look(0.75, { rain: "showers" }) },
  81: { message: "weatherShowers", icon: "🌧️", look: look(0.75, { rain: "showers" }) },
  82: { message: "weatherViolentShowers", icon: "🌧️", look: look(0.75, { rain: "showers" }) },
  85: { message: "weatherLightSnowShowers", icon: "🌨️", look: look(0.8, { snow: true }) },
  86: { message: "weatherSnowShowers", icon: "🌨️", look: look(0.8, { snow: true }) },
  95: { message: "weatherThunderstorm", icon: "⛈️", look: look(1, { rain: "storm" }) },
  96: { message: "weatherThunderstormHail", icon: "⛈️", look: look(1, { rain: "storm" }) },
  99: { message: "weatherThunderstormHeavyHail", icon: "⛈️", look: look(1, { rain: "storm" }) },
};

export function weatherLook(code: number | undefined): WeatherLook {
  return (code !== undefined ? WEATHER_CODES[code]?.look : undefined) ?? CLEAR_LOOK;
}
