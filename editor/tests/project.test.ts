import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { blankDoc, type Doc, type TeqNode } from "../src/lib/model";
import { tidy } from "../src/lib/files";
import { GAP, join, placeBeside, screenOf, split, troubles, unlink } from "../src/lib/project";

const read = (path: string): Doc => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const button = (id: string, text: string, link?: TeqNode["link"]): TeqNode => ({ id, type: "rect", look: { x: 100, y: 100, width: 160, height: 48, fill: "#1F6B4F", text }, ...(link && { link }) });
const screen = (id: string, name: string, nodes: TeqNode[] = []) => ({ ...blankDoc(390, 844, "app"), board: { id, name, type: "app", width: 390, height: 844 }, nodes });

describe("old designs", () => {
  const files = [...readdirSync(new URL("../../spec/compat/", import.meta.url)).map((f) => `../../spec/compat/${f}`), ...readdirSync(new URL("../../examples/", import.meta.url)).filter((f) => f.endsWith(".json")).map((f) => `../../examples/${f}`)];
  test.each(files.filter((f) => !read(f).screens))("%s is one page with one screen, and is saved as it was", (f) => {
    const doc = read(f), p = split(doc);
    expect(p.pages).toEqual([{ id: "p_1", name: "Page 1", screens: [doc.board.id] }]);
    expect(p.home).toBe(doc.board.id);
    expect(join(p)).toEqual({ inputs: [], nodes: [], ...doc });
  });
});

test("a project survives being saved and opened", () => {
  const doc: Doc = { ...screen("a", "Welcome", [button("x", "Start", { to: "b" })]), tokens: [{ id: "t", name: "Main", type: "color", value: "#112233" }], pages: [{ id: "p", name: "Sign up", screens: ["b", "a"] }, { id: "q", name: "Home", screens: ["c"] }], screens: [screen("b", "Email"), screen("c", "Home")].map(({ board, nodes }) => ({ board, nodes })) };
  const p = split(doc), again = split(join(p));
  expect(again).toEqual(p);
  expect(p.pages.map((x) => x.screens)).toEqual([["b", "a"], ["c"]]);
  expect(p.home).toBe("a");
  expect(join(p).tokens).toEqual(doc.tokens);
  expect(screenOf(join(p), 1)).toMatchObject({ board: { id: "b" }, tokens: doc.tokens });
});

test("a muddled file still opens, with every screen somewhere and none twice", () => {
  const doc = { ...screen("a", ""), pages: [{ id: "p", name: "", screens: ["a", "gone", "a"] }, { id: "p", name: "Two", screens: ["a"] }], screens: [{ board: { id: "a", width: 10, height: 10 } }, { board: { id: "c", width: 10, height: 10 } }, null] } as unknown as Doc;
  const p = split(doc), placed = p.pages.flatMap((x) => x.screens);
  expect(placed.length).toBe(3);
  expect(new Set(placed).size).toBe(3);
  expect(Object.keys(p.parts).sort()).toEqual([...placed].sort());
  const names = placed.map((id) => p.parts[id].board.name);
  expect(new Set(names).size).toBe(3);
  const xs = placed.map((id) => p.parts[id].board.x!);
  expect(new Set(xs).size).toBe(3);
});

test("a picture used on another screen is kept when saving", () => {
  const doc: Doc = { ...screen("a", "A"), assets: { used: { type: "image/png", data: "AA==" }, not: { type: "image/png", data: "AA==" } }, screens: [{ board: screen("b", "B").board, nodes: [{ id: "i", type: "image", look: { x: 0, y: 0, width: 1, height: 1, image: "used" } }] }] };
  expect(Object.keys(tidy(doc).assets!)).toEqual(["used"]);
});

test("a new screen never lands on another", () => {
  const size = { width: 390, height: 844 }, a = { x: 0, y: 0, ...size }, b = { x: 470, y: 0, ...size }, low = { x: 2000, y: 1200, ...size };
  expect(placeBeside(a, [a, b, low], size)).toEqual({ x: 470 + 390 + GAP, y: 0 });
});

test("what would trip someone up", () => {
  const p = { home: "a", pages: [{ id: "p", name: "P", screens: ["a", "b", "c"] }], parts: { a: screen("a", "Welcome", [button("1", "Start", { to: "b" }), button("2", "Help")]), b: screen("b", "Code"), c: screen("c", "Lost") } };
  expect(troubles(p).map((t) => [t.kind, t.screen, t.text])).toEqual([["dead", "a", "“Help” does nothing yet."], ["stuck", "b", "Code has no way out."], ["lost", "c", "Nothing leads to Lost."]]);
  // Nothing is said about screens that were never meant to be walked through.
  p.parts.a.nodes = [button("2", "Help")];
  expect(troubles(p)).toEqual([]);
});

test("links to a screen that goes are taken away", () => {
  const a = screen("a", "A", [button("1", "Go", { to: "b" }), button("2", "Back", { back: true })]);
  expect(unlink(a, new Set(["b"])).nodes!.map((n) => n.link)).toEqual([undefined, { back: true }]);
  expect(unlink(a, new Set(["z"]))).toBe(a);
});

test("a screen that opens over another has a way out, unless it stays until it is answered", () => {
  const with_ = (link: object) => ({ home: "a", pages: [{ id: "p", name: "P", screens: ["a", "b"] }], parts: { a: screen("a", "Welcome", [button("1", "Start", { to: "b", ...link } as never)]), b: screen("b", "Menu") } });
  expect(troubles(with_({ over: "bottom" }))).toEqual([]);
  expect(troubles(with_({ over: "bottom", stay: true })).map((t) => t.kind)).toEqual(["stuck"]);
});
