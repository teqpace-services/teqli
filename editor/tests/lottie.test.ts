import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dotLottie, toLottie } from "../../bindings/render/lottie.js";
import { createRenderer, FALLBACK_FONTS } from "../../bindings/render/render.js";
import { zip } from "../../bindings/render/zip.js";
import { loadTeqli } from "../../bindings/web/teqli.js";
import { importLottie, readLottie, value } from "../src/lib/lottie-in";
import { unzip } from "../src/lib/zip";

const root = new URL("../../", import.meta.url), bytes = (p: string) => new Uint8Array(readFileSync(new URL(p, root)));
const still = (k: unknown) => ({ a: 0, k });
const ks = (o: object = {}) => ({ o: still(100), r: still(0), p: still([0, 0, 0]), a: still([0, 0, 0]), s: still([100, 100, 100]), ...o });
const box = (c: number[], more: object[] = []) => [{ ty: "gr", it: [{ ty: "rc", p: still([0, 0]), s: still([20, 10]), r: still(0) }, ...more, { ty: "fl", c: still(c), o: still(100), r: 1 }, { ty: "tr", ...ks() }] }];
const file = (layers: object[], more = {}) => ({ v: "5.7.0", fr: 30, ip: 0, op: 30, w: 200, h: 100, layers: layers.map((l) => ({ ty: 4, ip: 0, op: 30, st: 0, ...l })), ...more });

describe("Lottie in", () => {
  it("reads easing, holds and curved ways", () => {
    const p = { a: 1, k: [{ t: 0, s: [0], i: { x: [1], y: [1] }, o: { x: [0], y: [0] } }, { t: 10, s: [100], h: 1 }, { t: 20, s: [50] }] };
    expect([value(p, 5)[0], value(p, 15)[0], value(p, 30)[0]].map(Math.round)).toEqual([50, 100, 50]);
    const way = { a: 1, k: [{ t: 0, s: [0, 0], to: [0, 50], ti: [0, 50], i: { x: 1, y: 1 }, o: { x: 0, y: 0 } }, { t: 10, s: [100, 0] }] };
    expect(value(way, 5)[0]).toBeCloseTo(50, 0); expect(value(way, 5)[1]).toBeCloseTo(37.5, 0);
  });
  it("puts a part that turns with its parent in the right place", () => {
    const spin = { a: 1, k: [{ t: 0, s: [0], i: { x: [1], y: [1] }, o: { x: [0], y: [0] } }, { t: 30, s: [90] }] };
    const { doc } = importLottie(file([{ ind: 1, nm: "arm", parent: 2, ks: ks({ p: still([40, 0, 0]) }), shapes: box([1, 0, 0, 1]) }, { ind: 2, ty: 3, ks: ks({ p: still([100, 50, 0]), r: spin }) }]));
    const [n] = doc.nodes!;
    expect(n.look).toMatchObject({ x: 140, y: 50, width: 20, height: 10, fill: "#FF0000" });
    const end = (p: string) => n.tracks!.find((t) => t.property === p)!.keys.at(-1)!;
    expect(end("x").v).toBeCloseTo(-40, 0); expect(end("y").v).toBeCloseTo(40, 0); expect(end("rotation").v).toBeCloseTo(90, 0);
    expect(n.tracks!.find((t) => t.property === "x")!.keys.length).toBeLessThan(14);
  });
  it("draws something that grows from nothing at its full size, with the first layer on top", () => {
    const grow = { a: 1, k: [{ t: 0, s: [0, 0, 100], i: { x: [1], y: [1] }, o: { x: [0], y: [0] } }, { t: 15, s: [200, 200, 100] }] };
    const { doc } = importLottie(file([{ nm: "top", ks: ks({ s: grow }), shapes: box([0, 1, 0, 1]) }, { nm: "under", ks: ks(), shapes: box([0, 0, 1, 1]) }]));
    expect(doc.nodes!.map((n) => n.name)).toEqual(["under", "top"]);
    expect(doc.nodes![1].look.width).toBeCloseTo(40, 0);
    expect(doc.nodes![1].tracks![0].keys[0].v).toBeCloseTo(0, 2);
  });
  it("says what it leaves out, and refuses other files", () => {
    expect(importLottie(file([{ ks: ks(), shapes: box([1, 0, 0, 1], [{ ty: "tm", s: still(0), e: still(50) }]) }])).skipped).toEqual(["lines that draw themselves"]);
    expect(() => importLottie({ layers: [] })).toThrow(/isn't a Lottie/);
  });
});

describe("Lottie out", () => {
  it("comes back looking the same", async () => {
    const json = new TextDecoder().decode(bytes("examples/cat.teq.json")), doc = JSON.parse(json);
    const engine = await loadTeqli(bytes("bindings/web/teqli.wasm")), r = await createRenderer(bytes("bindings/render/render.wasm"), FALLBACK_FONTS.map((f) => bytes(`bindings/render/${f}`)));
    const { animation, lost } = toLottie(doc, engine.load(json), r, { seconds: 2 });
    expect(lost).toEqual([]);
    const back = await readLottie(dotLottie(animation));
    expect(back.skipped).toEqual([]);
    const a = engine.load(json), b = engine.load(JSON.stringify(back.doc)), head = doc.nodes.findIndex((n: any) => n.behavior), name = doc.nodes[head].name ?? doc.nodes[head].id;
    const at = back.doc.nodes!.findIndex((n) => n.name === name), tall = (n: { y: number; scaleY: number }) => n.y;
    const a0 = tall(a.node(head)); b.seek("lottie", 0); const b0 = tall(b.node(at));
    a.advance(120); b.seek("lottie", 1);
    expect(Math.abs(tall(a.node(head)) - a0)).toBeGreaterThan(1);
    expect(Math.abs(tall(b.node(at)) - b0 - (tall(a.node(head)) - a0))).toBeLessThan(0.6);
  });
});

it("zips and unzips", async () => {
  const files = await unzip(zip([{ name: "Ọlá.txt", bytes: new Uint8Array([1, 2, 3]) }, { name: "a/b", bytes: new Uint8Array() }]));
  expect([...files].map(([n, b]) => [n, b.length])).toEqual([["Ọlá.txt", 3], ["a/b", 0]]);
});
