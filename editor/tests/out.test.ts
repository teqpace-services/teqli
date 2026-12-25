import { describe, expect, it } from "vitest";
import { blankDoc, createNode, type Doc } from "../src/lib/model";
import { another, clear, nameOf, only, reach, timesOf } from "../src/lib/out";

function two(): { doc: Doc; a: string; b: string } {
  const doc = blankDoc(400, 300), a = createNode(doc, "rect", { x: 50, y: 40, width: 100, height: 60 }), b = createNode(doc, "ellipse", { x: 200, y: 100, width: 40, height: 40 });
  doc.nodes!.push(a, b);
  return { doc, a: a.id, b: b.id };
}

describe("exporting what is picked", () => {
  it("makes a board just as big as the layer, with nothing behind it", () => {
    const { doc, a } = two(), out = only(doc, [a]);
    expect([out.board.width, out.board.height, out.board.background, out.nodes!.length]).toEqual([100, 60, undefined, 1]);
    expect([out.nodes![0].look.x, out.nodes![0].look.y]).toEqual([50, 30]);
    expect(doc.nodes![0].look.x).toBe(100); // the design itself is left alone
  });
  it("takes several together, as they are placed", () => {
    const { doc, a, b } = two(), out = only(doc, [a, b]);
    expect([out.board.width, out.board.height]).toEqual([190, 100]);
  });
  it("leaves room for outlines, shadows and turning", () => {
    const { doc, a } = two(), n = doc.nodes![0];
    n.look.stroke = "#000000"; n.look.strokeWidth = 10;
    expect(only(doc, [a]).board.width).toBe(110);
    n.look.shadow = { x: 0, y: 20, blur: 10, color: "#000000" };
    expect(reach(n).height).toBeGreaterThan(90);
    delete n.look.shadow; delete n.look.stroke; n.look.rotation = 90;
    expect([only(doc, [a]).board.width, only(doc, [a]).board.height]).toEqual([60, 100]);
  });
  it("a frame that cuts its parts is as big as the frame", () => {
    const { doc, a, b } = two(), [f, n] = doc.nodes!;
    f.type = "frame"; f.clip = true; n.rig = { parent: a };
    expect(only(doc, [a]).board.width).toBe(100);
    expect(only(doc, [b]).nodes![0].rig).toBeUndefined();
  });
  it("brings what cuts a layer along", () => {
    const { doc, a, b } = two();
    doc.nodes![0].mask = b;
    expect(only(doc, [a]).nodes!.map((n) => n.id).sort()).toEqual([a, b].sort());
  });
  it("says so when there is nothing to see", () => {
    const { doc, a } = two();
    doc.nodes![0].look.opacity = 0;
    expect(() => only(doc, [a])).toThrow(/nothing to see/);
  });
  it("sizes, endings and names", () => {
    const box = { width: 200, height: 100 };
    expect([timesOf({ kind: "png" }, box), timesOf({ kind: "png", size: 3 }, box), timesOf({ kind: "png", size: { width: 50 } }, box), timesOf({ kind: "png", size: { height: 50 } }, box)]).toEqual([1, 3, 0.25, 0.5]);
    expect(another()).toEqual({ kind: "png", size: 1 });
    expect(another([{ kind: "webp", size: 1 }])).toEqual({ kind: "webp", size: 2, end: "@2x" });
    expect([nameOf("icons/home"), nameOf("../../etc/passwd"), nameOf("Ẹ káàbọ̀: 1"), nameOf(" / ")]).toEqual(["icons/home", "etc/passwd", "Ẹ káàbọ̀- 1", "design"]);
    expect(clear(two().doc).board.background).toBeUndefined();
  });
});
