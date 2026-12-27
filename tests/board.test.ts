import { describe, expect, it } from "bun:test";
import { parseBoard } from "../src/model/validate";
import {
  addGroup,
  addLink,
  linkDropIndex,
  moveGroup,
  moveGroupTo,
  moveLink,
  removeGroup,
  removeLink,
  renameGroup,
  setLinkIcon,
  updateLink,
} from "../src/page/boardOps";

function sample() {
  return parseBoard({
    groups: [
      {
        id: "group-a",
        name: "Alpha",
        links: [
          { id: "a1", title: "A1", href: "https://a.test/1" },
          { id: "a2", title: "A2", href: "https://a.test/2" },
        ],
      },
      {
        id: "group-b",
        name: "Beta",
        links: [{ id: "b1", title: "B1", href: "https://b.test/1" }],
      },
    ],
  });
}

function titles(groupId: string, board = sample()): string[] {
  return board.groups.find((group) => group.id === groupId)?.links.map((link) => link.title) ?? [];
}

describe("board operations", () => {
  it("adds a group with a trimmed name", () => {
    const board = addGroup(sample(), "  New  ");
    expect(board.groups.at(-1)?.name).toBe("New");
  });

  it("keeps a custom icon through a title edit and clears it on request", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    const withIcon = setLinkIcon(sample(), "group-a", "a1", svg);
    expect(withIcon.groups[0]?.links[0]?.icon).toBe(svg);

    const edited = updateLink(withIcon, "group-a", "a1", "Renamed", "https://a.test/1");
    expect(edited.groups[0]?.links[0]).toMatchObject({ title: "Renamed", icon: svg });

    expect(setLinkIcon(edited, "group-a", "a1", undefined).groups[0]?.links[0]?.icon).toBeUndefined();
  });

  it("adds a link and rejects an unsafe address", () => {
    const board = addLink(sample(), "group-a", "Docs", "https://example.com/a/");
    expect(board.groups[0]?.links.at(-1)).toMatchObject({ title: "Docs", href: "https://example.com/a/" });

    expect(() => addLink(sample(), "group-a", "Bad", "javascript:alert(1)")).toThrow(/Bad/);
  });

  it("moves a link across groups", () => {
    const board = moveLink(sample(), "a1", "group-b", 0);
    expect(titles("group-a", board)).toEqual(["A2"]);
    expect(titles("group-b", board)).toEqual(["A1", "B1"]);
  });

  it("moves a link down within a group", () => {
    const board = moveLink(sample(), "a1", "group-a", 2);
    expect(titles("group-a", board)).toEqual(["A2", "A1"]);
  });

  it("swaps a link with its neighbour when moved down one place", () => {
    const board = parseBoard({
      groups: [
        {
          id: "group-a",
          name: "Alpha",
          links: [
            { id: "a1", title: "A1", href: "https://a.test/1" },
            { id: "a2", title: "A2", href: "https://a.test/2" },
            { id: "a3", title: "A3", href: "https://a.test/3" },
          ],
        },
      ],
    });
    expect(titles("group-a", moveLink(board, "a2", "group-a", 2))).toEqual(["A1", "A3", "A2"]);
  });

  it("drops a link directly above the row it was released on", () => {
    const board = parseBoard({
      groups: [
        {
          id: "group-a",
          name: "Alpha",
          links: [
            { id: "a1", title: "A1", href: "https://a.test/1" },
            { id: "a2", title: "A2", href: "https://a.test/2" },
            { id: "a3", title: "A3", href: "https://a.test/3" },
            { id: "a4", title: "A4", href: "https://a.test/4" },
          ],
        },
      ],
    });

    const dropOn = (draggedId: string, targetLinkId: string, after = false) => {
      const index = linkDropIndex(board, draggedId, "group-a", targetLinkId, after);
      return index === null ? null : titles("group-a", moveLink(board, draggedId, "group-a", index));
    };

    expect(dropOn("a2", "a4")).toEqual(["A1", "A3", "A2", "A4"]);
    expect(dropOn("a4", "a2")).toEqual(["A1", "A4", "A2", "A3"]);
    // The lower half of the row below moves a link down one place.
    expect(dropOn("a2", "a3", true)).toEqual(["A1", "A3", "A2", "A4"]);
    expect(dropOn("a4", "a1", true)).toEqual(["A1", "A4", "A2", "A3"]);
    expect(linkDropIndex(sample(), "a1", "group-b", "b1")).toBe(0);
    expect(linkDropIndex(sample(), "a1", "group-b", "b1", true)).toBe(1);
    expect(linkDropIndex(board, "a1", "missing", "b1")).toBeNull();
  });

  it("moves a group", () => {
    const board = moveGroup(sample(), "group-b", 0);
    expect(board.groups.map((group) => group.name)).toEqual(["Beta", "Alpha"]);
  });

  it("moves a group before or after another in both directions", () => {
    const board = parseBoard({
      groups: [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
        { id: "c", name: "C" },
      ],
    });
    const names = (next: typeof board) => next.groups.map((group) => group.name);

    expect(names(moveGroupTo(board, "a", "c", false))).toEqual(["B", "A", "C"]);
    expect(names(moveGroupTo(board, "a", "c", true))).toEqual(["B", "C", "A"]);
    expect(names(moveGroupTo(board, "c", "a", false))).toEqual(["C", "A", "B"]);
    expect(names(moveGroupTo(board, "c", "a", true))).toEqual(["A", "C", "B"]);
  });

  it("removes a group without touching the others", () => {
    const board = removeGroup(sample(), "group-a");
    expect(board.groups.map((group) => group.name)).toEqual(["Beta"]);
  });

  it("updates a link in place and keeps its id", () => {
    const board = updateLink(sample(), "group-a", "a1", "Renamed", "https://a.test/new");
    expect(board.groups[0]?.links[0]).toMatchObject({ id: "a1", title: "Renamed", href: "https://a.test/new" });
  });

  it("ignores a blank rename", () => {
    expect(renameGroup(sample(), "group-a", "   ").groups[0]?.name).toBe("Alpha");
  });

  it("keeps synced groups locked against edits, moves and deletion", () => {
    const board = parseBoard({
      groups: [
        {
          id: "sync",
          name: "Synced",
          bookmarkFolderId: "menu",
          links: [{ id: "s1", title: "S", href: "https://s.test/" }],
        },
        { id: "manual", name: "Manual", links: [] },
      ],
    });

    expect(renameGroup(board, "sync", "Renamed").groups[0]?.name).toBe("Synced");
    expect(removeGroup(board, "sync").groups.map((group) => group.id)).toEqual(["sync", "manual"]);
    expect(moveGroup(board, "sync", 1).groups.map((group) => group.id)).toEqual(["sync", "manual"]);
    expect(moveLink(board, "s1", "manual", 0).groups[0]?.links[0]?.id).toBe("s1");
    expect(removeLink(board, "sync", "s1").groups[0]?.links).toHaveLength(1);
    expect(updateLink(board, "sync", "s1", "Edited", "https://e.test/").groups[0]?.links[0]?.title).toBe("S");
    expect(() => addLink(board, "sync", "X", "https://x.test/")).toThrow(/Synced group/);
  });
});
