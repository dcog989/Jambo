import type { WidgetCorner } from "../contrast/sample";
import type { Alignment } from "../model/types";

const GAP = "var(--page-inset)";
/** Clears the settings button and every saved-profile button stacked under it. */
const CLEARANCE = "calc(var(--page-inset) + var(--gear-size) + 1rem)";
/** One saved-profile button plus the gap under it, as stacked below the gear. */
const PROFILE_STEP = "(var(--gear-size) + var(--profile-gap))";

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

const quoteTopRight = (top: string) => box("quote", { top, right: GAP, origin: "right top" });
const quoteTopLeft = (top: string) => box("quote", { top, left: GAP, origin: "left top" });
const QUOTE_BOTTOM_LEFT = box("quote", { bottom: GAP, left: GAP, origin: "left bottom" });

/** Top offset that clears the gear and every saved-profile button stacked under it. */
function clearance(profileCount: number): string {
  return profileCount === 0 ? CLEARANCE : `calc(${CLEARANCE} + ${profileCount} * ${PROFILE_STEP})`;
}

function widgetsBox(corner: WidgetCorner, rtl: boolean): string {
  if (corner === "bottomRight") return box("widgets", { bottom: GAP, right: GAP, origin: "right bottom" });
  if (corner === "bottomLeft") return box("widgets", { bottom: GAP, left: GAP, origin: "left bottom" });
  return box("widgets", { top: GAP, right: rtl ? GAP : CLEARANCE, origin: "right top" });
}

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
 * In right-to-left UI the settings column sits top-left, so the top clearance
 * moves from the top-right blocks to the top-left quote.
 */
export function layoutVars(alignment: Alignment, profileCount = 0, rtl = false): string {
  const { horizontal, vertical } = alignment;
  const top = clearance(profileCount);
  const quoteTopRightTop = rtl ? GAP : top;
  const quoteTopLeftTop = rtl ? top : GAP;
  const widgets = widgetsBox(widgetCorner(alignment), rtl);
  if (vertical === "top") return QUOTE_BOTTOM_LEFT + widgets + SEARCH_BOTTOM;
  if (vertical === "bottom") return quoteTopLeft(quoteTopLeftTop) + widgets + SEARCH_TOP;
  if (horizontal === "left") return quoteTopRight(quoteTopRightTop) + widgets + SEARCH_RIGHT;
  if (horizontal === "right") return quoteTopLeft(quoteTopLeftTop) + widgets + SEARCH_LEFT;
  return QUOTE_BOTTOM_LEFT + widgets + SEARCH_BOTTOM;
}
