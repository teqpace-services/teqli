// Words in more than one style, lists, capitals and cutting off. All of it is worked out here into lines
// made of pieces, so players only draw what they are given.
import type { Look } from "./model";

export interface Dress { fontWeight?: number; textColor?: string; font?: string; fontSize?: number; underline?: boolean; strike?: boolean }
/** A stretch of the words, counted in characters, that looks different from the rest. */
export interface Run extends Dress { from: number; to: number }
export interface Piece extends Dress { text: string; /** How far from the line's start it begins, for what comes after a bullet. */ x?: number }
export const DRESS = ["fontWeight", "textColor", "font", "fontSize", "underline", "strike"] as const;

type Width = (text: string, look: Look) => number;
export const isRich = (k: Look) => !!(k.runs?.length || k.underline || k.strike || k.case || k.list || (k.maxLines && k.wrap));

const same = (a: Dress, b: Dress) => DRESS.every((p) => a[p] === b[p]);
const only = (r: Dress): Dress => Object.fromEntries(DRESS.filter((p) => r[p] !== undefined).map((p) => [p, r[p]]));

/** Runs in order, never on top of each other, each saying only what is different from the words around it. */
export function tidy(runs: Run[], length: number, base: Dress = {}): Run[] | undefined {
  const cuts = [...new Set([0, length, ...runs.flatMap((r) => [r.from, r.to])])].filter((c) => c >= 0 && c <= length).sort((a, b) => a - b), out: Run[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const look: Dress = Object.assign({}, ...runs.filter((r) => r.from <= cuts[i] && r.to >= cuts[i + 1]).map(only));
    for (const p of DRESS) if (look[p] === base[p] || (look[p] === false && !base[p])) delete look[p];
    if (!Object.keys(look).length) continue;
    const last = out.at(-1);
    if (last && last.to === cuts[i] && same(last, look)) last.to = cuts[i + 1]; else out.push({ from: cuts[i], to: cuts[i + 1], ...look });
  }
  return out.length ? out : undefined;
}
/** Give a stretch of the words a look. */
export const dress = (k: Look, from: number, to: number, look: Dress) => tidy([...(k.runs ?? []), { from, to, ...look }], (k.text ?? "").length, k);
/** What a stretch looks like, as far as all of it is the same. */
export function dressOf(k: Look, from: number, to: number): Dress {
  const all = Array.from({ length: Math.max(1, to - from) }, (_, i) => Object.assign({}, only(k), ...(k.runs ?? []).filter((r) => r.from <= from + i && r.to > from + i).map(only)) as Dress);
  return Object.fromEntries(DRESS.filter((p) => all.every((d) => d[p] === all[0][p])).map((p) => [p, all[0][p]]));
}
/** The words were changed by hand: every run keeps to its own words. */
export function follow(runs: Run[] | undefined, was: string, now: string): Run[] | undefined {
  if (!runs?.length) return undefined;
  let a = 0, b = 0;
  while (a < was.length && a < now.length && was[a] === now[a]) a++;
  while (b < was.length - a && b < now.length - a && was[was.length - 1 - b] === now[now.length - 1 - b]) b++;
  const end = was.length - b, by = now.length - was.length;
  // Typing at the end of a run goes on with it; typing before one doesn't.
  const at = (p: number, close: boolean) => (p < a || (p === a && !close) ? p : p >= end ? p + by : close ? a : now.length - b);
  const out = runs.map((r) => ({ ...r, from: r.from === a && end === a ? r.from + by : at(r.from, false), to: at(r.to, true) })).filter((r) => r.to > r.from);
  return tidy(out, now.length);
}

export function cased(text: string, how: Look["case"]): string[] {
  const chars = Array.from({ length: text.length }, (_, i) => text[i]);
  if (how === "upper") return chars.map((c) => c.toUpperCase());
  if (how === "lower") return chars.map((c) => c.toLowerCase());
  if (how === "title") return chars.map((c, i) => (!i || /[\s\-/(“"]/.test(text[i - 1]) ? c.toUpperCase() : c));
  return chars;
}

/** The words as lines of pieces, and those lines as plain words. `hard` breaks a word that is wider than the box. */
export function layOut(k: Look, width: Width, hard = false): { lines: string[]; pieces: Piece[][]; wide: number } {
  const text = k.text ?? "", chars = cased(text, k.case), base: Dress = { ...(k.underline && { underline: true }), ...(k.strike && { strike: true }) };
  const looks: Dress[] = chars.map(() => base);
  for (const r of k.runs ?? []) for (let i = Math.max(0, r.from); i < Math.min(chars.length, r.to); i++) looks[i] = { ...looks[i], ...only(r) };
  const pieces = (from: number, to: number): Piece[] => {
    const out: Piece[] = [];
    for (let i = from; i < to; i++) { const last = out.at(-1); if (last && same(last, looks[i])) last.text += chars[i]; else out.push({ text: chars[i], ...looks[i] }); }
    return out.map((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== false)) as unknown as Piece);
  };
  const far = (list: Piece[]) => list.reduce((s, p) => s + width(p.text, { ...k, text: p.text, ...only(p) }), 0), size = k.fontSize ?? 16;
  const indent = k.list ? Math.round(size * (k.list === "numbers" ? 1.6 : 1.2) * 100) / 100 : 0, room = k.wrap ? Math.max(1, k.width - indent) : Infinity;
  const out: Piece[][] = [];
  let at = 0, count = 0;
  for (const para of text.split("\n")) {
    const start = at, end = at + para.length, first = out.length;
    at = end + 1;
    let from = start, last = start; // the line begins at `from` and is known to fit up to `last`
    const words = [...para.matchAll(/ *[^ ]+/g)].map((m) => ({ from: start + m.index, to: start + m.index + m[0].length, gap: m[0].length - m[0].trimStart().length }));
    const push = (to: number) => { out.push(pieces(from, to)); };
    for (const w of words) {
      if (far(pieces(from, w.to)) <= room + 0.01) { last = w.to; continue; }
      if (last > from) { push(last); from = w.from + w.gap; last = from; }
      if (hard) while (far(pieces(from, w.to)) > room + 0.01 && w.to - from > 1) { let cut = from + 1; while (cut < w.to && far(pieces(from, cut + 1)) <= room + 0.01) cut++; push(cut); from = cut; }
      last = w.to;
    }
    push(k.wrap ? Math.max(last, from) : end);
    if (k.list && para.trim()) {
      const mark: Piece = { text: k.list === "numbers" ? `${++count}. ` : "•  ", x: 0 };
      for (let i = first; i < out.length; i++) if (out[i].length) out[i][0].x = indent;
      out[first].unshift(mark);
    }
  }
  if (k.maxLines && k.wrap && out.length > k.maxLines) {
    out.length = Math.max(1, Math.round(k.maxLines));
    const l = out.at(-1)!, dots = "…", fits = () => far(l.filter((p) => p.x !== 0 || !k.list)) <= room + 0.01;
    if (!l.length) l.push({ text: "" });
    const end = () => l.at(-1)!;
    end().text = end().text.trimEnd() + dots;
    while (!fits() && (end().text.length > 1 || l.length > 1)) { if (end().text.length <= 1) { l.pop(); end().text += dots; } else end().text = `${end().text.slice(0, -2).trimEnd()}${dots}`; }
  }
  return { lines: out.map((l) => l.map((p) => p.text).join("")), pieces: out, wide: Math.max(...out.map((l) => indent + far(l.filter((p) => !(k.list && p.x === 0))))) };
}
