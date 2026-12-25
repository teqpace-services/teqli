import { expect, test } from "vitest";
import { blank, edit, editProject, fromTemplate, joinDesigns, outline, screen, screens } from "../src/lib/agent";
import type { Doc } from "../src/lib/model";
import { setMeasure } from "../src/lib/compose";

setMeasure((t, k) => t.length * (k.fontSize ?? 16) * 0.55);
const one = (name: string, text = name): Doc => { const d = blank({ name, width: 300, height: 200 }); d.board.id = "b_1"; d.nodes = [{ id: "n1", type: "text", look: { x: 150, y: 100, width: 200, height: 40, text, fontSize: 20 } }] as Doc["nodes"]; return d; };
const flat = (d: Doc) => screens(d).flatMap((p) => p.screens);

test("designs with the same ids join as screens that look as they did, and share fonts", () => {
  const font = { family: "Baloo 2", weight: 700, data: "AAAA" }, a = { ...one("A"), fonts: [font] }, b = { ...one("B"), fonts: [{ ...font }] }, before = JSON.stringify([a, b]);
  const { doc, notes } = joinDesigns([{ doc: a, name: "A" }, { doc: b, name: "B" }, { doc: one("A", "other"), name: "A" }], "All");
  expect(JSON.stringify([a, b])).toBe(before);
  expect([doc.name, doc.fonts?.length, notes]).toEqual(["All", 1, []]);
  expect(flat(doc).map((s) => s.name)).toEqual(["A", "B", "A 2"]);
  expect(new Set(flat(doc).map((s) => s.id)).size).toBe(3);
  expect(screen(doc, "b").nodes).toEqual(b.nodes);
  for (const s of flat(doc)) for (const o of flat(doc)) if (s.id !== o.id) expect(s.x + s.width <= o.x || o.x + o.width <= s.x || s.y + s.height <= o.y || o.y + o.height <= s.y).toBe(true);
});

test("shared colours of the same name but another value stay apart, and so do pictures", async () => {
  const a = await fromTemplate({ template: "church-sunday-service", palette: "navy" }), b = await fromTemplate({ template: "church-sunday-service", palette: "forest" });
  a.assets = { a1: { type: "image/png", data: "one" } }; b.assets = { a1: { type: "image/png", data: "two" } };
  b.nodes!.push({ id: "pic", type: "image", look: { x: 0, y: 0, width: 9, height: 9, image: "a1" } });
  const { doc } = joinDesigns([{ doc: a, name: "A" }, { doc: b, name: "B" }], "All"), got = screen(doc, "B");
  expect(got.assets![got.nodes!.find((n) => n.id === "pic")!.look.image!].data).toBe("two");
  const value = (d: Doc, id: string) => d.tokens!.find((t) => t.id === id)!.value;
  for (const [i, n] of b.nodes!.entries()) for (const [k, id] of Object.entries(n.tokens ?? {})) expect(value(got, got.nodes![i].tokens![k])).toEqual(value(b, id));
  const looks = JSON.stringify(got.nodes!.map((n) => n.look.fill));
  await editProject(doc, [{ op: "board", name: "x" }], "B"); // settling keeps the colours too
  expect(JSON.stringify(screen(doc, "B").nodes!.map((n) => n.look.fill))).toBe(looks);
});

test("a project keeps its pages and links when it is joined to again", async () => {
  const p = one("P");
  await editProject(p, [{ op: "screen_set", name: "Home" }, { op: "screen_add", name: "End", page: "Later" }, { op: "link", id: "n1", to: "End", screen: "Home" }]);
  const { doc } = joinDesigns([{ doc: p, name: "P" }, { doc: p, name: "P" }, { doc: one("New"), name: "New" }], "Two");
  const all = flat(doc), ids = new Set(all.map((s) => s.id));
  expect(all.length).toBe(5);
  const tos = [doc, ...doc.screens!].flatMap((s) => s.nodes!.map((n) => n.link?.to).filter(Boolean));
  expect(tos.length).toBe(2);
  expect(new Set(tos).size).toBe(2);
  for (const t of tos) expect(ids.has(t!)).toBe(true);
});

test("screens are added, copied, linked, moved and removed", async () => {
  const d = one("App");
  const r = await editProject(d, [
    { op: "screen_add", name: "Play", background: "#000000" }, { op: "add", type: "text", id: "hi", look: { text: "Hi" } },
    { op: "screen_add", copy: "Play", name: "Play again" }, { op: "link", id: "hi", back: true },
    { op: "link", id: "n1", to: "Play", how: "slide", over: "bottom", screen: "Screen 1" },
  ]);
  expect(flat(d).map((s) => s.name)).toEqual(["Screen 1", "Play", "Play again"]);
  expect(r.screen).toBe(flat(d)[0].id);
  expect(screen(d, "Play again").nodes![0].link).toEqual({ back: true });
  expect(screen(d, "Play").nodes![0].link).toBeUndefined();
  expect(outline(d, "Play").screen).toMatchObject({ name: "Play" });
  await editProject(d, [{ op: "screen_remove", screen: "Play" }]);
  expect(d.nodes![0].link).toBeUndefined();
  await expect(editProject(d, [{ op: "set", id: "n1", screen: "Nope" }])).rejects.toThrow(/no screen "Nope".*Screen 1/);
});

test("a change to a shared colour reaches every screen, and a single design stays plain", async () => {
  const d = await fromTemplate({ template: "church-sunday-service" }), id = Object.values(d.nodes!.find((n) => n.tokens?.fill)!.tokens!)[0];
  await editProject(d, [{ op: "screen_add", copy: "", name: "x" }]).catch(() => {});
  if (!d.screens) await editProject(d, [{ op: "screen_add", name: "x" }]);
  await editProject(d, [{ op: "screen_add", copy: d.board.id, name: "Copy" }]);
  await editProject(d, [{ op: "colour", id, value: "#123456" }], "Copy");
  for (const s of [d, screen(d, "Copy")]) expect(JSON.stringify(s.nodes)).toContain("#123456");
  const plain = one("Plain");
  await edit(plain, [{ op: "set", id: "n1", look: { text: "New" } }]);
  expect([plain.screens, plain.pages, plain.nodes![0].look.text]).toEqual([undefined, undefined, "New"]);
});
