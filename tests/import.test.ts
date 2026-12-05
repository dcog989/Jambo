import { describe, expect, it } from "bun:test";
import { parseBonjourr } from "../src/import/bonjourr";
import type { BookmarkNode } from "../src/import/bookmarks";
import { collectImports, listFolders, mergeImports } from "../src/import/bookmarks";
import { parseBoard } from "../src/model/validate";

const tree: BookmarkNode[] = [
  {
    id: "root",
    title: "",
    children: [
      {
        id: "menu",
        title: "Bookmarks Menu",
        children: [
          { id: "a", title: "A", url: "https://a.test/" },
          {
            id: "dev",
            title: "Dev",
            children: [
              { id: "b", title: "B", url: "https://b.test/" },
              { id: "empty", title: "Empty", children: [] },
            ],
          },
        ],
      },
      {
        id: "toolbar",
        title: "Bookmarks Toolbar",
        children: [
          { id: "c", title: "C", url: "https://c.test/" },
          { id: "d", title: "D", url: "https://d.test/" },
        ],
      },
    ],
  },
];

describe("listFolders", () => {
  it("lists titled folders with absolute paths and link counts", () => {
    expect(listFolders(tree)).toEqual([
      { id: "menu", path: "Bookmarks Menu", links: 2 },
      { id: "dev", path: "Bookmarks Menu / Dev", links: 1 },
      { id: "empty", path: "Bookmarks Menu / Dev / Empty", links: 0 },
      { id: "toolbar", path: "Bookmarks Toolbar", links: 2 },
    ]);
  });
});

describe("collectImports", () => {
  it("includes the selected folder and its descendants", () => {
    const folders = collectImports(tree, ["menu"]);
    expect(folders.map((folder) => folder.path)).toEqual(["Bookmarks Menu", "Bookmarks Menu / Dev"]);
    expect(folders[1]?.links).toEqual([{ title: "B", href: "https://b.test/" }]);
  });

  it("keeps the parent path when only a child is selected", () => {
    expect(collectImports(tree, ["dev"]).map((folder) => folder.path)).toEqual(["Bookmarks Menu / Dev"]);
  });

  it("skips empty folders", () => {
    expect(collectImports(tree, ["empty"])).toEqual([]);
  });
});

describe("parseBonjourr", () => {
  const exported = {
    linkgroups: { groups: ["default", "Work", "Play"] },
    linkstyle: "text",
    linksaaa: { parent: "Work", order: 2, title: "Second", url: "https://two.test/" },
    linksbbb: { parent: "Play", order: 1, title: "Play", url: "https://play.test/" },
    linksccc: { parent: "Work", order: 1, title: "First", url: "https://one.test/" },
    linksddd: { parent: "Work", title: "Unsorted", url: "https://three.test/" },
    linkseee: { parent: "", title: "No group", url: "https://none.test/" },
  };

  it("turns each parent group into a category in link order", () => {
    expect(parseBonjourr(exported)).toEqual([
      {
        path: "Work",
        links: [
          { title: "First", href: "https://one.test/" },
          { title: "Second", href: "https://two.test/" },
          { title: "Unsorted", href: "https://three.test/" },
        ],
      },
      { path: "Play", links: [{ title: "Play", href: "https://play.test/" }] },
    ]);
  });

  it("ignores settings that are not links", () => {
    expect(parseBonjourr({ about: { version: "22" }, quicklinks: true })).toEqual([]);
    expect(parseBonjourr("not an export")).toEqual([]);
  });
});

describe("mergeImports", () => {
  it("adds new links and skips duplicates across the board", () => {
    const board = parseBoard({
      categories: [{ name: "Bookmarks Menu", links: [{ title: "Existing", href: "https://a.test/" }] }],
    });
    const folders = collectImports(tree, ["menu", "toolbar"]);
    const result = mergeImports(board, folders);

    expect(result.added).toBe(3);
    expect(result.skipped).toBe(1);
    expect(result.board.categories.find((category) => category.name === "Bookmarks Toolbar")?.links).toHaveLength(2);
    expect(result.board.categories.find((category) => category.name === "Bookmarks Menu")?.links).toHaveLength(1);
  });

  it("skips unsupported bookmark URLs", () => {
    const result = mergeImports(parseBoard({ categories: [] }), [
      { path: "Imported", links: [{ title: "Bad", href: "javascript:alert(1)" }] },
    ]);
    expect(result.added).toBe(0);
    expect(result.skipped).toBe(1);
  });

  it("caps a run at 500 folders", () => {
    const folders = Array.from({ length: 501 }, (_, index) => ({
      path: `Folder ${index}`,
      links: [{ title: `Link ${index}`, href: `https://example.com/${index}` }],
    }));

    const result = mergeImports(parseBoard({ categories: [] }), folders);
    expect(result.added).toBe(500);
    expect(result.skippedFolders).toBe(1);
  });

  it("caps a run at 5,000 links", () => {
    const links = Array.from({ length: 5_001 }, (_, index) => ({
      title: `Link ${index}`,
      href: `https://example.com/${index}`,
    }));

    const result = mergeImports(parseBoard({ categories: [] }), [{ path: "Imported", links }]);
    expect(result.added).toBe(5_000);
    expect(result.skipped).toBe(1);
  });
});
