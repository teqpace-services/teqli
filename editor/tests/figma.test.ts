// The Figma plugin, run against a made-up Figma. It hasn't got the real one to test with.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { documentSvg } from "../../bindings/web/player.js";
import { loadTeqli } from "../../bindings/web/teqli.js";
import { settle } from "../src/lib/compose";

const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
const solid = (r: number, g: number, b: number, opacity = 1) => ({ type: "SOLID", color: { r, g, b }, opacity });
const at = (x: number, y: number, turn = 0) => { const a = (turn * Math.PI) / 180; return [[Math.cos(a), -Math.sin(a), x], [Math.sin(a), Math.cos(a), y]]; };
let k = 0;
const layer = (type: string, x: number, y: number, width: number, height: number, more: object = {}) => ({ id: `1:${++k}`, type, name: type, visible: true, width, height, absoluteTransform: at(x, y), opacity: 1, blendMode: "PASS_THROUGH", effects: [], fills: [], strokes: [], strokeWeight: 1, strokeAlign: "INSIDE", ...more });

it("a Figma frame comes across", async () => {
  const text = layer("TEXT", 120, 220, 60, 20, { characters: "Pay now", textAlignHorizontal: "CENTER", textAutoResize: "WIDTH_AND_HEIGHT",
    getStyledTextSegments: () => [{ fontName: { family: "Inter", style: "Semi Bold" }, fontSize: 14, fills: [solid(1, 1, 1)], lineHeight: { unit: "PIXELS", value: 21 }, letterSpacing: { unit: "PERCENT", value: 10 } }] });
  const root = layer("FRAME", 100, 200, 300, 200, {
    name: "Card", fills: [solid(0.9, 0.9, 0.9)],
    children: [
      layer("FRAME", 110, 210, 80, 40, { name: "Button", fills: [solid(188 / 255, 34 / 255, 41 / 255)], cornerRadius: 8, clipsContent: true, layoutMode: "HORIZONTAL", paddingLeft: 10, paddingRight: 10, paddingTop: 10, paddingBottom: 10, itemSpacing: 4, primaryAxisAlignItems: "CENTER", counterAxisAlignItems: "CENTER", primaryAxisSizingMode: "FIXED", children: [text],
        effects: [{ type: "DROP_SHADOW", offset: { x: 0, y: 2 }, radius: 8, color: { r: 0, g: 0, b: 0, a: 0.25 } }] }),
      layer("ELLIPSE", 250, 210, 40, 40, { name: "Window", isMask: true, fills: [solid(0, 0, 0)] }),
      layer("RECTANGLE", 240, 200, 60, 60, { name: "Photo", fills: [{ type: "IMAGE", imageHash: "abc", scaleMode: "FILL" }], cornerRadius: 4 }),
      layer("VECTOR", 110, 300, 20, 20, { name: "Tick", fills: [], strokes: [solid(0, 0.5, 0)], strokeWeight: 3, strokeCap: "ROUND", fillGeometry: [], vectorPaths: [{ windingRule: "NONE", data: "M 0 10 L 8 20 Q 10 10 20 0" }] }),
      layer("RECTANGLE", 200, 300, 100, 50, { name: "Turned", absoluteTransform: at(200, 300, 90), fills: [{ type: "GRADIENT_LINEAR", gradientTransform: [[0, 1, 0], [-1, 0, 1]], gradientStops: [{ position: 0, color: { r: 1, g: 0, b: 0, a: 1 } }, { position: 1, color: { r: 0, g: 0, b: 1, a: 0.5 } }] }] }),
      layer("RECTANGLE", 0, 0, 9, 9, { visible: false }),
    ],
  });
  const figma = { getImageByHash: () => ({ getBytesAsync: async () => PNG, getSizeAsync: async () => ({ width: 1, height: 1 }) }), base64Encode: (b: Uint8Array) => btoa(String.fromCharCode(...b)) };
  const convert = new Function("figma", `${readFileSync("../plugins/figma/code.js", "utf8").replace(/if \(typeof figma[\s\S]*$/, "")}; return convert;`)(figma);
  const { doc, lost, fonts } = await convert(root);
  const by = (name: string) => doc.nodes.find((n: { name: string }) => n.name === name);
  expect([lost, fonts]).toEqual([[], []]);
  expect(doc.board).toMatchObject({ width: 300, height: 200, background: "#E6E6E6" });
  expect(by("Button")).toMatchObject({ type: "frame", clip: true, look: { x: 50, y: 30, width: 80, height: 40, fill: "#BC2229", cornerRadius: 8, shadow: { y: 2, blur: 4, color: "#00000040" } }, layout: { direction: "row", padding: [10, 10], justify: "center" } });
  expect(by("TEXT")).toMatchObject({ type: "text", look: { x: 50, y: 30, text: "Pay now", fontWeight: 600, lineHeight: 1.5, letterSpacing: 1.4, textColor: "#FFFFFF" }, rig: { parent: by("Button").id } });
  expect(by("Photo")).toMatchObject({ type: "image", mask: by("Window").id, look: { x: 170, y: 30, fit: "cover", image: "abc" } });
  expect(by("Tick").look).toMatchObject({ path: "M-10 0L-2 10C-0.67 3.33 3.33 -3.33 10 -10", stroke: "#008000", cap: "round" });
  expect(by("Tick").look.fill).toBeUndefined();
  expect(by("Turned").look).toMatchObject({ x: 75, y: 150, rotation: 90, gradient: { type: "linear", angle: 90 } });
  (await loadTeqli(new Uint8Array(readFileSync("../bindings/web/teqli.wasm")))).load(JSON.stringify(doc)).free();
  settle(doc);
  expect(by("Button").look).toMatchObject({ x: 50, width: 80 });
  expect(documentSvg(doc)).toContain("Pay now");
});

it("a Figma file's variables go out as tokens Teqli brings in", async () => {
  const { fromTokensFile } = await import("../src/lib/tokens-file");
  const vars: Record<string, object> = {
    a: { name: "Brand/Blue", resolvedType: "COLOR", valuesByMode: { l: { r: 0, g: 0.4, b: 1, a: 1 }, d: { r: 0.5, g: 0.6, b: 1, a: 1 } } },
    b: { name: "Action/Normal", resolvedType: "COLOR", valuesByMode: { l: { type: "VARIABLE_ALIAS", id: "a" }, d: { type: "VARIABLE_ALIAS", id: "a" } } },
    c: { name: "Space/Small", resolvedType: "FLOAT", valuesByMode: { l: 8, d: 8 } },
    e: { name: "Copy/Hello", resolvedType: "STRING", valuesByMode: { l: "Hi", d: "Hi" } },
  };
  const figma = { variables: {
    getLocalVariableCollectionsAsync: async () => [{ name: "Theme", modes: [{ modeId: "l", name: "Light" }, { modeId: "d", name: "Dark" }], variableIds: Object.keys(vars) }],
    getVariableByIdAsync: async (id: string) => vars[id],
  } };
  const variablesFile = new Function(`${readFileSync("../plugins/figma/code.js", "utf8").replace(/if \(typeof figma[\s\S]*$/, "")}; return variablesFile;`)();
  const { tokens, count, skipped } = await variablesFile(figma);
  expect([count, skipped]).toEqual([3, ["string"]]);
  expect(tokens.Brand.Blue).toEqual({ $type: "color", $value: "#0066FF", $extensions: { "com.teqli": { dark: "#8099FF" } } });
  expect(tokens.Action.Normal.$value).toBe("{Brand.Blue}");
  expect(fromTokensFile(JSON.stringify(tokens)).tokens).toEqual([
    { name: "Brand/Blue", type: "color", value: "#0066FF", dark: "#8099FF" },
    { name: "Action/Normal", type: "color", value: "#0066FF", dark: "#8099FF", to: "Brand/Blue", toDark: undefined },
    { name: "Space/Small", type: "number", value: 8 },
  ].map((t) => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined))));
});
