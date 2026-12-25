import { describe, expect, it } from "vitest";
import { gaps, layerCode, valuesOf, WAYS } from "../src/lib/inspect";
import type { Doc, TeqNode } from "../src/lib/model";

const card: TeqNode = { id: "c", type: "rect", name: "Card", look: { x: 100, y: 60, width: 100, height: 40, fill: "#BC2229", cornerRadius: 8, stroke: "#000000", strokeWidth: 2, shadow: { x: 0, y: 4, blur: 6, color: "#00000033" } }, tokens: { fill: "t1" } };
const words: TeqNode = { id: "w", type: "text", name: "Title", look: { x: 100, y: 20, width: 80, height: 20, text: 'Pay "$5"', fontSize: 16, fontWeight: 700, textColor: "#112233", align: "left" } };
const doc: Doc = { format: "teq", formatVersion: "0.0.7", board: { id: "b", width: 200, height: 200 }, tokens: [{ id: "t1", name: "Main colour", type: "color", value: "#BC2229" }], nodes: [card, words] };

describe("inspect", () => {
  it("says a layer's values with the shared name", () => {
    const all = valuesOf(doc, card).flatMap((v) => v.list);
    expect(all.find((v) => v.label === "Fill")).toMatchObject({ value: "#BC2229", token: "Main colour" });
    expect(all.find((v) => v.label === "Left")!.value).toBe("50");
    expect(all.find((v) => v.label === "Shadow")!.value).toBe("0 4 12 #00000033"); // the softness as CSS counts it
  });
  it("writes CSS in px and rem", () => {
    const css = layerCode(doc, card, "css");
    for (const line of ["left: 50px;", "width: 100px;", "background: var(--main-colour, #BC2229);", "border-radius: 8px;", "outline: 2px solid #000000;", "outline-offset: -1px;", "box-shadow: 0 4px 12px #00000033;"]) expect(css).toContain(line);
    expect(layerCode(doc, card, "css", "rem")).toContain("width: 6.25rem;");
    expect(layerCode(doc, words, "css")).toContain("color: #112233;");
  });
  it("turns a gradient the way each one counts", () => {
    const g: TeqNode = { ...card, look: { ...card.look, gradient: { type: "linear", angle: 90, stops: [{ at: 0, color: "#FF0000" }, { at: 1, color: "#0000FF" }] } } };
    expect(layerCode(doc, g, "css")).toContain("linear-gradient(180deg, #FF0000 0%, #0000FF 100%)");
    expect(layerCode(doc, g, "swiftui")).toContain("startPoint: UnitPoint(x: 0.5, y: 0), endPoint: UnitPoint(x: 0.5, y: 1)");
    expect(layerCode(doc, g, "flutter")).toContain("begin: Alignment(0, -1), end: Alignment(0, 1)");
    expect(layerCode(doc, g, "compose")).toContain("verticalGradient(0f to Color(0xFFFF0000)");
  });
  it("keeps quotes and dollar signs safe, and brackets even", () => {
    expect(layerCode(doc, words, "swiftui")).toContain('Text("Pay \\"$5\\"")');
    expect(layerCode(doc, words, "flutter")).toContain('"Pay \\"\\$5\\""');
    expect(layerCode(doc, words, "compose")).toContain('"Pay \\"\\$5\\""');
    for (const [way] of WAYS) for (const n of [card, words]) { const c = layerCode(doc, n, way); expect(c.split("(").length, way).toBe(c.split(")").length); expect(c).not.toMatch(/undefined|NaN/); }
  });
  it("says every corner, fill, line and shadow", () => {
    const n: TeqNode = { id: "m", type: "rect", look: { x: 50, y: 50, width: 100, height: 40, fill: "#FF0000", corners: [20, 0, 8, 4], fills: [{ color: "#0000FF", opacity: 0.5 }], stroke: "#000000", strokeWidth: 4, strokeAlign: "inside", shadow: { x: 0, y: 2, blur: 4, color: "#00000080" }, shadows: [{ x: 0, y: 1, blur: 2, color: "#000000", spread: 2, inner: true }] } };
    const css = layerCode(doc, n, "css");
    for (const line of ["border-radius: 20px 0 8px 4px;", "background: linear-gradient(#0000FF80, #0000FF80), #FF0000;", "outline-offset: -4px;", "box-shadow: inset 0 1px 4px 2px #000000, 0 2px 8px #00000080;"]) expect(css).toContain(line);
    expect(layerCode(doc, n, "swiftui")).toContain("UnevenRoundedRectangle(topLeadingRadius: 20, bottomLeadingRadius: 4, bottomTrailingRadius: 8, topTrailingRadius: 0)");
    expect(layerCode(doc, n, "swiftui")).toContain(".strokeBorder(");
    expect(layerCode(doc, n, "compose")).toContain(".innerShadow(");
    expect(layerCode(doc, n, "flutter")).toContain("strokeAlign: BorderSide.strokeAlignInside");
    expect(layerCode(doc, n, "flutter")).toContain("// Not in this code: fills on top of the first, inner shadows.");
    for (const [way] of WAYS) { const c = layerCode(doc, n, way); expect(c.split("(").length, way).toBe(c.split(")").length); expect(c).not.toMatch(/undefined|NaN/); }
    expect(valuesOf(doc, n).flatMap((v) => v.list).filter((v) => /top|Corners|Inner|sits/.test(v.label)).map((v) => v.value)).toEqual(["#0000FF80", "inside", "20 0 8 4", "0 1 4 2 #000000"]);
    const t = layerCode(doc, { ...words, look: { ...words.look, case: "upper", underline: true, runs: [{ from: 0, to: 3, fontWeight: 400 }] } }, "swiftui");
    expect(t).toContain('Text("PAY'); expect(t).toContain(".underline()"); expect(t).toContain("a look of their own");
  });
  it("measures beside, inside and overlapping", () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    expect(gaps(a, { x: 30, y: 0, width: 10, height: 10 }).map((g) => g.by)).toEqual([20]);
    expect(gaps(a, { x: 30, y: 40, width: 10, height: 10 }).map((g) => g.by)).toEqual([20, 30]);
    expect(gaps({ x: 5, y: 10, width: 10, height: 10 }, { x: 0, y: 0, width: 40, height: 50 }).map((g) => g.by)).toEqual([5, 25, 10, 30]);
    expect(gaps({ x: 0, y: 0, width: 40, height: 50 }, { x: 5, y: 10, width: 10, height: 10 }).map((g) => g.by)).toEqual([5, 25, 10, 30]);
    expect(gaps(a, { x: 4, y: 3, width: 10, height: 10 }).map((g) => g.by)).toEqual([4, 4, 3, 3]);
  });
});
