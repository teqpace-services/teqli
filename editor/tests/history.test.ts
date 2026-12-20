import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join as path } from "node:path";
import { describe, expect, test } from "vitest";
import { bring, compare, mend, offers, summary } from "../src/lib/compare";
import { addVariant, makeComponent, placeInstance, resizeTo, rotateTo, setLook, settle, snapshot, unwrap, wrap } from "../src/lib/compose";
import { fromFiles, toFiles } from "../src/lib/folder";
import { commit, type Files, gitFolder, keep, type Objects, open, reach } from "../src/lib/git";
import { clone, createNode, type Doc, moveNodes, removeNodes, reorder, type TeqNode } from "../src/lib/model";
import { join, type Project, sharedOf, split } from "../src/lib/project";

const read = (p: string): Doc => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const designs = ["../../spec/compat/", "../../examples/"].flatMap((d) => readdirSync(new URL(d, import.meta.url)).filter((f) => f.endsWith(".json")).map((f) => d + f));
const shelf = (): Objects & { all: Map<string, Uint8Array> } => { const all = new Map<string, Uint8Array>(); return { all, has: async (id) => all.has(id), get: async (id) => all.get(id) ?? null, put: async (x) => { for (const [k, v] of x) all.set(k, v); } }; };
const tidy = (doc: Doc) => { const p = split(doc); for (const part of Object.values(p.parts)) { const d = { ...p.shared, ...part } as Doc; settle(d); p.shared = sharedOf(d); part.nodes = d.nodes; } return p; };

describe("kept with Git", () => {
  test.each(designs)("%s comes back as it was", async (f) => {
    const doc = join(split(read(f))), at = shelf();
    expect(fromFiles(await open(at, await keep(at, toFiles(doc))))).toEqual(doc);
  });

  test("Git itself can read it, and sees nothing wrong", async () => {
    const at = shelf(), doc = split(read("../../spec/compat/0.0.5-project.teq.json"));
    doc.shared.assets = { "a.b/c": { type: "image/png", data: "iVBORw0KGgo=" }, odd: { type: "image/png", data: "not base64!" } };
    const one = join(doc), tree = await keep(at, toFiles(one)), first = await commit(at, { tree, parents: [], message: "Sent to client", at: 1.7e12 });
    Object.values(doc.parts)[0].nodes!.push(createNode(one, "rect", { x: 0, y: 0, width: 10, height: 10 }));
    const second = await commit(at, { tree: await keep(at, toFiles(join(doc))), parents: [first], message: "Approved, “yes”", at: 1.7e12 + 60_000 });
    const dir = mkdtempSync(path(tmpdir(), "teqli-git-")), git = (...a: string[]) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" } });
    for (const { name, bytes } of await gitFolder(at, second, toFiles(join(doc)))) { mkdirSync(dirname(path(dir, name)), { recursive: true }); writeFileSync(path(dir, name), bytes); }
    expect(git("fsck", "--strict").trim()).toBe("");
    expect(git("log", "--format=%s").trim().split("\n")).toEqual(["Approved, “yes”", "Sent to client"]);
    expect(git("status", "--porcelain")).toBe("");
    expect(git("diff", "--stat", "HEAD~1").trim().split("\n")).toHaveLength(2);
    expect(git("rev-parse", "HEAD").trim()).toBe(second);
    const seen = new Set<string>();
    await reach(at, tree, seen);
    expect(seen.size).toBeGreaterThan(3);
  });

  test("a second version adds only what changed", async () => {
    const at = shelf(), p = split(read("../../spec/compat/0.0.5-project.teq.json"));
    await keep(at, toFiles(join(p)));
    const before = at.all.size;
    p.parts[p.home].nodes![0].look.x += 5;
    await keep(at, toFiles(join(p)));
    expect(at.all.size - before).toBe(3); // the screen, its folder and the project's
  });
});

/** What people do, on every design there is: the list of changes must be all of them. */
const tops = (d: Doc) => d.nodes!.filter((n) => !n.rig), DOINGS: [string, (d: Doc) => unknown, number?][] = [
  ["move one", (d) => moveNodes(d, [tops(d)[0].id], 14, -9), 1],
  ["turn one", (d) => rotateTo(d, tops(d).at(-1)!.id, 31), 1],
  ["resize one", (d) => { const n = tops(d).find((x) => x.type !== "text" && !x.instance && x.type !== "group") ?? tops(d)[0]; resizeTo(d, snapshot(d, n.id), { width: n.look.width * 1.5, height: n.look.height * 1.2 }); }],
  ["new words", (d) => setLook(d, d.nodes!.filter((n) => n.look.text).slice(0, 1).map((n) => n.id), { text: "Something much longer than before" })],
  ["new colour", (d) => { d.nodes![0].look.fill = "#123456"; delete d.nodes![0].tokens; }],
  ["add one", (d) => d.nodes!.push(createNode(d, "ellipse", { x: 5, y: 5, width: 40, height: 40 })), 1],
  ["take one out", (d) => removeNodes(d, [tops(d)[0].id])],
  ["to the front", (d) => reorder(d, [tops(d)[0].id], "top")],
  ["group two", (d) => wrap(d, tops(d).filter((n) => !n.component).slice(0, 2).map((n) => n.id), "group")],
  ["ungroup", (d) => { const g = d.nodes!.find((n) => n.type === "group" && !n.instance && !n.component && !n.rig); if (g) unwrap(d, g.id); }],
  ["make and place a component", (d) => { const n = tops(d).find((x) => !x.component && !x.instance && !x.mask); if (n) { makeComponent(d, n.id); const m = d.nodes!.find((x) => x.component)!; placeInstance(d, m, 300, 300); addVariant(d, m); } }],
  ["another background", (d) => { d.board.background = "#FEDCBA"; delete d.board.tokens; }, 1],
];
const doTo = (p: Project, f: (d: Doc) => unknown) => { const d = { ...clone(p.shared), ...clone(p.parts[p.home]) } as Doc; f(d); settle(d); return { ...clone(p), shared: sharedOf(d), parts: { ...clone(p.parts), [p.home]: { ...clone(p.parts[p.home]), board: d.board, nodes: d.nodes, inputs: d.inputs, timelines: d.timelines } } } as Project; };

describe.each(DOINGS)("%s", (_, f, count) => {
  test.each(designs.filter((x) => (read(x).nodes?.length ?? 0) > 1))("%s, there and back", (file) => {
    const a = tidy(read(file)), b = doTo(a, f), there = compare(a, b), back = compare(b, a);
    expect(compare(a, a)).toEqual([]);
    if (count && !tops({ ...a.parts[a.home] } as Doc).some((n) => n.rig)) expect(there.length, JSON.stringify(there.map((c) => [c.short, c.props]))).toBeLessThanOrEqual(count + 1);
    for (const [from, to, changes] of [[b, a, there], [a, b, back]] as const) {
      const p = clone(to);
      for (const c of changes) bring(p, from, c);
      const left = compare(tidy(join(mend(p))), from);
      expect(left.map((c) => [c.short, c.props, c.was, c.now]), "nothing left over").toEqual([]);
    }
  });
});

const layer = (id: string, x: number, more: Partial<TeqNode["look"]> = {}): TeqNode => ({ id, type: "rect", name: id, look: { x, y: 100, width: 80, height: 40, fill: "#1F6B4F", ...more } });
const base = (): Project => split({ format: "teq", formatVersion: "0.0.5", name: "Fernly", board: { id: "a", name: "Welcome", width: 390, height: 844, background: "#EDF3E4" }, inputs: [], nodes: [layer("Title", 100, { text: "Hello" }), layer("Button", 100), layer("Sun", 300)], pages: [{ id: "p", name: "Sign up", screens: ["a", "b"] }], screens: [{ board: { id: "b", name: "Code", width: 390, height: 844, x: 470, y: 0 }, inputs: [], nodes: [layer("Box", 50)] }] });
const node = (p: Project, id: string, s = "a") => p.parts[s].nodes!.find((n) => n.id === id)!;

describe("words for it", () => {
  test("says what was and what is now", () => {
    const a = base(), b = base();
    node(b, "Title").look.text = "Hello, plant person"; node(b, "Sun").look.fill = "#F6C350"; node(b, "Button").look.cornerRadius = 20; node(b, "Button").link = { to: "b" };
    expect(compare(a, b).map((c) => [c.name, c.was, c.now, c.short])).toEqual([
      ["Title", "“Hello”", "“Hello, plant person”", "New words in Title"], ["Button", "square corners, opens nothing", "round ends, opens Code", "Changed Button"], ["Sun", "dark green", "yellow", "New colour for Sun"],
    ]);
    expect(summary(compare(a, b))).toBe("New words in Title and 2 more");
  });
});

describe("a copy to try", () => {
  test("what was done in different places joins by itself", () => {
    const start = base(), mine = base(), copy = base();
    node(mine, "Sun").look.x = 250; node(mine, "Button").look.fill = "#000000";
    node(copy, "Title").look.text = "Your plants say hello"; node(copy, "Button").look.cornerRadius = 20; copy.parts.a.board.background = "#FFF3DC"; copy.parts.a.nodes!.push(layer("New", 200));
    const all = offers(start, mine, copy);
    expect(all.map((o) => [o.change.name, o.clash])).toEqual([["Title", false], ["Button", false], ["New", false], ["Background", false]]);
    for (const o of all) bring(mine, copy, o.change);
    expect(node(mine, "Button").look).toMatchObject({ fill: "#000000", cornerRadius: 20 });
    expect(node(mine, "Sun").look.x).toBe(250);
    expect(mine.parts.a.board.background).toBe("#FFF3DC");
    expect(offers(start, mine, copy)).toEqual([]);
  });
  test("the same thing changed twice is a choice", () => {
    const start = base(), mine = base(), copy = base();
    node(mine, "Button").look.fill = "#000000"; node(copy, "Button").look.fill = "#FF0000"; node(copy, "Button").look.width = 120;
    removeNodes(mine.parts.a as Doc, ["Sun"]); node(copy, "Sun").look.fill = "#FFFF00";
    const all = offers(start, mine, copy);
    expect(all.map((o) => [o.change.name, o.change.now, o.clash])).toEqual([["Button", "120 × 40", false], ["Button", "red", true], ["Sun", "yellow", true]]);
    bring(mine, copy, all[2].change);
    expect(node(mine, "Sun").look.fill).toBe("#FFFF00");
  });
  test("a screen taken out here and worked on there, and the other way round", () => {
    const start = base(), mine = base(), copy = base();
    delete mine.parts.b; mine.pages = [{ id: "p", name: "Sign up", screens: ["a"] }]; node(copy, "Box", "b").look.x = 99;
    const [o, ...rest] = offers(start, mine, copy);
    expect([o.change.what, o.clash, rest.length]).toEqual(["screen", true, 0]);
    bring(mine, copy, o.change);
    expect(mine.pages[0].screens).toEqual(["a", "b"]);
    const gone = base(); delete gone.parts.b; gone.pages = [{ id: "p", name: "Sign up", screens: ["a"] }];
    expect(offers(start, copy, gone).map((x) => [x.change.kind, x.clash])).toEqual([["removed", true]]);
  });
  test("what comes out never points at something that isn't there", () => {
    const start = base(), copy = base(), mine = base();
    copy.parts.c = { board: { id: "c", name: "Pick", width: 390, height: 844, x: 480, y: 0 }, nodes: [], inputs: [] }; copy.pages[0].screens.push("c");
    node(copy, "Button").link = { to: "c" };
    const link = offers(start, mine, copy).find((o) => o.change.name === "Button")!;
    bring(mine, copy, link.change); mend(mine);
    expect(node(mine, "Button").link).toBeUndefined();
    const screen = offers(start, mine, copy).find((o) => o.change.what === "screen")!;
    bring(mine, copy, screen.change);
    expect(mine.parts.c.board.x).toBeGreaterThan(800);
  });
});
export type { Files };
