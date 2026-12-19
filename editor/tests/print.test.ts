import { describe, expect, it } from "vitest";
import { bleedMm, checkPrint, coloursOf, pageMm, printSheet, withBleed } from "../../bindings/render/print.js";

const doc = (nodes: object[], print: object | undefined = { width: 100 }) => ({ format: "teq", formatVersion: "0.0.4", board: { id: "b", type: "print", width: 1000, height: 500, background: "#FFFFFF", print }, nodes });
const rect = (look: object) => ({ id: "a", type: "rect", look: { x: 500, y: 50, width: 1000, height: 100, fill: "#BC2229", ...look } });

describe("print", () => {
  it("knows the real size", () => {
    expect(pageMm(doc([]))).toEqual([100, 50]);
    expect(bleedMm(doc([]))).toBe(3);
  });
  it("carries on what touches an edge, and leaves the rest", () => {
    const [bar, box, round] = withBleed(doc([rect({}), { ...rect({ x: 500, y: 250, width: 100 }), id: "m" }, { id: "o", type: "ellipse", look: { x: 50, y: 50, width: 100, height: 100 } }]), 30).nodes as any[];
    expect(bar.look).toMatchObject({ x: 530, width: 1060, height: 130 });
    expect(bar.look.y - bar.look.height / 2).toBe(0);
    expect(box.look).toMatchObject({ x: 530, y: 280, width: 100, height: 100 });
    expect(round.look).toMatchObject({ x: 80, width: 100 });
  });
  it("keeps the words in a band where they were", () => {
    const out = withBleed(doc([rect({ text: "Sale" })]), 30).nodes as any[];
    expect(out.map((n) => n.id)).toEqual(["a", "a~words"]);
    expect(out[0].look.text).toBeUndefined();
    expect(out[1].look).toMatchObject({ x: 530, y: 80, text: "Sale" });
  });
  it("stretches outlines to the bleed", () => {
    const [p] = withBleed(doc([{ id: "p", type: "path", look: { x: 500, y: 450, width: 1000, height: 100, path: "M-500 -50L500 -50L500 50L-500 50Z" } }]), 30).nodes as any[];
    expect(p.look.path).toBe("M-530 -65L530 -65L530 65L-530 65Z");
  });
  it("points out what will print badly", () => {
    const d = { ...doc([{ id: "i", type: "image", name: "Photo", look: { x: 500, y: 250, width: 800, height: 400, image: "p" } }, { id: "t", type: "text", look: { x: 60, y: 250, width: 110, height: 20, text: "tiny", fontSize: 10 } }]), assets: { p: { type: "image/jpeg", width: 400, height: 200, data: "" } } };
    const notes = checkPrint(d);
    expect(notes.map((n) => n.id)).toEqual(["i", "t", "t"]);
    expect(notes[0].text).toMatch(/127 dots an inch/);
  });
  it("lists the colours once each, and makes a sheet with room for marks", () => {
    expect(coloursOf(doc([rect({}), rect({ fill: "#bc2229" })]))).toEqual(["#BC2229", "#FFFFFF"]);
    const { job, svg } = printSheet(doc([rect({})])) as any;
    expect(job).toMatchObject({ width: 100, height: 50, bleed: 3, marks: 8 });
    expect(+svg.match(/width="([\d.]+)"/)![1]).toBeCloseTo((122 * 72) / 25.4, 3);
  });
});
