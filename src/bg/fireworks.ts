export interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Height where the shell bursts. */
  targetY: number;
  color: string;
  accent: string;
}

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds left before it fades out. */
  life: number;
  maxLife: number;
  color: string;
}

const COLORS = [
  { color: "255 120 150", accent: "255 220 170" },
  { color: "255 205 90", accent: "255 150 210" },
  { color: "120 215 255", accent: "220 240 255" },
  { color: "175 140 255", accent: "140 235 255" },
  { color: "120 255 175", accent: "255 245 170" },
  { color: "255 145 230", accent: "170 220 255" },
];

const MIN_RISE_SPEED = 280;
const MAX_RISE_SPEED = 450;
const ROCKET_GRAVITY = 120;
const BURST_GRAVITY = 95;
const BURST_DRAG = 1.15;
const MIN_SPARKS = 55;
const MAX_SPARKS = 90;
const MIN_SPARK_SPEED = 80;
const MAX_SPARK_SPEED = 360;
const MIN_SPARK_LIFE = 1;
const MAX_SPARK_LIFE = 2.1;
const MAX_SPARKS_ALIVE = 1600;

export function createRocket(width: number, height: number, random = Math.random): Rocket {
  const palette =
    COLORS[Math.floor(random() * COLORS.length)] ?? COLORS[0] ?? { color: "255 120 150", accent: "255 220 170" };
  const x = width * (0.15 + random() * 0.7);
  return {
    x,
    y: height + 4,
    vx: (random() - 0.5) * 60,
    vy: -(MIN_RISE_SPEED + random() * (MAX_RISE_SPEED - MIN_RISE_SPEED)),
    targetY: height * (0.18 + random() * 0.32),
    color: palette.color,
    accent: palette.accent,
  };
}

/** Advances rockets, bursting any that reach their target into a shell of sparks. */
export function stepRockets(rockets: Rocket[], sparks: Spark[], dt: number, random = Math.random): void {
  for (let index = rockets.length - 1; index >= 0; index -= 1) {
    const rocket = rockets[index];
    if (!rocket) continue;
    rocket.x += rocket.vx * dt;
    rocket.y += rocket.vy * dt;
    rocket.vy += ROCKET_GRAVITY * dt;
    if (rocket.vy >= 0 || rocket.y <= rocket.targetY) {
      rockets.splice(index, 1);
      if (sparks.length < MAX_SPARKS_ALIVE) sparks.push(...createBurst(rocket, random));
    }
  }
}

export function createBurst(rocket: Rocket, random = Math.random): Spark[] {
  const count = Math.round(MIN_SPARKS + random() * (MAX_SPARKS - MIN_SPARKS));
  const accentShare = 0.35;
  const sparks: Spark[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = random() * Math.PI * 2;
    const speed = MIN_SPARK_SPEED + random() ** 1.5 * (MAX_SPARK_SPEED - MIN_SPARK_SPEED);
    const maxLife = MIN_SPARK_LIFE + random() * (MAX_SPARK_LIFE - MIN_SPARK_LIFE);
    sparks.push({
      x: rocket.x,
      y: rocket.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: maxLife,
      maxLife,
      color: random() < accentShare ? rocket.accent : rocket.color,
    });
  }
  return sparks;
}

export function stepSparks(sparks: Spark[], dt: number): void {
  const drag = Math.exp(-BURST_DRAG * dt);
  for (let index = sparks.length - 1; index >= 0; index -= 1) {
    const spark = sparks[index];
    if (!spark) continue;
    spark.life -= dt;
    if (spark.life <= 0) {
      sparks.splice(index, 1);
      continue;
    }
    spark.vx *= drag;
    spark.vy = spark.vy * drag + BURST_GRAVITY * dt;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
  }
}

export function sparkAlpha(spark: Spark): number {
  return Math.max(0, spark.life / spark.maxLife) ** 1.2;
}
