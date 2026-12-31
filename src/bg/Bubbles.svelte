<script lang="ts">
import { createBubbles } from "./bubbles";

const bubbles = createBubbles();
</script>

<div class="bubbles" aria-hidden="true">
  {#each bubbles as bubble, index (index)}
    <span
      class={["bubble", { pop: bubble.pop }]}
      style="--left: {bubble.left}%; --top: {bubble.top}%; --size: {bubble.size}px; --duration: {bubble.duration}s; --delay: {bubble.delay}s; --rise: {bubble.rise}vh; --drift: {bubble.drift}px; --drift-neg: -{bubble.drift}px; --sway-duration: {bubble.swayDuration}s; --hue: {bubble.hue}; --accent: {bubble.accentHue}; --opacity: {bubble.opacity};"
    >
      <span class="film"></span>
    </span>
  {/each}
</div>

<style>
.bubbles {
  position: fixed;
  inset: 0;
  z-index: var(--layer-background);
  overflow: hidden;
  pointer-events: none;
}

.bubble {
  position: absolute;
  left: var(--left);
  bottom: calc(var(--size) * -1);
  width: var(--size);
  height: var(--size);
  animation: rise var(--duration) linear var(--delay) infinite;
  will-change: transform;
}

.bubble.pop {
  animation-name: rise-pop;
}

/* CSS gradients render at full device resolution, so thin rims stay stable while moving. */
.film {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  opacity: var(--opacity);
  background:
    radial-gradient(circle at 32% 30%, rgb(255 255 255 / 0.55) 0 7%, rgb(255 255 255 / 0) 22%),
    radial-gradient(
      circle at 50% 50%,
      hsl(var(--hue) 85% 70% / 0.06) 0 45%,
      hsl(var(--hue) 85% 68% / 0.18) 65%,
      hsl(var(--hue) 88% 66% / 0.55) 85%,
      hsl(var(--accent) 85% 70% / 0.4) 93%,
      transparent 100%
    );
  animation: sway var(--sway-duration) ease-in-out calc(var(--delay) * 0.5) infinite alternate;
  will-change: transform;
}

@keyframes rise {
  from {
    transform: translate3d(0, 0, 0);
  }
  to {
    transform: translate3d(0, var(--rise), 0);
  }
}

/* Holds full size and opacity, then bursts away in the last sliver of the cycle. */
@keyframes rise-pop {
  0% {
    transform: translate3d(0, 0, 0) scale(1);
    opacity: 1;
  }
  97% {
    transform: translate3d(0, var(--rise), 0) scale(1);
    opacity: 1;
  }
  99% {
    transform: translate3d(0, var(--rise), 0) scale(1.2);
    opacity: 1;
  }
  100% {
    transform: translate3d(0, var(--rise), 0) scale(1.5);
    opacity: 0;
  }
}

@keyframes sway {
  from {
    transform: translate3d(var(--drift-neg), 0, 0);
  }
  to {
    transform: translate3d(var(--drift), 0, 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bubble,
  .bubble.pop {
    bottom: auto;
    top: var(--top);
    animation: none;
    opacity: 1;
  }

  .film {
    animation: none;
  }
}
</style>
