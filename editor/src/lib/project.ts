// A project: pages of screens that share one name, one set of pictures, fonts and shared values.
// In a file the screen the app opens on is the document itself, so whatever plays one
// screen plays that one. The others are in `screens`, and `pages` says which go where.
import { clone, type Doc, type Link, type Rect, type TeqNode, uid } from "./model";

/** What belongs to one screen. Everything else in a document is shared by the whole project. */
export type Part = Pick<Doc, "board" | "nodes" | "inputs" | "timelines" | "madeFrom">;
export type Shared = Omit<Doc, keyof Part | "pages" | "screens">;
export interface Page { id: string; name: string; screens: string[] }
export interface Project { shared: Shared; pages: Page[]; parts: Record<string, Part>; home: string }

export const GAP = 80;
const OWN = ["board", "nodes", "inputs", "timelines", "madeFrom"] as const;

export function partOf(doc: Doc | Part): Part {
  const out: Record<string, unknown> = {};
  for (const k of OWN) if (doc[k] !== undefined) out[k] = doc[k];
  return out as unknown as Part;
}
export function sharedOf(doc: Doc): Shared {
  const { board: _b, nodes: _n, inputs: _i, timelines: _t, madeFrom: _m, pages: _p, screens: _s, ...rest } = doc;
  return rest;
}

export const rectOf = (p: Part): Rect => ({ x: p.board.x ?? 0, y: p.board.y ?? 0, width: p.board.width, height: p.board.height });
/** "Screen 3", or the first free number after it. */
export function freeName(taken: string[], word: string) {
  let n = taken.length + 1;
  while (taken.includes(`${word} ${n}`)) n++;
  return `${word} ${n}`;
}

/** Take a file apart. Anything missing or odd is put right, so every file opens: an old design is one page with one screen. */
export function split(file: Doc): Project {
  const doc = clone(file), parts: Record<string, Part> = {}, order: string[] = [];
  for (const raw of [doc, ...(Array.isArray(doc.screens) ? doc.screens : [])]) {
    if (!raw?.board) continue;
    const part = partOf(raw), was = part.board.id;
    if (!was || parts[was]) part.board.id = uid("b");
    part.nodes ??= []; part.inputs ??= [];
    parts[part.board.id] = part;
    order.push(part.board.id);
  }
  const home = order[0], placed = new Set<string>(), pages: Page[] = [], ids = new Set<string>();
  for (const p of Array.isArray(doc.pages) ? doc.pages : []) {
    const screens = (Array.isArray(p?.screens) ? p.screens : []).filter((id) => parts[id] && !placed.has(id) && placed.add(id));
    if (!screens.length) continue;
    const id = p.id && !ids.has(p.id) ? p.id : uid("p");
    ids.add(id);
    pages.push({ id, name: p.name || freeName(pages.map((x) => x.name), "Page"), screens });
  }
  const loose = order.filter((id) => !placed.has(id));
  if (loose.length) { if (pages[0]) pages[0] = { ...pages[0], screens: [...pages[0].screens, ...loose] }; else pages.push({ id: "p_1", name: "Page 1", screens: loose }); }
  if (order.length > 1) for (const page of pages) {
    let x = Math.max(-GAP, ...page.screens.map((id) => parts[id]).filter((p) => Number.isFinite(p.board.x)).map((p) => p.board.x! + p.board.width)) + GAP;
    const names = page.screens.map((id) => parts[id].board.name ?? "");
    for (const id of page.screens) {
      const b = parts[id].board;
      if (!b.name) names.push((b.name = freeName(names.filter(Boolean), "Screen")));
      if (!Number.isFinite(b.x)) { b.x = x; x += b.width + GAP; }
      if (!Number.isFinite(b.y)) b.y = 0;
    }
  }
  return { shared: sharedOf(doc), pages, parts, home };
}

/** Put a project back into one document. With one screen on one unnamed page it is the plain document it always was. */
export function join({ shared, pages, parts, home }: Project): Doc {
  const order = pages.flatMap((p) => p.screens), plain = order.length === 1 && pages.length === 1 && pages[0].name === "Page 1";
  const out = { ...shared, ...parts[home] } as Doc;
  if (plain) return out;
  out.pages = pages;
  if (order.length > 1) out.screens = order.filter((id) => id !== home).map((id) => parts[id]);
  return out;
}
export const screenCount = (doc: Doc) => 1 + (doc.screens?.length ?? 0);
/** One screen of a file as a document of its own. */
export const screenOf = (doc: Doc, i: number): Doc | null => {
  if (!i) return { ...sharedOf(doc), ...partOf(doc) } as Doc;
  const part = doc.screens?.[i - 1];
  return part ? ({ ...sharedOf(doc), ...part } as Doc) : null;
};

/** A free place for a new screen: beside `by`, after whatever is already in that row. */
export function placeBeside(by: Rect, others: Rect[], size: { width: number; height: number }) {
  const row = others.filter((o) => o.y < by.y + Math.max(by.height, size.height) && o.y + o.height > by.y);
  return { x: Math.round(Math.max(by.x + by.width, ...row.map((o) => o.x + o.width)) + GAP), y: Math.round(by.y) };
}

// ---- links ------------------------------------------------------------------------

export interface Wire { from: string; node: TeqNode; link: Link }
export const wiresOf = (parts: Part[]): Wire[] => parts.flatMap((p) => (p.nodes ?? []).filter((n) => n.link).map((node) => ({ from: p.board.id, node, link: node.link! })));
/** Take away links to screens that are gone. Returns the same part when there were none. */
export function unlink(part: Part, gone: Set<string>): Part {
  if (!part.nodes?.some((n) => n.link?.to && gone.has(n.link.to))) return part;
  return { ...part, nodes: part.nodes.map((n) => { if (!n.link?.to || !gone.has(n.link.to)) return n; const { link: _, ...rest } = n; return rest; }) };
}

/** Looks like something to press, but nothing happens: a filled or outlined box with a few words in its middle. */
const looksPressable = (n: TeqNode) => {
  const k = n.look, words = k.text?.trim() ?? "";
  return n.type === "rect" && words.length > 1 && words.length < 40 && !!(k.fill || k.gradient || k.stroke) && (k.align ?? "center") === "center" && k.height <= 96 && k.width >= 56 && k.opacity !== 0;
};
const presses = (n: TeqNode) => !!n.link || !!n.behavior?.rules?.some((r) => "press" in r.when);

export interface Trouble { screen: string; node?: string; kind: "dead" | "lost" | "stuck"; text: string }
/** What would trip someone walking through the app. Says nothing until the first link is made. */
export function troubles(p: Pick<Project, "pages" | "parts" | "home">): Trouble[] {
  const ids = p.pages.flatMap((x) => x.screens), parts = ids.map((id) => p.parts[id]), wires = wiresOf(parts);
  if (ids.length < 2 || !wires.length) return [];
  const name = (id: string) => p.parts[id].board.name ?? "This screen", out: Trouble[] = [];
  const seen = new Set([p.home]), queue = [p.home];
  for (let id = queue.pop(); id; id = queue.pop()) for (const w of wires) if (w.from === id && w.link.to && p.parts[w.link.to] && !seen.has(w.link.to)) { seen.add(w.link.to); queue.push(w.link.to); }
  for (const part of parts) {
    const id = part.board.id;
    if (!seen.has(id)) { out.push({ screen: id, kind: "lost", text: `Nothing leads to ${name(id)}.` }); continue; }
    for (const n of part.nodes ?? []) if (looksPressable(n) && !presses(n) && !upOf(part, n).some(presses)) out.push({ screen: id, node: n.id, kind: "dead", text: `“${n.look.text!.trim()}” does nothing yet.` });
    const shuts = id !== p.home && wires.filter((w) => w.link.to === id).every((w) => w.link.over && !w.link.stay); // pressing beside it closes it
    if (!shuts && !wires.some((w) => w.from === id)) out.push({ screen: id, kind: "stuck", text: `${name(id)} has no way out.` });
  }
  return out;
}
function upOf(part: Part, n: TeqNode) {
  const out: TeqNode[] = [];
  for (let p = part.nodes?.find((x) => x.id === n.rig?.parent); p && out.length < 50; p = part.nodes?.find((x) => x.id === p!.rig?.parent)) out.push(p);
  return out;
}
