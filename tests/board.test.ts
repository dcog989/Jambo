import { describe, expect, it } from "bun:test";
import { parseBoard } from "../src/model/validate";
import {
  addCategory,
  addLink,
  moveCategory,
  moveCategoryTo,
  moveLink,
  removeCategory,
  renameCategory,
  setCategorySpan,
  setLinkIcon,
  updateLink,
} from "../src/page/boardOps";

function sample() {
  return parseBoard({
    categories: [
      {
        id: "cat-a",
        name: "Alpha",
        links: [
          { id: "a1", title: "A1", href: "https://a.test/1" },
          { id: "a2", title: "A2", href: "https://a.test/2" },
        ],
      },
      {
        id: "cat-b",
        name: "Beta",
        links: [{ id: "b1", title: "B1", href: "https://b.test/1" }],
      },
    ],
  });
}

function titles(categoryId: string, board = sample()): string[] {
  return board.categories.find((category) => category.id === categoryId)?.links.map((link) => link.title) ?? [];
}

describe("board operations", () => {
  it("adds a category with a trimmed name", () => {
    const board = addCategory(sample(), "  New  ");
    expect(board.categories.at(-1)?.name).toBe("New");
  });

  it("keeps a custom icon through a title edit and clears it on request", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    const withIcon = setLinkIcon(sample(), "cat-a", "a1", svg);
    expect(withIcon.categories[0]?.links[0]?.icon).toBe(svg);

    const edited = updateLink(withIcon, "cat-a", "a1", "Renamed", "https://a.test/1");
    expect(edited.categories[0]?.links[0]).toMatchObject({ title: "Renamed", icon: svg });

    expect(setLinkIcon(edited, "cat-a", "a1", undefined).categories[0]?.links[0]?.icon).toBeUndefined();
  });

  it("adds a link and rejects an unsafe address", () => {
    const board = addLink(sample(), "cat-a", "Docs", "https://example.com/a/");
    expect(board.categories[0]?.links.at(-1)).toMatchObject({ title: "Docs", href: "https://example.com/a/" });

    expect(() => addLink(sample(), "cat-a", "Bad", "javascript:alert(1)")).toThrow(/Bad/);
  });

  it("moves a link across categories", () => {
    const board = moveLink(sample(), "a1", "cat-b", 0);
    expect(titles("cat-a", board)).toEqual(["A2"]);
    expect(titles("cat-b", board)).toEqual(["A1", "B1"]);
  });

  it("moves a link down within a category", () => {
    const board = moveLink(sample(), "a1", "cat-a", 2);
    expect(titles("cat-a", board)).toEqual(["A2", "A1"]);
  });

  it("moves a category", () => {
    const board = moveCategory(sample(), "cat-b", 0);
    expect(board.categories.map((category) => category.name)).toEqual(["Beta", "Alpha"]);
  });

  it("moves a category before or after another in both directions", () => {
    const board = parseBoard({
      categories: [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
        { id: "c", name: "C" },
      ],
    });
    const names = (next: typeof board) => next.categories.map((category) => category.name);

    expect(names(moveCategoryTo(board, "a", "c", false))).toEqual(["B", "A", "C"]);
    expect(names(moveCategoryTo(board, "a", "c", true))).toEqual(["B", "C", "A"]);
    expect(names(moveCategoryTo(board, "c", "a", false))).toEqual(["C", "A", "B"]);
    expect(names(moveCategoryTo(board, "c", "a", true))).toEqual(["A", "C", "B"]);
  });

  it("removes a category without touching the others", () => {
    const board = removeCategory(sample(), "cat-a");
    expect(board.categories.map((category) => category.name)).toEqual(["Beta"]);
  });

  it("updates a link in place and keeps its id", () => {
    const board = updateLink(sample(), "cat-a", "a1", "Renamed", "https://a.test/new");
    expect(board.categories[0]?.links[0]).toMatchObject({ id: "a1", title: "Renamed", href: "https://a.test/new" });
  });

  it("clamps a category span between 1 and 6", () => {
    expect(setCategorySpan(sample(), "cat-a", 9).categories[0]?.span).toBe(6);
    expect(setCategorySpan(sample(), "cat-a", 0).categories[0]?.span).toBe(1);
  });

  it("ignores a blank rename", () => {
    expect(renameCategory(sample(), "cat-a", "   ").categories[0]?.name).toBe("Alpha");
  });
});
