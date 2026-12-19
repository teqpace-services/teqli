import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadTeqli } from "../../bindings/web/teqli.js";
import { current, eased, removeTimeline, renameTimeline, setKey, statesOf, valueAt } from "../src/lib/animate";
import {
  addVariant, breakLines, defaultLayout, detach, makeComponent, placeInstance, putIn, resizeTo, rotateTo, setLook, settle, snapshot, unwrap, wrap,
} from "../src/lib/compose";
import { blankDoc, copyNodes, type Doc, find, moveNodes, type NodeType, removeNodes, reorder, type TeqNode, withParts } from "../src/lib/model";
import { bounds, combine, fromBoard, normalise, outlineOf, parse, recentre, shape, simplify, toBoard, write } from "../src/lib/paths";
import { iconLayers, loadTeqons, shapes } from "../src/lib/teqons";

const teqli = await loadTeqli(readFileSync("../bindings/web/teqli.wasm") as Uint8Array);
const node = (id: string, x: number, y: number, width = 100, height = 50, type: NodeType = "rect"): TeqNode => ({ id, type, name: id, look: { x, y, width, height, fill: "#112233" } });
const docOf = (...nodes: TeqNode[]): Doc => ({ ...blankDoc(), nodes });
const at = (d: Doc, id: string) => { const { x, y, width, height } = find(d, id)!.look; return [x, y, width, height]; };
const ids = (d: Doc) => d.nodes!.map((n) => n.id).join();

describe("paths", () => {
  it("turns any path data into M, L, C and Z without moving it", () => {
    const d = normalise("m10 10h20v20q0 10-10 10a5 5 0 0 1-10-10t0-5z");
    expect(d).toMatch(/^[MLCZ0-9 .-]+$/);
    expect(d.startsWith("M10 10L30 10L30 30C")).toBe(true);
  });
  it("reads back what it writes", () => {
    for (const d of ["M0 0L10 0L10 10Z", "M0 0C5 0 10 5 10 10L0 10Z", "M0 0L5 5M9 9L3 3"]) expect(write(parse(d))).toBe(d);
  });
  it("measures curves exactly", () => {
    const b = bounds(outlineOf("ellipse", { x: 0, y: 0, width: 80, height: 40 })!);
    for (const [got, want] of [[b.x, -40], [b.y, -20], [b.width, 80], [b.height, 40]]) expect(got).toBeCloseTo(want, 1);
    const s = bounds(shape("star", 120, 90));
    expect([s.width, s.height]).toEqual([120, 90]);
  });
  it("keeps a turned shape still when its points change", () => {
    const look = { x: 50, y: 60, width: 20, height: 10, rotation: 30, path: "M-10 -5L10 -5L10 5L-10 5Z" };
    const d = "M-10 -5L40 -5L10 5L-10 5Z", after = { ...look, ...recentre(look, d) };
    const a = bounds(toBoard(look, d)), b = bounds(toBoard(after, after.path));
    expect(b.x).toBeCloseTo(a.x, 0); expect(b.y).toBeCloseTo(a.y, 0); expect(b.width).toBeCloseTo(a.width, 0);
  });
  it("combines shapes", async () => {
    const a = "M0 0L100 0L100 100L0 100Z", b = "M50 0L150 0L150 100L50 100Z";
    const w = async (how: "unite" | "subtract" | "intersect") => { const r = bounds(await combine(how, [{ d: a }, { d: b }])); return [r.x, r.width]; };
    expect(await w("unite")).toEqual([0, 150]);
    expect(await w("subtract")).toEqual([0, 50]);
    expect(await w("intersect")).toEqual([50, 50]);
    expect(fromBoard(a)).toMatchObject({ x: 50, y: 50, width: 100, height: 100, path: "M-50 -50L50 -50L50 50L-50 50Z" });
  });
});

it("simplifies curves but keeps corners", async () => {
  const square = "M0 0L50 0L100 0L100 100L0 100Z";
  const s = parse(await simplify(square))[0];
  expect(s.points.map((p) => [p.x, p.y])).toEqual([[0, 0], [100, 0], [100, 100], [0, 100]]);
  const round = "M" + Array.from({ length: 60 }, (_, i) => `${(Math.cos((i / 60) * 6.2832) * 50).toFixed(2)} ${(Math.sin((i / 60) * 6.2832) * 50).toFixed(2)}`).join("L") + "Z";
  const c = await simplify(round, 1), b = bounds(c);
  expect(parse(c)[0].points.length).toBeLessThan(12);
  expect(b.width).toBeCloseTo(100, 0);
});

describe("groups and frames", () => {
  it("wraps, fits its contents, and lets them go again", () => {
    const d = docOf(node("a", 50, 50), node("b", 200, 100), node("c", 400, 400));
    const g = wrap(d, ["a", "b"], "group"); settle(d);
    expect(ids(d)).toBe(`${g},a,b,c`);
    expect(at(d, g)).toEqual([125, 75, 250, 100]);
    moveNodes(d, ["b"], 50, 0); settle(d);
    expect(at(d, g)).toEqual([150, 75, 300, 100]);
    expect(unwrap(d, g)).toEqual(["a", "b"]);
    expect(d.nodes!.some((n) => n.rig)).toBe(false);
  });
  it("scales what is in a group, and turns it around the middle", () => {
    const d = docOf(node("a", 50, 50), node("b", 250, 50));
    const g = wrap(d, ["a", "b"], "group"); settle(d);
    resizeTo(d, snapshot(d, g), { x: 300, width: 600 }); settle(d);
    expect(at(d, "a")).toEqual([100, 50, 200, 50]);
    rotateTo(d, g, 90); settle(d);
    expect(at(d, "a").slice(0, 2)).toEqual([300, -150]);
    expect(find(d, "a")!.look.rotation).toBe(90);
    expect(at(d, g)).toEqual([300, 50, 600, 50]);
  });
  it("keeps pinned parts in place when a frame changes size", () => {
    const d = docOf({ ...node("f", 200, 100, 400, 200, "frame") });
    for (const [id, x, pin] of [["l", 50, "start"], ["r", 350, "end"], ["m", 200, "both"]] as const) d.nodes!.push({ ...node(id, x, 100, 40, 20), rig: { parent: "f" }, pin: { x: pin } });
    resizeTo(d, snapshot(d, "f"), { x: 250, width: 500 });
    expect([at(d, "l")[0], at(d, "r")[0], at(d, "m")[2]]).toEqual([50, 450, 140]);
  });
  it("lays parts out in a row, hugging or filling", () => {
    const d = docOf({ ...node("f", 200, 100, 400, 200, "frame"), layout: { ...defaultLayout(), gap: 10, padding: [20, 10] } });
    for (const id of ["a", "b"]) d.nodes!.push({ ...node(id, 0, 0, id === "a" ? 60 : 100, 30), rig: { parent: "f" } });
    settle(d);
    expect(at(d, "f")).toEqual([105, 25, 210, 50]); // its top left corner stays
    expect(at(d, "a")).toEqual([50, 25, 60, 30]);
    expect(at(d, "b")).toEqual([140, 25, 100, 30]);
    Object.assign(find(d, "f")!.layout!, { hug: false });
    Object.assign(find(d, "f")!.look, { x: 200, width: 400 });
    find(d, "b")!.pin = { grow: true, stretch: true }; settle(d);
    expect(at(d, "b")).toEqual([235, 25, 290, 30]);
    Object.assign(find(d, "f")!.look, { width: 180, height: 200, x: 90, y: 100 });
    delete find(d, "b")!.pin; find(d, "b")!.look.width = 100;
    Object.assign(find(d, "f")!.layout!, { wrap: true, align: "start" }); settle(d);
    expect(at(d, "b")[1]).toBe(at(d, "a")[1] + 40);
    const before = JSON.stringify(d); settle(d);
    expect(JSON.stringify(d)).toBe(before); // nothing left to do
  });
  it("reorders inside a frame and takes contents along", () => {
    const d = docOf(node("a", 0, 0), node("b", 0, 0), node("c", 0, 0), node("z", 0, 0));
    const g = wrap(d, ["a", "b"], "group");
    reorder(d, [g], "up"); expect(ids(d)).toBe(`c,${g},a,b,z`);
    reorder(d, ["a"], "up"); expect(ids(d)).toBe(`c,${g},b,a,z`);
    putIn(d, ["z"], g); expect(ids(d)).toBe(`c,${g},b,a,z`);
    putIn(d, ["b"]); expect(ids(d)).toBe(`c,${g},a,z,b`);
    putIn(d, [g], "a"); expect(find(d, g)!.rig).toBeUndefined(); // not into itself
  });
});

describe("components", () => {
  const button = () => {
    const d = docOf(node("bg", 100, 50), { ...node("label", 100, 50, 60, 20, "text"), look: { x: 100, y: 50, width: 60, height: 20, text: "Save", fontSize: 10 } });
    const main = makeComponent(d, wrap(d, ["bg", "label"], "group"));
    const copy = placeInstance(d, find(d, main)!, 400, 300); settle(d);
    return { d, main, copy };
  };
  it("keeps copies up to date but leaves their own changes", () => {
    const { d, main, copy } = button();
    expect(at(d, `${copy}.bg`)).toEqual([400, 300, 100, 50]);
    setLook(d, [`${copy}.label`], { text: "Delete" });
    setLook(d, ["bg"], { fill: "#FF0000" }); setLook(d, ["label"], { textColor: "#00FF00" }); settle(d);
    expect(find(d, `${copy}.bg`)!.look.fill).toBe("#FF0000");
    expect(find(d, `${copy}.label`)!.look).toMatchObject({ text: "Delete", textColor: "#00FF00" });
    moveNodes(d, [copy], 10, 0); settle(d);
    expect(at(d, `${copy}.bg`)[0]).toBe(410);
    expect(withParts(d, [main])).toHaveLength(3);
    teqli.load(JSON.stringify(d)).free(); // and the engine accepts it
  });
  it("switches variants, copies, detaches and survives losing its main", () => {
    const { d, main, copy } = button();
    const other = addVariant(d, find(d, main)!); settle(d);
    expect(find(d, other)!.component).toEqual({ set: "Group 1", variant: "Variant 2" });
    const bg2 = withParts(d, [other]).find((n) => n.name === "bg")!;
    setLook(d, [bg2.id], { fill: "#00FF00" });
    find(d, copy)!.instance!.of = other; settle(d);
    expect(find(d, `${copy}.${bg2.id}`)!.look.fill).toBe("#00FF00");
    const twin = copyNodes(withParts(d, [main]), 20); d.nodes!.push(...twin); settle(d);
    expect(find(d, twin[0].id)!.instance!.of).toBe(main);
    detach(d, twin[0].id); settle(d);
    expect(find(d, twin[0].id)!.instance).toBeUndefined();
    removeNodes(d, [other]); settle(d);
    expect(find(d, copy)!.instance).toBeUndefined();
    expect(withParts(d, [copy])).toHaveLength(3);
    expect(new Set(d.nodes!.map((n) => n.id)).size).toBe(d.nodes!.length);
  });
});

it("breaks text to fit, and leaves long words whole", () => {
  const look = { x: 0, y: 0, width: 60, height: 10, fontSize: 10 };
  expect(breakLines("one two three\nmagnificently", look)).toEqual(["one two", "three", "magnificently"]);
});

describe("timelines", () => {
  const doc = () => ({ ...docOf(node("a", 100, 100)), timelines: [{ id: "t", duration: 1 }] });
  it("agrees with the engine at every moment", () => {
    const d = doc();
    for (const ease of ["linear", "in", "out", "inOut", "back", "hold"] as const) {
      const n = find(d, "a")!; delete n.tracks;
      setKey(d, "a", "t", "x", 0, 0); setKey(d, "a", "t", "x", 0.8, 90); setKey(d, "a", "t", "fill", 0.5, "#FF000080");
      for (const t of n.tracks!) for (const k of t.keys) k.ease = ease;
      const s = teqli.load(JSON.stringify(d));
      for (let t = 0.01; t <= 1; t += 0.05) {
        s.seek("t", t);
        const v = s.node(0);
        expect(v.x - 100).toBeCloseTo(current(n, "t", "x", t) as number, 1);
        const c = String(current(n, "t", "fill", t)).slice(1).padEnd(8, "F");
        for (let i = 0; i < 4; i++) expect(Math.abs(v.fill[i] * 255 - parseInt(c.slice(i * 2, i * 2 + 2), 16))).toBeLessThan(2.1);
      }
      s.free();
    }
    expect(eased("linear", 0.3)).toBeCloseTo(0.3);
    expect(valueAt([{ t: 1, v: 5 }], 0)).toBe(5);
  });
  it("renames and removes a timeline everywhere", () => {
    const d = doc();
    setKey(d, "a", "t", "y", 0.5, 10);
    find(d, "a")!.behavior = { rules: [{ when: { press: true }, then: [{ play: "t" }, { pop: 1 }, { state: "on" }] }] };
    expect(statesOf(find(d, "a")!)).toEqual(["idle", "on"]);
    expect(renameTimeline(d, "t", "wave")).toBe(true);
    teqli.load(JSON.stringify(d)).free();
    removeTimeline(d, "wave");
    expect(JSON.stringify(d)).not.toContain("wave");
  });
});

it("turns every icon into layers the players can draw", async () => {
  const { icons, names, mix } = await loadTeqons();
  expect(names.length).toBeGreaterThan(900);
  for (const name of names) for (const style of ["line", "mono", "solid", "duo"]) {
    const { layers } = iconLayers(icons[name], { style, fill: "#011B33", stroke: "#BC2229", tile: style === "duo" }, mix);
    expect(layers.length, name).toBeGreaterThan(0);
    for (const l of layers) for (const p of [l.path, ...(l.cut ?? []).map((c) => c.path)]) if (!/^M[MLCZ0-9e ,.+-]+$/.test(p)) throw new Error(`${name}: ${p}`);
  }
  expect(shapes('<g transform="translate(5 0)"><circle cx="1" cy="1" r="1"/></g>')[0].path.startsWith("M5 1C")).toBe(true);
});
