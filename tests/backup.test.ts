import { describe, expect, it } from "bun:test";
import { backupFilename, buildBackup, mergeBoard, serializeBackup } from "../src/backup/backup";
import { defaultSettings } from "../src/model/types";
import { parseBackup, parseBoard } from "../src/model/validate";

describe("backup file", () => {
  it("names the file by local date", () => {
    expect(backupFilename(new Date(2026, 11, 5))).toBe("jambo-backup-2026-12-05.json");
  });

  it("round-trips through parseBackup", () => {
    const board = parseBoard({
      groups: [{ name: "Docs", links: [{ title: "Jambo", href: "https://example.com" }] }],
    });
    const text = serializeBackup(buildBackup(defaultSettings(), board));
    const restored = parseBackup(JSON.parse(text));
    expect(restored.board).toEqual(board);
    expect(restored.settings).toEqual(defaultSettings());
  });

  it("keeps local wallpaper names", () => {
    const board = parseBoard({ groups: [] });
    const localImages = [{ id: "w1", name: "wallpaper.png" }];
    const text = serializeBackup(buildBackup(defaultSettings(), board, localImages));
    const restored = parseBackup(JSON.parse(text));

    expect(restored.localImages).toEqual(localImages);
  });
});

describe("mergeBoard", () => {
  const local = parseBoard({
    groups: [
      {
        id: "c1",
        name: "Docs",
        links: [{ id: "l1", title: "A", href: "https://a.test/" }],
      },
    ],
  });

  it("skips duplicates by id and normalised URL", () => {
    const incoming = parseBoard({
      groups: [
        {
          id: "c1",
          name: "Docs",
          links: [
            { id: "l1", title: "A again", href: "https://a.test/" },
            { id: "l2", title: "B", href: "https://b.test/" },
          ],
        },
        { id: "c2", name: "Elsewhere", links: [{ id: "l3", title: "A copy", href: "https://a.test" }] },
      ],
    });

    const result = mergeBoard(local, incoming);
    expect(result.added).toBe(1);
    expect(result.skipped).toBe(2);
    expect(result.board.groups).toHaveLength(1);
    expect(result.board.groups[0]?.links.map((link) => link.title)).toEqual(["A", "B"]);
  });

  it("adds unknown groups and links", () => {
    const incoming = parseBoard({
      groups: [{ id: "c2", name: "New", links: [{ id: "l2", title: "B", href: "https://b.test/" }] }],
    });

    const result = mergeBoard(local, incoming);
    expect(result.added).toBe(1);
    expect(result.skipped).toBe(0);
    expect(result.board.groups.map((group) => group.name)).toEqual(["Docs", "New"]);
  });
});
