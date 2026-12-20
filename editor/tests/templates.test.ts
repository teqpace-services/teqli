import { readFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import { loadTeqli } from "../../bindings/web/teqli.js";
import { ALIVE, enliven, iconPresets, still } from "../src/lib/alive";
import { settle } from "../src/lib/compose";
import { contrast } from "../src/lib/looks";
import { blankDoc, boxOf, clone, type Doc } from "../src/lib/model";
import { refit } from "../src/lib/refit";
import { inkOf, resizeBoard } from "../src/lib/resize";
import { TEQLI, wear } from "../src/lib/style";
import { TEMPLATES } from "../src/lib/template-list";
import { build, SIZES, type Size } from "../src/lib/templates";

let engine: Awaited<ReturnType<typeof loadTeqli>>;
beforeAll(async () => { engine = await loadTeqli(readFileSync(new URL("../../bindings/web/teqli.wasm", import.meta.url))); });
const plays = (d: Doc, seconds = 2) => {
  const s = engine.load(JSON.stringify(d));
  for (let i = 0; i < seconds * 60; i++) s.step(1 / 60);
  const out = (d.nodes ?? []).map((_, i) => ({ ...s.node(i) }));
  s.free();
  return out;
};

test("there are over a hundred templates, each with its own name", () => {
  expect(TEMPLATES.length).toBeGreaterThanOrEqual(100);
  expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
});

test("every template opens in the engine, and opening it again changes nothing", async () => {
  for (const t of TEMPLATES) {
    const d = await build(t), again = clone(d);
    settle(again);
    expect(again, t.id).toEqual(d);
    engine.load(JSON.stringify(d)).free();
    for (const n of d.nodes!) if (n.type === "text") {
      const b = boxOf(n);
      expect(b.y, `${t.id}: ${n.look.text}`).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height, `${t.id}: ${n.look.text}`).toBeLessThanOrEqual(d.board.height + 1);
    }
  }
});

test("a template fits every size, and so does laying it out again", async () => {
  for (const t of TEMPLATES.filter((_, i) => i % 9 === 0)) for (const size of Object.keys(SIZES) as Size[]) {
    const [, w, h] = SIZES[size];
    engine.load(JSON.stringify(await build(t, size))).free();
    const d = await build(t);
    resizeBoard(d, w, h);
    expect([d.board.width, d.board.height]).toEqual([w, h]);
    engine.load(JSON.stringify(d)).free();
    for (const n of d.nodes!) if (n.type === "text") {
      const b = inkOf(n), slack = Math.min(w, h) * 0.02;
      expect(b.x, `${t.id} at ${size}: ${n.look.text}`).toBeGreaterThanOrEqual(-slack);
      expect(b.x + b.width, `${t.id} at ${size}: ${n.look.text}`).toBeLessThanOrEqual(w + slack);
      expect(b.y, `${t.id} at ${size}: ${n.look.text}`).toBeGreaterThanOrEqual(-slack);
      expect(b.y + b.height, `${t.id} at ${size}: ${n.look.text}`).toBeLessThanOrEqual(h + slack);
    }
  }
});

test("a style recolours a template, with text that can be read", async () => {
  const d = await build(TEMPLATES[0]);
  wear(d, { style: { ...TEQLI, primary: "#FFE45C", text: "#FEFEFE", background: "#FFFFFF" }, tokens: [] });
  settle(d);
  const value = (id: string) => String(d.tokens!.find((t) => t.id === id)!.value);
  expect(d.board.background).toBe("#FFE45C");
  expect(contrast(value("onMain"), value("main"))).toBeGreaterThan(4.5);
  expect(contrast(value("ink"), value("paper"))).toBeGreaterThan(4.5);
});

test("every way of living runs, comes to rest where it was drawn, and can be taken away", () => {
  for (const p of ALIVE) {
    const d: Doc = { ...blankDoc(), nodes: [{ id: "a", type: "ellipse", look: { x: 400, y: 280, width: 100, height: 100, fill: "#123456" } }] };
    const before = clone(d);
    enliven(d, "a", p);
    settle(d);
    const [n] = plays(d, 3);
    if (p.move?.auto && !p.move.loop) { expect(n.x, p.id).toBeCloseTo(400, 0); expect(n.opacity, p.id).toBeCloseTo(1, 1); }
    still(d, "a");
    expect(d.nodes, p.id).toEqual(before.nodes);
    expect(d.timelines).toEqual([]);
  }
  expect(ALIVE.filter((a) => a.group === "For icons").length).toBeGreaterThanOrEqual(20);
  expect(iconPresets("bell").fits[0].id).toBe("icon-ring");
});

test("a liked heart fills, and empties when pressed again", () => {
  const d: Doc = { ...blankDoc(), nodes: [{ id: "a", type: "ellipse", look: { x: 400, y: 280, width: 100, height: 100, fill: "#112233" } }] };
  enliven(d, "a", ALIVE.find((a) => a.id === "icon-like")!);
  settle(d);
  const s = engine.load(JSON.stringify(d));
  const press = () => { const said = s.pointerDown(400, 280); s.setPointer(0, 0, false); s.advance(240); return said; };
  const red = () => Math.round(s.node(0).fill![0] * 255);
  expect(press()).toEqual(["a:liked"]);
  expect(red()).toBe(0xe0);
  expect(press()).toEqual(["a:unliked"]);
  expect(red()).toBe(0x11);
  s.free();
});

test("a template design fits another size and back, and keeps what was changed", async () => {
  for (const t of TEMPLATES) {
    const d = await build(t), there = await refit(d, t.size === "story" ? "square" : "story"), back = await refit(there, t.size);
    expect(back, t.id).toEqual(d);
  }
  const d = await build(TEMPLATES.find((t) => t.id === "events-wedding-invitation")!);
  const title = d.nodes!.find((n) => n.look.text === "Tobi and Ife")!, gone = d.nodes!.find((n) => n.look.text === "Kindly reply by 20 November")!;
  title.look.text = "Ngozi and Sam"; title.look.textColor = "#123456"; delete title.tokens!.textColor;
  enliven(d, title.id, ALIVE[0]);
  d.nodes = [...d.nodes!.filter((n) => n !== gone), { id: "mine", type: "ellipse", look: { x: 540, y: 1300, width: 40, height: 40, fill: "#FF0000" } }];
  settle(d);
  const out = await refit(await refit(d, "wide"), "story"), now = out.nodes!.find((n) => n.id === title.id)!;
  expect([out.board.width, out.board.height]).toEqual([1080, 1920]);
  expect([now.look.text, now.look.textColor, now.tracks!.length]).toEqual(["Ngozi and Sam", "#123456", 2]);
  expect(out.nodes!.some((n) => n.id === gone.id)).toBe(false);
  expect(out.nodes!.find((n) => n.id === "mine")!.look.x).toBeCloseTo(540, 0);
  engine.load(JSON.stringify(out)).free();
});
