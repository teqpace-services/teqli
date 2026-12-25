// Changing many at once: what is alike, finding words, and new names.
import { instanceOf, originalId } from "./compose";
import type { Doc, TeqNode } from "./model";

const color = (n: TeqNode, p: "fill" | "stroke" | "textColor") => (p === "textColor" ? n.look.text && (n.look.textColor ?? "#1D1B29") : n.look[p])?.toUpperCase();
export const SAME = {
  fill: ["the same fill", (a, b) => (a.look.gradient || b.look.gradient ? !!a.look.gradient && JSON.stringify(a.look.gradient) === JSON.stringify(b.look.gradient) : !!a.look.fill && color(a, "fill") === color(b, "fill"))],
  outline: ["the same outline", (a, b) => !!a.look.stroke && color(a, "stroke") === color(b, "stroke") && (a.look.strokeWidth ?? 0) === (b.look.strokeWidth ?? 0)],
  letters: ["the same letters", (a, b) => !!a.look.text && !!b.look.text && a.look.font === b.look.font && (a.look.fontSize ?? 16) === (b.look.fontSize ?? 16) && (a.look.fontWeight ?? 400) === (b.look.fontWeight ?? 400)],
  words: ["the same colour of words", (a, b) => !!color(a, "textColor") && color(a, "textColor") === color(b, "textColor")],
  kind: ["the same kind", (a, b) => a.type === b.type && a.element?.kind === b.element?.kind && !a.instance === !b.instance],
  component: ["the same component", (a, b) => { const of = a.instance?.of ?? (a.component && a.id); return !!of && (b.instance?.of === of || b.id === of); }],
} satisfies Record<string, [string, (a: TeqNode, b: TeqNode) => boolean]>;
export type Same = keyof typeof SAME;
export const alike = (doc: Doc, n: TeqNode, how: Same) => (doc.nodes ?? []).filter((x) => x === n || (!x.part && !x.lock && SAME[how][1](n, x))).map((x) => x.id);

const safe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const finder = (find: string, exact: boolean) => new RegExp(safe(find), exact ? "g" : "gi");
/** Layers whose words have it in them, and how many times. */
export const having = (doc: Pick<Doc, "nodes">, find: string, exact: boolean) => (find ? doc.nodes ?? [] : []).flatMap((n) => {
  // A copy says what its main component says, unless it was given words of its own.
  const inst = instanceOf(doc as Doc, n), follows = inst && inst !== n && !("text" in (inst.instance!.overrides?.[originalId(inst, n.id)] ?? {}));
  const count = n.part || follows ? 0 : n.look.text?.match(finder(find, exact))?.length ?? 0; 
  return count ? [{ id: n.id, count }] : [];
});
export const swapped = (text: string, find: string, to: string, exact: boolean) => text.replace(finder(find, exact), () => to);

/** A new name for each. `#` is a number, `##` one with a nought in front, and `{name}` the name it had. */
export const renamed = (pattern: string, i: number, was: string) => pattern.replace(/#+/g, (m) => String(i).padStart(m.length, "0")).replaceAll("{name}", was).trim();
