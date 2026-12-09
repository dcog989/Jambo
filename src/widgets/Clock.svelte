<script lang="ts">
import { parseHex, widgetStyle } from "../contrast/apca";
import { t } from "../i18n";
import type { ClockSettings } from "../model/types";
import { onVisibilityChange } from "../platform/visibility";
import { clockAngles, formatDate, formatTextTime, formatTime } from "./format";

let { settings, background }: { settings: ClockSettings; background: string } = $props();

let now = $state(new Date());
let lastHour = new Date().getHours();
let flicker = $state(false);

const NEON_FLICKER_MS = 1100;
/** A sweeping hand reads the same at 60 fps; a 240 Hz panel would otherwise update it 4× as often. */
const SMOOTH_FRAME_MS = 1000 / 60;

const sweep = $derived(settings.seconds === "sweep" && settings.face === "analog");
const visible = $derived(settings.face !== "none" || settings.date !== "none");
/** Sweeping hands repaint every frame; a ticking clock only needs the next second or minute boundary. */
const period = $derived(
  settings.face !== "none" && settings.face !== "text" && settings.seconds !== "none" ? 1000 : 60000,
);
const angles = $derived(clockAngles(now, sweep));
/** Sweeping hands repaint per frame; the text only needs the whole second. */
const tick = $derived(new Date(Math.floor(now.getTime() / 1000) * 1000));
const time = $derived(formatTime(tick, settings));
const words = $derived(formatTextTime(tick));
const date = $derived(settings.date !== "none" ? formatDate(tick, settings.date) : "");
const style = $derived(`--flicker-duration: ${NEON_FLICKER_MS}ms; ${widgetStyle(parseHex(background), 60)}`);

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

const ledDigits = $derived(ledTime(tick, settings));
const ledLayout = $derived.by(() => {
  let x = 0;
  const items = [...ledDigits].map((char) => {
    const item = { char, x };
    x += (char === ":" ? LED_COLON : LED_CELL) + LED_GAP;
    return item;
  });
  return { items, width: Math.max(0, x - LED_GAP) };
});
const meridiem = $derived(settings.hour12 ? (tick.getHours() < 12 ? "AM" : "PM") : "");

/** Neon sign digits; 12-hour clocks drop the leading zero and keep the meridiem beside the seconds. */
function neonTime(value: Date, clock: ClockSettings): { hour: string; minute: string; second: string } {
  const hour = clock.hour12 ? value.getHours() % 12 || 12 : value.getHours();
  return {
    hour: clock.hour12 ? String(hour) : String(hour).padStart(2, "0"),
    minute: String(value.getMinutes()).padStart(2, "0"),
    second: clock.seconds !== "none" ? String(value.getSeconds()).padStart(2, "0") : "",
  };
}

const neon = $derived(neonTime(tick, settings));

$effect(() => {
  if (!visible) return;

  // The clock may have been hidden for a while; show the current time before the first tick.
  now = new Date();

  const step = period;
  const smooth = sweep;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let stopped = false;
  let last = 0;
  let pending = 0;

  const clear = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    if (frame !== 0) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  const schedule = () => {
    clear();
    if (stopped || document.visibilityState !== "visible") return;
    if (smooth) {
      frame = requestAnimationFrame((at) => {
        if (last !== 0) pending += at - last;
        last = at;
        if (pending >= SMOOTH_FRAME_MS) {
          // Keep the remainder so a 72 Hz panel averages 60, and drop a stall instead of catching up.
          pending %= SMOOTH_FRAME_MS;
          now = new Date();
        }
        schedule();
      });
    } else {
      timer = setTimeout(
        () => {
          now = new Date();
          schedule();
        },
        step - (Date.now() % step),
      );
    }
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

/** A neon sign sputters once as the hour rolls over. */
$effect(() => {
  const hour = now.getHours();
  if (hour === lastHour) return;
  lastHour = hour;
  flicker = true;
  const timer = setTimeout(() => (flicker = false), NEON_FLICKER_MS);
  return () => clearTimeout(timer);
});
</script>

{#snippet neonDigits(value: string)}
  {#each [...value] as digit}
    <span class="neon-digit">{digit}</span>
  {/each}
{/snippet}

{#if visible}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (reveal-on-focus requires the widget itself to be focusable) -->
  <aside class="widget clock" class:neon-face={settings.face === "neon"} aria-label={t("clock")} {style} tabindex="0">
    {#if settings.face === "digital"}
      <div class="time">{time}</div>
    {:else if settings.face === "text"}
      <div class="time words">
        <span>{words.head}</span>
        <span>{words.tail}</span>
      </div>
    {:else if settings.face === "neon"}
      <div class="time neon" class:flicker role="img" aria-label={time}>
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
                    class="segment"
                    class:lit={LED_DIGITS[item.char]?.includes(segment)}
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
      <!-- Firefox renders straight <line> strokes without anti-aliasing; paths keep diagonal hands smooth. -->
      <svg class="analog" viewBox="0 0 100 100" role="img" aria-label={time}>
        <title>{time}</title>
        <circle cx="50" cy="50" r="46" class="face" />
        {#each Array.from({ length: 12 }, (_, index) => index) as index (index)}
          <path d="M50 5 L50 9" transform="rotate({index * 30} 50 50)" class="tick" />
        {/each}
        <path d="M50 50 L50 27" transform="rotate({angles.hour} 50 50)" class="hour" />
        <path d="M50 50 L50 16" transform="rotate({angles.minute} 50 50)" class="minute" />
        {#if settings.seconds !== "none"}
          <path d="M50 56 L50 12" transform="rotate({angles.second} 50 50)" class="second" />
        {/if}
        <circle cx="50" cy="50" r="2.5" class="pin" />
      </svg>
    {/if}
    {#if date}
      <div class="date">{date}</div>
    {/if}
  </aside>
{/if}

<style>
@font-face {
  font-family: "Tilt Neon";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("/fonts/tilt-neon-latin.woff2") format("woff2");
}

.clock {
  --reveal: var(--reveal-clock, 1);
  --widget-size: var(--clock-size, 1);
  /* End the box on the text's baseline, so the visible bottom meets the page inset like the quote panel. */
  text-box-trim: trim-end;
  text-box-edge: cap alphabetic;
  font-variant-numeric: tabular-nums;
}

.time {
  font-size: 2.5em;
  font-weight: 300;
  letter-spacing: 0.02em;
  line-height: 1.1;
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
  margin-left: 0.25em;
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

.analog {
  width: 6em;
  height: 6em;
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

.second {
  stroke: var(--accent);
  stroke-width: 1.2;
}

.pin {
  fill: var(--accent);
}

@media (prefers-reduced-motion: reduce) {
  .neon,
  .neon.flicker,
  .neon-colon {
    animation: none;
  }
}
</style>
