import type { Group, Link, SortMode, UsageMap } from "./types";

/** Built once: a collator per comparison made a large board's sort allocate thousands of them. */
const TITLE_COLLATOR = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/** Links to render for a group. Alpha keeps the stored manual order untouched. */
export function visibleLinks(group: Group, sort: SortMode, usage: UsageMap = {}): Link[] {
  if (sort === "manual") return group.links;
  const links = [...group.links];
  if (sort === "alpha") return links.sort(compareTitles);

  const score = sort === "most" ? (id: string) => usage[id]?.visits ?? 0 : (id: string) => usage[id]?.lastUsed ?? 0;
  // Ties keep the stored order, which sort() preserves.
  return links.sort((left, right) => score(right.id) - score(left.id));
}

function compareTitles(left: Link, right: Link): number {
  return TITLE_COLLATOR.compare(left.title, right.title);
}
