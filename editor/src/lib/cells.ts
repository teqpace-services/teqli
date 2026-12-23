// A design as many small named values, so that two people's work joins by itself: one can move a layer while another
// changes its colour. The server keeps these; it doesn't know what they mean. Each value is JSON.
import { clone, type Doc, type TeqNode } from "./model";
import { join, type Page, type Part, type Project, type Shared, split } from "./project";

export type Cells = Map<string, string>;
/** null takes it away. */
export type Patch = Map<string, string | null>;

const enc = encodeURIComponent, dec = decodeURIComponent;
/** Lists that only say what comes after what. Two people's always join. */
const isOrder = (k: string) => /^[^/]+#(\/|$)/.test(k);
const fontKey = (f: { family: string; weight?: number; style?: string }) => [f.family, f.weight ?? "", f.style ?? ""].map(enc).join("~");

export function toCells(file: Doc | Project): Cells {
  const p = "parts" in file ? file : split(file), out: Cells = new Map();
  const put = (k: string, v: unknown) => { if (v !== undefined) out.set(k, JSON.stringify(v)); };
  const { tokens, fonts, assets, ...rest } = p.shared;
  for (const [k, v] of Object.entries(rest)) put(`s/${enc(k)}`, v);
  if (tokens) { put("t#", tokens.map((t) => t.id)); for (const t of tokens) put(`t/${enc(t.id)}`, t); }
  if (fonts) { put("f#", fonts.map(fontKey)); for (const f of fonts) put(`f/${fontKey(f)}`, f); }
  for (const [id, a] of Object.entries(assets ?? {})) put(`a/${enc(id)}`, a);
  put("h", p.home);
  put("p#", p.pages.map((x) => x.id));
  for (const { id, screens, ...x } of p.pages) { put(`p/${enc(id)}`, x); put(`ps#/${enc(id)}`, screens); }
  for (const [bid, part] of Object.entries(p.parts)) {
    const b = enc(bid);
    for (const [k, v] of Object.entries(part.board)) put(`b/${b}/${enc(k)}`, v);
    put(`m/${b}`, part.madeFrom);
    for (const [l, list] of [["i", part.inputs], ["l", part.timelines]] as const) if (list?.length) { put(`${l}#/${b}`, list.map((x) => x.id)); for (const x of list) put(`${l}/${b}/${enc(x.id)}`, x); }
    put(`n#/${b}`, (part.nodes ?? []).map((n) => n.id));
    for (const n of part.nodes ?? []) {
      const at = `n/${b}/${enc(n.id)}/`;
      for (const [k, v] of Object.entries(n)) if (k !== "look") put(at + enc(k), v);
      for (const [k, v] of Object.entries(n.look)) put(`${at}look.${enc(k)}`, v);
    }
  }
  return out;
}

/** In the order `want`, then whatever it doesn't mention, where it was. */
function sorted<T>(list: T[], want: string[], id: (x: T) => string): T[] {
  const by = new Map(list.map((x) => [id(x), x])), known = new Set(want);
  return [...want.flatMap((w) => by.get(w) ?? []), ...list.filter((x) => !known.has(id(x)))];
}

/**
 * Change a project in place. Layers that didn't change stay the very same objects, so the canvas draws only what did.
 * Gives back what each changed: screens by id, and whether something the whole project shares did.
 */
export function apply(p: Project, patch: Iterable<[string, string | null]>): { screens: Set<string>; shared: boolean; tokens: boolean; gone: Set<string> } {
  const told = { screens: new Set<string>(), shared: false, tokens: false, gone: new Set<string>() };
  const nodes = new Map<string, Map<string, [string, unknown][]>>(), orders: [string, string[]][] = [], sh = p.shared as Record<string, any>;
  const list = <T>(was: T[] | undefined, id: string, v: T | undefined, of: (x: T) => string) => { const l = [...(was ?? [])], i = l.findIndex((x) => of(x) === id); if (v === undefined) { if (i >= 0) l.splice(i, 1); } else if (i >= 0) l[i] = v; else l.push(v); return l; };
  const part = (id: string): Part => (p.parts[id] ??= { board: { id } as Part["board"], nodes: [], inputs: [] });
  const all = [...patch];
  // A screen that goes takes everything on it along.
  for (const [k, raw] of all) { const [a, b, c] = k.split("/"); if (a === "b" && c === "id" && raw === null) { const id = dec(b); told.gone.add(id); delete p.parts[id]; } }
  for (const [k, raw] of all) {
    const [a, x, y, ...z] = k.split("/"), id = x === undefined ? "" : dec(x), v = raw === null ? undefined : JSON.parse(raw);
    if (isOrder(k)) { if (v) orders.push([k, v]); else if (a === "ps#") orders.push([k, []]); if (a === "n#" || a === "i#" || a === "l#") told.screens.add(id); if (a === "t#") told.tokens = true; continue; }
    if (a === "s") { told.shared = true; if (id === "style") told.tokens = true; if (v === undefined) delete sh[id]; else sh[id] = v; }
    else if (a === "t") { told.shared = told.tokens = true; sh.tokens = list(sh.tokens, id, v, (t: any) => t.id); }
    else if (a === "f") { told.shared = true; sh.fonts = list(sh.fonts, x, v, fontKey); }
    else if (a === "a") { told.shared = true; const { [id]: _, ...rest } = sh.assets ?? {}; sh.assets = v === undefined ? rest : { ...rest, [id]: v }; }
    else if (a === "h") { if (v) p.home = v; }
    else if (a === "p") { const was = p.pages.find((q) => q.id === id); p.pages = list(p.pages, id, v && ({ ...v, id, screens: was?.screens ?? [] } as Page), (q) => q.id); }
    else if (told.gone.has(id)) continue;
    else if (a === "b") { told.screens.add(id); const b = part(id).board as Record<string, any>; if (v === undefined) delete b[dec(y)]; else b[dec(y)] = v; }
    else if (a === "m") { told.screens.add(id); const q = part(id); if (v === undefined) delete q.madeFrom; else q.madeFrom = v; }
    else if (a === "i" || a === "l") { told.screens.add(id); const q = part(id) as Record<string, any>, f = a === "i" ? "inputs" : "timelines"; q[f] = list(q[f], dec(y), v, (t: any) => t.id); if (a === "l" && !q[f].length) delete q[f]; }
    else if (a === "n") { told.screens.add(id); let on = nodes.get(id); if (!on) nodes.set(id, (on = new Map())); const n = dec(y); let m = on.get(n); if (!m) on.set(n, (m = [])); m.push([z.join("/"), v]); }
  }
  for (const [bid, on] of nodes) {
    const q = part(bid), by = new Map((q.nodes ?? []).map((n) => [n.id, n])), next = new Map(by);
    for (const [nid, props] of on) {
      if (props.some(([k, v]) => k === "id" && v === undefined)) { next.delete(nid); continue; }
      const was = by.get(nid), n = (was ? { ...was, look: { ...was.look } } : { look: {} }) as Record<string, any>;
      for (const [k, v] of props) { const at = k.startsWith("look.") ? n.look : n, key = dec(k.startsWith("look.") ? k.slice(5) : k); if (v === undefined) delete at[key]; else at[key] = v; }
      // Something said about a layer that was taken away meanwhile.
      if (n.id && n.type) next.set(nid, n as TeqNode); else next.delete(nid);
    }
    q.nodes = [...next.values()];
  }
  for (const [k, want] of orders) {
    const [a, x] = k.split("/"), id = x === undefined ? "" : dec(x);
    if (a === "t#" && sh.tokens) sh.tokens = sorted(sh.tokens, want, (t: any) => t.id);
    else if (a === "f#" && sh.fonts) sh.fonts = sorted(sh.fonts, want, fontKey as any);
    else if (a === "p#") p.pages = sorted(p.pages, want, (q) => q.id);
    else if (a === "ps#") p.pages = p.pages.map((q) => (q.id === id ? { ...q, screens: want } : q));
    else if (p.parts[id]) { const q = p.parts[id] as Record<string, any>, f = ({ "n#": "nodes", "i#": "inputs", "l#": "timelines" } as Record<string, string>)[a]; if (q[f]) q[f] = sorted(q[f] as { id: string }[], want, (t) => t.id); }
  }
  if (sh.tokens && !sh.tokens.length) delete sh.tokens;
  if (sh.fonts && !sh.fonts.length) delete sh.fonts;
  if (sh.assets && !Object.keys(sh.assets).length) delete sh.assets;
  whole(p);
  return told;
}

/** Every screen on exactly one page, no page without a screen, and a first screen that is there. */
function whole(p: Project) {
  for (const [id, q] of Object.entries(p.parts)) if (!q.board.width || !q.board.height) delete p.parts[id];
  const seen = new Set<string>();
  p.pages = p.pages.map((q) => { const screens = q.screens.filter((id) => p.parts[id] && !seen.has(id) && seen.add(id)); return screens.length === q.screens.length ? q : { ...q, screens }; }).filter((q) => q.screens.length);
  const loose = Object.keys(p.parts).filter((id) => !seen.has(id));
  if (loose.length) p.pages = p.pages.length ? p.pages.map((q, i) => (i ? q : { ...q, screens: [...q.screens, ...loose] })) : [{ id: "p_1", name: "Page 1", screens: loose }];
  if (!p.parts[p.home]) p.home = p.pages[0]?.screens[0] ?? "";
}

/** Nothing when there isn't a whole screen in there. */
export function fromCells(cells: Iterable<[string, string]>): Project | null {
  const p: Project = { shared: {} as Shared, pages: [], parts: {}, home: "" };
  apply(p, cells);
  return p.home ? p : null;
}
export const docFrom = (cells: Iterable<[string, string]>): Doc | null => { const p = fromCells(cells); return p && join(p); };

/** What it takes to get from one to the other. */
export function diff(a: Cells, b: Cells): Patch {
  const out: Patch = new Map();
  for (const [k, v] of b) if (a.get(k) !== v) out.set(k, v);
  for (const k of a.keys()) if (!b.has(k)) out.set(k, null);
  return out;
}

/** Words are measured a hair differently by each browser. That isn't a change anyone made. */
export function quiet(patch: Patch, was: Cells): Patch {
  const out: Patch = new Map();
  for (const [k, v] of patch) {
    const old = was.get(k);
    if (v !== null && old !== undefined && /^n\/.*\/look\.(x|y|width|height)$/.test(k) && Math.abs(+v - +old) < 1.5) {
      const at = k.slice(0, k.lastIndexOf("/") + 1), type = was.get(`${at}type`), text = [...patch.keys()].some((o) => o.startsWith(at) && /look\.(text|font|lineHeight|letterSpacing|wrap)/.test(o));
      const held = was.has(`${at}rig`) || was.has(`${at}layout`);
      // Moving something by one on purpose has whole numbers on both ends, or moves only its place.
      const made = Number.isInteger(+v * 2) && Number.isInteger(+old * 2);
      if (!text && !made && (type === '"text"' || held)) continue;
    }
    out.set(k, v);
  }
  // The file's version goes along with a change that may need it. Opening a file isn't one, and it never goes back.
  const V = "s/formatVersion", to = out.get(V);
  if (to !== undefined && was.has(V) && (out.size === 1 || to === null || JSON.parse(to).localeCompare(JSON.parse(was.get(V)!), undefined, { numeric: true }) < 0)) out.delete(V);
  return out;
}

/** Two lists that grew apart from the same one: what each added and took out, and whichever moved things. */
export function joinOrder(base: string[], mine: string[], theirs: string[]): string[] {
  const inBase = new Set(base), inMine = new Set(mine), inTheirs = new Set(theirs);
  const kept = (l: string[], other: Set<string>) => l.filter((x) => inBase.has(x) && other.has(x)).join("\n");
  const both = base.filter((x) => inMine.has(x) && inTheirs.has(x)).join("\n");
  const [first, second, out1] = kept(mine, inTheirs) !== both ? [mine, theirs, inTheirs] : [theirs, mine, inMine];
  const out = first.filter((x) => !inBase.has(x) || out1.has(x)), have = new Set(out);
  second.forEach((x, i) => {
    if (inBase.has(x) || have.has(x)) return;
    let at = -1;
    for (let j = i - 1; j >= 0 && at < 0; j--) at = out.indexOf(second[j]);
    out.splice(at + 1, 0, x);
    have.add(x);
  });
  return out;
}

/** What both changed differently, about one thing. */
export interface Clash { id: string; screen: string; node?: string; keys: string[] }
/**
 * What I did since `base`, made to fit on top of what they did since. Lists join. Where both changed the same value
 * mine stays, and it's told, so the person can be asked.
 */
export function rebase(base: Cells, mine: Patch, theirs: Patch): { mine: Patch; clashes: Clash[] } {
  const out: Patch = new Map(), clashes = new Map<string, Clash>();
  const holder = (k: string) => { const [a, b, c] = k.split("/"); return a === "n" ? `n/${b}/${c}` : a === "b" || a === "m" ? `b/${b}` : k; };
  const taken = new Set([...theirs].filter(([k, v]) => v === null && /^n\/[^/]+\/[^/]+\/id$|^b\/[^/]+\/id$/.test(k)).map(([k]) => holder(k)));
  const goneMine = new Set([...mine].filter(([k, v]) => v === null && /^n\/[^/]+\/[^/]+\/id$|^b\/[^/]+\/id$/.test(k)).map(([k]) => holder(k)));
  const clash = (k: string) => { const id = holder(k), [a, b, c] = id.split("/"); let x = clashes.get(id); if (!x) clashes.set(id, (x = { id, screen: a === "n" || a === "b" ? dec(b) : "", ...(a === "n" && { node: dec(c) }), keys: [] })); x.keys.push(k); };
  const list = (s: string | null | undefined): string[] => (s ? JSON.parse(s) : []);
  for (const [k, v] of mine) {
    const t = theirs.get(k), at = holder(k);
    if (isOrder(k) && t !== undefined && v !== null) { const l = JSON.stringify(joinOrder(list(base.get(k)), list(v), list(t))); if (l !== t) out.set(k, l); continue; }
    if (t === v) continue;
    // They took the whole thing away, and I only changed it: it comes back only if I say so.
    if (taken.has(at) && !goneMine.has(at)) { clash(k); out.set(k, v); continue; }
    if (t !== undefined && !goneMine.has(at)) clash(k);
    out.set(k, v);
  }
  // I took something away that they went on working on: it stays away, all of it.
  for (const [k, v] of theirs) if (v !== null && goneMine.has(holder(k))) { out.set(k, null); clash(k); }
  // What I changed about something they took away needs the rest of it back.
  for (const c of clashes.values()) if (taken.has(c.id)) for (const [k, v] of base) if (holder(k) === c.id && !out.has(k)) { out.set(k, v); c.keys.push(k); }
  return { mine: out, clashes: [...clashes.values()] };
}

export const patched = (cells: Cells, patch: Patch): Cells => { const out = new Map(cells); for (const [k, v] of patch) if (v === null) out.delete(k); else out.set(k, v); return out; };
export const copyOf = (p: Project): Project => ({ shared: clone(p.shared), pages: clone(p.pages), parts: clone(p.parts), home: p.home });
