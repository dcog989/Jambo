<script lang="ts">
import { parseHex, widgetStyle } from "../contrast/apca";
import type { ClockSettings } from "../model/types";
import { clockAngles, formatDate, formatTime } from "./format";

let { settings, background }: { settings: ClockSettings; background: string } = $props();

let now = $state(new Date());
let lastHour = new Date().getHours();
let flicker = $state(false);

const NEON_FLICKER_MS = 1100;

const sweep = $derived(settings.seconds === "sweep" && settings.face === "analog");
const visible = $derived(settings.face !== "none" || settings.date !== "none");
/** Sweeping hands repaint every frame; a ticking clock only needs the next second or minute boundary. */
const period = $derived(settings.face !== "none" && settings.seconds !== "none" ? 1000 : 60000);
const angles = $derived(clockAngles(now, sweep));
const time = $derived(formatTime(now, settings));
const date = $derived(settings.date !== "none" ? formatDate(now, settings.date) : "");
const style = $derived(widgetStyle(parseHex(background), 60));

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

$effect(() => {
  if (!visible) return;

  // The clock may have been hidden for a while; show the current time before the first tick.
  now = new Date();

  const step = period;
  const smooth = sweep;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let stopped = false;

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
      frame = requestAnimationFrame(() => {
        now = new Date();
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

  const onVisibility = () => {
    if (document.visibilityState === "visible") {
      now = new Date();
      schedule();
    } else {
      clear();
    }
  };

  schedule();
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    stopped = true;
    clear();
    document.removeEventListener("visibilitychange", onVisibility);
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

{#if visible}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (reveal-on-focus requires the widget itself to be focusable) -->
  <aside class="clock fade-in" class:neon-face={settings.face === "neon"} {style} tabindex="0">
    {#if settings.face === "digital"}
      <div class="time">{time}</div>
    {:else if settings.face === "neon"}
      <div class="time neon" class:flicker role="img" aria-label={time}>
        <span>{neon.hour}</span>
        <span class="neon-colon">:</span>
        <span>{neon.minute}</span>
        {#if neon.second || meridiem}
          <span class="neon-side" aria-hidden="true">
            {#if neon.second}
              <span>{neon.second}</span>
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
      <svg class="analog" viewBox="0 0 100 100" role="img" aria-label={time}>
        <title>{time}</title>
        <circle cx="50" cy="50" r="46" class="face" />
        {#each Array.from({ length: 12 }, (_, index) => index) as index (index)}
          <line x1="50" y1="5" x2="50" y2="9" transform="rotate({index * 30} 50 50)" class="tick" />
        {/each}
        <line x1="50" y1="50" x2="50" y2="27" transform="rotate({angles.hour} 50 50)" class="hour" />
        <line x1="50" y1="50" x2="50" y2="16" transform="rotate({angles.minute} 50 50)" class="minute" />
        {#if settings.seconds !== "none"}
          <line x1="50" y1="56" x2="50" y2="12" transform="rotate({angles.second} 50 50)" class="second" />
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
  box-sizing: border-box;
  /* rem, not em: the outer padding must stay on the page inset when the widget is magnified. */
  padding: 0.75rem 0.75rem 0;
  /* End the box on the text's baseline, so the visible bottom meets the page inset like the quote panel. */
  text-box-trim: trim-end;
  text-box-edge: cap alphabetic;
  border-radius: 0.75em;
  font-size: calc(1rem * var(--clock-size, 1));
  text-align: right;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  opacity: var(--reveal-clock, 1);
  transform-origin: var(--widgets-origin, right bottom);
  transition:
    opacity var(--fade-duration) ease,
    color var(--fade-duration) ease,
    background-color var(--fade-duration) ease,
    transform var(--hover-duration) ease;
}

.clock:hover,
.clock:focus-within {
  opacity: max(0.9, var(--reveal-clock, 1));
  transform: scale(1.15);
}

.time {
  font-size: 2.5em;
  font-weight: 300;
  letter-spacing: 0.02em;
  line-height: 1.1;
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
  animation: neon-colon 5.5s infinite;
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
    neon-hour-flicker 1100ms steps(1, end);
}

@keyframes neon-hour-flicker {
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

@keyframes neon-colon {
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
  .clock {
    transition: none;
  }

  .neon,
  .neon.flicker,
  .neon-colon {
    animation: none;
  }
}
</style>
