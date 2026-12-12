import { describe, expect, it } from "bun:test";
import { columnCount, stepColumns } from "../src/bg/matrix";

describe("matrix", () => {
  it("fills the width with whole cells", () => {
    expect(columnCount(180, 18)).toBe(10);
    expect(columnCount(5, 18)).toBe(1);
  });

  it("advances the head and changes the glyph only on a new row", () => {
    const columns = [{ y: 0, speed: 10, row: 0, glyph: "A", brightness: 1, depth: 1, fresh: false }];

    stepColumns(columns, 0.05, 10, () => 0.9);
    expect(columns[0]?.row).toBe(0);
    expect(columns[0]?.glyph).toBe("A");

    stepColumns(columns, 0.1, 10, () => 0.9);
    expect(columns[0]?.row).toBe(1);
    expect(columns[0]?.glyph).not.toBe("A");
  });

  it("respawns a column above the top once it leaves the bottom", () => {
    const columns = [{ y: 9.5, speed: 20, row: 10, glyph: "A", brightness: 1, depth: 1, fresh: false }];

    stepColumns(columns, 1, 10, () => 0.5);
    expect(columns[0]?.y).toBeLessThan(0);
  });

  it("keeps a column on its depth layer when it respawns", () => {
    const columns = [{ y: 9.5, speed: 20, row: 10, glyph: "A", brightness: 1, depth: 0.3, fresh: false }];

    stepColumns(columns, 1, 10, () => 0.5);
    expect(columns[0]?.depth).toBe(0.3);
  });
});
