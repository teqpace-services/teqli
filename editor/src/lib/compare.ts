// What changed between two versions of a project, thing by thing, in plain words. And taking
// one of those things from one version to another, which is all that going back, bringing back
// one layer and bringing in a copy come down to. Never line by line.
import { lifeName } from "./alive";
import { colourWord } from "./colours";
import { resizeTo, rotateTo, snapshot } from "./compose";
import { kindOf } from "./elements";
import { clone, type Doc, type Look, removeNodes, same, type TeqNode, withParts } from "./model";
import type { Style } from "./model";
import { isStandard, shownName, tell as tellToken } from "./style";
import { freeName, type Part, type Project, unlink } from "./project";

export interface Change {
  /** The same thing has the same id, whichever two versions are compared. */
  id: string;
  kind: "added" | "removed" | "changed";
  what: "layer" | "order" | "screen" | "board" | "input" | "timeline" | "value" | "project";
  /** The screen it is on, and the layer, input, timeline or value it is. */
  screen?: string; thing?: string;
  name: string;
  /** What about it: "look.fill", "behavior", "board.background"… */
  props: string[];
  was: string; now: string;
  /** In a few words, for the list of versions. */
  short: string;
}

export { same };

// ---- a layer -----------------------------------------------------------------------

const BOX = ["look.x", "look.y", "look.width", "look.height"];
/** What an instance says for itself. All the rest comes from its main component. */
const ITS_OWN = new Set(["look.x", "look.y", "look.rotation", "instance", "name", "rig", "pin", "lock", "link"]);
const TYPE = { rect: "Box", ellipse: "Ellipse", text: "Text", path: "Shape", image: "Picture", teqon: "Icon", frame: "Frame", group: "Group" };
const cut = (s: string, n = 34) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
export const layerName = (n: TeqNode) => cut(n.name || n.look.text || TYPE[n.type] || "Layer");
const near = (a = 0, b = 0) => Math.abs(a - b) < 0.6;

const get = (o: any, prop: string) => prop.split(".").reduce((x, k) => x?.[k], o);
function put(o: any, prop: string, v: unknown) {
  const [a, b] = prop.split("."), at = b ? (o[a] ??= {}) : o;
  if (v === undefined) delete at[b ?? a]; else at[b ?? a] = v && typeof v === "object" ? clone(v) : v;
}
const keysOf = (o: object, p: object, pre = "") => [...new Set([...Object.keys(o), ...Object.keys(p)])].map((k) => pre + k);

interface Side { doc: Project; part: Part; by: Map<string, TeqNode> }
const side = (doc: Project, part: Part): Side => ({ doc, part, by: new Map((part.nodes ?? []).map((n) => [n.id, n])) });
const up = (s: Side, n?: TeqNode) => (n?.rig ? s.by.get(n.rig.parent) : undefined);
const within = (s: Side, n: TeqNode, yes: (p: TeqNode) => boolean) => { for (let p = up(s, n), i = 0; p && i < 60; p = up(s, p), i++) if (yes(p)) return true; return false; };

/** Words, and a frame that hugs, are as big as what's in them and grow from one side. Where that side is, is what anyone chose. */
const holdsBy = (n: TeqNode): [number, number] => (n.layout?.hug ? [-0.5, -0.5] : n.type === "text" && !n.look.textPath ? [n.look.wrap ? 0 : n.look.align === "left" ? -0.5 : n.look.align === "right" ? 0.5 : 0, -0.5] : [0, 0]);
const edge = (n: TeqNode, way: "x" | "y") => n.look[way] + (way === "x" ? holdsBy(n)[0] * n.look.width : holdsBy(n)[1] * n.look.height);

/** What differs about a layer, without what only follows from something else. */
function differs(a: Side, b: Side, x: TeqNode, y: TeqNode): string[] {
  let props = [...keysOf(x, y).filter((k) => k !== "id" && k !== "look"), ...keysOf(x.look, y.look, "look.")].filter((p) => p !== "look.lines" && p !== "look.pieces" && !same(get(x, p), get(y, p)));
  if (x.look.image && x.look.image === y.look.image && a.doc.shared.assets?.[x.look.image]?.data !== b.doc.shared.assets?.[y.look.image]?.data) props.push("look.image");
  // An element is as high as what it says, and its parts say nothing for themselves.
  if (x.element && y.element) props = props.filter((p) => p !== "look.height" && p !== "access" && p !== "behavior");
  if (!props.length) return props;
  if (x.instance && y.instance) props = props.filter((p) => ITS_OWN.has(p));
  // A colour that follows a shared value changed because the value did.
  const kept = (k: string) => !!x.tokens?.[k] && x.tokens[k] === y.tokens?.[k], letters = ["look.font", "look.fontSize", "look.lineHeight", "look.fontWeight", "look.letterSpacing"];
  props = props.filter((p) => !(p.startsWith("look.") && kept(p.slice(5))) && !(letters.includes(p) && kept("words")) && !(p === "layout" && ["gap", "sides", "ends"].some(kept) && same({ ...x.layout, gap: 0, padding: 0 }, { ...y.layout, gap: 0, padding: 0 })) && !(p === "states" && Object.keys(x.tokens ?? {}).some((k) => k.startsWith("states.") && kept(k))));
  const drop = (...p: string[]) => { props = props.filter((q) => !p.includes(q)); };
  const p = up(a, x), q = up(b, y), k = x.look, l = y.look;
  if (x.type === "text" && y.type === "text") { if (!k.wrap && !l.wrap) drop("look.width"); drop("look.height"); }
  if (x.layout?.hug && y.layout?.hug && !props.includes("layout")) drop(...BOX.slice(2));
  if (same(holdsBy(x), holdsBy(y))) { if (near(edge(x, "x"), edge(y, "x"))) drop("look.x"); if (near(edge(x, "y"), edge(y, "y"))) drop("look.y"); }
  if (p && q && p.id === q.id) {
    const by = (q.look.rotation ?? 0) - (p.look.rotation ?? 0);
    if (by && Math.abs((((l.rotation ?? 0) - (k.rotation ?? 0) - by + 540) % 360) - 180) < 0.1) drop("look.rotation");
    if (p.layout && q.layout) { drop("look.x", "look.y"); if (x.pin?.grow || x.pin?.stretch) drop("look.width", "look.height"); }
    else {
      const resized = !near(p.look.width, q.look.width) || !near(p.look.height, q.look.height), holder = p.type === "group" && q.type === "group" ? grown(a, b, p, q) : resized;
      const c = Math.cos((by * Math.PI) / 180), d = Math.sin((by * Math.PI) / 180), dx = k.x - p.look.x, dy = k.y - p.look.y;
      if (holder) drop(...BOX, "look.path", "look.textPath");
      // Carried along when what it's on moved or turned.
      else if (near(l.x, q.look.x + dx * c - dy * d) && near(l.y, q.look.y + dx * d + dy * c)) drop("look.x", "look.y");
    }
  }
  // A group is as big as what's in it, so it moved only if everything in it did.
  if (x.type === "group" && y.type === "group" && !grown(a, b, x, y)) {
    const all = (a.part.nodes ?? []).filter((n) => n.rig?.parent === x.id).every((n) => { const m = b.by.get(n.id); return m && near(m.look.x - n.look.x, l.x - k.x) && near(m.look.y - n.look.y, l.y - k.y); });
    drop("look.width", "look.height", ...(all ? [] : ["look.x", "look.y"]));
  }
  // Put into or taken out of a group that came or went: the group says so.
  if (props.includes("rig") && ((x.rig && !b.by.has(x.rig.parent)) || (y.rig && !a.by.has(y.rig.parent)))) drop("rig", "pin");
  return props;
}
/** A group was made bigger or smaller as a whole: everything in it changed size with it. */
function grown(a: Side, b: Side, x: TeqNode, y: TeqNode): boolean {
  if (near(x.look.width, y.look.width) && near(x.look.height, y.look.height)) return false;
  const mine = (a.part.nodes ?? []).filter((n) => n.rig?.parent === x.id), sx = y.look.width / (x.look.width || 1), sy = y.look.height / (x.look.height || 1);
  return mine.length > 0 && mine.every((n) => {
    const m = b.by.get(n.id);
    return !!m && near((n.look.x - x.look.x) * sx, m.look.x - y.look.x) && near((n.look.y - x.look.y) * sy, m.look.y - y.look.y) && !(near(n.look.width, m.look.width) && near(n.look.height, m.look.height));
  });
}

const corners = (k: Look) => { const r = k.cornerRadius ?? 0, most = Math.min(k.width, k.height) / 2; return r < 1 ? "square corners" : r >= most - 1 ? "round ends" : `${Math.round(r)} corners`; };
/** How a layer is, as far as these things about it go. */
function tell(s: Side, n: TeqNode, props: string[], before?: TeqNode): string {
  const k = n.look, out: string[] = [], on = (...p: string[]) => p.some((x) => props.includes(x)), token = (p: string) => s.doc.shared.tokens?.find((t) => t.id === n.tokens?.[p])?.name;
  const colour = (p: "fill" | "stroke" | "textColor") => token(p) ?? (k[p] ? colourWord(k[p]!) : "no colour");
  if (on("name")) out.push(`called ${n.name || "nothing"}`);
  if (on("element") && n.element) {
    const now = n.element.props, old = before?.element?.props ?? {}, kind = kindOf(n.element.kind);
    if (before?.element?.look !== n.element.look) out.push(n.element.look ? `${n.element.look} look` : "the project's look");
    for (const p of kind?.props ?? []) if (!before || !same(now[p.id], old[p.id])) out.push(/^(words|long)$/.test(p.type) ? (now[p.id] ? `“${cut(String(now[p.id]))}”` : `no ${p.name.toLowerCase()}`) : `${p.name.toLowerCase()}: ${typeof now[p.id] === "boolean" ? (now[p.id] ? "on" : "off") : p.options?.find(([v]) => v === String(now[p.id] ?? ""))?.[1].toLowerCase() ?? (now[p.id] || "none")}`);
  }
  if (on("look.text")) out.push(k.text ? `“${cut(k.text)}”` : "no words");
  if (on("look.opacity", "shown")) out.push(k.opacity === 0 ? "hidden" : (k.opacity ?? 1) < 1 ? `${Math.round(k.opacity! * 100)}% solid` : "fully shown");
  if (on("look.icon")) out.push(k.icon ? `${k.icon.name.replace(/-/g, " ")} icon` : "no icon");
  if (on("look.image") && !on("look.icon")) out.push(k.image ? "this picture" : "no picture");
  if (on("look.gradient", "look.mesh", "look.fill", "look.fills", "tokens") && (on("look.fill", "look.gradient", "look.mesh") || n.tokens?.fill)) out.push(k.gradient ? "a gradient" : k.mesh ? "soft colours" : colour("fill"));
  if (on("look.fills")) out.push(k.fills?.length ? `${k.fills.length + 1} fills` : "one fill");
  if (on("look.textColor")) out.push(`${colour("textColor")} words`);
  if (on("look.stroke", "look.strokeWidth", "look.dash", "look.strokeAlign", "look.strokes")) out.push(k.stroke && k.strokeWidth !== 0 ? `${colour("stroke")} outline` : "no outline");
  if (on("look.cornerRadius", "look.corners")) out.push(corners(k));
  if (on("look.font")) out.push(k.font?.split(",")[0].replace(/["']/g, "") ?? "the usual letters");
  if (on("look.fontWeight")) out.push((k.fontWeight ?? 400) >= 600 ? "bold" : "not bold");
  if (on("look.fontSize")) out.push(`size ${Math.round(k.fontSize ?? 16)}`);
  if (on("look.shadow", "look.shadows")) { const many = (k.shadow ? 1 : 0) + (k.shadows?.length ?? 0); out.push(many > 1 ? `${many} shadows` : many ? "a shadow" : "no shadow"); }
  if (on("look.runs")) out.push(k.runs?.length ? "words in more than one style" : "words in one style");
  if (on("look.underline", "look.strike")) out.push(k.underline ? "underlined" : k.strike ? "crossed out" : "no line on the words");
  if (on("look.case")) out.push(k.case ? { upper: "all capitals", lower: "small letters", title: "Capital Each Word" }[k.case] : "capitals as typed");
  if (on("look.list")) out.push(k.list ? `a list with ${k.list}` : "no list");
  if (on("look.maxLines")) out.push(k.maxLines ? `${k.maxLines} line${k.maxLines === 1 ? "" : "s"} at most` : "as many lines as it needs");
  if (on("look.width", "look.height")) out.push(`${Math.round(k.width)} × ${Math.round(k.height)}`);
  if (on("look.x", "look.y") && before) {
    const dx = props.includes("look.x") ? Math.round(edge(n, "x") - edge(before, "x")) : 0, dy = props.includes("look.y") ? Math.round(edge(n, "y") - edge(before, "y")) : 0;
    out.push(`moved ${[dx && `${Math.abs(dx)} ${dx > 0 ? "right" : "left"}`, dy && `${Math.abs(dy)} ${dy > 0 ? "down" : "up"}`].filter(Boolean).join(" and ") || "a little"}`);
  }
  if (on("look.rotation")) out.push(k.rotation ? `turned ${Math.round(k.rotation)}°` : "straight");
  if (on("behavior", "tracks")) { const life = lifeName(n); out.push(life ? (life === "Moves" ? "moves over time" : `life: ${life}`) : "still"); }
  if (on("link")) out.push(n.link?.back ? "goes back" : n.link?.to ? `opens ${s.doc.parts[n.link.to]?.board.name ?? "a screen"}` : "opens nothing");
  if (on("field")) out.push(n.field ? "people can type in it" : "not for typing");
  if (on("drag")) out.push(n.drag ? "can be dragged" : "can't be dragged");
  if (on("bind")) out.push(n.bind?.length ? "follows a number" : "follows nothing");
  if (on("counts")) out.push(n.counts ? "shows a number" : "shows its own words");
  if (on("access")) out.push(n.access?.label ? `read aloud as “${cut(n.access.label)}”` : "read aloud as usual");
  if (on("layout")) out.push(n.layout ? `laid out as a ${n.layout.direction}` : "laid out by hand");
  if (on("lock")) out.push(n.lock ? "locked" : "not locked");
  if (on("rig")) { const p = up(s, n); out.push(p ? `in ${layerName(p)}` : "on its own"); }
  return out.slice(0, 3).join(", ");
}
function shorten(props: string[], name: string, y: TeqNode): string {
  const only = (...p: string[]) => props.every((x) => p.includes(x));
  if (only("look.x", "look.y")) return `Moved ${name}`;
  if (only(...BOX, "look.cornerRadius", "look.fontSize") && props.some((p) => /width|height/.test(p))) return `Resized ${name}`;
  if (only("look.text", "name")) return props.includes("look.text") ? `New words in ${name}` : `Named ${name}`;
  if (only("look.fill", "look.gradient", "look.mesh", "look.stroke", "look.textColor", "tokens")) return `New colour for ${name}`;
  if (only("look.opacity", "shown") && props.includes("look.opacity")) return y.look.opacity === 0 ? `Hid ${name}` : `Showed ${name}`;
  if (only("behavior", "tracks", "states")) return y.behavior || y.tracks?.length ? `New life for ${name}` : `${name} is still again`;
  if (only("element")) return `Changed what ${name} says or does`;
  if (only("link")) return y.link ? `Linked ${name}` : `Unlinked ${name}`;
  return `Changed ${name}`;
}

// ---- a whole project -----------------------------------------------------------------

const screenName = (p?: Part) => p?.board.name || "Screen 1";
const LOUD = { screen: 0, layer: 1, board: 2, value: 3, timeline: 4, input: 5, project: 6, order: 7 };

/** Everything that changed from `a` to `b`. */
export function compare(a: Project, b: Project): Change[] {
  const out: Change[] = [], add = (c: Change) => void out.push(c);
  const list = <T extends { id: string }>(what: Change["what"], x: T[] = [], y: T[] = [], name: (t: T) => string, how: (t: T) => string, screen?: string) => {
    for (const t of new Map([...x, ...y].map((v) => [v.id, v])).values()) {
      const p = x.find((v) => v.id === t.id), q = y.find((v) => v.id === t.id);
      if (same(p, q)) continue;
      const kind = !p ? "added" : !q ? "removed" : "changed", n = name(t);
      add({ id: `${screen ?? ""}/${what}/${t.id}`, kind, what, ...(screen && { screen }), thing: t.id, name: n, props: p && q ? keysOf(p, q).filter((k) => !same((p as any)[k], (q as any)[k])) : [], was: p ? how(p) : "", now: q ? how(q) : "", short: `${{ added: "Added", removed: "Took out", changed: "Changed" }[kind]} ${n}` });
    }
  };
  for (const id of new Set([...Object.keys(a.parts), ...Object.keys(b.parts)])) {
    const p = a.parts[id], q = b.parts[id];
    if (!p || !q) {
      const name = screenName(p ?? q), n = (p ?? q).nodes?.filter((x) => !x.part).length ?? 0, about = `${n} ${n === 1 ? "layer" : "layers"}`;
      add({ id: `${id}/screen`, kind: p ? "removed" : "added", what: "screen", screen: id, name, props: [], was: p ? about : "", now: q ? about : "", short: p ? `Took out the screen ${name}` : `Added the screen ${name}` });
      continue;
    }
    const s = side(a, p), t = side(b, q), name = screenName(q);
    const board = keysOf(p.board, q.board, "board.").filter((k) => !same(get(p, k), get(q, k)));
    if (board.length) {
      const how = (x: Part, d: Project) => { const bits: string[] = [], on = (k: string) => board.includes(`board.${k}`), tok = d.shared.tokens?.find((v) => v.id === x.board.tokens?.background)?.name;
        if (on("name")) bits.push(`called ${screenName(x)}`); if (on("background") || on("tokens")) bits.push(tok ?? (x.board.background ? colourWord(x.board.background) : "no background")); if (on("width") || on("height")) bits.push(`${x.board.width} × ${x.board.height}`); if (on("scroll")) bits.push(x.board.scroll ? "scrolls" : "doesn't scroll"); if (!bits.length && (on("x") || on("y"))) bits.push(`at ${x.board.x ?? 0}, ${x.board.y ?? 0}`); return bits.slice(0, 3).join(", "); };
      const only = (...k: string[]) => board.every((x) => k.includes(x.slice(6)));
      add({ id: `${id}/board`, kind: "changed", what: "board", screen: id, name: only("background", "tokens") ? "Background" : "The screen itself", props: board, was: how(p, a), now: how(q, b), short: only("background", "tokens") ? "New background" : only("x", "y") ? `Moved the screen ${name}` : only("name") ? `Named a screen ${name}` : only("width", "height", "background", "x", "y") ? `Resized ${a.pages.flatMap((z) => z.screens).length > 1 ? name : "the design"}` : `Changed ${name}` });
    }
    const gone = new Set((p.nodes ?? []).filter((n) => !t.by.has(n.id)).map((n) => n.id)), fresh = new Set((q.nodes ?? []).filter((n) => !s.by.has(n.id)).map((n) => n.id));
    const layer = (n: TeqNode, kind: Change["kind"], props: string[], was: string, now: string, short: string) => add({ id: `${id}/layer/${n.id}`, kind, what: "layer", screen: id, thing: n.id, name: layerName(n), props, was, now, short });
    for (const y of q.nodes ?? []) {
      if (y.part) continue;
      const x = s.by.get(y.id);
      if (!x) {
        if (within(t, y, (u) => fresh.has(u.id) || !!u.instance)) continue;
        const life = lifeName(y), to = y.link?.to && b.parts[y.link.to]?.board.name;
        layer(y, "added", [], "", [life && life !== "Moves" ? `life: ${life}` : "", to ? `opens ${to}` : ""].filter(Boolean).join(", "), `Added ${layerName(y)}`);
      } else {
        if (within(s, x, (u) => !!u.instance) || within(t, y, (u) => !!u.instance)) continue;
        const props = differs(s, t, x, y);
        if (props.length) layer(y, "changed", props, tell(s, x, props), tell(t, y, props, x), shorten(props, layerName(y), y));
      }
    }
    for (const x of p.nodes ?? []) if (!x.part && gone.has(x.id) && !within(s, x, (u) => gone.has(u.id) || !!u.instance)) layer(x, "removed", [], "", "", `Took out ${layerName(x)}`);
    const both = (n: TeqNode) => s.by.has(n.id) && t.by.has(n.id) && !n.part, order = (z: Part) => (z.nodes ?? []).filter(both).map((n) => n.id);
    if (order(p).join() !== order(q).join()) add({ id: `${id}/order`, kind: "changed", what: "order", screen: id, name: "What's in front", props: ["order"], was: "", now: "in another order", short: "Changed what's in front" });
    // What an element or a way of going keeps for itself comes and goes with its layer.
    const own = (x: { id: string }) => { const n = x.id.includes(".") ? (t.by.get(x.id.slice(0, x.id.indexOf("."))) ?? s.by.get(x.id.slice(0, x.id.indexOf(".")))) : undefined; return !!n; };
    const ours = <T extends { id: string }>(v?: T[]) => v?.filter((x) => !own(x));
    list("input", ours(p.inputs), ours(q.inputs), (i) => i.id, (i) => i.type, id);
    list("timeline", ours(p.timelines), ours(q.timelines), (x) => x.id, (x) => `${x.duration} seconds${x.loop ? ", again and again" : ""}`, id);
  }
  // One choice in the style moves many of its names: they are told as one change. Those changed by hand are each told.
  const restyled = !same(a.shared.style, b.shared.style), theirs = (p: Project) => p.shared.tokens?.filter((t) => !isStandard(p.shared.style, t.id) || (t.own && !!a.shared.style && !!b.shared.style));
  list("value", theirs(a), theirs(b), (t) => shownName(t.name), (t) => (t.type === "color" ? colourWord(String(t.value)) : tellToken(t)));
  const whole = (prop: string, name: string, x: unknown, y: unknown, how: (v: any) => string) => { if (!same(x, y)) add({ id: `/project/${prop}`, kind: "changed", what: "project", thing: prop, name, props: [prop], was: how(x), now: how(y), short: prop === "name" ? `Named it ${how(y)}` : `Changed ${name[0].toLowerCase()}${name.slice(1)}` }); };
  whole("name", "The project's name", a.shared.name, b.shared.name, (v) => v || "Untitled");
  if (restyled) add({ id: "/project/style", kind: "changed", what: "project", thing: "style", name: "The style", props: ["style"], was: a.shared.style ? aboutStyle(a.shared.style) : "", now: b.shared.style ? aboutStyle(b.shared.style) : "none", short: a.shared.style ? "Changed the style" : "Gave it a style" });
  whole("inks", "Print colours", a.shared.inks, b.shared.inks, (v) => `${v?.length ?? 0} colours`);
  whole("home", "The first screen", a.parts[b.home] ? a.home : b.home, b.parts[a.home] ? b.home : a.home, (v) => screenName(a.parts[v] ?? b.parts[v]));
  const shared = (p: Project, o: Project) => p.pages.map((x) => ({ id: x.id, name: x.name, screens: x.screens.filter((s) => o.parts[s]) })).filter((x) => x.screens.length);
  whole("pages", "Pages", shared(a, b), shared(b, a), (v) => cut(v.map((x: { name: string }) => x.name).join(", "), 60));
  return out.sort((x, y) => LOUD[x.what] - LOUD[y.what]);
}

/** A few words for the list of versions. */
export function summary(changes: Change[]): string {
  if (!changes.length) return "Nothing changed";
  const [a, b] = changes;
  if (changes.length === 1) return a.short;
  // A name keeps its capital; the first word of a sentence in the middle of one doesn't.
  if (changes.length === 2) return `${a.short}, ${b.short[0].toLowerCase()}${b.short.slice(1)}`;
  return `${a.short} and ${changes.length - 1} more`;
}

// ---- taking one thing across ------------------------------------------------------------

/** Make one thing in `to` the way it is in `from`: changed, put back, or taken out. `props` limits it to some of what's about it. */
export function bring(to: Project, from: Project, c: Change, props = c.props): void {
  if (c.what === "value" || c.what === "project") return bringShared(to, from, c);
  if (c.what === "screen") return bringScreen(to, from, c.screen!);
  const part = to.parts[c.screen!], src = from.parts[c.screen!];
  if (!part || !src) return;
  if (c.what === "board") { for (const p of props) put(part, p, get(src, p)); if (src.board.tokens) values(to, from, Object.values(src.board.tokens)); }
  else if (c.what === "order") {
    const want = (src.nodes ?? []).map((n) => n.id), have = new Map((part.nodes ?? []).map((n) => [n.id, n])), line = want.filter((id) => have.has(id));
    part.nodes = (part.nodes ?? []).map((n) => (want.includes(n.id) ? have.get(line.shift()!)! : n));
  } else if (c.what === "input" || c.what === "timeline") {
    const k = c.what === "input" ? "inputs" : "timelines", mine = ((part[k] ?? []) as { id: string }[]).filter((x) => x.id !== c.thing), it = ((src[k] ?? []) as { id: string }[]).find((x) => x.id === c.thing);
    (part as any)[k] = it ? [...mine, clone(it)] : mine;
  } else layerAcross(to, from, part, src, c.thing!, props);
}

function layerAcross(to: Project, from: Project, part: Part, src: Part, id: string, props: string[]) {
  const doc = part as Doc, there = src.nodes?.find((n) => n.id === id), here = part.nodes?.find((n) => n.id === id), known = new Set(src.nodes?.map((n) => n.id));
  if (!there) {
    // What was in it, and is in the other version too, stays.
    for (const n of withParts(doc, [id])) if (n.id !== id && known.has(n.id) && n.rig && !known.has(n.rig.parent)) { const was = src.nodes!.find((x) => x.id === n.id)!.rig; if (was && part.nodes!.some((x) => x.id === was.parent)) n.rig = clone(was); else delete n.rig; }
    return removeNodes(doc, [id]);
  }
  if (!here) {
    const have = new Set(part.nodes?.map((n) => n.id)), all = withParts(src as Doc, [id]), fresh = clone(all.filter((n) => !have.has(n.id))), order = src.nodes!.map((n) => n.id);
    for (const n of all) if (have.has(n.id)) { const own = part.nodes!.find((x) => x.id === n.id)!; if (n.rig && !have.has(n.rig.parent)) own.rig = clone(n.rig); }
    // In front of whatever it was in front of.
    const before = order.slice(0, order.indexOf(fresh[0].id)).findLast((x) => have.has(x)), at = before ? part.nodes!.findIndex((n) => n.id === before) + 1 : 0;
    part.nodes = [...(part.nodes ?? []).slice(0, at), ...fresh, ...(part.nodes ?? []).slice(at)];
    return needs(to, from, part, src, fresh);
  }
  const box = Object.fromEntries(props.filter((p) => BOX.includes(p)).map((p) => [p.slice(5), get(there, p)])), kept = here.look.path;
  for (const way of ["x", "y"] as const) if (way in box) box[way] = edge(there, way) - (holdsBy(here)[way === "x" ? 0 : 1] * (box[way === "x" ? "width" : "height"] ?? here.look[way === "x" ? "width" : "height"]));
  if (Object.keys(box).length) { resizeTo(doc, snapshot(doc, id), box); if (kept && !props.includes("look.path") && !("width" in box || "height" in box)) here.look.path = kept; }
  if (props.includes("look.rotation")) rotateTo(doc, id, there.look.rotation ?? 0);
  for (const p of props) if (!BOX.includes(p)) put(here, p, get(there, p));
  if (props.some((p) => p.startsWith("look.")) && there.tokens) for (const p of props) { const k = p.slice(5); if (p.startsWith("look.") && there.tokens[k] !== here.tokens?.[k]) put((here.tokens ??= {}), k, there.tokens[k]); }
  else for (const p of props) if (p.startsWith("look.") && here.tokens) delete here.tokens[p.slice(5)];
  if (here.tokens && !Object.keys(here.tokens).length) delete here.tokens;
  needs(to, from, part, src, [here]);
}

function values(to: Project, from: Project, ids: string[]) {
  const have = new Set(to.shared.tokens?.map((t) => t.id)), more = from.shared.tokens?.filter((t) => ids.includes(t.id) && !have.has(t.id)) ?? [];
  if (more.length) to.shared.tokens = [...(to.shared.tokens ?? []), ...clone(more)];
}
/** What these layers can't do without: pictures, fonts, shared values, inputs and timelines. */
function needs(to: Project, from: Project, part: Part, src: Part, nodes: TeqNode[]) {
  values(to, from, nodes.flatMap((n) => Object.values(n.tokens ?? {})));
  for (const n of nodes) {
    const id = n.look.image, pic = id && from.shared.assets?.[id];
    if (pic) to.shared.assets = { ...to.shared.assets, [id]: pic };
    const family = n.look.font;
    for (const f of from.shared.fonts ?? []) if (family?.includes(f.family) && !to.shared.fonts?.some((x) => x.family === f.family && x.weight === f.weight)) to.shared.fonts = [...(to.shared.fonts ?? []), f];
  }
  const words = JSON.stringify(nodes.map((n) => [n.behavior, n.tracks]));
  for (const k of ["inputs", "timelines"] as const) {
    const have = new Set((part[k] ?? []).map((x) => x.id)), more = ((src[k] ?? []) as { id: string }[]).filter((x) => !have.has(x.id) && words.includes(JSON.stringify(x.id)));
    if (more.length) (part as any)[k] = [...(part[k] ?? []), ...clone(more)];
  }
}

function bringScreen(to: Project, from: Project, id: string) {
  const src = from.parts[id];
  if (!src) {
    const left = to.pages.map((p) => ({ ...p, screens: p.screens.filter((s) => s !== id) })).filter((p) => p.screens.length);
    if (!left.length || !to.parts[id]) return;
    delete to.parts[id];
    to.pages = left;
    if (to.home === id) to.home = left[0].screens[0];
    for (const [k, p] of Object.entries(to.parts)) to.parts[k] = unlink(p, new Set([id]));
    return;
  }
  if (to.parts[id]) return;
  const part = clone(src), page = from.pages.find((p) => p.screens.includes(id))!, mine = to.pages.find((p) => p.id === page.id);
  to.parts[id] = part;
  for (const p of Object.values(to.parts)) p.board.name ??= "Screen 1";
  if (mine) {
    const before = page.screens.slice(0, page.screens.indexOf(id)).findLast((s) => mine.screens.includes(s)), at = before ? mine.screens.indexOf(before) + 1 : 0;
    to.pages = to.pages.map((p) => (p === mine ? { ...p, screens: [...p.screens.slice(0, at), id, ...p.screens.slice(at)] } : p));
    // Not on top of one that took its place.
    const others = mine.screens.map((s) => to.parts[s].board), b = part.board;
    const over = (o: typeof b) => (b.x ?? 0) < (o.x ?? 0) + o.width && (o.x ?? 0) < (b.x ?? 0) + b.width && (b.y ?? 0) < (o.y ?? 0) + o.height && (o.y ?? 0) < (b.y ?? 0) + b.height;
    if (others.some(over)) { b.x = Math.max(...others.map((o) => (o.x ?? 0) + o.width)) + 80; }
    if (others.some((o) => o.name === b.name)) b.name = freeName(others.map((o) => o.name ?? ""), b.name || "Screen");
  } else to.pages = [...to.pages, { ...page, screens: [id] }];
  needs(to, from, part, src, part.nodes ?? []);
  if (part.board.tokens) values(to, from, Object.values(part.board.tokens));
}

const aboutStyle = (s: Style) => `${s.name}: ${colourWord(s.primary)}, ${colourWord(s.secondary)}, ${s.look}, ${s.fonts.head || "the phone's letters"}`;
function bringShared(to: Project, from: Project, c: Change) {
  if (c.what === "value") {
    const it = from.shared.tokens?.find((t) => t.id === c.thing), mine = to.shared.tokens ?? [];
    to.shared.tokens = !it ? mine.filter((t) => t.id !== c.thing) : mine.some((t) => t.id === it.id) ? mine.map((t) => (t.id === it.id ? clone(it) : t)) : [...mine, clone(it)];
    if (!it) for (const p of Object.values(to.parts)) for (const n of [...(p.nodes ?? []), p.board]) for (const [k, v] of Object.entries(n.tokens ?? {})) if (v === c.thing) delete n.tokens![k];
  } else if (c.thing === "style") {
    if (from.shared.style) to.shared.style = clone(from.shared.style); else delete to.shared.style;
    const used = new Map(from.shared.tokens?.map((t) => [t.id, t])), mine = to.shared.tokens ?? [];
    to.shared.tokens = [...mine.map((t) => (used.has(t.id) && !t.own ? clone(used.get(t.id)!) : t)), ...clone([...used.values()].filter((t) => !mine.some((m) => m.id === t.id)))];
    for (const f of from.shared.fonts ?? []) if (!to.shared.fonts?.some((x) => x.family === f.family && x.weight === f.weight)) to.shared.fonts = [...(to.shared.fonts ?? []), f];
  } else if (c.thing === "home") { if (to.parts[from.home]) to.home = from.home; }
  else if (c.thing === "pages") {
    const placed = new Set<string>(), next = from.pages.map((p) => ({ ...p, screens: p.screens.filter((s) => to.parts[s] && placed.add(s)) })), loose = to.pages.flatMap((p) => p.screens.filter((s) => !placed.has(s)).map((s) => [p, s] as const));
    for (const [p, s] of loose) { const at = next.find((x) => x.id === p.id); if (at) at.screens = [...at.screens, s]; else next.push({ ...p, screens: [s] }); }
    to.pages = next.filter((p) => p.screens.length);
  } else (to.shared as any)[c.thing!] = clone((from.shared as any)[c.thing!] ?? null) ?? undefined;
}

/** Take out what points at nothing, so what comes out is always a file that opens. */
export function mend(p: Project): Project {
  const tokens = new Set(p.shared.tokens?.map((t) => t.id)), lost = new Set<string>();
  for (const part of Object.values(p.parts)) {
    const ids = new Set(part.nodes?.map((n) => n.id)), lines = new Set(part.timelines?.map((t) => t.id)), inputs = new Set(part.inputs?.map((i) => i.id));
    for (const n of part.nodes ?? []) {
      if (n.rig && !ids.has(n.rig.parent)) delete n.rig;
      if (n.mask && !ids.has(n.mask)) delete n.mask;
      if (n.tracks) { n.tracks = n.tracks.filter((t) => lines.has(t.timeline)); if (!n.tracks.length) delete n.tracks; }
      if (n.link?.to && !p.parts[n.link.to]) { lost.add(n.link.to); }
      for (const [k, v] of Object.entries(n.tokens ?? {})) if (!tokens.has(v)) delete n.tokens![k];
      if (n.behavior?.rules) n.behavior.rules = n.behavior.rules.filter((r) => [r.when, ...(r.if ?? [])].every((w) => !("input" in w) || inputs.has(w.input) || w.input === "reduceMotion") && r.then.every((a) => !(("play" in a && !lines.has(a.play)) || ("stop" in a && !lines.has(a.stop)))));
      if (n.look.image && !p.shared.assets?.[n.look.image]) delete n.look.image;
    }
  }
  if (lost.size) for (const [k, part] of Object.entries(p.parts)) p.parts[k] = unlink(part, lost);
  return p;
}

// ---- two people, or one person twice -------------------------------------------------------

export interface Offer { change: Change; clash: boolean; /** What was done here, when it clashes. */ mine?: Change }
/** What a copy has to offer, given where it started and what has happened here since. */
export function offers(base: Project, mine: Project, theirs: Project): Offer[] {
  const here = new Map(compare(base, mine).map((c) => [c.id, c])), out: Offer[] = [];
  for (const c of compare(base, theirs)) {
    // Its place on the page, its name as a copy: not something to bring in.
    if (c.id === "/project/name") continue;
    if (c.screen && c.what !== "screen" && !mine.parts[c.screen]) { // the screen was taken out here
      const id = `${c.screen}/screen`;
      if (!out.some((o) => o.change.id === id)) { const name = screenName(theirs.parts[c.screen]); out.push({ clash: true, mine: here.get(id), change: { id, kind: "changed", what: "screen", screen: c.screen, name, props: [], was: "", now: "changed in the copy", short: `Changed the screen ${name}` } }); }
      continue;
    }
    const m = here.get(c.id);
    if (c.what === "layer" && c.kind === "changed" && !mine.parts[c.screen!].nodes?.some((n) => n.id === c.thing)) { out.push({ change: c, clash: true, mine: m }); continue; }
    if (!m) {
      // Taken out there, worked on here.
      const worked = c.what === "screen" && c.kind === "removed" ? [...here.values()].find((x) => x.screen === c.screen) : undefined;
      if (!settled(mine, theirs, c, c.props)) out.push({ change: c, clash: !!worked, ...(worked && { mine: worked }) });
      continue;
    }
    if (settled(mine, theirs, c, c.props)) continue;
    if (c.kind !== "changed" || m.kind !== "changed" || c.what === "order" || c.what === "project") { out.push({ change: c, clash: true, mine: m }); continue; }
    const both = c.props.filter((p) => m.props.includes(p) && !settled(mine, theirs, c, [p])), rest = c.props.filter((p) => !m.props.includes(p));
    const only = (props: string[], clash: boolean) => { if (props.length) { const n = narrow(mine, theirs, c, props); out.push({ change: n, clash, ...(clash && { mine: { ...m, props, now: n.was } }) }); } };
    if (c.what === "value" || c.what === "input" || c.what === "timeline") { out.push({ change: c, clash: true, mine: m }); continue; }
    only(rest, false);
    only(both, true);
  }
  return out.sort((x, y) => Number(x.clash) - Number(y.clash));
}
const thing = (p: Project, c: Change): any => (c.what === "screen" ? p.parts[c.screen!] : c.what === "layer" ? p.parts[c.screen!]?.nodes?.find((n) => n.id === c.thing) : c.what === "board" ? p.parts[c.screen!] : c.what === "value" ? p.shared.tokens?.find((t) => t.id === c.thing) : c.what === "input" ? p.parts[c.screen!]?.inputs?.find((t) => t.id === c.thing) : c.what === "timeline" ? p.parts[c.screen!]?.timelines?.find((t) => t.id === c.thing) : c.what === "order" ? p.parts[c.screen!]?.nodes?.map((n) => n.id) : c.thing === "home" ? p.home : c.thing === "pages" ? p.pages : (p.shared as any)[c.thing!]);
/** Both ended up the same already. */
function settled(a: Project, b: Project, c: Change, props: string[]): boolean {
  const x = thing(a, c), y = thing(b, c);
  if (c.kind !== "changed" || !props.length || ["order", "project", "value", "input", "timeline"].includes(c.what)) return same(x, y);
  return !!x && !!y && props.every((p) => same(get(x, p), get(y, p)));
}
/** The same change, told for only some of what's about it. */
function narrow(a: Project, b: Project, c: Change, props: string[]): Change {
  if (c.what !== "layer") return { ...c, id: `${c.id}/${props.join()}`, props };
  const s = side(a, a.parts[c.screen!]), t = side(b, b.parts[c.screen!]), x = s.by.get(c.thing!)!, y = t.by.get(c.thing!)!;
  return { ...c, id: `${c.id}/${props.join()}`, props, was: tell(s, x, props), now: tell(t, y, props, x) };
}
