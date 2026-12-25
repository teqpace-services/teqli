import { describe, expect, it } from "vitest";
import { alike, having, renamed, swapped } from "../src/lib/alike";
import { cells, marks, stops } from "../src/lib/lines";
import type { Doc, TeqNode } from "../src/lib/model";

const n = (id: string, look: Partial<TeqNode["look"]> = {}, more: Partial<TeqNode> = {}): TeqNode => ({ id, type: "rect", look: { x: 50, y: 50, width: 100, height: 100, ...look }, ...more });
const doc = (...nodes: TeqNode[]): Doc => ({ format: "teq", formatVersion: "0.0.8", board: { id: "b", width: 400, height: 200 }, nodes });

describe("many at once", () => {
  it("picks what is alike", () => {
    const d = doc(n("a", { fill: "#aa0000", text: "x" }), n("b", { fill: "#AA0000" }), n("c", { fill: "#00AA00", text: "y" }), n("locked", { fill: "#AA0000" }, { lock: true }));
    expect(alike(d, d.nodes![0], "fill")).toEqual(["a", "b"]);
    expect(alike(d, d.nodes![0], "letters")).toEqual(["a", "c"]);
  });
  it("finds words, and changes them as they are written", () => {
    const d = doc(n("a", { text: "Free tea, free cake" }), n("b", { text: "Tea (free)" }), n("c"));
    expect(having(d, "free", false)).toEqual([{ id: "a", count: 2 }, { id: "b", count: 1 }]);
    expect(having(d, "free", true)).toEqual([{ id: "a", count: 1 }, { id: "b", count: 1 }]);
    expect(having(d, "(free)", false)).toEqual([{ id: "b", count: 1 }]);
    expect(having(d, "", false)).toEqual([]);
    expect(swapped("Free tea", "free", "$1 $&", false)).toBe("$1 $& tea");
  });
  it("counts words in a copy only when they are its own", () => {
    const main = n("m", {}, { type: "group", component: { set: "Tag", variant: "Default" } }), word = n("w", { text: "Sale" }, { rig: { parent: "m" } });
    const copy = n("i", {}, { type: "group", instance: { of: "m" } }), theirs = n("i/w", { text: "Sale" }, { rig: { parent: "i" } });
    expect(having(doc(main, word, copy, theirs), "sale", false).map((h) => h.id)).toEqual(["w"]);
    copy.instance!.overrides = { w: { text: "Sale" } };
    expect(having(doc(main, word, copy, theirs), "sale", false).map((h) => h.id)).toEqual(["w", "i/w"]);
  });
  it("gives new names", () => {
    expect(renamed("Card ##", 3, "x")).toBe("Card 03"); expect(renamed("{name} #", 12, "Dot")).toBe("Dot 12");
  });
});

describe("lines to line up with", () => {
  it("makes columns and rows", () => {
    expect(cells({ columns: 4, gap: 10, margin: 15 }, { x: 0, y: 0, width: 400, height: 200 }).map((c) => [c.x, c.width])).toEqual([[15, 85], [110, 85], [205, 85], [300, 85]]);
    expect(cells({ columns: 0, rows: 2, gap: 20, margin: 0 }, { x: 0, y: 10, width: 400, height: 100 })).toEqual([{ x: 0, y: 10, width: 400, height: 40 }, { x: 0, y: 70, width: 400, height: 40 }]);
    expect(cells({ columns: 40, gap: 20, margin: 0 }, { x: 0, y: 0, width: 100, height: 10 })).toEqual([]);
  });
  it("holds on to guides", () => { const d = doc(); d.board.guides = { x: [30] }; expect(stops(d)).toEqual([{ x: 30, y: 0, width: 0, height: 200 }]); });
  it("spaces the numbers on a ruler", () => {
    expect(marks(0, 100, 1).filter((m) => m.long).map((m) => m.at)).toEqual([0, 50, 100]);
    expect(marks(0, 40, 4).filter((m) => m.long).map((m) => m.at)).toEqual([0, 20, 40]);
  });
});
