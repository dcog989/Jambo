import type { WidgetCorner } from "../contrast/sample";
import type { Alignment } from "../model/types";

const GAP = "var(--page-inset)";
/** Clears the settings button and the add-group button where they share an edge. */
const CLEARANCE = "4.5rem";

interface Box {
  top?: string;
  bottom?: string;
  left?: string;
  right?: string;
  origin?: string;
  shift?: string;
}

/** CSS custom properties placing a fixed block by its prefix (search, quote, widgets). */
function box(prefix: string, edges: Box): string {
  const declarations = [
    `--${prefix}-top: ${edges.top ?? "auto"};`,
    `--${prefix}-bottom: ${edges.bottom ?? "auto"};`,
    `--${prefix}-left: ${edges.left ?? "auto"};`,
    `--${prefix}-right: ${edges.right ?? "auto"};`,
    edges.origin !== undefined ? `--${prefix}-origin: ${edges.origin};` : undefined,
    edges.shift !== undefined ? `--${prefix}-shift: ${edges.shift};` : undefined,
  ].filter((declaration): declaration is string => declaration !== undefined);
  return ` ${declarations.join(" ")}`;
}

const SEARCH_BOTTOM = box("search", { bottom: GAP, left: "50%", shift: "translateX(-50%)" });
const SEARCH_TOP = box("search", { top: GAP, left: "50%", shift: "translateX(-50%)" });
const SEARCH_RIGHT = box("search", { top: "50%", right: GAP, shift: "translateY(-50%)" });
const SEARCH_LEFT = box("search", { top: "50%", left: GAP, shift: "translateY(-50%)" });

const quoteBottomLeft = (left: string) => box("quote", { bottom: GAP, left, origin: "left bottom" });
const QUOTE_TOP_LEFT = box("quote", { top: GAP, left: GAP, origin: "left top" });
const QUOTE_TOP_RIGHT = box("quote", { top: CLEARANCE, right: GAP, origin: "right top" });

const WIDGETS: Record<WidgetCorner, string> = {
  bottomRight: box("widgets", { bottom: GAP, right: GAP, origin: "right bottom" }),
  bottomLeft: box("widgets", { bottom: GAP, left: GAP, origin: "left bottom" }),
  topRight: box("widgets", { top: CLEARANCE, right: GAP, origin: "right top" }),
};

/** Widgets sit opposite the groups; a centred board leaves them bottom-right. */
export function widgetCorner({ horizontal, vertical }: Alignment): WidgetCorner {
  if (vertical === "top") return "bottomRight";
  if (vertical === "bottom") return "topRight";
  if (horizontal === "right") return "bottomLeft";
  return "bottomRight";
}

/**
 * Docks clock, weather and quote opposite the groups.
 * Top/bottom groups move the info blocks to the other edge; a vertically
 * centred board moves them to the opposite side.
 * The search bar sits centred between the quote and the weather widgets.
 */
export function layoutVars(alignment: Alignment): string {
  const { horizontal, vertical } = alignment;
  const widgets = WIDGETS[widgetCorner(alignment)];
  if (vertical === "top") {
    // A centred board leaves the add-group button in the bottom-left corner.
    return quoteBottomLeft(horizontal === "centre" ? CLEARANCE : GAP) + widgets + SEARCH_BOTTOM;
  }
  if (vertical === "bottom") return QUOTE_TOP_LEFT + widgets + SEARCH_TOP;
  if (horizontal === "left") return QUOTE_TOP_RIGHT + widgets + SEARCH_RIGHT;
  if (horizontal === "right") return QUOTE_TOP_LEFT + widgets + SEARCH_LEFT;
  return quoteBottomLeft(CLEARANCE) + widgets + SEARCH_BOTTOM;
}
