<script lang="ts">
import { runCanvasEffect } from "./canvas";
import { createLeaves, type Leaf, leafCount, stepLeaves } from "./leaves";

const SPRITE_PIXELS = 96;
const CX = SPRITE_PIXELS / 2;
const VEIN_DARK = "rgba(62, 34, 14, 0.5)";
const EDGE_DARK = "rgba(62, 34, 14, 0.4)";
const HIGHLIGHT = "rgba(255, 240, 200, 0.22)";

const sprites = new Map<string, HTMLCanvasElement>();

/** Pre-rendered leaf per colour and silhouette: pointed oval or lobed maple. */
function sprite(color: string, variant: number): HTMLCanvasElement {
  const key = `${color}|${variant}`;
  const cached = sprites.get(key);
  if (cached) return cached;
  const element = document.createElement("canvas");
  element.width = SPRITE_PIXELS;
  element.height = SPRITE_PIXELS;
  const context = element.getContext("2d");
  if (context) {
    context.lineJoin = "round";
    context.lineCap = "round";
    if (variant === 1) drawMaple(context, color);
    else drawOval(context, color);
  }
  sprites.set(key, element);
  return element;
}

function fillAndEdge(context: CanvasRenderingContext2D, color: string): void {
  const fill = context.createLinearGradient(CX, 8, CX, 82);
  fill.addColorStop(0, `rgb(${color} / 0.92)`);
  fill.addColorStop(1, `rgb(${color})`);
  context.fillStyle = fill;
  context.fill();
  context.strokeStyle = EDGE_DARK;
  context.lineWidth = 2;
  context.stroke();
}

function drawStem(context: CanvasRenderingContext2D): void {
  context.strokeStyle = VEIN_DARK;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(CX, 76);
  context.lineTo(CX + 2, 92);
  context.stroke();
}

function drawOval(context: CanvasRenderingContext2D, color: string): void {
  context.beginPath();
  context.moveTo(CX, 8);
  context.bezierCurveTo(CX + 26, 22, CX + 29, 52, CX + 4, 76);
  context.quadraticCurveTo(CX, 81, CX - 4, 76);
  context.bezierCurveTo(CX - 29, 52, CX - 26, 22, CX, 8);
  context.closePath();
  fillAndEdge(context, color);

  context.strokeStyle = VEIN_DARK;
  context.lineWidth = 1.8;
  context.beginPath();
  context.moveTo(CX, 14);
  context.lineTo(CX, 78);
  context.stroke();

  context.lineWidth = 1.2;
  const veins: [number, number][] = [
    [22, 18],
    [34, 21],
    [46, 20],
    [58, 16],
    [68, 11],
  ];
  for (const [y, spread] of veins) {
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(CX, y + 3);
      context.quadraticCurveTo(CX + side * spread * 0.6, y - 2, CX + side * spread, y - 9);
      context.stroke();
    }
  }

  context.strokeStyle = HIGHLIGHT;
  context.lineWidth = 1.2;
  context.beginPath();
  context.moveTo(CX - 2, 14);
  context.bezierCurveTo(CX - 18, 28, CX - 18, 48, CX - 4, 68);
  context.stroke();
  drawStem(context);
}

function drawMaple(context: CanvasRenderingContext2D, color: string): void {
  const points: [number, number][] = [
    [CX, 8],
    [CX + 9, 25],
    [CX + 31, 20],
    [CX + 22, 42],
    [CX + 36, 49],
    [CX + 20, 60],
    [CX + 14, 76],
    [CX, 80],
    [CX - 14, 76],
    [CX - 20, 60],
    [CX - 36, 49],
    [CX - 22, 42],
    [CX - 31, 20],
    [CX - 9, 25],
  ];
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.closePath();
  fillAndEdge(context, color);

  context.strokeStyle = VEIN_DARK;
  context.lineWidth = 1.7;
  const ribs: [number, number][] = [
    [CX, 12],
    [CX + 29, 22],
    [CX + 33, 50],
    [CX + 14, 72],
    [CX - 29, 22],
    [CX - 33, 50],
    [CX - 14, 72],
  ];
  for (const [x, y] of ribs) {
    context.beginPath();
    context.moveTo(CX, 79);
    context.lineTo(x, y);
    context.stroke();
  }

  context.strokeStyle = HIGHLIGHT;
  context.lineWidth = 1.1;
  context.beginPath();
  context.moveTo(CX - 6, 74);
  context.lineTo(CX - 17, 44);
  context.stroke();
  drawStem(context);
}

let canvas: HTMLCanvasElement | undefined = $state();

$effect(() => {
  if (!canvas) return;
  const element = canvas;

  let width = 0;
  let height = 0;
  let leaves: Leaf[] = [];

  return runCanvasEffect(element, {
    resize(_context, nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      leaves = createLeaves(leafCount(width, height), width, height);
    },
    draw(context, dt) {
      stepLeaves(leaves, dt, width, height);

      for (const leaf of leaves) {
        const size = leaf.radius * 2;
        // Breathing squash fakes the leaf turning and catching the light.
        const aspect = leaf.aspect * (0.6 + 0.4 * Math.sin(leaf.phase * leaf.flipRate + leaf.flip));
        context.save();
        context.globalAlpha = 0.9;
        context.translate(leaf.x, leaf.y);
        context.rotate(leaf.angle);
        context.scale(1, aspect);
        context.drawImage(sprite(leaf.color, leaf.variant), -leaf.radius, -leaf.radius, size, size);
        context.restore();
      }
    },
  });
});
</script>

<canvas class="backdrop" bind:this={canvas} aria-hidden="true"></canvas>
