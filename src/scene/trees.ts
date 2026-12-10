/** Silhouette trees along the ground crest: conifers on the left, broadleaves on the right. */

export interface Tree {
  /** Centre of the trunk on the crest. */
  x: number;
  scale: number;
  trunk: string;
  foliage: readonly string[];
}

interface Bough {
  /** Where the bough meets the trunk, in local units above the base. */
  y: number;
  width: number;
  /** How far the tip hangs below the join. */
  droop: number;
}

interface Blob {
  cx: number;
  cy: number;
  r: number;
}

const CREST = { x0: 0, y0: 392, x1: 250, y1: 374, x2: 750, y2: 374, x3: 1000, y3: 392 } as const;

export const GROUND_CREST = `M${CREST.x0} ${CREST.y0} C ${CREST.x1} ${CREST.y1} ${CREST.x2} ${CREST.y2} ${CREST.x3} ${CREST.y3}`;

function bezier(a: number, b: number, c: number, d: number, t: number): number {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
}

/** The crest at its centre, where the sky meets the ground. */
export const HORIZON_Y = bezier(CREST.y0, CREST.y1, CREST.y2, CREST.y3, 0.5);

/** Crest y at x, by bisecting the cubic's x(t); keeps every trunk planted on the mound. */
export function crestY(x: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 16; i++) {
    const t = (lo + hi) / 2;
    if (bezier(CREST.x0, CREST.x1, CREST.x2, CREST.x3, t) < x) lo = t;
    else hi = t;
  }
  return bezier(CREST.y0, CREST.y1, CREST.y2, CREST.y3, (lo + hi) / 2);
}

interface Timber {
  trunk: string;
  foliage: readonly string[];
}

/** Boughs are filled separately: their overlaps close the crown while thin sky slits keep the tiers readable. */
function conifer(apex: number, boughs: readonly Bough[]): Timber {
  const trunk = `M -3 0 C -2.5 ${apex * 0.35} -1.9 ${apex * 0.7} -1.3 ${apex} L 1.3 ${apex} C 1.9 ${apex * 0.7} 2.5 ${apex * 0.35} 3 0 Z`;
  const foliage = boughs.flatMap(({ y, width, droop }) => {
    const thick = Math.max(5, Math.min(18, width * 0.55));
    const mid = y + (droop + thick) / 2 - 3;
    return [
      `M 1 ${y} Q ${width * 0.55} ${y + 3} ${width} ${y + droop} Q ${width * 0.5} ${mid} 1 ${y + thick} Z`,
      `M -1 ${y + thick} Q ${-width * 0.5} ${mid} ${-width} ${y + droop} Q ${-width * 0.55} ${y + 3} -1 ${y} Z`,
    ];
  });
  return { trunk, foliage };
}

/** Overlapping blobs give a canopy an uneven edge instead of a disc. */
function broadleaf(trunk: string, blobs: readonly Blob[]): Timber {
  const foliage = blobs.map(
    ({ cx, cy, r }) => `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z`,
  );
  return { trunk, foliage };
}

const SPRUCE_BOUGHS: readonly Bough[] = [
  { y: -32, width: 38, droop: 12 },
  { y: -42, width: 36, droop: 11 },
  { y: -53, width: 34, droop: 10 },
  { y: -64, width: 32, droop: 9 },
  { y: -75, width: 30, droop: 8 },
  { y: -86, width: 28, droop: 8 },
  { y: -97, width: 25, droop: 7 },
  { y: -108, width: 22, droop: 7 },
  { y: -118, width: 19, droop: 6 },
  { y: -128, width: 16, droop: 6 },
  { y: -137, width: 13, droop: 5 },
  { y: -145, width: 10, droop: 5 },
  { y: -152, width: 7, droop: 4 },
  { y: -159, width: 5, droop: 3 },
];

const FIR_BOUGHS: readonly Bough[] = [
  { y: -24, width: 28, droop: 10 },
  { y: -35, width: 27, droop: 9 },
  { y: -47, width: 25, droop: 9 },
  { y: -59, width: 23, droop: 8 },
  { y: -71, width: 21, droop: 8 },
  { y: -83, width: 19, droop: 7 },
  { y: -95, width: 17, droop: 7 },
  { y: -106, width: 15, droop: 6 },
  { y: -117, width: 13, droop: 6 },
  { y: -127, width: 11, droop: 5 },
  { y: -136, width: 8, droop: 5 },
  { y: -144, width: 5, droop: 4 },
];

const SPRUCE = conifer(-166, SPRUCE_BOUGHS);
const FIR = conifer(-149, FIR_BOUGHS);

/** Forked trunk with two spreading limbs, so the crown sits on branches. */
const OAK = broadleaf(
  "M -9 0 C -7 -18 -5 -32 -4 -46 L 4 -46 C 6 -32 8 -18 9 0 Z M -3 -42 C -11 -52 -19 -64 -25 -80 L -20 -83 C -14 -68 -7 -56 1 -48 Z M 4 -44 C 12 -54 18 -66 24 -84 L 29 -81 C 22 -64 14 -52 6 -42 Z",
  [
    { cx: -50, cy: -104, r: 17 },
    { cx: -34, cy: -116, r: 21 },
    { cx: -12, cy: -124, r: 24 },
    { cx: 12, cy: -120, r: 23 },
    { cx: 34, cy: -112, r: 19 },
    { cx: 50, cy: -98, r: 15 },
    { cx: -58, cy: -88, r: 12 },
    { cx: -42, cy: -82, r: 16 },
    { cx: -20, cy: -88, r: 21 },
    { cx: 6, cy: -84, r: 22 },
    { cx: 30, cy: -88, r: 18 },
    { cx: 48, cy: -76, r: 13 },
    { cx: -30, cy: -68, r: 13 },
    { cx: -6, cy: -66, r: 15 },
    { cx: 20, cy: -66, r: 13 },
    { cx: 38, cy: -62, r: 9 },
    { cx: -4, cy: -108, r: 26 },
    { cx: 24, cy: -102, r: 18 },
    { cx: -30, cy: -96, r: 20 },
    { cx: 4, cy: -138, r: 16 },
    { cx: -20, cy: -134, r: 14 },
    { cx: 26, cy: -130, r: 13 },
    { cx: 44, cy: -118, r: 9 },
    { cx: -46, cy: -124, r: 10 },
    { cx: -60, cy: -100, r: 8 },
    { cx: 58, cy: -90, r: 9 },
    { cx: 54, cy: -108, r: 9 },
    { cx: -12, cy: -146, r: 9 },
    { cx: 12, cy: -142, r: 9 },
  ],
);

/** Tall, narrow ash: slimmer trunk, crown carried high. */
const ASH = broadleaf(
  "M -6 0 C -5 -24 -4 -44 -3 -60 L 3 -60 C 4 -44 5 -24 6 0 Z M -2 -56 C -9 -70 -14 -84 -18 -98 L -14 -100 C -9 -86 -4 -72 2 -62 Z M 2 -58 C 8 -72 12 -86 16 -102 L 20 -100 C 15 -84 11 -70 5 -56 Z",
  [
    { cx: -34, cy: -114, r: 17 },
    { cx: -16, cy: -124, r: 21 },
    { cx: 6, cy: -130, r: 23 },
    { cx: 28, cy: -122, r: 19 },
    { cx: 42, cy: -108, r: 14 },
    { cx: -42, cy: -100, r: 13 },
    { cx: -22, cy: -100, r: 19 },
    { cx: 2, cy: -104, r: 21 },
    { cx: 26, cy: -100, r: 17 },
    { cx: 42, cy: -92, r: 12 },
    { cx: -30, cy: -84, r: 14 },
    { cx: -8, cy: -86, r: 16 },
    { cx: 16, cy: -86, r: 14 },
    { cx: 34, cy: -82, r: 10 },
    { cx: -4, cy: -120, r: 24 },
    { cx: 18, cy: -116, r: 18 },
    { cx: -24, cy: -110, r: 17 },
    { cx: 14, cy: -146, r: 14 },
    { cx: -6, cy: -150, r: 12 },
    { cx: 32, cy: -136, r: 11 },
    { cx: -26, cy: -134, r: 11 },
    { cx: 44, cy: -118, r: 8 },
    { cx: -38, cy: -122, r: 8 },
    { cx: 0, cy: -160, r: 7 },
    { cx: -14, cy: -158, r: 6 },
  ],
);

/** Low hawthorn: short trunk, broad dome of foliage. */
const HAWTHORN = broadleaf(
  "M -7 0 C -5 -12 -4 -24 -3 -34 L 3 -34 C 4 -24 5 -12 7 0 Z M -2 -30 C -9 -40 -15 -50 -20 -60 L -16 -62 C -10 -52 -5 -42 1 -34 Z M 2 -32 C 9 -42 14 -52 19 -62 L 23 -60 C 18 -50 12 -40 5 -30 Z",
  [
    { cx: -38, cy: -62, r: 14 },
    { cx: -18, cy: -70, r: 18 },
    { cx: 4, cy: -72, r: 19 },
    { cx: 26, cy: -68, r: 17 },
    { cx: 44, cy: -58, r: 13 },
    { cx: -50, cy: -52, r: 10 },
    { cx: -30, cy: -48, r: 14 },
    { cx: -6, cy: -52, r: 16 },
    { cx: 18, cy: -50, r: 15 },
    { cx: 38, cy: -46, r: 11 },
    { cx: -12, cy: -62, r: 18 },
    { cx: 12, cy: -60, r: 17 },
    { cx: -34, cy: -78, r: 11 },
    { cx: -12, cy: -84, r: 11 },
    { cx: 12, cy: -84, r: 10 },
    { cx: 32, cy: -78, r: 9 },
    { cx: 52, cy: -66, r: 7 },
    { cx: -58, cy: -58, r: 7 },
    { cx: 2, cy: -94, r: 7 },
  ],
);

export const TREES: readonly Tree[] = [
  { x: 70, scale: 0.44, ...FIR },
  { x: 110, scale: 0.53, ...SPRUCE },
  { x: 150, scale: 0.4, ...FIR },
  { x: 188, scale: 0.32, ...SPRUCE },
  { x: 738, scale: 0.44, ...HAWTHORN },
  { x: 792, scale: 0.58, ...OAK },
  { x: 884, scale: 0.48, ...ASH },
];
