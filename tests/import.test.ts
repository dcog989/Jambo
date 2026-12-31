import { describe, expect, it } from "bun:test";
import { parseBonjourr } from "../src/import/bonjourr";
import type { BookmarkNode } from "../src/import/bookmarks";
import {
  collectImports,
  detachSyncedGroups,
  listFolders,
  mergeImports,
  removeSyncedGroups,
  syncBoard,
} from "../src/import/bookmarks";
import { parseBookmarkHtml } from "../src/import/html";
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
      { id: "toolbar", path: "Bookmarks Toolbar", links: 2 },
    ]);
  });

  it("skips folders without links or a title", () => {
    const untitled: BookmarkNode[] = [
      {
        id: "root2",
        title: "",
        children: [
          {
            id: "parent",
            title: "Parent",
            children: [
              { id: "nameless", title: "", children: [{ id: "x", title: "X", url: "https://x.test/" }] },
              { id: "empty", title: "Empty", children: [] },
            ],
          },
        ],
      },
    ];

    expect(listFolders(untitled)).toEqual([{ id: "parent", path: "Parent", links: 1 }]);
  });

  it("keeps a slash in a title apart from a nested folder", () => {
    const slash: BookmarkNode[] = [
      {
        id: "root3",
        title: "",
        children: [
          { id: "flat", title: "A / B", children: [{ id: "x", title: "X", url: "https://x.test/" }] },
          {
            id: "a",
            title: "A",
            children: [{ id: "b", title: "B", children: [{ id: "y", title: "Y", url: "https://y.test/" }] }],
          },
        ],
      },
    ];

    expect(listFolders(slash).map((folder) => folder.path)).toEqual(["A ∕ B", "A", "A / B"]);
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

  it("turns each Bonjourr parent into a group in link order", () => {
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

  it("resolves folder ids to titles and keeps folder order", () => {
    const exported = {
      linkgroups: { groups: ["default", "Work"] },
      linksfolder: { _id: "linksfolder", folder: true, order: 0, parent: "default", title: "Tools" },
      linksnest: { _id: "linksnest", folder: true, order: 1, parent: "linksfolder", title: "Dev" },
      linksaaa: { parent: "linksfolder", order: 1, title: "Tool", url: "https://tool.test/" },
      linksbbb: { parent: "linksnest", order: 0, title: "Repo", url: "https://repo.test/" },
      linksccc: { parent: "Work", order: 0, title: "Work link", url: "https://work.test/" },
    };

    expect(parseBonjourr(exported)).toEqual([
      { path: "default / Tools", links: [{ title: "Tool", href: "https://tool.test/" }] },
      { path: "default / Tools / Dev", links: [{ title: "Repo", href: "https://repo.test/" }] },
      { path: "Work", links: [{ title: "Work link", href: "https://work.test/" }] },
    ]);
  });

  it("keeps same-titled folders in different groups apart", () => {
    const exported = {
      linkgroups: { groups: ["Work", "Play"] },
      linksfirst: { _id: "linksfirst", folder: true, parent: "Work", order: 0, title: "Utils" },
      linkssecond: { _id: "linkssecond", folder: true, parent: "Play", order: 0, title: "Utils" },
      linksaaa: { parent: "linksfirst", order: 0, title: "A", url: "https://a.test/" },
      linksbbb: { parent: "linkssecond", order: 0, title: "B", url: "https://b.test/" },
    };

    expect(parseBonjourr(exported)).toEqual([
      { path: "Work / Utils", links: [{ title: "A", href: "https://a.test/" }] },
      { path: "Play / Utils", links: [{ title: "B", href: "https://b.test/" }] },
    ]);
  });

  it("escapes a slash in a group name", () => {
    const exported = {
      linkgroups: { groups: ["Work / Ops"] },
      linksaaa: { parent: "Work / Ops", order: 0, title: "Runbook", url: "https://runbook.test/" },
    };

    expect(parseBonjourr(exported).map((folder) => folder.path)).toEqual(["Work ∕ Ops"]);
  });
});

describe("parseBookmarkHtml", () => {
  const exported = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="1">Bookmarks Toolbar</H3>
    <DL><p>
        <DT><A HREF="https://example.com/?a=1&amp;b=2" ADD_DATE="2">Example &amp; Co</A>
        <DT><H3>Nested</H3>
        <DL><p>
            <DT><A HREF='https://nested.test/'>Nested link</A>
        </DL><p>
    </DL><p>
    <DT><A HREF="https://loose.test/">Loose</A>
</DL><p>`;

  it("reads folders, nested folders and links", () => {
    const tree = parseBookmarkHtml(exported);

    expect(tree.map((node) => node.title)).toEqual(["Bookmarks Toolbar", "Bookmarks"]);
    expect(tree[0]?.children?.map((node) => node.title)).toEqual(["Example & Co", "Nested"]);
    expect(tree[0]?.children?.[0]?.url).toBe("https://example.com/?a=1&b=2");
    expect(tree[0]?.children?.[1]?.children?.[0]).toMatchObject({ title: "Nested link", url: "https://nested.test/" });
    expect(tree[1]?.children?.[0]).toMatchObject({ title: "Loose", url: "https://loose.test/" });
  });

  it("returns nothing for a file without bookmarks", () => {
    expect(parseBookmarkHtml("<html><body>Hello</body></html>")).toEqual([]);
  });
});

describe("mergeImports", () => {
  it("adds new links and skips duplicates across the board", () => {
    const board = parseBoard({
      groups: [{ name: "Bookmarks Menu", links: [{ title: "Existing", href: "https://a.test/" }] }],
    });
    const folders = collectImports(tree, ["menu", "toolbar"]);
    const result = mergeImports(board, folders);

    expect(result.added).toBe(3);
    expect(result.skipped).toBe(1);
    expect(result.board.groups.find((group) => group.name === "Bookmarks Toolbar")?.links).toHaveLength(2);
    expect(result.board.groups.find((group) => group.name === "Bookmarks Menu")?.links).toHaveLength(1);
  });

  it("appends new links to a group with the same name", () => {
    const board = parseBoard({
      groups: [{ name: "Bookmarks Menu", links: [{ title: "Existing", href: "https://existing.test/" }] }],
    });

    const result = mergeImports(board, collectImports(tree, ["menu"]));
    const menu = result.board.groups.filter((group) => group.name === "Bookmarks Menu");

    expect(menu).toHaveLength(1);
    expect(menu[0]?.links.map((link) => link.href)).toEqual(["https://existing.test/", "https://a.test/"]);
    expect(result.added).toBe(2);
  });

  it("skips unsupported bookmark URLs", () => {
    const result = mergeImports(parseBoard({ groups: [] }), [
      { path: "Imported", links: [{ title: "Bad", href: "javascript:alert(1)" }] },
    ]);
    expect(result.added).toBe(0);
    expect(result.skipped).toBe(1);
  });

  it("skips a duplicate URL inside one folder", () => {
    const result = mergeImports(parseBoard({ groups: [] }), [
      {
        path: "Imported",
        links: [
          { title: "One", href: "https://same.test/" },
          { title: "Two", href: "https://same.test/" },
        ],
      },
    ]);

    expect(result.added).toBe(1);
    expect(result.skipped).toBe(1);
  });

  it("caps a run at 500 folders", () => {
    const folders = Array.from({ length: 501 }, (_, index) => ({
      path: `Folder ${index}`,
      links: [{ title: `Link ${index}`, href: `https://example.com/${index}` }],
    }));

    const result = mergeImports(parseBoard({ groups: [] }), folders);
    expect(result.added).toBe(500);
    expect(result.skippedFolders).toBe(1);
  });

  it("does not charge the folder cap for folders that add no links", () => {
    const folders = Array.from({ length: 501 }, (_, index) => ({
      path: `Folder ${index}`,
      links: [{ title: "Same", href: "https://same.test/" }],
    }));
    folders.push({ path: "Late", links: [{ title: "Late", href: "https://late.test/" }] });

    const result = mergeImports(parseBoard({ groups: [] }), folders);

    expect(result.skippedFolders).toBe(0);
    expect(result.added).toBe(2);
    expect(result.board.groups.map((group) => group.name)).toContain("Late");
  });

  it("caps a run at 5,000 links", () => {
    const links = Array.from({ length: 5_001 }, (_, index) => ({
      title: `Link ${index}`,
      href: `https://example.com/${index}`,
    }));

    const result = mergeImports(parseBoard({ groups: [] }), [{ path: "Imported", links }]);
    expect(result.added).toBe(5_000);
    expect(result.skipped).toBe(1);
  });
});

describe("syncBoard", () => {
  it("mirrors a folder and its subfolders as locked groups while keeping manual groups by default", () => {
    const board = parseBoard({
      groups: [{ id: "manual", name: "Manual", links: [{ title: "M", href: "https://m.test/" }] }],
    });
    const synced = syncBoard(board, tree, "menu");

    expect(synced?.groups.map((group) => group.name)).toEqual(["Manual", "Bookmarks Menu", "Bookmarks Menu / Dev"]);
    expect(synced?.groups[1]?.bookmarkFolderId).toBe("menu");
    expect(synced?.groups[2]?.bookmarkFolderId).toBe("dev");
    expect(synced?.groups[1]?.links.map((link) => link.href)).toEqual(["https://a.test/"]);
    expect(synced?.groups[2]?.links.map((link) => link.href)).toEqual(["https://b.test/"]);
  });

  it("replaces manual groups when explicitly binding a folder", () => {
    const board = parseBoard({
      groups: [{ id: "manual", name: "Manual", links: [{ title: "M", href: "https://m.test/" }] }],
    });
    const synced = syncBoard(board, tree, "menu", false, true);

    expect(synced?.groups.map((group) => group.name)).toEqual(["Bookmarks Menu", "Bookmarks Menu / Dev"]);
    expect(synced?.groups.every((group) => group.bookmarkFolderId !== undefined)).toBe(true);
  });

  it("reuses synced group and link ids across refreshes", () => {
    const first = syncBoard(parseBoard({ groups: [] }), tree, "menu");
    if (!first) throw new Error("expected synced board");
    const updated: BookmarkNode[] = [
      {
        id: "root",
        title: "",
        children: [
          {
            id: "menu",
            title: "Bookmarks Menu",
            children: [
              { id: "a", title: "A renamed", url: "https://a.test/" },
              { id: "dev", title: "Dev", children: [{ id: "b", title: "B", url: "https://b.test/" }] },
            ],
          },
        ],
      },
    ];
    const second = syncBoard(first, updated, "menu");

    expect(second?.groups.map((group) => group.id)).toEqual(first.groups.map((group) => group.id));
    expect(second?.groups[0]?.links[0]).toMatchObject({
      id: first.groups[0]?.links[0]?.id,
      title: "A renamed",
    });
  });

  it("elides folder paths to just the folder name when enabled", () => {
    const synced = syncBoard(parseBoard({ groups: [] }), tree, "menu", true);

    expect(synced?.groups.map((group) => group.name)).toEqual(["Bookmarks Menu", "Dev"]);
  });

  it("returns null when the folder is gone and drops synced groups on stop", () => {
    const board = syncBoard(parseBoard({ groups: [] }), tree, "menu");
    if (!board) throw new Error("expected synced board");

    expect(syncBoard(board, tree, "missing")).toBeNull();
    expect(removeSyncedGroups(board).groups).toEqual([]);
  });

  it("detaches synced groups as editable groups when the folder is gone", () => {
    const board = syncBoard(parseBoard({ groups: [] }), tree, "menu");
    if (!board) throw new Error("expected synced board");

    const detached = detachSyncedGroups(board);
    expect(detached.groups).toHaveLength(2);
    expect(detached.groups.every((group) => group.bookmarkFolderId === undefined)).toBe(true);
    expect(detached.groups[0]?.links.map((link) => link.href)).toEqual(["https://a.test/"]);
  });
});
