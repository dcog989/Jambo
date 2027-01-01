import { describe, expect, it } from "bun:test";
import { buildBackup, mergeBoard, restorableSettings, serializeBackup } from "../src/backup/backup";
import { assertBackupSize, BackupTooLargeError, MAX_BACKUP_BYTES, readJsonFile } from "../src/backup/file";
import { type Background, defaultSettings } from "../src/model/types";
import { parseBackup, parseBoard } from "../src/model/validate";
import { datedFilename } from "../src/platform/filename";

describe("backup file", () => {
  it("names the file by local date and time", () => {
    expect(datedFilename("Jambo-backup", new Date(2027, 0, 1, 14, 12, 29))).toBe(
      "Jambo-backup-20270101141229.json",
    );
  });

  it("round-trips through parseBackup", () => {
    const board = parseBoard({
      groups: [{ name: "Docs", links: [{ title: "Jambo", href: "https://example.com" }] }],
    });
    const profile = defaultSettings();
    profile.clock.seconds = "sweep";
    const profiles = { 2: { settings: profile, board } };
    const text = serializeBackup(buildBackup(defaultSettings(), board, profiles));
    const restored = parseBackup(JSON.parse(text));
    expect(restored.board).toEqual(board);
    expect(restored.settings).toEqual(defaultSettings());
    expect(restored.profiles).toEqual(profiles);
  });

  it("writes the remote icon source instead of the old service name", () => {
    const settings = defaultSettings();
    settings.iconSource = "remote";
    const text = serializeBackup(buildBackup(settings, { groups: [] }, {}));
    expect(text).toContain('"iconSource": "remote"');
  });

  it("refuses a file over the shared cap", () => {
    expect(() => assertBackupSize(MAX_BACKUP_BYTES + 1)).toThrow(BackupTooLargeError);
    expect(() => assertBackupSize(MAX_BACKUP_BYTES)).not.toThrow();
  });

  it("reads a JSON file under the cap", async () => {
    const file = new File(['{"app":"jambo"}'], "backup.json");
    await expect(readJsonFile(file)).resolves.toEqual({ app: "jambo" });
  });

  it("reports unreadable JSON", async () => {
    await expect(readJsonFile(new File(["not json"], "backup.json"))).rejects.toThrow(/Could not read/);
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

  it("gives a link from another group a new id when the old one is taken", () => {
    const board = parseBoard({
      groups: [{ id: "c1", name: "Docs", links: [{ id: "l1", title: "Old", href: "https://old.test/" }] }],
    });
    const incoming = parseBoard({
      groups: [{ id: "c2", name: "Elsewhere", links: [{ id: "l1", title: "Moved", href: "https://moved.test/" }] }],
    });

    const result = mergeBoard(board, incoming);
    const ids = result.board.groups.flatMap((group) => group.links.map((link) => link.id));

    expect(result.added).toBe(1);
    expect(new Set(ids).size).toBe(ids.length);
    expect(result.board.groups[1]?.links[0]).toMatchObject({ title: "Moved", href: "https://moved.test/" });
  });

  it("keeps a distinct link whose id matches one in the same group", () => {
    const board = parseBoard({
      groups: [{ id: "c1", name: "Docs", links: [{ id: "l1", title: "Edited", href: "https://edited.test/" }] }],
    });
    const incoming = parseBoard({
      groups: [{ id: "c1", name: "Docs", links: [{ id: "l1", title: "Old", href: "https://old.test/" }] }],
    });

    const result = mergeBoard(board, incoming);
    const links = result.board.groups[0]?.links ?? [];

    expect(result.added).toBe(1);
    expect(result.skipped).toBe(0);
    expect(links).toHaveLength(2);
    expect(new Set(links.map((link) => link.id)).size).toBe(2);
  });

  it("gives a merged group a new id when a synced group holds the old one", () => {
    const board = parseBoard({
      groups: [
        {
          id: "g1",
          name: "Synced",
          bookmarkFolderId: "menu",
          links: [{ id: "l1", title: "Old", href: "https://old.test/" }],
        },
      ],
    });
    const incoming = parseBoard({
      groups: [{ id: "g1", name: "Synced", links: [{ id: "l2", title: "New", href: "https://new.test/" }] }],
    });

    const result = mergeBoard(board, incoming);
    const ids = result.board.groups.map((group) => group.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(result.board.groups[1]?.bookmarkFolderId).toBeUndefined();
    expect(result.board.groups[1]?.links[0]?.href).toBe("https://new.test/");
  });
});

describe("restorableSettings", () => {
  it("replaces a local image background with no wallpaper", () => {
    const settings = defaultSettings();
    settings.background = { type: "image", source: "local", imageIds: ["a"], periodMinutes: 0 };

    expect(restorableSettings(settings).background).toEqual({ type: "none" });
  });

  it("keeps a daily picture background", () => {
    const settings = defaultSettings();
    const background: Background = { type: "image", source: "wikimedia" };
    settings.background = background;

    expect(restorableSettings(settings).background).toEqual(background);
  });
});
