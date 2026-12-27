import { runCanvasLoop } from "./loop";

export interface CanvasPaint {
  /** Builds sprites once, before the first resize and frame. */
  init?(): void;
  resize(context: CanvasRenderingContext2D, width: number, height: number): void;
  draw(context: CanvasRenderingContext2D, dt: number): void;
}

/** Runs a 2D canvas effect, resetting paint state and clearing the frame each draw. */
export function runCanvasEffect(canvas: HTMLCanvasElement, paint: CanvasPaint): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => {};

  let width = 0;
  let height = 0;
  let scaleX = 1;
  let scaleY = 1;

  const reset = () => {
    context.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = "source-over";
    context.filter = "none";
  };

  return runCanvasLoop(canvas, {
    init: () => paint.init?.(),
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      scaleX = canvas.width / nextWidth;
      scaleY = canvas.height / nextHeight;
      reset();
      context.clearRect(0, 0, width, height);
      paint.resize(context, width, height);
    },
    draw(dt) {
      reset();
      context.clearRect(0, 0, width, height);
      paint.draw(context, dt);
    },
  });
}
