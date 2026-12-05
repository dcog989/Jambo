import type { Category, Link, UsageMap } from "./types";

/** Links to render for a category. Alpha keeps the stored manual order untouched. */
export function visibleLinks(category: Category, usage: UsageMap = {}): Link[] {
  if (category.sort === "manual") return category.links;
  const links = [...category.links];
  if (category.sort === "alpha") return links.sort(compareTitles);

  const score =
    category.sort === "most" ? (id: string) => usage[id]?.visits ?? 0 : (id: string) => usage[id]?.lastUsed ?? 0;
  // Ties keep the stored order, which sort() preserves.
  return links.sort((left, right) => score(right.id) - score(left.id));
}

function compareTitles(left: Link, right: Link): number {
  return left.title.localeCompare(right.title, undefined, { sensitivity: "base", numeric: true });
}
