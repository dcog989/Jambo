<script lang="ts">
import { parseHex, widgetStyle } from "../contrast/apca";
import { t, uiLocale } from "../i18n";
import type { ClockSettings } from "../model/types";
import { onVisibilityChange } from "../platform/visibility";
import { clockAngles, formatDate, formatTextTime, formatTime, wallClockMinutes } from "./format";

let {
  settings,
  background,
  sunrise,
  sunset,
}: {
  settings: ClockSettings;
  background: string | null;
  sunrise?: string;
  sunset?: string;
} = $props();

let now = $state(new Date());
let lastHour = new Date().getHours();
let flicker = $state(false);
let flickerTimer: ReturnType<typeof setTimeout> | undefined;

const NEON_FLICKER_MS = 1100;
const DIAL_RADIUS = 46;
const DIAL_LABEL_RADIUS = 33;
/** No weather sun times: shade the synthetic 06:00-18:00 day used by the scene. */
const SUNRISE_FALLBACK = 6 * 60;
const SUNSET_FALLBACK = 18 * 60;
const DIAL_LABELS = [0, 6, 12, 18] as const;

const sweep = $derived(settings.seconds === "sweep" && (settings.face === "analog" || settings.face === "analog24"));
const secondZone = $derived(settings.secondZone.trim());
const visible = $derived(settings.face !== "none" || settings.date !== "none" || secondZone !== "");
/** Every face updates on the next second or minute boundary; the sweep hand animates itself in CSS. */
const period = $derived(
  settings.seconds !== "none" && ((settings.face !== "none" && settings.face !== "text") || secondZone !== "")
    ? 1000
    : 60000,
);
/** The 24-hour face gives the hour hand one turn a day. */
const angles = $derived(clockAngles(now, settings.face === "analog24"));
/** Seconds within the minute, so a restarted sweep animation begins at the current position. */
const sweepStart = $derived(now.getSeconds() + now.getMilliseconds() / 1000);
const time = $derived(formatTime(now, settings));
const words = $derived(formatTextTime(now));
const date = $derived(settings.date !== "none" ? formatDate(now, settings.date) : "");
const sunriseMinutes = $derived(wallClockMinutes(sunrise) ?? SUNRISE_FALLBACK);
const sunsetMinutes = $derived(wallClockMinutes(sunset) ?? SUNSET_FALLBACK);
const dayPath = $derived(dialArc(sunriseMinutes, sunsetMinutes));
const nightPath = $derived(dialArc(sunsetMinutes, sunriseMinutes));
/** City name from the zone id, so the extra time is identifiable without another setting. */
const secondZoneLabel = $derived(secondZone.split("/").at(-1)?.replaceAll("_", " ") ?? "");
const secondTime = $derived(secondZone ? formatTime(now, settings, uiLocale(), secondZone) : "");
const style = $derived(
  `--flicker-duration: ${NEON_FLICKER_MS}ms;${background ? ` ${widgetStyle(parseHex(background))}` : ""}`,
);

const LED_SEGMENTS = ["a", "b", "c", "d", "e", "f", "g"] as const;
type LedSegment = (typeof LED_SEGMENTS)[number];

const LED_RECTS: Record<LedSegment, { x: number; y: number; width: number; height: number }> = {
  a: { x: 8, y: 2, width: 28, height: 7 },
  b: { x: 35, y: 7, width: 7, height: 27 },
  c: { x: 35, y: 46, width: 7, height: 27 },
  d: { x: 8, y: 71, width: 28, height: 7 },
  e: { x: 2, y: 46, width: 7, height: 27 },
  f: { x: 2, y: 7, width: 7, height: 27 },
  g: { x: 8, y: 37, width: 28, height: 7 },
};

const LED_DIGITS: Record<string, readonly LedSegment[]> = {
  "0": ["a", "b", "c", "d", "e", "f"],
  "1": ["b", "c"],
  "2": ["a", "b", "g", "e", "d"],
  "3": ["a", "b", "g", "c", "d"],
  "4": ["f", "g", "b", "c"],
  "5": ["a", "f", "g", "c", "d"],
  "6": ["a", "f", "g", "e", "c", "d"],
  "7": ["a", "b", "c"],
  "8": ["a", "b", "c", "d", "e", "f", "g"],
  "9": ["a", "b", "c", "d", "f", "g"],
};

const LED_CELL = 44;
const LED_COLON = 16;
const LED_GAP = 4;
const LED_HEIGHT = 80;

/** Digits without locale separators; the clock's aria-label carries the formatted time. */
function ledTime(value: Date, clock: ClockSettings): string {
  const hour = clock.hour12 ? value.getHours() % 12 || 12 : value.getHours();
  const parts = [hour, value.getMinutes()];
  if (clock.seconds !== "none") parts.push(value.getSeconds());
  return parts.map((part) => String(part).padStart(2, "0")).join(":");
}

const ledDigits = $derived(ledTime(now, settings));
const ledLayout = $derived.by(() => {
  let x = 0;
  const items = [...ledDigits].map((char) => {
    const item = { char, x };
    x += (char === ":" ? LED_COLON : LED_CELL) + LED_GAP;
    return item;
  });
  return { items, width: Math.max(0, x - LED_GAP) };
});
const meridiem = $derived(settings.hour12 ? (now.getHours() < 12 ? "AM" : "PM") : "");

/** Neon sign digits; 12-hour clocks drop the leading zero and keep the meridiem beside the seconds. */
function neonTime(value: Date, clock: ClockSettings): { hour: string; minute: string; second: string } {
  const hour = clock.hour12 ? value.getHours() % 12 || 12 : value.getHours();
  return {
    hour: clock.hour12 ? String(hour) : String(hour).padStart(2, "0"),
    minute: String(value.getMinutes()).padStart(2, "0"),
    second: clock.seconds !== "none" ? String(value.getSeconds()).padStart(2, "0") : "",
  };
}

const neon = $derived(neonTime(now, settings));

/** Point on a dial where 0 minutes is midnight at the top and time runs clockwise. */
function dialPoint(minutes: number, radius: number): { x: number; y: number } {
  const angle = (minutes / 1440) * 2 * Math.PI;
  return { x: 50 + radius * Math.sin(angle), y: 50 - radius * Math.cos(angle) };
}

/** Wedge on the dial from start clockwise to end; empty when both coincide (polar day or night). */
function dialArc(start: number, end: number): string {
  const sweep = (end - start + 1440) % 1440;
  if (sweep === 0) return "";
  const from = dialPoint(start, DIAL_RADIUS);
  const to = dialPoint(end, DIAL_RADIUS);
  const large = sweep > 720 ? 1 : 0;
  return `M 50 50 L ${from.x} ${from.y} A ${DIAL_RADIUS} ${DIAL_RADIUS} 0 ${large} 1 ${to.x} ${to.y} Z`;
}

const dialLabels = DIAL_LABELS.map((hour) => ({ hour, ...dialPoint(hour * 60, DIAL_LABEL_RADIUS) }));

$effect(() => {
  if (!visible) return;

  // The clock may have been hidden for a while; show the current time before the first tick.
  now = new Date();

  const step = period;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const clear = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  const schedule = () => {
    clear();
    if (stopped || document.visibilityState !== "visible") return;
    timer = setTimeout(
      () => {
        now = new Date();
        schedule();
      },
      step - (Date.now() % step),
    );
  };

  const stopVisibility = onVisibilityChange((visible) => {
    if (visible) {
      now = new Date();
      schedule();
    } else {
      clear();
    }
  });

  schedule();

  return () => {
    stopped = true;
    clear();
    stopVisibility();
  };
});

/** A neon sign sputters once as the hour rolls over; the timer outlives the per-second re-run. */
$effect(() => {
  const hour = now.getHours();
  if (hour === lastHour) return;
  lastHour = hour;
  flicker = true;
  clearTimeout(flickerTimer);
  flickerTimer = setTimeout(() => (flicker = false), NEON_FLICKER_MS);
});
</script>

{#snippet neonDigits(value: string)}
  {#each [...value] as digit}
    <span class="neon-digit">{digit}</span>
  {/each}
{/snippet}

{#snippet secondHand()}
  {#if settings.seconds !== "none"}
    {#key sweep ? sweepStart : 0}
      <span
        class={["second-hand", { sweep }]}
        style="--sweep-start: {sweepStart}; transform: rotate({angles.second}deg)"
      ></span>
    {/key}
  {/if}
{/snippet}

{#snippet clockFace()}
  {#if settings.face === "digital"}
    <div class="time">{time}</div>
  {:else if settings.face === "text"}
    <div class="time words">
      <span>{words.head}</span>
      <span>{words.tail}</span>
    </div>
  {:else if settings.face === "neon"}
    <div class={["time neon", { flicker }]} role="img" aria-label={time}>
      <span>{@render neonDigits(neon.hour)}</span>
      <span class="neon-colon">:</span>
      <span>{@render neonDigits(neon.minute)}</span>
      {#if neon.second || meridiem}
        <span class="neon-side" aria-hidden="true">
          {#if neon.second}
            <span>{@render neonDigits(neon.second)}</span>
          {/if}
          {#if meridiem}
            <span>{meridiem}</span>
          {/if}
        </span>
      {/if}
    </div>
  {:else if settings.face === "led"}
    <div class="led" role="img" aria-label={time}>
      <svg viewBox={`0 0 ${ledLayout.width} ${LED_HEIGHT}`} aria-hidden="true">
        {#each ledLayout.items as item (item.x)}
          {#if item.char === ":"}
            <rect class="segment lit" x={item.x + 5} y="23" width="6" height="6" rx="1" />
            <rect class="segment lit" x={item.x + 5} y="51" width="6" height="6" rx="1" />
          {:else}
            <g transform="translate({item.x} 0)">
              {#each LED_SEGMENTS as segment (segment)}
                <rect
                  class={["segment", { lit: LED_DIGITS[item.char]?.includes(segment) }]}
                  x={LED_RECTS[segment].x}
                  y={LED_RECTS[segment].y}
                  width={LED_RECTS[segment].width}
                  height={LED_RECTS[segment].height}
                  rx="2"
                />
              {/each}
            </g>
          {/if}
        {/each}
      </svg>
      {#if meridiem}
        <span class="period">{meridiem}</span>
      {/if}
    </div>
  {:else if settings.face === "analog"}
    <div class="analog" role="img" aria-label={time}>
      <!-- Firefox renders straight <line> strokes without anti-aliasing; paths keep diagonal hands smooth. -->
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" class="face" />
        {#each Array.from({ length: 12 }, (_, index) => index) as index (index)}
          <path d="M50 5 L50 9" transform="rotate({index * 30} 50 50)" class="tick" />
        {/each}
        <path d="M50 50 L50 27" transform="rotate({angles.hour} 50 50)" class="hour" />
        <path d="M50 50 L50 16" transform="rotate({angles.minute} 50 50)" class="minute" />
      </svg>
      <!-- An HTML hand animates on its own layer; a rotating SVG path would repaint the whole face. -->
      {@render secondHand()}
      <span class="pin"></span>
    </div>
  {:else if settings.face === "analog24"}
    <div class="analog day-night" role="img" aria-label={time}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={DIAL_RADIUS} class="face" />
        {#if dayPath}
          <path d={dayPath} class="day" />
        {/if}
        {#if nightPath}
          <path d={nightPath} class="night" />
        {/if}
        {#each Array.from({ length: 24 }, (_, index) => index) as hour (hour)}
          <path
            d={hour % 6 === 0 ? "M50 5 L50 12" : "M50 7 L50 10"}
            transform="rotate({hour * 15} 50 50)"
            class="tick"
          />
        {/each}
        {#each dialLabels as label (label.hour)}
          <text x={label.x} y={label.y} class="numeral" text-anchor="middle" dominant-baseline="central">
            {label.hour}
          </text>
        {/each}
        <path d="M50 50 L50 27" transform="rotate({angles.hour} 50 50)" class="hour" />
        <path d="M50 50 L50 16" transform="rotate({angles.minute} 50 50)" class="minute" />
      </svg>
      {@render secondHand()}
      <span class="pin"></span>
    </div>
  {/if}
  {#if date}
    <div class="date">{date}</div>
  {/if}
  {#if secondTime}
    <div class="second-clock" title={secondZone}>
      <span class="second-clock-zone">{secondZoneLabel}</span>
      <span>{secondTime}</span>
    </div>
  {/if}
{/snippet}

{#if visible}
  {#if settings.link}
    <a
      class={["widget clock", { "neon-face": settings.face === "neon" }]}
      href={settings.link}
      rel="noreferrer"
      aria-label={t("clock")}
      {style}
    >
      {@render clockFace()}
    </a>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (reveal-on-focus requires the widget itself to be focusable) -->
    <aside
      class={["widget clock", { "neon-face": settings.face === "neon" }]}
      aria-label={t("clock")}
      {style}
      tabindex="0"
    >
      {@render clockFace()}
    </aside>
  {/if}
{/if}

<style>
@font-face {
  font-family: "Tilt Neon";
  font-style: normal;
  font-weight: 400;
  /* No late swap: the fallback's metrics would move the digits up out of the date. */
  font-display: optional;
  src: url("/fonts/tilt-neon-latin.woff2") format("woff2");
}

.clock {
  display: block;
  --reveal: var(--reveal-clock, 1);
  --widget-size: var(--clock-size, 1);
  /* End the box on the text's baseline, so the visible bottom meets the page inset like the quote panel. */
  text-box-trim: trim-end;
  text-box-edge: cap alphabetic;
  font-variant-numeric: tabular-nums;
  text-decoration: none;
}

.time {
  font-size: 2.5em;
  font-weight: 300;
  letter-spacing: 0.02em;
  line-height: 1.1;
  /* End on the baseline: a late font swap can move the digits within the line box, not the gap. */
  text-box-trim: trim-end;
  text-box-edge: cap alphabetic;
}

.words {
  font-size: 1.9em;
  letter-spacing: 0;
  line-height: 1.2;
}

.words span {
  display: block;
}

.neon {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: baseline;
  /* A flex container ignores text-align, so the digits must be pushed to the right edge. */
  justify-content: flex-end;
  color: color-mix(in srgb, var(--accent) 30%, #fff);
  font-family: "Tilt Neon", "Monoton", "Trebuchet MS", "Segoe UI", ui-rounded, sans-serif;
  font-weight: 400;
  letter-spacing: 0.03em;
  text-shadow:
    0 0 0.02em #fff,
    0 0 0.06em var(--accent),
    0 0 0.15em var(--accent),
    0 0 0.35em var(--accent),
    0 0 0.7em var(--accent);
  animation: neon-buzz 11s infinite;
}

.neon::before {
  content: "";
  position: absolute;
  inset: -45% -20%;
  z-index: -1;
  background: radial-gradient(ellipse at center, color-mix(in srgb, var(--accent) 24%, transparent), transparent 70%);
  pointer-events: none;
}

.clock.neon-face {
  --neon-2: oklch(from var(--accent) 0.78 0.16 calc(h + 60));
  isolation: isolate;
}

.neon-colon {
  margin: 0 0.04em;
  transform: translateY(-0.05em);
  animation: neon-dip 5.5s infinite;
}

/* Tilt Neon has no tabular figures, so fix each digit to the width of "0" to stop the clock shifting. */
.neon-digit {
  display: inline-block;
  width: 1ch;
  text-align: center;
}

.neon-side {
  display: flex;
  flex-direction: column;
  align-self: center;
  gap: 0.15em;
  margin-inline-start: 0.25em;
  color: color-mix(in srgb, var(--neon-2) 30%, #fff);
  font-size: 0.28em;
  font-weight: 600;
  line-height: 1;
  text-shadow:
    0 0 0.04em #fff,
    0 0 0.12em var(--neon-2),
    0 0 0.3em var(--neon-2),
    0 0 0.6em var(--neon-2);
}

.neon-side > span:nth-child(2) {
  font-size: 0.65em;
  letter-spacing: 0.08em;
}

.clock.neon-face .date {
  color: color-mix(in srgb, var(--neon-2) 30%, #fff);
  text-shadow:
    0 0 0.04em #fff,
    0 0 0.12em var(--neon-2),
    0 0 0.3em var(--neon-2),
    0 0 0.6em var(--neon-2);
}

.neon.flicker {
  animation:
    neon-buzz 11s infinite,
    neon-dip var(--flicker-duration, 1100ms) steps(1, end);
}

@keyframes neon-dip {
  0%,
  18%,
  22%,
  25%,
  53%,
  57%,
  100% {
    opacity: 1;
  }

  20%,
  24%,
  55% {
    opacity: 0.25;
  }
}

@keyframes neon-buzz {
  0%,
  92%,
  94%,
  100% {
    opacity: 1;
  }

  93% {
    opacity: 0.82;
  }
}

.led {
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  gap: 0.35em;
  height: 2.75em;
}

.led svg {
  height: 100%;
  width: auto;
}

.segment {
  fill: var(--accent);
  opacity: 0.08;
}

.segment.lit {
  opacity: 1;
  filter: drop-shadow(0 0 0.07em var(--accent));
}

.period {
  color: var(--accent);
  font-size: 0.7em;
  font-weight: 600;
  letter-spacing: 0.08em;
  line-height: 1.4;
}

.date {
  font-size: 0.9em;
}

/* The second clock is secondary information: smaller and muted under the main time and date. */
.second-clock {
  display: flex;
  justify-content: flex-end;
  gap: 0.4em;
  margin-top: 0.35em;
  color: var(--text-muted);
  font-size: 0.7em;
}

.second-clock-zone {
  font-weight: 500;
}

/* The time's trimmed end sits on its baseline, so this margin is the whole visible gap. */
.time + .date {
  margin-top: 0.55em;
}

/* Neon is a flex container and cannot trim its end edge, so it keeps a smaller gap. */
.neon + .date {
  margin-top: 0.2em;
}

.analog {
  position: relative;
  width: 6em;
  height: 6em;
  /* Keep the face against the widget's end edge when a longer date widens the box. */
  margin-inline-start: auto;
}

.analog svg {
  display: block;
  width: 100%;
  height: 100%;
}

.face {
  fill: var(--surface);
  fill-opacity: 0.75;
  stroke: currentColor;
  stroke-opacity: 0.35;
}

.tick {
  stroke: currentColor;
  stroke-width: 1.5;
}

/* Day carries a warm tint and night a cool one, with night always the darker half. */
.day {
  fill: #e9a94f;
  fill-opacity: 0.34;
}

.night {
  fill: #2b4c73;
  fill-opacity: 0.5;
}

.numeral {
  fill: currentColor;
  font-size: 7px;
  font-weight: 500;
}

.hour {
  stroke: currentColor;
  stroke-width: 3.5;
  stroke-linecap: round;
}

.minute {
  stroke: currentColor;
  stroke-width: 2.5;
  stroke-linecap: round;
}

/* Mirrors the old M50 56 L50 12 hand: a 6% tail below the centre, 38% to the tip, 1.2 units thick. */
.second-hand {
  position: absolute;
  top: 12%;
  left: 50%;
  width: 1.2%;
  height: 44%;
  margin-left: -0.6%;
  background: var(--accent);
  transform-origin: 50% 86.36%;
  pointer-events: none;
}

.second-hand.sweep {
  will-change: transform;
  animation: sweep 60s linear infinite;
  animation-delay: calc(var(--sweep-start, 0) * -1s);
}

@keyframes sweep {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

.pin {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 5%;
  height: 5%;
  border-radius: 50%;
  background: var(--accent);
  transform: translate(-50%, -50%);
}

@media (prefers-reduced-motion: reduce) {
  .second-hand.sweep {
    will-change: auto;
    animation: none;
  }

  .neon,
  .neon.flicker,
  .neon-colon {
    animation: none;
  }
}
</style>
