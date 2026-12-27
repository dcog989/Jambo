import { onVisibilityChange } from "../platform/visibility";

/** Drift this slow reads the same at 30 fps, and a 240 Hz panel would otherwise draw it 8×. */
const FRAME_SECONDS = 1 / 30;
/** Full-screen clears and fills cost four times less at half resolution; CSS scales the soft effects back up. */
const BACKING_SCALE = 0.5;
/** Longest gap folded into one step, so a stalled tab does not teleport the effect. */
const MAX_STEP_SECONDS = 0.1;

export interface CanvasLoop {
  /** Runs once at the first idle point, before the first resize and frame. */
  init?(): void;
  /** Called on every viewport change, in CSS pixels. */
  resize(width: number, height: number): void;
  /** Draws one step; dt is the seconds since the last draw. */
  draw(dt: number): void;
}

/**
 * Draws an ambient effect at 30 fps. Stops while the tab is hidden or reduced
 * motion is on, starts after the first idle point, and cleans up every listener.
 */
export function runCanvasLoop(canvas: HTMLCanvasElement, loop: CanvasLoop): () => void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let last = 0;
  let pending = 0;
  let resizeFrame = 0;

  function resize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    // The effect still draws in CSS pixels; canvas.ts scales the context to this backing size.
    canvas.width = Math.max(1, Math.round(width * BACKING_SCALE));
    canvas.height = Math.max(1, Math.round(height * BACKING_SCALE));
    loop.resize(width, height);
  }

  function queueResize(): void {
    if (resizeFrame !== 0) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      resize();
    });
  }

  function tick(now: number): void {
    const delta = last === 0 ? 0 : (now - last) / 1000;
    last = now;
    pending += Math.min(MAX_STEP_SECONDS, delta);

    if (pending >= FRAME_SECONDS) {
      loop.draw(pending);
      pending = 0;
    }
    frame = requestAnimationFrame(tick);
  }

  function stop(): void {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    pending = 0;
  }

  function start(): void {
    if (reduced.matches || document.visibilityState !== "visible" || frame !== 0) return;
    last = 0;
    pending = 0;
    frame = requestAnimationFrame(tick);
  }

  function onReduced(): void {
    if (reduced.matches) stop();
    else start();
  }

  const stopVisibility = onVisibilityChange((visible) => {
    if (visible) start();
    else stop();
  });

  const idle = requestIdleCallback(
    () => {
      loop.init?.();
      resize();
      start();
    },
    { timeout: 2000 },
  );

  window.addEventListener("resize", queueResize);
  reduced.addEventListener("change", onReduced);

  return () => {
    cancelIdleCallback(idle);
    stop();
    cancelAnimationFrame(resizeFrame);
    window.removeEventListener("resize", queueResize);
    stopVisibility();
    reduced.removeEventListener("change", onReduced);
  };
}
