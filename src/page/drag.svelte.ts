import type { DragItem } from "./drag";

interface DragHandlers {
  start(item: DragItem): void;
  end(): void;
}

export interface DragImage {
  image: HTMLElement;
  offsetX: number;
  offsetY: number;
}

/** Shared drag state and DOM plumbing for group cards and link rows. */
export function createDrag(handlers: DragHandlers) {
  let dragged = $state(false);
  let over = $state(false);

  return {
    get dragged() {
      return dragged;
    },
    get over() {
      return over;
    },
    start(event: DragEvent, item: DragItem, image?: DragImage | null) {
      event.dataTransfer?.setData("text/plain", item.id);
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        if (image) {
          event.dataTransfer.setDragImage(image.image, image.offsetX, image.offsetY);
        }
      }
      dragged = true;
      handlers.start(item);
    },
    end() {
      dragged = false;
      over = false;
      handlers.end();
    },
    accept(event: DragEvent) {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      over = true;
    },
    leave(event: DragEvent, within?: HTMLElement) {
      if (event.relatedTarget instanceof Node && within?.contains(event.relatedTarget)) return;
      over = false;
    },
    /** Clears the hover highlight when another card owns the drop, without ending the shared drag. */
    clearOver() {
      over = false;
    },
    drop(event: DragEvent, action: () => void) {
      event.preventDefault();
      over = false;
      action();
    },
  };
}
