import { describe, expect, it } from "vitest";
import { fitText, settle } from "../src/lib/compose";
import type { Doc, Look, TeqNode } from "../src/lib/model";
import { dress, dressOf, follow, layOut, tidy } from "../src/lib/rich";

const wide = (t: string, k: Look) => t.length * (k.fontWeight === 700 ? 12 : 10);
const look = (over: Partial<Look>): Look => ({ x: 0, y: 0, width: 100, height: 20, text: "", ...over });
const says = (k: Look) => layOut(k, wide).lines;

describe("words in more than one style", () => {
  it("splits a line where the look changes and keeps every letter", () => {
    const k = look({ text: "Buy green tea", runs: [{ from: 4, to: 9, fontWeight: 700, textColor: "#00AA00" }] }), { pieces, lines } = layOut(k, wide);
    expect(pieces).toEqual([[{ text: "Buy " }, { text: "green", fontWeight: 700, textColor: "#00AA00" }, { text: " tea" }]]);
    expect(lines).toEqual(["Buy green tea"]);
  });
  it("wraps by what each piece really measures", () => {
    expect(says(look({ text: "aaaa bbbb cc", wrap: true, underline: true }))).toEqual(["aaaa bbbb", "cc"]);
    expect(says(look({ text: "aaaa bbbb cc", wrap: true, runs: [{ from: 0, to: 9, fontWeight: 700 }] }))).toEqual(["aaaa", "bbbb cc"]);
  });
  it("makes lists with a hanging start", () => {
    const { pieces } = layOut(look({ text: "one two three\nfour", wrap: true, list: "bullets" }), wide);
    expect(pieces[0]).toEqual([{ text: "•  ", x: 0 }, { text: "one two", x: 19.2 }]);
    expect(pieces[1]).toEqual([{ text: "three", x: 19.2 }]);
    expect(says(look({ text: "a\n\nb", list: "numbers" }))).toEqual(["1. a", "", "2. b"]);
  });
  it("cuts off after so many lines", () => {
    expect(says(look({ text: "aaaa bbbb cccc dddd eeee", wrap: true, maxLines: 2 }))).toEqual(["aaaa bbbb", "cccc dddd…"]);
    expect(says(look({ text: "aaaa", wrap: true, maxLines: 2 }))).toEqual(["aaaa"]);
  });
  it("changes capitals without changing the words", () => {
    expect(says(look({ text: "big sale", case: "upper" }))).toEqual(["BIG SALE"]);
    expect(says(look({ text: "big sale", case: "title" }))).toEqual(["Big Sale"]);
  });
  it("keeps a look on its own words while they are changed", () => {
    const runs = [{ from: 4, to: 9, fontWeight: 700 }], was = "Buy green tea", to = (now: string) => follow(runs, was, now)?.map((r) => now.slice(r.from, r.to));
    expect(to("Buy the green tea")).toEqual(["green"]);
    expect(to("Buy greens tea")).toEqual(["greens"]);
    expect(to("Buy green teas")).toEqual(["green"]);
    expect(to("Buy gren tea")).toEqual(["gren"]);
    expect(to("Buy tea")).toBeUndefined();
  });
  it("undresses, and joins what is the same", () => {
    const k = look({ text: "abcdef", runs: [{ from: 0, to: 6, underline: true }] });
    expect(dress(k, 2, 4, { underline: false })).toEqual([{ from: 0, to: 2, underline: true }, { from: 4, to: 6, underline: true }]);
    expect(tidy([{ from: 0, to: 2, strike: true }, { from: 2, to: 4, strike: true }], 6)).toEqual([{ from: 0, to: 4, strike: true }]);
    expect(dressOf({ ...k, fontWeight: 400 }, 0, 6)).toMatchObject({ underline: true, fontWeight: 400 });
  });
  it("sizes a text box around it, and leaves plain words as they were", () => {
    const n = { id: "t", type: "text", look: look({ text: "plain", fontSize: 10 }) } as TeqNode; fitText(n); expect(n.look.pieces).toBeUndefined(); expect(n.look.lines).toBeUndefined();
    n.look.underline = true; fitText(n); expect(n.look.pieces).toEqual([[{ text: "plain", underline: true }]]);
    delete n.look.underline; fitText(n); expect(n.look.pieces).toBeUndefined();
  });
});

describe("auto-layout", () => {
  const part = (id: string, more: Partial<TeqNode> = {}): TeqNode => ({ id, type: "rect", look: { x: 0, y: 0, width: 20, height: 20 }, rig: { parent: "f" }, ...more });
  const run = (layout: object, width: number, parts: TeqNode[]) => { const doc: Doc = { format: "teq", formatVersion: "0.0.7", board: { id: "b", width: 500, height: 500 }, nodes: [{ id: "f", type: "frame", look: { x: width / 2, y: 50, width, height: 100 }, layout: { direction: "row", gap: 10, padding: [10, 5], align: "start", justify: "start", ...layout } as never }, ...parts] }; settle(doc); return Object.fromEntries(doc.nodes!.map((n) => [n.id, { left: n.look.x - n.look.width / 2, top: n.look.y - n.look.height / 2, width: n.look.width, height: n.look.height }])); };
  it("has its own padding on each side", () => {
    expect(run({ right: 40, bottom: 25, hug: true }, 100, [part("a")]).f).toMatchObject({ width: 70, height: 50 });
    expect(run({ right: 40, bottom: 25, hug: true }, 100, [part("a")]).a).toMatchObject({ left: 10, top: 5 });
    expect(run({ right: 40, justify: "end" }, 200, [part("a")]).a).toMatchObject({ left: 140 });
  });
  it("keeps to the smallest and largest, and gives the rest to the others", () => {
    const r = run({}, 230, [part("a", { pin: { grow: true }, limits: { maxW: 50 } }), part("b", { pin: { grow: true } })]);
    expect(r.a.width).toBe(50); expect(r.b.width).toBe(150);
  });
  it("leaves alone what is placed by hand", () => {
    const r = run({}, 200, [part("a", { pin: { free: true }, look: { x: 150, y: 80, width: 20, height: 20 } }), part("b")]);
    expect(r.a).toMatchObject({ left: 140, top: 70 }); expect(r.b.left).toBe(10);
  });
});
