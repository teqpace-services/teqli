// Colours as people move them: hue, how strong, how bright, how see-through.
import type { Doc } from "./model";

export const hex2 = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
export function toHsv(hex: string): [number, number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), a = hex.length > 7 ? parseInt(hex.slice(7, 9), 16) / 255 : 1;
  const v = Math.max(r, g, b), c = v - Math.min(r, g, b);
  const h = !c ? 0 : v === r ? ((g - b) / c + 6) % 6 : v === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return [h * 60, v ? c / v : 0, v, a];
}
export function fromHsv(h: number, s: number, v: number, a = 1): string {
  const f = (n: number) => { const k = (n + h / 60) % 6; return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; };
  return `#${hex2(f(5))}${hex2(f(3))}${hex2(f(1))}${a < 0.998 ? hex2(a * 255) : ""}`.toUpperCase();
}
/** What someone typed, as a whole colour, or null. */
export function readHex(text: string): string | null {
  const m = text.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  return m ? `#${m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1]}`.toUpperCase() : null;
}
/** The colours used most in a design. */
export function coloursIn(doc: Doc, most = 12): string[] {
  const n = new Map<string, number>(), add = (c?: string) => c && /^#[0-9a-f]{6}$/i.test(c) && n.set(c.toUpperCase(), (n.get(c.toUpperCase()) ?? 0) + 1);
  add(doc.board.background);
  for (const { look: k, type } of doc.nodes ?? []) { if (type !== "text" && !k.gradient) add(k.fill); if (k.strokeWidth) add(k.stroke); if (k.text) add(k.textColor); k.gradient?.stops.forEach((s) => add(s.color)); }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, most).map(([c]) => c);
}
/** A colour in plain words: "pale green", "dark blue", "white". */
export function colourWord(hex: string): string {
  if (!/^#[0-9a-f]{6}/i.test(hex)) return "a colour";
  const [h, s, v, a] = toHsv(hex);
  if (a < 0.02) return "see-through";
  const light = v * (1 - s / 2);
  if (light > 0.97) return "white";
  if (v < 0.1) return "black";
  if (s < 0.09) return light > 0.8 ? "pale grey" : light < 0.35 ? "dark grey" : "grey";
  const hue = (h < 12 || h >= 345 ? "red" : h < 38 ? (v < 0.6 ? "brown" : "orange") : h < 68 ? "yellow" : h < 165 ? "green" : h < 195 ? "teal" : h < 255 ? "blue" : h < 290 ? "purple" : "pink");
  return `${light > 0.86 ? "pale " : light > 0.72 ? "light " : v < 0.45 ? "dark " : ""}${hue}`;
}
