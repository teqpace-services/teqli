// Writes looks.teq.json: one of every way to fill, outline, shade and dress words, to compare the players by eye.
import { readFileSync, writeFileSync } from "node:fs";
const font = process.argv[2], bold = process.argv[3];
const box = (id, x, y, look, type = "rect", w = 100, h = 70) => ({ id, type, name: id, look: { x: x + w / 2, y: y + h / 2, width: w, height: h, fill: "#FF8A65", ...look } });
const star = "M0 -35L12 -12L38 -12L18 6L26 32L0 16L-26 32L-18 6L-38 -12L-12 -12Z";
const words = (id, x, y, w, pieces, look = {}) => { const lines = pieces.map((l) => l.map((p) => p.text).join("")); return { id, type: "text", name: id, look: { x: x + w / 2, y: y + lines.length * 12.5, width: w, height: lines.length * 25, text: lines.join("\n"), lines, pieces, font: "Sample", fontSize: 18, lineHeight: 1.4, textColor: "#231733", align: "left", ...look } }; };
const nodes = [
  box("corners", 20, 20, { corners: [40, 0, 20, 8] }), box("too round", 140, 20, { corners: [200, 200, 0, 0] }),
  box("fills", 260, 20, { cornerRadius: 12, fills: [{ gradient: { type: "linear", angle: 0, stops: [{ at: 0, color: "#3B1E6500" }, { at: 1, color: "#3B1E65" }] } }, { color: "#FFFFFF", opacity: 0.3 }] }),
  box("inside", 380, 20, { cornerRadius: 16, stroke: "#231733", strokeWidth: 10, strokeAlign: "inside" }), box("outside", 510, 20, { cornerRadius: 16, stroke: "#231733", strokeWidth: 10, strokeAlign: "outside" }),
  box("oval inside", 20, 120, { stroke: "#231733", strokeWidth: 10, strokeAlign: "inside" }, "ellipse"), box("star inside", 140, 120, { path: star, stroke: "#231733", strokeWidth: 6, strokeAlign: "inside" }, "path"), box("star outside", 260, 120, { path: star, stroke: "#231733", strokeWidth: 6, strokeAlign: "outside" }, "path"),
  box("two outlines", 380, 120, { cornerRadius: 16, stroke: "#231733", strokeWidth: 12, strokes: [{ color: "#FFD54F", width: 4 }] }),
  box("own corners outside", 510, 120, { corners: [40, 0, 20, 8], stroke: "#231733", strokeWidth: 8, strokeAlign: "outside" }),
  box("inner shadow", 20, 230, { cornerRadius: 16, shadows: [{ x: 0, y: 8, blur: 6, color: "#231733B0", inner: true }] }), box("inner spread", 140, 230, { cornerRadius: 16, shadows: [{ x: 0, y: 0, blur: 4, color: "#231733", spread: 8, inner: true }] }),
  box("two shadows", 260, 230, { cornerRadius: 16, shadow: { x: 0, y: 2, blur: 2, color: "#23173380" }, shadows: [{ x: 0, y: 14, blur: 10, color: "#7B3FC480" }] }),
  box("spread", 390, 230, { cornerRadius: 16, shadows: [{ x: 0, y: 0, blur: 0, color: "#7B3FC4", spread: 8 }] }), box("shrunk", 510, 230, { cornerRadius: 16, shadows: [{ x: 0, y: 16, blur: 4, color: "#231733", spread: -10 }] }),
  words("pieces", 20, 340, 280, [[{ text: "Buy " }, { text: "green", fontWeight: 700, textColor: "#2E7D5B" }, { text: " tea, " }, { text: "now", underline: true }], [{ text: "was ", textColor: "#8A8194" }, { text: "£9", strike: true }, { text: " " }, { text: "£4", fontSize: 26, fontWeight: 700 }]]),
  words("list", 320, 340, 300, [[{ text: "•  ", x: 0 }, { text: "The first one goes on", x: 22 }], [{ text: "to a second line", x: 22 }], [{ text: "•  ", x: 0 }, { text: "Next", x: 22, underline: true }]]),
  words("middle", 20, 410, 280, [[{ text: "In the " }, { text: "middle", fontWeight: 700 }]], { align: "center" }),
];
nodes.find((n) => n.id === "inner shadow").look.rotation = 12;
const file = (path, weight) => ({ family: "Sample", weight, type: "font/ttf", data: readFileSync(path).toString("base64") });
writeFileSync(new URL("looks.teq.json", import.meta.url), JSON.stringify({ format: "teq", formatVersion: "0.0.8", name: "Looks", board: { id: "b", width: 640, height: 450, background: "#FFFFFF" }, inputs: [], ...(font && { fonts: [file(font, 400), file(bold ?? font, 700)] }), nodes }));
