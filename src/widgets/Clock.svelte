<script lang="ts">
import { parseHex, readableForeground, rgbaCss, rgbCss } from "../contrast/apca";
import type { ClockSettings } from "../model/types";
import { clockAngles, formatDate, formatTime } from "./format";

let { settings, background }: { settings: ClockSettings; background: string } = $props();

let now = $state(new Date());

const sweep = $derived(settings.seconds === "sweep" && settings.face === "analog");
const visible = $derived(settings.face !== "none" || settings.date !== "none");
/** Sweeping hands repaint every frame; a ticking clock only needs the next second or minute boundary. */
const period = $derived(settings.face !== "none" && settings.seconds !== "none" ? 1000 : 60000);
const angles = $derived(clockAngles(now, sweep));
const time = $derived(formatTime(now, settings));
const date = $derived(settings.date !== "none" ? formatDate(now, settings.date) : "");
const readable = $derived(readableForeground(parseHex(background), 60));
const style = $derived(
  `color: ${rgbCss(readable.text)};` +
    (readable.scrim > 0 ? ` background-color: ${rgbaCss(readable.scrimColor, readable.scrim)};` : ""),
);

$effect(() => {
  if (!visible) return;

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
</script>

{#if visible}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (reveal-on-focus requires the widget itself to be focusable) -->
  <aside class="clock fade-in" {style} tabindex="0">
    {#if settings.face === "digital"}
      <div class="time">{time}</div>
    {:else if settings.face === "analog"}
      <svg viewBox="0 0 100 100" role="img" aria-label={time}>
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

.date {
  font-size: 0.9em;
  opacity: 0.85;
}

svg {
  width: 6em;
  height: 6em;
}

.face {
  fill: rgba(24, 24, 24, 0.75);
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
}
</style>
