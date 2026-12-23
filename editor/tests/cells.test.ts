import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { apply, type Cells, diff, docFrom, fromCells, joinOrder, patched, quiet, rebase, toCells } from "../src/lib/cells";
import { clone, type Doc } from "../src/lib/model";
import { join, split } from "../src/lib/project";
import { anApp, aWebsite } from "../src/lib/starters";

const examples = readdirSync("../examples").filter((f) => f.endsWith(".teq.json")).map((f) => [f, JSON.parse(readFileSync(`../examples/${f}`, "utf8")) as Doc] as const);
const box = (id: string, x = 0, more = {}) => ({ id, type: "rect" as const, look: { x, y: 0, width: 10, height: 10, fill: "#00ff00" }, ...more });
const doc = (...nodes: Doc["nodes"] & {}): Doc => ({ teq: "0", board: { id: "b", type: "animated", width: 100, height: 100 }, nodes, inputs: [] }) as unknown as Doc;
/** Both work from the same start; what comes out when mine lands on top of theirs. */
function together(start: Doc, mine: (d: Doc) => void, theirs: (d: Doc) => void) {
  const base = toCells(start), a = clone(start), b = clone(start);
  mine(a); theirs(b);
  const t = diff(base, toCells(b)), r = rebase(base, diff(base, toCells(a)), t);
  return { doc: docFrom(patched(patched(base, t), r.mine))!, clashes: r.clashes };
}

describe("a design as small values", () => {
  test.each([...examples, ["an app", anApp()] as const, ["a website", aWebsite()] as const])("%s comes back the same", (_, d) => {
    expect(docFrom(toCells(d))).toEqual(join(split(d)));
  });
  test("odd names of things don't matter", () => {
    const d = doc(box("a/b#c%", 1), box("é /x", 2));
    expect(docFrom(toCells(d))).toEqual(join(split(d)));
  });
  test("one small change is one small value", () => {
    const d = doc(box("a"), box("b")), e = clone(d);
    e.nodes![1].look.fill = "#ff0000";
    expect([...diff(toCells(d), toCells(e))]).toEqual([["n/b/b/look.fill", '"#ff0000"']]);
  });
  test("only the layers that changed are new", () => {
    const p = split(doc(box("a"), box("b"))), [a, b] = p.parts.b.nodes!;
    apply(p, [["n/b/b/look.x", "5"]]);
    expect(p.parts.b.nodes![0]).toBe(a);
    expect(p.parts.b.nodes![1]).not.toBe(b);
  });
  test("from any project to any other", () => {
    const all = [...examples.map(([, d]) => d), anApp(), aWebsite()];
    for (let i = 0; i < all.length; i++) {
      const a = all[i], b = all[(i + 7) % all.length], p = split(a);
      apply(p, diff(toCells(a), toCells(b)));
      expect(toCells(p)).toEqual(toCells(b));
    }
  });
  test("nothing whole gives nothing", () => { expect(fromCells(new Map() as Cells)).toBe(null); expect(fromCells(new Map([["n/b/a/look.x", "1"]]))).toBe(null); });
});

describe("two people at once", () => {
  test("different things about the same layer both stay", () => {
    const r = together(doc(box("a")), (d) => { d.nodes![0].look.x = 5; }, (d) => { d.nodes![0].look.fill = "#0000ff"; });
    expect(r.clashes).toEqual([]);
    expect(r.doc.nodes![0].look).toMatchObject({ x: 5, fill: "#0000ff" });
  });
  test("both add a layer", () => {
    const r = together(doc(box("a"), box("b")), (d) => { d.nodes!.splice(1, 0, box("m")); }, (d) => { d.nodes!.push(box("t")); });
    expect(r.clashes).toEqual([]);
    expect(r.doc.nodes!.map((n) => n.id)).toEqual(["a", "m", "b", "t"]);
  });
  test("the same thing, differently: mine, and it is told", () => {
    const r = together(doc(box("a")), (d) => { d.nodes![0].look.fill = "#111111"; }, (d) => { d.nodes![0].look.fill = "#222222"; });
    expect(r.clashes).toEqual([{ id: "n/b/a", screen: "b", node: "a", keys: ["n/b/a/look.fill"] }]);
    expect(r.doc.nodes![0].look.fill).toBe("#111111");
  });
  test("the same thing, the same way, is no clash", () => {
    const f = (d: Doc) => { d.nodes![0].look.fill = "#111111"; };
    expect(together(doc(box("a")), f, f).clashes).toEqual([]);
  });
  test("they took it away while I changed it: whole again, and told", () => {
    const r = together(doc(box("a"), box("b")), (d) => { d.nodes![0].look.x = 9; }, (d) => { d.nodes!.shift(); });
    expect(r.clashes.map((c) => c.node)).toEqual(["a"]);
    expect(r.doc.nodes!.find((n) => n.id === "a")).toEqual(box("a", 9));
  });
  test("I took it away while they changed it: away, and told", () => {
    const r = together(doc(box("a"), box("b")), (d) => { d.nodes!.shift(); }, (d) => { d.nodes![0].look.x = 9; });
    expect(r.clashes.map((c) => c.node)).toEqual(["a"]);
    expect(r.doc.nodes!.map((n) => n.id)).toEqual(["b"]);
  });
  test("both take away the same one", () => {
    const f = (d: Doc) => { d.nodes!.shift(); }, r = together(doc(box("a"), box("b")), f, f);
    expect(r.clashes).toEqual([]);
    expect(r.doc.nodes!.map((n) => n.id)).toEqual(["b"]);
  });
  test("both add a screen", () => {
    const add = (id: string) => (d: Doc) => { const p = split(d); p.parts[id] = { board: { id, type: "app", width: 50, height: 50, name: id } as Doc["board"], nodes: [], inputs: [] }; p.pages[0].screens.push(id); Object.assign(d, join(p)); };
    const r = together(anApp(), add("mine"), add("theirs"));
    expect(r.clashes).toEqual([]);
    expect(split(r.doc).pages[0].screens.slice(-2).sort()).toEqual(["mine", "theirs"]);
  });
});

test("lists that grew apart", () => {
  expect(joinOrder(["a", "b", "c"], ["c", "a", "b"], ["a", "b", "c", "d"])).toEqual(["c", "d", "a", "b"]);
  expect(joinOrder(["a", "b", "c"], ["a", "c"], ["a", "b", "c", "d"])).toEqual(["a", "c", "d"]);
  expect(joinOrder([], ["m"], ["t"]).sort()).toEqual(["m", "t"]);
});
test("a hair's difference in measured words is nobody's change", () => {
  const was = toCells(doc({ id: "t", type: "text", look: { x: 5, y: 5, width: 40.31, height: 12, text: "Hi" } }));
  expect([...quiet(new Map([["n/b/t/look.width", "40.9"]]), was)]).toEqual([]);
  expect([...quiet(new Map([["n/b/t/look.x", "6"]]), was)]).toHaveLength(1);
  expect([...quiet(new Map([["n/b/t/look.width", "41"], ["n/b/t/look.text", '"Ho"']]), was)]).toHaveLength(2);
});

test("the file's version goes along with a change, never alone and never back", () => {
  const was: Cells = new Map([["s/formatVersion", '"0.0.9"'], ["s/name", '"A"']]);
  expect([...quiet(new Map([["s/formatVersion", '"0.0.10"']]), was)]).toEqual([]);
  expect([...quiet(new Map([["s/formatVersion", '"0.0.10"'], ["s/name", '"B"']]), was).keys()]).toEqual(["s/formatVersion", "s/name"]);
  expect([...quiet(new Map([["s/formatVersion", '"0.0.8"'], ["s/name", '"B"']]), was).keys()]).toEqual(["s/name"]);
});
