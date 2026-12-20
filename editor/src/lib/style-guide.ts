// A page that shows a whole style: its colours, letters, corners and shadows, drawn as ordinary layers that follow the names.
import { settle } from "./compose";
import { contrast } from "./looks";
import { blankDoc, clone, type Doc, type Letters, type Look, type TeqNode, uid } from "./model";
import { bare, type Sheet, shade, STEPS, WORDS } from "./style";

export function styleGuide(sheet: Sheet): Doc {
  const doc = blankDoc(1280, 1840, "graphic"), by = new Map(sheet.tokens.map((t) => [t.id, t])), nodes: TeqNode[] = [], s = sheet.style;
  Object.assign(doc, { name: `${s.name}, style guide`, ...clone(bare(sheet)) });
  doc.board.tokens = { background: "paper" }; doc.board.name = "Style guide";
  const words = (text: string, x: number, y: number, w: number, id = "words-body", colour = "ink", more: Partial<Look> = {}) => nodes.push({ id: uid(), type: "text", name: text.slice(0, 24), look: { x: x + w / 2, y: y + 12, width: w, height: 24, text, wrap: true, align: "left", ...more }, tokens: { words: id, textColor: colour } });
  const box = (name: string, x: number, y: number, w: number, h: number, tokens: Record<string, string>, look: Partial<Look> = {}) => nodes.push({ id: uid(), type: "rect", name, look: { x: x + w / 2, y: y + h / 2, width: w, height: h, ...look }, tokens });
  words(s.name, 80, 80, 1120, "words-display");
  words("Colours", 80, 196, 400, "words-h3");
  ["Primary", "Secondary", "Accent", "Neutral", "Success", "Warning", "Error", "Info"].forEach((r, i) => {
    const y = 250 + i * 62;
    words(r, 80, y + 14, 130, "words-label");
    STEPS.forEach((n, j) => { const id = shade(r, n), v = String(by.get(id)?.value ?? "#000000"); if (by.has(id)) box(`${r} ${n}`, 220 + j * 98, y, 98, 52, { fill: id, textColor: contrast(v, "#FFFFFF") >= 4.5 ? "white" : "black" }, { text: String(n), fontSize: 13, fontWeight: 600 }); });
  });
  words("Letters", 80, 786, 400, "words-h3");
  let y = 842;
  for (const [id, name] of WORDS) { const t = by.get(`words-${id}`); if (!t) continue; const v = t.value as Letters, h = Math.max(24, v.fontSize * v.lineHeight); words(name, 80, y + h / 2 - 12, 130, "words-caption", "quiet"); words(id === "button" ? "Reserve" : "We will light the candle", 220, y, 620, t.id); y += h + 8; }
  let x = 900;
  words("Corners", x, 786, 300, "words-h3");
  ["corner-0", "corner-1", "corner-2", "corner-3"].forEach((id, i) => box(id, x + i * 76, 842, 62, 62, { fill: "soft", stroke: "main", cornerRadius: id }, { strokeWidth: 2 }));
  words("Shadows", x, 940, 300, "words-h3");
  ["shadow-low", "shadow-middle", "shadow-high"].forEach((id, i) => box(id, x + i * 104, 1000, 80, 62, { fill: "card", shadow: id, cornerRadius: "corner-2" }));
  words("Space", x, 1110, 300, "words-h3");
  let at = x;
  for (let i = 1; i <= 9; i++) { const v = Number(by.get(`space-${i}`)?.value ?? 8); if (at + v > 1210) break; box(`Space ${v}`, at, 1166, v, v, { fill: "main" }); at += v + 12; }
  words("Buttons", x, 1270, 300, "words-h3");
  box("Button", x, 1326, 132, 46, { fill: "button-fill", textColor: "button-text", cornerRadius: "button-corners", words: "words-button" }, { text: "Reserve" });
  box("Second button", x + 146, 1326, 150, 46, { stroke: "button2-edge", textColor: "button2-text", cornerRadius: "button-corners", words: "words-button" }, { text: "See the menu", strokeWidth: 1.5 });
  words("Say it", x, 1410, 300, "words-h3");
  (["good", "warn", "bad", "info"] as const).forEach((id, i) => box(id, x, 1466 + i * 56, 296, 46, { fill: id, textColor: `${id}-text`, cornerRadius: "corner-2", words: "words-label" }, { text: ["Booked. See you on Friday.", "Two seats left.", "That card was refused.", "We open at six."][i] }));
  doc.nodes = nodes;
  settle(doc);
  return doc;
}
