import { runCanvasLoop } from "./loop";

export interface CanvasPaint {
  /** Builds sprites once, before the first resize and frame. */
  init?(): void;
  resize?(context: CanvasRenderingContext2D, width: number, height: number): void;
  draw(context: CanvasRenderingContext2D, dt: number): void;
  /** Keeps the last frame under the next draw, for an effect that fades its own trail. */
  persist?: boolean;
}

/** Runs a 2D canvas effect, resetting paint state each draw and clearing the frame unless it persists. */
export function runCanvasEffect(canvas: HTMLCanvasElement, paint: CanvasPaint): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => {};

  let width = 0;
  let height = 0;

  const reset = () => {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = "source-over";
  };

  return runCanvasLoop(canvas, {
    init: () => paint.init?.(),
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      reset();
      context.clearRect(0, 0, width, height);
      paint.resize?.(context, width, height);
    },
    draw(dt) {
      reset();
      if (!paint.persist) context.clearRect(0, 0, width, height);
      paint.draw(context, dt);
    },
  });
}
