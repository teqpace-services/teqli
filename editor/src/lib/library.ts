// Libraries: components kept outside any one design, so others can use them and be brought up to date.
import { components, detach, settle } from "./compose";
import { clone, type Doc, find, type TeqNode, uid, withParts } from "./model";
import { store } from "./store";
import { tidy } from "./files";

/** `made` goes up each time it's saved, so designs can tell that theirs is old. */
export interface Library { id: string; name: string; made: number; doc: Doc }
const KEY = "teqli.libraries";

export async function loadLibraries(): Promise<Library[]> {
  try { return JSON.parse((await store.load(KEY)) ?? "[]"); } catch { return []; }
}
export const saveLibraries = (list: Library[]) => store.save(KEY, JSON.stringify(list));

/** Only the design's main components and what they need. */
export function asLibrary(doc: Doc, made = Date.now()): Library {
  const out = clone(doc), mains = components(out).filter((m) => !m.from);
  if (!mains.length) throw new Error("This design has no components of its own. Select a layer and choose Make component first.");
  const ids = mains.map((m) => m.id), inside = new Set(withParts(out, ids).map((n) => n.id));
  // A copy of another component inside one becomes plain layers, so each stands on its own.
  for (const n of [...out.nodes!]) if (n.instance && inside.has(n.id)) detach(out, n.id);
  out.nodes = withParts(out, ids);
  for (const m of mains) if (m.rig && !ids.includes(m.rig.parent) && !out.nodes.some((n) => n.id === m.rig!.parent)) delete m.rig;
  const used = { tokens: new Set(out.nodes.flatMap((n) => Object.values(n.tokens ?? {}))), timelines: new Set(out.nodes.flatMap(movements)) };
  out.tokens = out.tokens?.filter((t) => used.tokens.has(t.id));
  out.timelines = out.timelines?.filter((t) => used.timelines.has(t.id));
  const text = JSON.stringify(out.nodes);
  out.inputs = out.inputs?.filter((i) => text.includes(`"input":${JSON.stringify(i.id)}`));
  const fonts = new Set(out.nodes.map((n) => n.look.font));
  out.fonts = out.fonts?.filter((f) => fonts.has(f.family));
  delete out.madeFrom;
  return { id: doc.library ?? uid("lib"), name: doc.name ?? "Library", made, doc: tidy(out) };
}
function movements(n: TeqNode): string[] {
  return [...(n.tracks ?? []).map((t) => t.timeline), ...(n.behavior?.rules ?? []).flatMap((r) => r.then.flatMap((a) => ("play" in a ? [a.play] : "stop" in a ? [a.stop] : [])))];
}

/** The layers of one component as they are called in a design that uses it. The same names each time, so changes made to copies are kept. */
function piece(lib: Library, of: string) {
  const name = (id: string) => `${lib.id}-${id}`, source = withParts(lib.doc, [of]), ids = new Set(source.map((n) => n.id));
  const nodes = clone(source).map((n) => {
    n.id = name(n.id);
    if (n.rig) { if (ids.has(n.rig.parent)) n.rig.parent = name(n.rig.parent); else delete n.rig; }
    if (n.mask) { if (ids.has(n.mask)) n.mask = name(n.mask); else delete n.mask; }
    if (n.look.image) n.look.image = name(n.look.image);
    for (const t of n.tracks ?? []) t.timeline = name(t.timeline);
    for (const r of n.behavior?.rules ?? []) for (const a of r.then) { if ("play" in a) a.play = name(a.play); if ("stop" in a) a.stop = name(a.stop); }
    return n;
  });
  nodes.find((n) => n.id === name(of))!.from = { library: lib.id, made: lib.made };
  return { nodes, name };
}
function needs(doc: Doc, lib: Library, nodes: TeqNode[], name: (id: string) => string) {
  const L = lib.doc, pictures = new Set(nodes.map((n) => n.look.image)), moves = new Set(nodes.flatMap(movements)), colours = new Set(nodes.flatMap((n) => Object.values(n.tokens ?? {})));
  doc.assets = { ...doc.assets, ...Object.fromEntries(Object.entries(L.assets ?? {}).map(([id, a]) => [name(id), a] as const).filter(([id]) => pictures.has(id))) };
  const lines = (L.timelines ?? []).map((t) => ({ ...t, id: name(t.id) })).filter((t) => moves.has(t.id));
  doc.timelines = [...(doc.timelines ?? []).filter((t) => !lines.some((x) => x.id === t.id)), ...lines];
  // A design's own shared colours win, so a component takes on the look of where it's used.
  doc.tokens = [...(doc.tokens ?? []), ...(L.tokens ?? []).filter((t) => colours.has(t.id) && !doc.tokens?.some((x) => x.id === t.id))];
  doc.inputs = [...(doc.inputs ?? []), ...(L.inputs ?? []).filter((i) => JSON.stringify(nodes).includes(`"input":${JSON.stringify(i.id)}`) && !doc.inputs?.some((x) => x.id === i.id))];
  doc.fonts = [...(doc.fonts ?? []), ...(L.fonts ?? []).filter((f) => nodes.some((n) => n.look.font === f.family) && !doc.fonts?.some((x) => x.family === f.family && x.weight === f.weight))];
}

/** Put a library's component in a design for the first time. Returns the id of its main component there. */
export function bring(doc: Doc, lib: Library, of: string, x: number, y: number): string {
  const { nodes, name } = piece(lib, of), main = nodes.find((n) => n.id === name(of))!;
  needs(doc, lib, nodes, name);
  const dx = x - main.look.x, dy = y - main.look.y;
  for (const n of nodes) { n.look.x += dx; n.look.y += dy; }
  doc.nodes = [...(doc.nodes ?? []), ...nodes];
  return main.id;
}
/** The design's main components that a library has newer ones of. */
export const behind = (doc: Doc, lib: Library) => components(doc).filter((n) => n.from?.library === lib.id && n.from.made < lib.made && find(lib.doc, n.id.slice(lib.id.length + 1)));

export function update(doc: Doc, lib: Library) {
  for (const old of behind(doc, lib)) {
    const { nodes, name } = piece(lib, old.id.slice(lib.id.length + 1)), main = nodes.find((n) => n.id === old.id)!;
    needs(doc, lib, nodes, name);
    const dx = old.look.x - main.look.x, dy = old.look.y - main.look.y;
    for (const n of nodes) { n.look.x += dx; n.look.y += dy; }
    if (old.rig) main.rig = old.rig;
    if (old.pin) main.pin = old.pin;
    const gone = new Set(withParts(doc, [old.id]).map((n) => n.id)), at = doc.nodes!.findIndex((n) => gone.has(n.id));
    const rest = doc.nodes!.filter((n) => !gone.has(n.id));
    rest.splice(at, 0, ...nodes);
    doc.nodes = rest;
  }
  settle(doc);
}
