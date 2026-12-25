// What the Teqli connector for Claude does to designs: the same templates, presets, icons and elements as the editor,
// without a screen. `pnpm build:agent` writes ../mcp/kit.js, which ../mcp/server.js uses.
import { changeScreens, isProject, isScreenEdit, putBack, type ScreenEdit, screenId, screens, viewOf } from "./agent-project";
import { ALIVE, giveLife, still } from "./alive";
import { putIn, setMeasure, settle, type Measure } from "./compose";
import { elementId, type Kind } from "./element-kit";
import { newElement } from "./element-samples";
import { KINDS, kindOf } from "./elements";
import { boxOf, clone, type Doc, find, type Look, type NodeType, PRESETS, readableOn, removeNodes, reorder, type TeqNode, uid } from "./model";
import { join, split } from "./project";
import { resizeBoard } from "./resize";
import { aBlank } from "./starters";
import { adopt } from "./style";
import { TEMPLATES } from "./template-list";
import { build, PALETTES, ROLES, SIZES, type Palette, type Size, type Template, type Words } from "./templates";
import { loadTeqons, makeIcon, STYLES } from "./teqons";
import { diffLines } from "./vcs";

export { joinDesigns, screen, screens } from "./agent-project";
export { diff, docFrom, patched, quiet, rebase, toCells } from "./cells";
export { tidy } from "./files";
export { diffLines, setMeasure, type Measure };

// ---- what there is ------------------------------------------------------------------------

export const sizes = () => Object.entries(SIZES).map(([id, [name, width, height, kind]]) => ({ id, name, width, height, kind }));
export const palettes = () => Object.entries(PALETTES).map(([id, p]) => ({ id, ...p }));

export function templates(search = "", category = "") {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return TEMPLATES.filter((t) => (!category || t.category.toLowerCase() === category.toLowerCase()) &&
    words.every((w) => `${t.id} ${t.name} ${t.category} ${t.words.title} ${t.words.sub ?? ""} ${SIZES[t.size][0]}`.toLowerCase().includes(w)))
    .map((t) => ({ id: t.id, name: t.name, category: t.category, size: t.size, palette: t.palette, layout: t.layout, words: t.words }));
}
export const categories = () => [...new Set(TEMPLATES.map((t) => t.category))];

export const presets = () => ALIVE.map(({ id, name, about, group, when, writes }) => ({ id, name, about, group, ...(when && { startsWhen: when }), ...(writes && { textOnly: true }) }));
export const personalities = () => Object.keys(PRESETS);

export function elements(search = "") {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return KINDS.filter((k) => words.every((w) => `${k.id} ${k.name} ${k.about} ${k.kin ?? ""}`.toLowerCase().includes(w)))
    .map((k) => ({ id: k.id, name: k.name, about: k.about, kin: k.kin ?? k.group, width: k.width, props: k.props.map((p) => ({ id: p.id, name: p.name, type: p.type, ...(p.options && { options: p.options.map(([v]) => v) }) })), start: k.start, ...(k.sets && { inputs: k.sets.map(([id, about]) => `${id}: ${about}`) }) }));
}

export async function icons(search = "", most = 60) {
  const lib = await loadTeqons(), words = search.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const inCat = new Map<string, string>();
  for (const [cat, names] of Object.entries(lib.categories)) for (const n of names) inCat.set(n, cat);
  const hit = lib.names.filter((n) => !words.length || words.some((w) => n.includes(w) || (inCat.get(n) ?? "").toLowerCase().includes(w)));
  return { total: lib.names.length, found: hit.length, names: hit.slice(0, most), styles: STYLES.map(([id]) => id) };
}

// ---- making designs ------------------------------------------------------------------------

export async function fromTemplate(o: { template: string; words?: Partial<Words>; palette?: string; size?: string; name?: string }): Promise<Doc> {
  const t = TEMPLATES.find((x) => x.id === o.template || x.name.toLowerCase() === o.template.toLowerCase());
  if (!t) throw new Error(`There is no template "${o.template}". Search with teqli_catalog (what: templates).`);
  if (o.palette && !(o.palette in PALETTES)) throw new Error(`There is no palette "${o.palette}". There are: ${Object.keys(PALETTES).join(", ")}`);
  if (o.size && !(o.size in SIZES)) throw new Error(`There is no size "${o.size}". There are: ${Object.keys(SIZES).join(", ")}`);
  const words = { ...t.words, ...o.words } as Words;
  for (const k of Object.keys(words) as (keyof Words)[]) if (words[k] === "" || words[k] === null) delete words[k];
  const made: Template = { ...t, words, palette: (o.palette ?? t.palette) as Palette };
  const doc = await build(made, (o.size ?? t.size) as Size);
  if (o.name) doc.name = o.name;
  return doc;
}

export function blank(o: { name?: string; width?: number; height?: number; kind?: string; background?: string }): Doc {
  const kind = o.kind ?? "graphic", doc = aBlank(o.name ?? "Untitled", o.width ?? (kind === "app" ? 390 : 1080), o.height ?? (kind === "app" ? 844 : 1080), kind);
  if (o.background) doc.board.background = o.background;
  settle(doc);
  return doc;
}

// ---- reading -----------------------------------------------------------------------------------

const r1 = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * 10) / 10);
/** A design in a few lines: what a person would need to know to change it. In a project, one screen of it. */
export function outline(file: Doc, which?: string) {
  const p = isProject(file) || which ? split(file) : undefined, at = p && screenId(p, which), doc = p ? viewOf(p, at!) : file;
  const kids = new Map<string, TeqNode[]>();
  for (const n of doc.nodes ?? []) if (!n.part) { const p = n.rig?.parent ?? ""; kids.set(p, [...(kids.get(p) ?? []), n]); }
  const layer = (n: TeqNode): Record<string, unknown> => {
    const k = n.look, b = boxOf(n);
    return {
      id: n.id, type: n.type, ...(n.name && { name: n.name }),
      box: { left: r1(b.x), top: r1(b.y), width: r1(b.width), height: r1(b.height) },
      ...(k.text !== undefined && { text: k.text, fontSize: r1(k.fontSize), ...(k.fontWeight && { fontWeight: k.fontWeight }), ...(k.textColor && { textColor: k.textColor }), ...(k.align && { align: k.align }) }),
      ...(k.fill && { fill: k.fill }), ...(k.gradient && { gradient: k.gradient }), ...(k.stroke && { stroke: k.stroke, strokeWidth: r1(k.strokeWidth) }),
      ...(k.cornerRadius && { cornerRadius: k.cornerRadius }), ...Object.fromEntries((["corners", "fills", "strokeAlign", "strokes", "shadow", "shadows", "runs", "underline", "strike", "case", "list", "maxLines"] as const).filter((p) => k[p] !== undefined).map((p) => [p, k[p]])), ...(k.rotation && { rotation: k.rotation }), ...(k.opacity !== undefined && k.opacity !== 1 && { opacity: k.opacity }),
      ...(k.icon && { icon: k.icon.name, iconStyle: k.icon.style }), ...(k.image && { image: doc.assets?.[k.image]?.name ?? k.image }),
      ...(n.tokens && Object.keys(n.tokens).length && { follows: n.tokens }),
      ...(n.link && { link: n.link }),
      ...(n.element && { element: n.element.kind, props: n.element.props }),
      ...((n.behavior || n.tracks) && { life: [...new Set([...(n.behavior?.behaviors ?? []).map((x) => x.type), ...(n.tracks ?? []).map((t) => `timeline:${t.timeline}`), ...(n.behavior?.rules?.length ? ["rules"] : [])])] }),
      ...(kids.get(n.id)?.length && { inside: kids.get(n.id)!.map(layer) }),
    };
  };
  const { board } = doc, colours = (doc.tokens ?? []).filter((t) => t.type === "color" && typeof t.value === "string");
  // A style has dozens of shades: name only those something here follows.
  const used = new Set([board, ...(doc.nodes ?? [])].flatMap((n) => Object.values(n.tokens ?? {})));
  const shown = colours.length > 12 ? colours.filter((t) => used.has(t.id)) : colours;
  return {
    name: doc.name, ...(isProject(file) && { screen: { id: at, name: doc.board.name }, pages: screens(file) }), board: { kind: board.type, width: board.width, height: board.height, background: board.background, ...(board.print && { printWidthMm: board.print.width }), ...(board.tokens && { follows: board.tokens }) },
    colours: shown.map((t) => ({ id: t.id, name: t.name, value: t.value })), ...(shown.length < colours.length && { moreColours: `${colours.length - shown.length} more in the style, like ${colours.filter((t) => !used.has(t.id)).slice(0, 6).map((t) => t.id).join(", ")}` }),
    ...(doc.madeFrom && { template: doc.madeFrom.template }),
    timelines: doc.timelines ?? [], inputs: doc.inputs ?? [],
    layers: (kids.get("") ?? []).map(layer),
  };
}

// ---- changing ----------------------------------------------------------------------------------

export type Edit =
  | { op: "set"; id: string; look?: Partial<Look> & { left?: number; top?: number }; name?: string }
  | { op: "add"; type: NodeType | "icon"; id?: string; name?: string; look?: Partial<Look> & { left?: number; top?: number }; icon?: string; iconStyle?: string; inside?: string; image?: { data: string; type: string; name?: string; width?: number; height?: number } }
  | { op: "element"; kind: string; id?: string; props?: Record<string, string | number | boolean>; x?: number; y?: number; width?: number; inside?: string }
  | { op: "element_props"; id: string; props: Record<string, string | number | boolean> }
  | { op: "remove"; ids: string[] }
  | { op: "order"; ids: string[]; to: "up" | "down" | "top" | "bottom" }
  | { op: "alive"; id: string; preset: string }
  | { op: "still"; id: string }
  | { op: "personality"; id: string; preset?: string; sliders?: Record<string, number> }
  | { op: "colour"; id: string; value: string }
  | { op: "palette"; palette: string }
  | { op: "board"; width?: number; height?: number; size?: string; background?: string; name?: string };

const SHAPES: NodeType[] = ["rect", "ellipse", "text", "path", "image", "frame", "group"];
/** Left and top are easier to think in; a look's x and y are its centre. */
function centred(look: Partial<Look> & { left?: number; top?: number }, was?: Look): Partial<Look> {
  const { left, top, ...k } = look, w = k.width ?? was?.width ?? 0, h = k.height ?? was?.height ?? 0;
  if (left !== undefined) k.x = left + w / 2;
  if (top !== undefined) k.y = top + h / 2;
  return k;
}
/** Changing a colour by hand stops it following a shared one, as in the editor. */
function own(n: { tokens?: Record<string, string> }, keys: string[]) {
  if (!n.tokens) return;
  for (const k of keys) { delete n.tokens[k]; if (k === "fontSize" || k === "fontWeight" || k === "font") delete n.tokens.words; }
  if (!Object.keys(n.tokens).length) delete n.tokens;
}
const need = (doc: Doc, id: string) => {
  const n = find(doc, id);
  if (!n) throw new Error(`There is no layer "${id}". Read the design to see the ids.`);
  return n;
};
const freeId = (doc: Doc, base: string) => {
  const slug = base.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "layer";
  let id = slug;
  for (let i = 2; find(doc, id) || doc.inputs?.some((x) => x.id.startsWith(`${id}.`)); i++) id = `${slug}_${i}`;
  return id;
};

/**
 * Make each change in turn, on the screen given, or the one a change names, or the one last added. Returns what was
 * done, one line each, and the screen it ended on. Leaves the design settled.
 */
export async function editProject(doc: Doc, edits: ((Edit & { screen?: string }) | ScreenEdit)[], which?: string): Promise<{ done: string[]; screen?: string }> {
  if (!isProject(doc) && !which && !edits.some((e) => isScreenEdit(e) || e.screen)) return { done: await edit(doc, edits as Edit[]) };
  const p = split(doc), done: string[] = [], touched = new Set<string>(), shared = () => JSON.stringify([p.shared.tokens, p.shared.style]), was = shared();
  let at = screenId(p, which);
  for (const [i, e] of edits.entries()) {
    try {
      if (e.screen && e.op !== "screen_remove") at = screenId(p, e.screen);
      if (isScreenEdit(e)) { const r = changeScreens(p, at, e); at = r.at; done.push(r.done); }
      else { const view = viewOf(p, at); done.push(await one(view, e)); putBack(p, at, view); }
      touched.add(at);
    } catch (err) { throw new Error(`Change ${i + 1} (${e.op}): ${(err as Error).message}`); }
  }
  // A shared colour or a style reaches every screen.
  for (const id of shared() === was ? touched : Object.keys(p.parts)) if (p.parts[id]) { const view = viewOf(p, id); settle(view); await repaintIcons(view); putBack(p, id, view); }
  const out = join(p) as unknown as Record<string, unknown>, into = doc as unknown as Record<string, unknown>;
  for (const k of Object.keys(into)) delete into[k];
  Object.assign(into, out);
  return { done, screen: at };
}

/** The same for a design of one screen. */
export async function edit(doc: Doc, edits: Edit[]): Promise<string[]> {
  const done: string[] = [];
  for (const [i, e] of edits.entries()) {
    try { done.push(await one(doc, e)); } catch (err) { throw new Error(`Change ${i + 1} (${e.op}): ${(err as Error).message}`); }
  }
  settle(doc);
  await repaintIcons(doc);
  return done;
}

async function one(doc: Doc, e: Edit): Promise<string> {
  switch (e.op) {
    case "set": {
      const n = need(doc, e.id), look = centred(e.look ?? {}, n.look);
      if (n.part) throw new Error(`"${e.id}" is drawn by the element "${n.part}". Change that element's props instead.`);
      own(n, Object.keys(look));
      if (look.gradient) own(n, ["fill"]);
      Object.assign(n.look, look);
      for (const [k, v] of Object.entries(look)) if (v === null) delete (n.look as unknown as Record<string, unknown>)[k];
      if (look.text !== undefined) delete n.look.lines;
      if (e.name) n.name = e.name;
      return `changed ${n.name ?? n.id}: ${Object.keys(look).join(", ") || "name"}`;
    }
    case "add": {
      const type: NodeType = e.type === "icon" ? "teqon" : e.type;
      if (type !== "teqon" && !SHAPES.includes(type)) throw new Error(`Can't add a "${e.type}". Use rect, ellipse, text, path, icon, image, frame or group, or an element.`);
      const look = centred({ width: 200, height: type === "text" ? 60 : 200, x: doc.board.width / 2, y: doc.board.height / 2, ...e.look });
      if (type === "text") Object.assign(look, { text: look.text ?? "Text", fontSize: look.fontSize ?? 32, textColor: look.textColor ?? readableOn(doc.board.background ?? "#FFFFFF"), align: look.align ?? "left" }, look);
      else if (!look.fill && !look.stroke && !look.gradient && type !== "image" && type !== "group") look.fill = type === "teqon" ? "#011B33" : "#BC2229";
      const n: TeqNode = { id: e.id && !find(doc, e.id) ? e.id : freeId(doc, e.name ?? e.icon ?? type), type, name: e.name ?? (type === "teqon" ? e.icon : type === "text" ? String(look.text).slice(0, 24) : type), look: look as Look };
      if (type === "teqon") {
        if (!e.icon) throw new Error("Say which icon. Find names with teqli_catalog (what: icons).");
        if (!look.stroke) n.look.stroke = "#BC2229";
        n.look.icon = await makeIcon(e.icon, { style: e.iconStyle ?? "duo", fill: n.look.fill!, stroke: n.look.stroke! });
      }
      if (type === "image") {
        if (!e.image) throw new Error("A picture needs a file.");
        const id = uid("a");
        doc.assets = { ...doc.assets, [id]: { type: e.image.type, data: e.image.data, ...(e.image.name && { name: e.image.name }), ...(e.image.width && { width: e.image.width, height: e.image.height }) } };
        n.look.image = id; n.look.fit ??= "cover";
      }
      doc.nodes = [...(doc.nodes ?? []), n];
      if (e.inside) { need(doc, e.inside); putIn(doc, [n.id], e.inside); }
      return `added ${type === "teqon" ? "icon" : type} "${n.id}"`;
    }
    case "element": {
      const kind = kindOf(e.kind) ?? KINDS.find((k) => k.name.toLowerCase() === e.kind.toLowerCase());
      if (!kind) throw new Error(`There is no element "${e.kind}". Search with teqli_catalog (what: elements).`);
      if (!doc.style) adopt(doc);
      const id = e.id && !find(doc, e.id) ? e.id : elementId(kind.id, (x) => !!find(doc, x) || !!doc.inputs?.some((i) => i.id.startsWith(`${x}.`)));
      const w = Math.min(e.width ?? kind.width, doc.board.width - 32);
      const node = newElement(kind as Kind, id, e.x ?? doc.board.width / 2, e.y ?? doc.board.height / 2, w, e.props);
      if (kind.over) node.fixed = true;
      doc.nodes = [...(doc.nodes ?? []), node];
      if (e.inside) { need(doc, e.inside); putIn(doc, [id], e.inside); }
      return `added a ${kind.name} element "${id}"`;
    }
    case "element_props": {
      const n = need(doc, e.id);
      if (!n.element) throw new Error(`"${e.id}" is not an element.`);
      n.element.props = { ...n.element.props, ...e.props };
      return `set ${Object.keys(e.props).join(", ")} on ${n.id}`;
    }
    case "remove": {
      for (const id of e.ids) need(doc, id);
      removeNodes(doc, e.ids);
      return `removed ${e.ids.join(", ")}`;
    }
    case "order": {
      for (const id of e.ids) need(doc, id);
      reorder(doc, e.ids, e.to);
      return `moved ${e.ids.join(", ")} ${e.to === "up" || e.to === "top" ? "forward" : "back"}`;
    }
    case "alive": {
      const n = need(doc, e.id), p = ALIVE.find((a) => a.id === e.preset || a.name.toLowerCase() === e.preset.toLowerCase());
      if (!p) throw new Error(`There is no preset "${e.preset}". See teqli_catalog.`);
      if (p.writes && n.type !== "text") throw new Error(`"${p.name}" is for words only.`);
      giveLife(doc, n.id, p);
      return `${n.name ?? n.id} now: ${p.name} (${p.about.toLowerCase()})`;
    }
    case "still": { need(doc, e.id); still(doc, e.id); return `${e.id} is still now`; }
    case "personality": {
      const n = need(doc, e.id), b = (n.behavior ??= {});
      if (e.preset && !PRESETS[e.preset]) throw new Error(`There is no personality "${e.preset}". There are: ${Object.keys(PRESETS).join(", ")}`);
      b.personality = { ...(e.preset ? { preset: e.preset } : b.personality), ...e.sliders };
      return `${n.id} feels ${e.preset ?? "different"}`;
    }
    case "colour": {
      const t = doc.tokens?.find((x) => x.id === e.id || x.name.toLowerCase() === e.id.toLowerCase());
      if (!t) throw new Error(`There is no shared colour "${e.id}". The design has: ${(doc.tokens ?? []).filter((x) => x.type === "color").map((x) => x.id).join(", ")}`);
      t.value = e.value;
      if (t.id === "main" || t.id === "accent") { const on = doc.tokens!.find((x) => x.id === (t.id === "main" ? "onMain" : "onAccent")); if (on) on.value = readableOn(e.value); }
      return `${t.name} is ${e.value}, everywhere it is used`;
    }
    case "palette": {
      const p = PALETTES[e.palette as Palette];
      if (!p) throw new Error(`There is no palette "${e.palette}". There are: ${Object.keys(PALETTES).join(", ")}`);
      let n = 0;
      for (const [id] of ROLES) { const t = doc.tokens?.find((x) => x.id === id); if (t) { t.value = p[id]; n++; } }
      if (!n) throw new Error("This design has no shared colours to change. Change layers' colours one by one.");
      return `colours are now "${e.palette}"`;
    }
    case "board": {
      const b = doc.board;
      if (e.size) {
        const s = SIZES[e.size as Size];
        if (!s) throw new Error(`There is no size "${e.size}". There are: ${Object.keys(SIZES).join(", ")}`);
        resizeBoard(doc, s[1], s[2]);
      } else if (e.width || e.height) resizeBoard(doc, e.width ?? b.width, e.height ?? b.height);
      if (e.background) { b.background = e.background; own(b, ["background"]); }
      if (e.name) doc.name = e.name;
      return `board ${doc.board.width} × ${doc.board.height}${e.background ? `, ${e.background}` : ""}`;
    }
  }
  throw new Error(`There is no change called "${(e as { op: string }).op}".`);
}

/** Icons are drawn in their colours: draw them again after colours change. */
async function repaintIcons(doc: Doc) {
  for (const n of doc.nodes ?? []) {
    const i = n.type === "teqon" ? n.look.icon : undefined;
    if (!i || !n.look.fill || i.layers.length === 0) continue;
    try { n.look.icon = await makeIcon(i.name, { style: i.style, weight: i.weight, corners: i.corners, tile: i.tile, fill: n.look.fill, stroke: n.look.stroke ?? n.look.fill }); } catch { /* an icon it can't draw keeps its old look */ }
  }
}

export const copy = clone;
