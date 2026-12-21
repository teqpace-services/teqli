// What every element has to pass: it can be read, pressed with a thumb, heard, and survives real words.
import { atRest } from "../../../bindings/web/player.js";
import { breakLines, widthOf } from "./compose";
import type { Kind, Props } from "./element-kit";
import type { IconName } from "./Icon.svelte";
import { contrast } from "./looks";
import { type Doc, find, type Look, type TeqNode, type Token } from "./model";

export interface Case { id: string; name: string; about: string; icon: IconName; words?: { title: string; text: string; button: string; label: string; note: string; tabs: string[] }; big?: number }
export const CASES: Case[] = [
  { id: "everyday", name: "Everyday words", about: "What most people will see.", icon: "text" },
  { id: "long", name: "Very long words", about: "Titles take a second line. Names and buttons stay whole.", icon: "ruler", words: { title: "Friday dinner with the whole Okonkwo-Fitzgerald family", text: "From seven until late, by the window, four seats left", button: "Reserve a table for twelve people", label: "Oluwaseun Adebayo-Fitzgerald", note: "Wednesday", tabs: ["Reservations", "Neighbourhood", "Recommendations", "Accessibility", "Notifications"] } },
  { id: "yoruba", name: "Yoruba", about: "Marks above and below the letters have room.", icon: "book", words: { title: "Ẹ káàbọ̀, Adéṣọlá", text: "Oúnjẹ alẹ́ ọjọ́ Ẹtì ti ṣetán", button: "Ṣe ìfipamọ́", label: "Orúkọ rẹ", note: "Ọ̀la", tabs: ["Ilé", "Ọjọ́", "Ìfẹ́", "Ìwọ", "Òmíràn"] } },
  { id: "naira", name: "Naira and numbers", about: "Money, dates and phone numbers.", icon: "list", words: { title: "₦1,250,000.00", text: "0801 234 5678, 24 October 2026, 19:30", button: "Pay ₦1,250,000", label: "Amount in ₦", note: "₦85,400", tabs: ["₦0", "12", "99+", "1,024", "5"] } },
  { id: "right", name: "Right to left", about: "Arabic and Hebrew turn the whole element round.", icon: "swap", words: { title: "عشاء يوم الجمعة", text: "من السابعة حتى وقت متأخر", button: "احجز طاولة", label: "اسمك", note: "غدًا", tabs: ["الرئيسية", "المواعيد", "المحفوظات", "أنت", "المزيد"] } },
  { id: "large", name: "Very large text", about: "Someone has set their letters almost twice as big.", icon: "text", big: 1.8 },
  { id: "nothing", name: "Nothing at all", about: "Empty words leave no holes.", icon: "focus", words: { title: "", text: "", button: "", label: "", note: "", tabs: ["", "", "", "", ""] } },
];

/** What an element is told in one of these. */
export function inCase(kind: Kind, c: Case): Props {
  const w = c.words;
  if (!w) return {};
  const of: Record<string, string> = { title: w.title, text: ["card", "row", "dialog", "done", "hooray", "sorry"].includes(kind.id) ? w.text : kind.id === "button" ? w.button : w.title, button: w.button, yes: w.button, no: w.button && w.note, label: w.label, hint: w.text && w.label, help: w.text, wrong: w.title, note: w.note, again: w.button };
  const out: Props = {};
  for (const p of kind.props) if (p.type === "words" || p.type === "long") { if (p.id in of) out[p.id] = of[p.id]; else if (/^say/.test(p.id)) out[p.id] = w.title; else if (/^t\d$/.test(p.id)) out[p.id] = w.tabs[+p.id[1] - 1]; }
  return out;
}
/** Everyone's letters as big as someone asked for. */
export const enlarged = (tokens: Token[], by = 1): Token[] => (by === 1 ? tokens : tokens.map((t) => (t.type === "words" ? { ...t, own: true, of: undefined, value: { ...(t.value as object), fontSize: Math.round((t.value as { fontSize: number }).fontSize * by) } } as unknown as Token : t)));

const solid = (c?: string) => !!c && c !== "none" && (c.length < 9 || parseInt(c.slice(7, 9), 16) > 200);
export interface Found { what: "read" | "tap" | "hear" | "fit"; part: string; says: string }
/** What is wrong with the elements in a design, as they are shown now. */
export function troublesOf(doc: Doc): Found[] {
  const out: Found[] = [], nodes = doc.nodes ?? [], rest = new Map(nodes.map((n) => [n.id, n.part ? atRest(n, doc.inputs) : null]));
  const alpha = (n: TeqNode) => { let o = 1; for (let p: TeqNode | undefined = n; p; p = find(doc, p.rig?.parent)) o *= rest.get(p.id)?.opacity ?? p.look.opacity ?? 1; return o; };
  const ink = (n: TeqNode, k: "fill" | "textColor") => (rest.get(n.id)?.[k] ?? n.look[k]) as string | undefined;
  for (const n of nodes) {
    if (!n.part) continue;
    const k = n.look, seen = alpha(n), role = n.access?.role, name = n.id.slice(n.part.length + 1), top = find(doc, n.part)!;
    if (["button", "checkbox", "switch", "tab", "link"].includes(role ?? "") || n.field) {
      if (Math.min(k.width, k.height) < 43.9) out.push({ what: "tap", part: name, says: `${name} is ${Math.round(Math.min(k.width, k.height))} high` });
      if (!n.field && !n.behavior?.rules?.some((r) => "press" in r.when)) out.push({ what: "hear", part: name, says: `${name} can't be reached from the keyboard` });
      // A number it shows is its name too.
      if (!(n.field ? n.field.label : n.access?.label)?.trim() && !n.counts) out.push({ what: "hear", part: name, says: `${name} has nothing to read aloud` });
    }
    if (n.type !== "text" || seen < 0.9 || !k.text?.trim()) continue;
    let back = "";
    for (let p = find(doc, n.rig?.parent); p && !back; p = find(doc, p.rig?.parent)) if (solid(ink(p, "fill")) && p.type !== "frame") back = ink(p, "fill")!;
    const c = contrast((ink(n, "textColor") ?? "#000000").slice(0, 7), (back || doc.board.background || "#FFFFFF").slice(0, 7)), big = (k.fontSize ?? 16) >= 24 || ((k.fontSize ?? 16) >= 18.6 && (k.fontWeight ?? 400) >= 700);
    if (c < (big ? 3 : 4.5) - 0.01) out.push({ what: "read", part: name, says: `${name} is ${c.toFixed(1)} to 1` });
    const lines = n.field ? [] : breakLines(k.text, k, true), wide = Math.max(0, ...lines.map((l) => widthOf(l, k)));
    if (wide > k.width + 2) out.push({ what: "fit", part: name, says: `${name} is ${Math.round(wide)} wide in ${Math.round(k.width)}` });
    if (Math.abs(k.x - top.look.x) + k.width / 2 > top.look.width / 2 + 1 || Math.abs(k.y - top.look.y) + k.height / 2 > top.look.height / 2 + 1) out.push({ what: "fit", part: name, says: `${name} sticks out` });
    for (const o of nodes) {
      if (o.id <= n.id || o.part !== n.part || o.type !== "text" || alpha(o) < 0.9 || !o.look.text?.trim()) continue;
      const g = (a: Look, b: Look, s: "x" | "y", d: "width" | "height") => Math.abs(a[s] - b[s]) < (a[d] + b[d]) / 2 - 1;
      if (g(k, o.look, "x", "width") && g(k, o.look, "y", "height")) out.push({ what: "fit", part: name, says: `${name} lies on ${o.id.slice(n.part.length + 1)}` });
    }
  }
  return out;
}
