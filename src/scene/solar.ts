/**
 * Low-precision solar and lunar geometry. Works from coordinates and an
 * absolute instant, so it needs no timezone or network.
 */

const DEGREES = Math.PI / 180;
const RADIANS = 180 / Math.PI;
const MS_PER_DAY = 86_400_000;
const JULIAN_UNIX_EPOCH = 2_440_587.5;
const JULIAN_J2000 = 2_451_545;
/** 2000-01-06 18:14 UTC, a known new moon. */
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);
const SYNODIC_MONTH_DAYS = 29.530588853;

export interface SkyPosition {
  /** Degrees above the horizon; negative below it. */
  elevation: number;
  /** Degrees clockwise from north. */
  azimuth: number;
  /** Degrees from the meridian; negative before the body crosses it. */
  hourAngle: number;
}

/** Apparent solar position from the astronomical almanac's low-precision formulas. */
export function solarPosition(latitude: number, longitude: number, at: Date): SkyPosition {
  const days = at.getTime() / MS_PER_DAY + JULIAN_UNIX_EPOCH - JULIAN_J2000;
  const meanLongitude = normalise360(280.46 + 0.9856474 * days);
  const anomaly = normalise360(357.528 + 0.9856003 * days) * DEGREES;
  const eclipticLongitude = (meanLongitude + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * DEGREES;
  const obliquity = (23.439 - 0.0000004 * days) * DEGREES;

  const rightAscension =
    Math.atan2(Math.cos(obliquity) * Math.sin(eclipticLongitude), Math.cos(eclipticLongitude)) * RADIANS;
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude));
  return skyPosition(rightAscension, declination, latitude, longitude, days);
}

/**
 * Low-precision lunar position from the mean orbit plus its largest elliptic
 * term; matches Open-Meteo's rise and set within a few minutes.
 */
export function moonPosition(latitude: number, longitude: number, at: Date): SkyPosition {
  const days = at.getTime() / MS_PER_DAY + JULIAN_UNIX_EPOCH - JULIAN_J2000;
  const meanLongitude = 218.316 + 13.176396 * days;
  const anomaly = (134.963 + 13.064993 * days) * DEGREES;
  const argument = (93.272 + 13.22935 * days) * DEGREES;
  const eclipticLongitude = (meanLongitude + 6.289 * Math.sin(anomaly)) * DEGREES;
  const eclipticLatitude = 5.128 * Math.sin(argument) * DEGREES;
  const obliquity = (23.439 - 0.0000004 * days) * DEGREES;

  const rightAscension =
    Math.atan2(
      Math.sin(eclipticLongitude) * Math.cos(obliquity) - Math.tan(eclipticLatitude) * Math.sin(obliquity),
      Math.cos(eclipticLongitude),
    ) * RADIANS;
  const declination = Math.asin(
    Math.sin(eclipticLatitude) * Math.cos(obliquity) +
      Math.cos(eclipticLatitude) * Math.sin(obliquity) * Math.sin(eclipticLongitude),
  );
  return skyPosition(rightAscension, declination, latitude, longitude, days);
}

/** Shared hour angle, elevation and azimuth from equatorial coordinates. */
function skyPosition(
  rightAscension: number,
  declination: number,
  latitude: number,
  longitude: number,
  days: number,
): SkyPosition {
  const sidereal = normalise360(280.46061837 + 360.98564736629 * days + longitude);
  const hourAngle = normalise180(sidereal - rightAscension);
  const latitudeRad = latitude * DEGREES;
  const hourAngleRad = hourAngle * DEGREES;
  const elevation =
    Math.asin(
      Math.sin(latitudeRad) * Math.sin(declination) +
        Math.cos(latitudeRad) * Math.cos(declination) * Math.cos(hourAngleRad),
    ) * RADIANS;
  const azimuth = normalise360(
    Math.atan2(
      Math.sin(hourAngleRad),
      Math.cos(hourAngleRad) * Math.sin(latitudeRad) - Math.tan(declination) * Math.cos(latitudeRad),
    ) *
      RADIANS +
      180,
  );
  return { elevation, azimuth, hourAngle };
}

/** Synthetic arc for a page without a weather location: sunrise at 06:00, sunset at 18:00. */
export function clockPosition(at: Date): SkyPosition {
  const hours = at.getHours() + at.getMinutes() / 60;
  const travel = (hours - 6) / 12;
  return {
    elevation: Math.sin(Math.PI * travel) * 70,
    azimuth: 90 + travel * 180,
    hourAngle: (hours - 12) * 15,
  };
}

/** Synthetic moon for a page without a weather location: up from 18:00 to 06:00. */
export function clockMoon(at: Date): SkyPosition {
  const hours = at.getHours() + at.getMinutes() / 60;
  const travel = ((((hours - 18) % 24) + 24) % 24) / 12;
  // Hours from the meridian at midnight, so the moon rises in the east like the sun.
  return {
    elevation: Math.sin(Math.PI * travel) * 50,
    azimuth: 90 + travel * 180,
    hourAngle: normalise180((hours - 24) * 15),
  };
}

export interface SunAngles {
  /** Degrees above the horizon now. */
  elevation: number;
  /** Degrees above the horizon at the sun's highest point that day. */
  highest: number;
}

/**
 * Current elevation plus the day's culmination, found by stepping to the
 * nearest solar noon; the declination moves too little in a day to matter.
 */
export function sunAngles(latitude: number, longitude: number, at: Date): SunAngles {
  const { elevation, hourAngle } = solarPosition(latitude, longitude, at);
  const noon = new Date(at.getTime() - (hourAngle / 15) * 3_600_000);
  return { elevation, highest: solarPosition(latitude, longitude, noon).elevation };
}

/** Illuminated fraction cycle, 0 at new moon and 0.5 at full. */
export function moonPhase(at: Date): number {
  const days = (at.getTime() - NEW_MOON_MS) / MS_PER_DAY;
  return (((days / SYNODIC_MONTH_DAYS) % 1) + 1) % 1;
}

function normalise360(value: number): number {
  return ((value % 360) + 360) % 360;
}

function normalise180(value: number): number {
  const wrapped = normalise360(value);
  return wrapped > 180 ? wrapped - 360 : wrapped;
}
