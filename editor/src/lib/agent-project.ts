// Projects of many screens for the Teqli connector for Claude: finding a screen, joining designs into one project,
// and the changes that are about screens and not layers. See project.ts for how a project is kept in a file.
import { clone, type Doc, type Link, uid } from "./model";
import { GAP, freeName, join, type Page, type Part, partOf, placeBeside, type Project, rectOf, sharedOf, split, unlink } from "./project";
import { SIZES, type Size } from "./templates";

export const isProject = (doc: Doc) => !!doc.screens?.length;
const nameOf = (p: Project, id: string) => p.parts[id].board.name ?? id;
export const orderOf = (p: Project) => p.pages.flatMap((x) => x.screens);

/** A screen by its id or name. Nothing means the one the project opens on. */
export function screenId(p: Project, which?: string): string {
  if (!which) return p.home;
  if (p.parts[which]) return which;
  const same = orderOf(p).filter((id) => nameOf(p, id).toLowerCase() === which.toLowerCase());
  if (same.length === 1) return same[0];
  if (same.length) throw new Error(`There are ${same.length} screens called "${which}". Use an id: ${same.join(", ")}`);
  throw new Error(`There is no screen "${which}". There are: ${orderOf(p).map((id) => `${nameOf(p, id)} (${id})`).join(", ")}`);
}
/** One screen as a design of its own, with what it shares with the rest. */
export const viewOf = (p: Project, id: string): Doc => ({ ...p.shared, ...p.parts[id] }) as Doc;
export function putBack(p: Project, id: string, doc: Doc) { p.parts[id] = partOf(doc); p.shared = sharedOf(doc); }

/** One screen of a file, as a design of its own. */
export function screen(doc: Doc, which?: string): Doc {
  if (!isProject(doc) && !which) return doc;
  const p = split(doc), id = screenId(p, which);
  return viewOf(p, id);
}
/** Every page with its screens and where they are. */
export function screens(doc: Doc) {
  const p = split(doc);
  return p.pages.map((x) => ({ id: x.id, name: x.name, screens: x.screens.map((id) => {
    const b = p.parts[id].board, links = (p.parts[id].nodes ?? []).filter((n) => n.link?.to && p.parts[n.link.to]).map((n) => `${n.name ?? n.id} → ${nameOf(p, n.link!.to!)}`);
    return { id, name: nameOf(p, id), x: b.x ?? 0, y: b.y ?? 0, width: b.width, height: b.height, ...(id === p.home && orderOf(p).length > 1 && { opensFirst: true }), ...(links.length && { links }) };
  }) }));
}

// ---- joining -----------------------------------------------------------------------------------

/** Change ids wherever they are pointed to: `at` says which keys of an object hold one. */
function repoint(x: unknown, at: (key: string, holder: string) => Map<string, string> | undefined, holder = "") {
  if (!x || typeof x !== "object") return;
  for (const [k, v] of Object.entries(x)) {
    if (typeof v === "string") { const to = at(k, holder)?.get(v); if (to) (x as Record<string, unknown>)[k] = to; }
    else repoint(v, at, Array.isArray(x) ? holder : k);
  }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The name itself, or with the first free number after it. */
const freeAs = (taken: string[], name: string) => { let i = 2; if (!taken.includes(name)) return name; while (taken.includes(`${name} ${i}`)) i++; return `${name} ${i}`; };
const spotOn = (parts: Record<string, Part>, page: Page, by: string, size: { width: number; height: number }) => {
  const near = page.screens.includes(by) ? by : page.screens.at(-1);
  return near ? placeBeside(rectOf(parts[near]), page.screens.filter((s) => s !== near).map((s) => rectOf(parts[s])), size) : { x: 0, y: 0 };
};
const free = (id: string, taken: (x: string) => boolean) => { let i = 2; while (taken(`${id}_${i}`)) i++; return `${id}_${i}`; };

export interface Joining { doc: Doc; name: string; page?: string }
/** Several designs as one project: one set of fonts and pictures, each design a screen that looks as it did. */
export function joinDesigns(items: Joining[], name: string): { doc: Doc; notes: string[] } {
  if (!items.length) throw new Error("Give at least one design.");
  const notes: string[] = [], parts: Record<string, Part> = {}, pages: Page[] = [], placed: Page[] = [];
  const all = items.map((i) => ({ ...i, p: split(i.doc) }));
  // A project has one style: the first design that has one gives it, so its shared values go in first.
  const lead = all.find((i) => i.p.shared.style) ?? all[0], shared = clone(lead.p.shared);
  shared.name = name;
  let home = "";
  for (const it of all) {
    const own = it.p.shared, ids = new Map<string, string>(), tokens = new Map<string, string>(), pics = new Map<string, string>();
    if (it !== lead) {
      const styled = own.style && !same(own.style, shared.style);
      if (styled) notes.push(`${it.name} had a style of its own and now follows the project's.`);
      const have = new Map(shared.tokens?.map((t) => [t.id, t])), more = clone(own.tokens ?? []).filter((t) => { const h = have.get(t.id); return !h || (!styled && !(same(h.value, t.value) && same(h.dark, t.dark))); });
      const taken = new Set([...have.keys(), ...(own.tokens ?? []).map((t) => t.id)]);
      for (const t of more) if (have.has(t.id)) { const id = free(t.id, (x) => taken.has(x)); taken.add(id); tokens.set(t.id, id); t.id = id; t.name = `${t.name} (${it.name})`; }
      for (const t of more) { if (t.of) t.of = tokens.get(t.of) ?? t.of; if (t.ofDark) t.ofDark = tokens.get(t.ofDark) ?? t.ofDark; }
      if (more.length) shared.tokens = [...(shared.tokens ?? []), ...more];
      for (const [id, a] of Object.entries(own.assets ?? {})) {
        const mine = shared.assets?.[id], to = mine && mine.data !== a.data ? free(id, (x) => !!shared.assets?.[x] || !!own.assets?.[x]) : id;
        if (to !== id) pics.set(id, to);
        if (!mine || to !== id) shared.assets = { ...shared.assets, [to]: a };
      }
      const fonts = (own.fonts ?? []).filter((f) => !shared.fonts?.some((x) => x.family === f.family && x.weight === f.weight));
      if (fonts.length) shared.fonts = [...(shared.fonts ?? []), ...fonts];
      const inks = (own.inks ?? []).filter((i) => !shared.inks?.some((x) => x.color === i.color));
      if (inks.length) shared.inks = [...(shared.inks ?? []), ...inks];
    }
    for (const id of orderOf(it.p)) ids.set(id, parts[id] || !id || id === "b_1" ? uid("b") : id);
    const many = ids.size > 1;
    for (const [was, id] of ids) {
      const part = clone(it.p.parts[was]);
      repoint(part.nodes, (k, holder) => (holder === "link" && k === "to") || (holder === "props" && /^to\d$/.test(k)) ? ids : holder === "tokens" ? tokens : k === "image" ? pics : undefined);
      repoint(part.board, (_, holder) => (holder === "tokens" ? tokens : undefined));
      part.board.id = id;
      if (!many) { part.board.name = it.name; delete part.board.x; delete part.board.y; }
      parts[id] = part;
    }
    home ||= ids.get(it.p.home)!;
    // A project keeps its own pages, unless told which page to go on. A single design goes on the page asked for, or the first.
    if (many && !it.page) {
      for (const x of it.p.pages) { const page = { id: uid("p"), name: pages.some((y) => y.name === x.name) ? `${x.name} (${it.name})` : x.name, screens: x.screens.map((s) => ids.get(s)!) }; pages.push(page); placed.push(page); }
      continue;
    }
    const at = it.page ?? "", page = pages.find((x) => (at ? x.name === at : true)) ?? { id: uid("p"), name: at || freeName(pages.map((x) => x.name), "Page"), screens: [] };
    if (!pages.includes(page)) pages.push(page);
    for (const id of ids.values()) {
      const b = parts[id].board;
      b.name = freeAs(page.screens.map((s) => parts[s].board.name!), b.name || "Screen");
      // On a page somebody has laid out already, it goes beside what is there. Other pages are laid out at the end.
      if (placed.includes(page)) Object.assign(b, spotOn(parts, page, "", b));
      page.screens.push(id);
    }
  }
  for (const page of pages) if (!placed.includes(page)) layOut(page.screens.map((id) => parts[id]));
  return { doc: join({ shared, pages, parts, home }), notes };
}
/** Rows of screens, about as wide as they are tall, with room above each for its name. */
export function layOut(parts: Part[]) {
  const area = parts.reduce((s, p) => s + (p.board.width + GAP) * (p.board.height + GAP), 0), wide = Math.max(Math.sqrt(area * 1.5), ...parts.map((p) => p.board.width));
  // Names keep their size on the screen, so the more there is to fit in view, the more room they need.
  const row = Math.round(Math.max(GAP * 2, wide * 0.06));
  let x = 0, y = 0, tall = 0;
  for (const { board: b } of parts) {
    if (x && x + b.width > wide) { x = 0; y += tall + row; tall = 0; }
    b.x = x; b.y = y;
    x += b.width + GAP; tall = Math.max(tall, b.height);
  }
}

// ---- changing which screens there are ----------------------------------------------------------------

export type ScreenEdit =
  | { op: "screen_add"; name?: string; page?: string; size?: string; width?: number; height?: number; background?: string; copy?: string; screen?: string }
  | { op: "screen_set"; screen?: string; name?: string; page?: string; x?: number; y?: number; opensFirst?: boolean }
  | { op: "screen_remove"; screen: string }
  | { op: "link"; id: string; to?: string; back?: boolean; how?: Link["how"]; time?: number; over?: Link["over"]; none?: boolean; screen?: string };
export const isScreenEdit = (e: { op: string }): e is ScreenEdit => ["screen_add", "screen_set", "screen_remove", "link"].includes(e.op);

function pageFor(p: Project, name: string): Page {
  let page = p.pages.find((x) => x.name.toLowerCase() === name.toLowerCase() || x.id === name);
  if (!page) p.pages.push((page = { id: uid("p"), name, screens: [] }));
  return page;
}

/** Make one change to the project. Returns the screen to go on working on, and what was done. */
export function changeScreens(p: Project, at: string, e: ScreenEdit): { at: string; done: string } {
  const pageOf = (id: string) => p.pages.find((x) => x.screens.includes(id))!;
  switch (e.op) {
    case "screen_add": {
      const by = e.copy ? screenId(p, e.copy) : at, from = p.parts[by], size = e.size ? SIZES[e.size as Size] : undefined;
      if (e.size && !size) throw new Error(`There is no size "${e.size}". There are: ${Object.keys(SIZES).join(", ")}`);
      if (e.copy && (e.size || e.width || e.height)) throw new Error("Copy the screen first, then resize the copy with board.");
      from.board.name ??= "Screen 1";
      const page = e.page ? pageFor(p, e.page) : pageOf(by), id = uid("b"), taken = page.screens.map((s) => nameOf(p, s));
      if (e.name && taken.some((t) => t.toLowerCase() === e.name!.toLowerCase())) throw new Error(`${page.name} already has a screen called "${e.name}".`);
      const { type, width, height, background, tokens } = from.board;
      const made: Part = e.copy ? clone(from) : { board: { id, type, width: size?.[1] ?? e.width ?? width, height: size?.[2] ?? e.height ?? height, background, ...(tokens && { tokens: clone(tokens) }) }, nodes: [], inputs: [] };
      if (e.background) { made.board.background = e.background; delete made.board.tokens?.background; }
      Object.assign(made.board, { id, name: e.name || freeName(taken, "Screen"), ...spotOn(p.parts, page, by, made.board) });
      p.parts[id] = made;
      page.screens.push(id);
      return { at: id, done: `added screen "${made.board.name}" (${id}) on ${page.name}` };
    }
    case "screen_set": {
      const id = e.screen ? screenId(p, e.screen) : at, b = p.parts[id].board;
      if (e.name) b.name = e.name;
      if (e.page) {
        const from = pageOf(id), to = pageFor(p, e.page);
        if (from !== to) { Object.assign(b, spotOn(p.parts, to, "", b)); from.screens = from.screens.filter((s) => s !== id); to.screens.push(id); p.pages = p.pages.filter((x) => x.screens.length); }
      }
      if (e.x !== undefined) b.x = e.x;
      if (e.y !== undefined) b.y = e.y;
      if (e.opensFirst) p.home = id;
      return { at: id, done: `changed screen ${nameOf(p, id)}` };
    }
    case "screen_remove": {
      const id = screenId(p, e.screen || "?"), name = nameOf(p, id), gone = new Set([id]);
      if (orderOf(p).length < 2) throw new Error("A project needs at least one screen.");
      p.pages = p.pages.map((x) => ({ ...x, screens: x.screens.filter((s) => s !== id) })).filter((x) => x.screens.length);
      delete p.parts[id];
      for (const s of Object.keys(p.parts)) {
        p.parts[s] = unlink(p.parts[s], gone);
        for (const n of p.parts[s].nodes ?? []) if (n.element) for (const [k, v] of Object.entries(n.element.props)) if (/^to\d$/.test(k) && v === id) delete n.element.props[k];
      }
      if (p.home === id) p.home = p.pages[0].screens[0];
      return { at: at === id ? p.home : at, done: `removed screen ${name}` };
    }
    case "link": {
      const n = p.parts[at].nodes?.find((x) => x.id === e.id);
      if (!n) throw new Error(`There is no layer "${e.id}" on ${nameOf(p, at)}. Read the screen to see the ids.`);
      if (n.part) throw new Error(`"${e.id}" is drawn by the element "${n.part}". Link that instead.`);
      if (e.none) { delete n.link; return { at, done: `${n.name ?? n.id} leads nowhere now` }; }
      if (!e.to && !e.back) throw new Error("Say which screen it goes to, or back: true.");
      const to = e.to ? screenId(p, e.to) : undefined;
      n.link = { ...(to ? { to } : { back: true as const }), ...(e.how && { how: e.how }), ...(e.time !== undefined && { time: e.time }), ...(to && e.over && { over: e.over }) };
      return { at, done: `pressing ${n.name ?? n.id} ${to ? `opens ${nameOf(p, to)}${e.over ? " over this screen" : ""}` : "goes back"}` };
    }
  }
}
