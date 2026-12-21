import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALIVE, canStagger, canWrite, enliven, lifeName } from "../src/lib/alive";
import {
  align, blankDoc, boxOf, copyNodes, createNode, type Doc, makeFace, moveNodes, possibleParents, PRESETS,
  readableOn, removeInput, removeNodes, renameInput, reorder, resized, sliders, snap, withParts,
} from "../src/lib/model";

function mascot() {
  const doc = blankDoc();
  const body = createNode(doc, "ellipse", { x: 100, y: 100, width: 200, height: 160 });
  doc.nodes!.push(body, ...makeFace(body));
  return { doc, body };
}

describe("attached parts", () => {
  it("move, copy and delete with their parent", () => {
    const { doc, body } = mascot();
    expect(withParts(doc, [body.id])).toHaveLength(5);
    const before = doc.nodes!.map((n) => n.look.x);
    moveNodes(doc, [body.id, doc.nodes![1].id], 10, 0);
    expect(doc.nodes!.map((n) => n.look.x)).toEqual(before.map((x) => x + 10));
    const copy = copyNodes(doc.nodes!, 20);
    const ids = new Set(copy.map((n) => n.id));
    expect(ids.size).toBe(5);
    for (const n of copy) if (n.rig) expect(ids.has(n.rig.parent)).toBe(true);
    removeNodes(doc, [body.id]);
    expect(doc.nodes).toHaveLength(0);
  });
  it("can't be attached in a loop", () => {
    const { doc, body } = mascot();
    expect(possibleParents(doc, body.id)).toHaveLength(0);
    expect(possibleParents(doc, doc.nodes![3].id).map((n) => n.id)).toContain(body.id);
  });
  it("align once, not once per parent", () => {
    const { doc, body } = mascot();
    const gap = doc.nodes![1].look.x - body.look.x;
    align(doc, [body.id], "left");
    expect(boxOf(body).x).toBe(0);
    expect(doc.nodes![1].look.x - body.look.x).toBe(gap);
  });
});

describe("geometry", () => {
  const look = { x: 100, y: 100, width: 80, height: 40 };
  it("keeps the opposite corner still", () => {
    const r = resized(look, 1, 1, 20, 10, false);
    expect(r).toEqual({ width: 100, height: 50, x: 110, y: 105 });
    const turned = resized({ ...look, rotation: 90 }, 1, 0, 0, 20, false);
    expect(turned.width).toBe(100);
    expect(turned.x).toBeCloseTo(100);
    expect(turned.y).toBeCloseTo(110);
  });
  it("keeps the ratio and never collapses", () => {
    expect(resized(look, 1, 1, 80, 0, true)).toMatchObject({ width: 160, height: 80 });
    expect(resized(look, 1, 1, -500, -500, false)).toMatchObject({ width: 1, height: 1 });
  });
  it("snaps to the nearest line only within reach", () => {
    const board = { x: 0, y: 0, width: 800, height: 560 };
    expect(snap({ x: 3, y: 100, width: 50, height: 50 }, [board], 5)).toMatchObject({ dx: -3, dy: 0, guideX: 0, guideY: null });
  });
});

it("reorders without jumping over other selected nodes", () => {
  const doc = blankDoc();
  for (const c of "abcd") doc.nodes!.push({ ...createNode(doc, "rect", { x: 0, y: 0, width: 9, height: 9 }), id: c });
  const order = () => doc.nodes!.map((n) => n.id).join("");
  reorder(doc, ["a", "b"], "up"); expect(order()).toBe("cabd");
  reorder(doc, ["a", "b"], "down"); expect(order()).toBe("abcd");
  reorder(doc, ["a", "b"], "down"); expect(order()).toBe("abcd");
  reorder(doc, ["c", "d"], "up"); expect(order()).toBe("abcd");
  reorder(doc, ["a"], "top"); expect(order()).toBe("bcda");
});

it("renames and removes inputs in rules", () => {
  const doc: Doc = JSON.parse(readFileSync("../examples/shy-delete.teq.json", "utf8"));
  expect(renameInput(doc, "confirmed", "ok")).toBe(true);
  expect(JSON.stringify(doc)).not.toContain("confirmed");
  expect(renameInput(doc, "ok", "")).toBe(false);
  removeInput(doc, "ok");
  expect(doc.nodes![1].behavior!.rules).toHaveLength(1);
});

it("uses the same personality presets as the core", () => {
  const rust = readFileSync("../core/src/personality.rs", "utf8");
  for (const [name, p] of Object.entries(PRESETS)) {
    const m = rust.match(new RegExp(`"${name}",?\\s*Personality::new\\(([^)]+)\\)`));
    expect(m, name).toBeTruthy();
    expect(m![1].split(",").map(Number).slice(0, 5)).toEqual(Object.values(p));
  }
  expect(sliders({ preset: "shy", calm: 1 })).toMatchObject({ shyness: 0.9, calm: 1 });
  for (const a of ALIVE) if (a.behavior) expect(PRESETS).toHaveProperty(a.behavior().personality!.preset!);
});

it("picks a label colour that can be read", () => {
  expect(["#BC2229", "#2E7D5B", "#FFFFFF", "#FFD84D"].map(readableOn)).toEqual(["#FFFFFF", "#FFFFFF", "#011B33", "#011B33"]);
});

it("knows what to call the way a layer lives", () => {
  // "One by one" lives in the rows, not in the layer that holds them.
  for (const a of ALIVE.filter((x) => !x.parts)) {
    const doc = blankDoc(), n = createNode(doc, "rect", { x: 0, y: 0, width: 100, height: 40 });
    doc.nodes = [n];
    expect(lifeName(n)).toBe("");
    enliven(doc, n.id, a);
    expect(lifeName(n)).toBe(a.name);
  }
});

it("writes words in a letter or a word at a time, taking as long as they need", () => {
  const doc = blankDoc(), n = createNode(doc, "text", { x: 0, y: 0, width: 300, height: 40 });
  n.look.text = "Plants that forgive a missed week";
  doc.nodes = [n];
  enliven(doc, n.id, ALIVE.find((a) => a.id === "write-in")!);
  expect(n.tracks?.map((t) => [t.property, t.keys.map((k) => k.v)])).toEqual([["write", [0, 1]]]);
  // 28 letters, a little under 0.05 seconds each.
  expect(doc.timelines?.find((t) => t.id === n.tracks![0].timeline)).toMatchObject({ duration: 1.26, autoplay: true });
  expect(n.look.writeBy).toBeUndefined();
  enliven(doc, n.id, ALIVE.find((a) => a.id === "word-by-word")!);
  expect(n.look.writeBy).toBe("words");
  expect(lifeName(n)).toBe("Word by word");
  expect(doc.timelines?.find((t) => t.id === n.tracks![0].timeline)?.duration).toBe(0.96);
  // A shape has no words to write.
  expect(canWrite(n)).toBe(true);
  expect(canWrite(createNode(doc, "rect", { x: 0, y: 0, width: 10, height: 10 }))).toBe(false);
});

it("brings a list's rows in one after another, from the top", () => {
  const doc = blankDoc(), list = createNode(doc, "group", { x: 100, y: 100, width: 200, height: 150 });
  const rows = [2, 0, 1].map((r) => ({ ...createNode(doc, "rect", { x: 100, y: 50 + r * 50, width: 200, height: 40 }), rig: { parent: list.id } }));
  doc.nodes = [list, ...rows];
  expect(canStagger(doc, list)).toBe(true);
  expect(canStagger(doc, rows[0])).toBe(false);
  enliven(doc, list.id, ALIVE.find((a) => a.id === "one-by-one")!);
  expect(list.tracks).toBeUndefined();
  // The top row starts at once, the next a moment later, and so on.
  const wait = (n: typeof rows[0]) => doc.timelines!.find((t) => t.id === n.tracks![0].timeline)!.duration;
  const [top, middle, bottom] = [rows[1], rows[2], rows[0]];
  expect(lifeName(top)).toBe("Slide up");
  expect(wait(top)).toBeLessThan(wait(middle));
  expect(wait(middle)).toBeLessThan(wait(bottom));
});

it("keeps a movement made by hand when the life changes", () => {
  const doc = blankDoc(), n = createNode(doc, "rect", { x: 0, y: 0, width: 100, height: 40 });
  doc.nodes = [n];
  doc.timelines = [{ id: "intro", duration: 1 }];
  n.tracks = [{ timeline: "intro", property: "x", keys: [{ t: 0, v: 0 }, { t: 1, v: 50 }] }];
  enliven(doc, n.id, ALIVE.find((a) => a.id === "floating")!);
  enliven(doc, n.id, ALIVE.find((a) => a.id === "bouncy")!);
  expect(n.tracks!.map((t) => t.timeline)).toEqual(["intro"]);
  expect(doc.timelines.map((t) => t.id)).toEqual(["intro"]);
  expect(lifeName(n)).toBe("Bouncy");
});
