import { describe, expect, it } from "vitest";
import { makeComponent, placeInstance, setLook, settle } from "../src/lib/compose";
import { asLibrary, behind, bring, update } from "../src/lib/library";
import { blankDoc, clone, type Doc, find } from "../src/lib/model";
import { pack, unpack } from "../src/lib/share";

const source = () => {
  const d: Doc = { ...blankDoc(), name: "Buttons" };
  d.tokens = [{ id: "main", name: "Main", type: "color", value: "#FF0000" }, { id: "spare", name: "Spare", type: "color", value: "#00FF00" }];
  d.timelines = [{ id: "shake", duration: 1 }, { id: "other", duration: 1 }];
  d.nodes = [
    { id: "bg", type: "rect", name: "Stray", look: { x: 5, y: 5, width: 9, height: 9 } },
    { id: "b", type: "rect", name: "Button", look: { x: 100, y: 100, width: 80, height: 30, fill: "#FF0000" }, tokens: { fill: "main" }, tracks: [{ timeline: "shake", property: "x", keys: [{ t: 0, v: 0 }, { t: 1, v: 4 }] }], behavior: { rules: [{ when: { press: true }, then: [{ play: "shake" }] }] } },
    { id: "t", type: "text", look: { x: 100, y: 100, width: 60, height: 20, text: "Pay", fontSize: 14 }, rig: { parent: "b" } },
  ];
  const main = makeComponent(d, "b"); settle(d);
  return [d, main] as const;
};

describe("libraries", () => {
  it("keeps only components and what they need", () => {
    const lib = asLibrary(source()[0], 1);
    expect(lib.doc.nodes!.map((n) => n.id)).toEqual([expect.any(String), "b", "t"]);
    expect([lib.doc.tokens!.map((t) => t.id), lib.doc.timelines!.map((t) => t.id)]).toEqual([["main"], ["shake"]]);
    expect(() => asLibrary(blankDoc())).toThrow("no components");
  });
  it("brings one into another design, which then follows it", () => {
    const [src, of] = source(), one = asLibrary(src, 1), here = { ...blankDoc(), tokens: [{ id: "main", name: "Main", type: "color" as const, value: "#0000FF" }] } as Doc;
    const main = bring(here, one, of, 300, 200); settle(here);
    expect(find(here, main)!.look).toMatchObject({ x: 300, y: 200 });
    const button = here.nodes!.find((n) => n.name === "Button")!;
    expect(button.look.fill).toBe("#0000FF");
    expect(here.timelines![0].id).toBe(button.tracks![0].timeline);
    const copy = placeInstance(here, find(here, main)!, 400, 400); settle(here);
    const label = here.nodes!.find((n) => n.look.text && n.id.startsWith(`${copy}.`))!;
    setLook(here, [label.id], { text: "Send" }); settle(here);
    expect(behind(here, one)).toHaveLength(0);

    src.library = one.id; find(src, "b")!.look.width = 120; find(src, "b")!.behavior!.rules = []; settle(src);
    const two = asLibrary(clone(src), 2);
    expect(two.id).toBe(one.id);
    expect(behind(here, two).map((n) => n.id)).toEqual([main]);
    update(here, two);
    expect(find(here, main)!.look).toMatchObject({ x: 300, y: 200, width: 120 });
    expect(find(here, copy)!.look).toMatchObject({ x: 400, y: 400, width: 120 });
    expect(here.nodes!.find((n) => n.id === label.id)!.look.text).toBe("Send");
    expect(behind(here, two)).toHaveLength(0);
    expect(new Set(here.nodes!.map((n) => n.id)).size).toBe(here.nodes!.length);
  });
});

it("a link holds the whole design", async () => {
  const [d] = source(), s = await pack(d);
  expect(s).toMatch(/^[\w-]+$/);
  expect(JSON.parse(await unpack(s)).nodes).toEqual(d.nodes);
});
