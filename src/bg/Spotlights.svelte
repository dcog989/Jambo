<script lang="ts">
// Pure CSS effect; the script exists so the component gets a type declaration.
</script>

<div class="spotlights" aria-hidden="true">
  <div class="beam one"></div>
  <div class="beam two"></div>
  <div class="beam three"></div>
</div>

<style>
.spotlights {
  position: fixed;
  inset: 0;
  z-index: var(--layer-background);
  overflow: hidden;
  pointer-events: none;
  mix-blend-mode: screen;
}

/* Movement and intensity run as separate animations, so a lamp can dim while it drifts. */
.beam {
  position: absolute;
  width: var(--size);
  height: var(--size);
  will-change: transform;
}

/* The radial falloff is the blur: no filter pass and only transform and opacity animate. */
.beam::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: radial-gradient(
    circle closest-side,
    rgb(var(--glow) / 0.32) 0%,
    rgb(var(--glow) / 0.14) 40%,
    rgb(var(--glow) / 0) 72%
  );
  opacity: 0.3;
  will-change: opacity;
}

/* A small, near lamp near the upper left. */
.one {
  --glow: 255 236 214;
  --size: 8vmax;
  top: 18%;
  left: 16%;
  animation: sway-one 9s ease-in-out infinite alternate;
}

.one::before {
  animation: glow-one 6.5s ease-in-out infinite alternate;
}

/* A mid lamp on the right, swinging vertically. */
.two {
  --glow: 255 219 184;
  --size: 12vmax;
  top: 55%;
  right: 18%;
  animation: sway-two 7s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
}

.two::before {
  animation: glow-two 13s ease-in-out infinite alternate;
}

/* The largest lamp, lower left of centre, crossing slowly. */
.three {
  --glow: 255 226 198;
  --size: 18vmax;
  bottom: 10%;
  left: 30%;
  animation: sway-three 16s linear infinite alternate;
}

.three::before {
  animation: glow-three 9s ease-in-out infinite alternate;
}

@keyframes sway-one {
  0% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  30% {
    transform: translate3d(8vw, 4vh, 0) scale(1.08);
  }
  70% {
    transform: translate3d(-5vw, 7vh, 0) scale(0.96);
  }
  100% {
    transform: translate3d(4vw, -3vh, 0) scale(1.04);
  }
}

@keyframes sway-two {
  0% {
    transform: translate3d(0, 0, 0) scale(1.12);
  }
  25% {
    transform: translate3d(-3vw, -8vh, 0) scale(0.9);
  }
  60% {
    transform: translate3d(6vw, 3vh, 0) scale(1.18);
  }
  100% {
    transform: translate3d(-6vw, 8vh, 0) scale(1);
  }
}

@keyframes sway-three {
  0% {
    transform: translate3d(0, 0, 0) scale(0.92);
  }
  18% {
    transform: translate3d(5vw, -6vh, 0) scale(1.05);
  }
  47% {
    transform: translate3d(11vw, 2vh, 0) scale(1.14);
  }
  100% {
    transform: translate3d(-8vw, -9vh, 0) scale(0.98);
  }
}

@keyframes glow-one {
  0% {
    opacity: 0.15;
  }
  55% {
    opacity: 0.5;
  }
  100% {
    opacity: 0.3;
  }
}

@keyframes glow-two {
  0% {
    opacity: 0.35;
  }
  40% {
    opacity: 0.1;
  }
  100% {
    opacity: 0.45;
  }
}

@keyframes glow-three {
  0% {
    opacity: 0.2;
  }
  45% {
    opacity: 0.55;
  }
  100% {
    opacity: 0.25;
  }
}

@media (prefers-reduced-motion: reduce) {
  .beam,
  .beam::before {
    animation: none;
  }

  .one::before {
    opacity: 0.3;
  }

  .two::before {
    opacity: 0.15;
  }

  .three::before {
    opacity: 0.25;
  }
}
</style>
