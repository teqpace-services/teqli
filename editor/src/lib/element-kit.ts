// How the library's elements are drawn. An element is one layer that says what it is; its parts are
// worked out from that, in the design's style, every time something changes. Players only see ordinary layers.
import { breakLines, fitText, followTokens, instanceOf, lineGap, widthOf } from "./compose";
import { contrast } from "./looks";
import type { IconName } from "./Icon.svelte";
import type { Access, Action, Doc, ElementInfo, Look, Property, Rule, Shadow, StateLook, Style, TeqNode, Timeline, Token, TokenValue, Key } from "./model";
import { FAMILY, find, same } from "./model";
import { KINDS, kindOf } from "./elements";
import { adopt, mix, resolved } from "./style";
import { iconNow } from "./teqons";

export type Props = ElementInfo["props"];
/** The library's shelves of elements, in the order they are shown. */
export const KINS = ["Actions", "Forms", "Navigation", "Feedback", "Content", "Charts", "Chat and media", "Money and shopping", "Living things", "Decoration"] as const;
export type Kin = (typeof KINS)[number];
export interface Prop {
  id: string; name: string; type: "words" | "long" | "pick" | "on" | "icon" | "range" | "picture" | "screen";
  options?: [string, string][]; hint?: string; under?: string; when?: (p: Props) => boolean;
}
export interface Kind {
  id: string; name: string; about: string; icon: IconName; group: "Elements" | "Simple" | "With a feeling" | "Answers";
  /** Where an element sits in the library. */
  kin?: Kin;
  width: number; props: Prop[]; start: Props;
  /** What the app, or another layer, can set: `.open`, with what it means in words. */
  sets?: [string, string][];
  /** The looks it has: what to call it, and the inputs that bring it about. */
  states: { name: string; set?: Record<string, number | boolean>; typed?: string; props?: Props }[];
  /** The edge that stays put when its height changes. */
  keeps?: "bottom" | "middle";
  /** Comes over a screen, and goes: where it sits when it's added. */
  over?: "bottom" | "middle";
  /** A press on it says so to the app. */
  says?: boolean;
  build(b: Kit, p: Props): void;
}

/** A colour, corner, letters or shadow by name, or a value of its own. */
type From<T> = string | T;
export interface Paint { fill?: string; stroke?: string; line?: number; corners?: From<number>; shadow?: From<Shadow>; text?: string; opacity?: number }
type States = Omit<StateLook, "x"> & { x?: number };
const rtl = (t: string) => /^[^A-Za-z\u00c0-\u024f\u0590-\u08ff]*[\u0590-\u08ff]/.test(t);
const r2 = (v: number) => +v.toFixed(2);
let spare: { style: string; all: Map<string, TokenValue> } | null = null;

export class Kit {
  parts: TeqNode[] = [];
  timelines: Timeline[] = [];
  inputs = new Map<string, number | boolean>();
  look: Style["look"];
  style: Style;
  w: number;
  h = 0;
  flip = false;
  #back = new Map<string, TeqNode>();
  private dark: Map<string, TokenValue>;
  constructor(public doc: Doc, public top: TeqNode, private values: Map<string, TokenValue>, private typed = "") {
    this.style = doc.style!;
    this.look = top.element!.look ?? this.style.look;
    this.w = top.look.width;
    this.dark = new Map((doc.tokens ?? []).filter((t) => t.dark !== undefined).map((t) => [t.id, t.dark!]));
    for (const n of doc.nodes ?? []) if (n.part === top.id) this.#back.set(n.id, n);
  }
  /** The family the look is built on: elements draw their shapes for one of these three. */
  get family() { return FAMILY[this.look] ?? "soft"; }
  get clean() { return this.family === "clean"; }
  get soft() { return this.family === "soft"; }
  get fun() { return this.family === "playful"; }
  /** Nothing typed: what is shown for it in the library. */
  get shown() { return this.typed; }
  id(name: string) { return `${this.top.id}.${name}`; }

  /** What a name stands for now. A style that had it taken out still gets a value. */
  v(token: string): TokenValue {
    const now = this.values.get(token);
    if (now !== undefined) return now;
    const { without: _, ...style } = this.style, key = JSON.stringify(style);
    if (spare?.style !== key) spare = { style: key, all: new Map(resolved(style).map((t) => [t.id, t.value])) };
    return spare.all.get(token) ?? "#888888";
  }
  num(token: string) { return Number(this.v(token)); }
  color(name: string) { return name.startsWith("#") ? name : String(this.v(name)); }
  /** The first of these that can be read on this, or stands out from it. */
  on(back: string, need: number, ...ids: string[]) {
    const c = (id: string) => this.apart(id, back);
    return ids.find((id) => c(id) >= need) ?? ids.reduce((a, x) => (c(x) > c(a) ? x : a));
  }
  #night(name: string) { const v = name.startsWith("#") ? name : this.dark.get(name) ?? this.color(name); return String(v).slice(0, 7); }
  /** How far apart two colours are, for reading: in the light or in the dark, whichever is worse. */
  apart(a: string, b: string) { return Math.min(contrast(this.color(a).slice(0, 7), this.color(b).slice(0, 7)), contrast(this.#night(a), this.#night(b))); }
  mix(a: string, b: string, t: number) { return mix(this.color(a).slice(0, 7), this.color(b).slice(0, 7), t); }
  #set(n: TeqNode, prop: string, from: From<number | Shadow> | undefined, at: Record<string, any> = n.look) {
    if (from === undefined) return;
    const key = prop.split(".").at(-1)!;
    if (typeof from === "string" && !from.startsWith("#")) { at[key] = this.v(from); if (this.values.has(from)) (n.tokens ??= {})[prop] = from; } else at[key] = from;
  }

  // ---- parts. x and y are from the element's top left corner

  part(type: TeqNode["type"], name: string, parent: string, x: number, y: number, w: number, h: number, o: Paint = {}, more: Partial<TeqNode> = {}): TeqNode {
    const n: TeqNode = { id: this.id(name), type, name: name[0].toUpperCase() + name.slice(1), part: this.top.id, rig: { parent: parent ? this.id(parent) : this.top.id }, ...more, look: { x: x + w / 2, y: y + h / 2, width: w, height: h, ...more.look } };
    this.#set(n, "fill", o.fill); this.#set(n, "stroke", o.stroke); this.#set(n, "textColor", o.text); this.#set(n, "cornerRadius", o.corners); this.#set(n, "shadow", o.shadow);
    if (o.stroke) n.look.strokeWidth = o.line ?? 1;
    if (o.opacity !== undefined) n.look.opacity = o.opacity;
    this.parts.push(n);
    return n;
  }
  box(name: string, parent: string, x: number, y: number, w: number, h: number, o: Paint = {}, more: Partial<TeqNode> = {}) { return this.part("rect", name, parent, x, y, w, h, o, more); }
  oval(name: string, parent: string, cx: number, cy: number, w: number, h: number, o: Paint = {}) { return this.part("ellipse", name, parent, cx - w / 2, cy - h / 2, w, h, o); }
  /** A drawing in a box from 0 0 to `w` `h`. */
  path(name: string, parent: string, cx: number, cy: number, w: number, h: number, d: string, o: Paint = {}, more: Partial<Look> = {}) {
    return this.part("path", name, parent, cx - w / 2, cy - h / 2, w, h, o, { look: { path: d, ...more } as Look });
  }
  letters(as: string) { return this.v(as) as { fontSize: number; lineHeight: number; fontWeight: number; font?: string; letterSpacing?: number }; }
  /** How wide words are on one line. */
  wide(text: string, as: string) { const k = this.letters(as); return Math.ceil(Math.max(0, ...text.split("\n").map((t) => widthOf(t, k) + t.length * (k.letterSpacing ?? 0)))) + 1; }
  tall(text: string, as: string, w: number) { const k = { ...this.letters(as), width: w } as Look; return text ? Math.ceil(breakLines(text, k, true).length * lineGap(k)) : 0; }
  words(name: string, parent: string, text: string, x: number, y: number, w: number, as: string, color: string, align: Look["align"] = "left") {
    const n = this.part("text", name, parent, x, y, w, 10, { text: color }, { look: { text, wrap: true, align, ...this.letters(as) } as Look });
    (n.tokens ??= {}).words = as;
    if (!this.values.has(as)) delete n.tokens.words;
    n.look.y = y; fitText(n); n.look.y = y + n.look.height / 2;
    return n;
  }
  icon(name: string, parent: string, icon: string, cx: number, cy: number, size: number, main: string, second = main, style?: string) {
    const s = this.style.icons, flat = style ?? (/^(aurora|frost|gel)$/.test(s.style) ? "line" : s.style), was = this.#back.get(this.id(name))?.look.icon;
    const made = iconNow(icon, { style: flat, weight: s.weight, corners: s.corners }) ?? (was?.name === icon ? was : undefined);
    const n = this.part("teqon", name, parent, cx - size / 2, cy - size / 2, size, size, { fill: main });
    this.#set(n, "stroke", second);
    n.look.icon = made ?? { name: icon, style: flat, box: [-1, -1, 26, 26], layers: [] };
    return n;
  }

  // ---- what they do

  /** A look for when an input says so. Later ones win. */
  when(n: TeqNode, input: string, is: boolean | number, name: string, look: States = {}, also: Action[] = [], only: Rule["if"] = undefined) {
    const own = this.id(input), to: Record<string, any> = {};
    if (!this.inputs.has(input)) this.inputs.set(input, typeof is === "number" ? 0 : false);
    for (const [k, v] of Object.entries(look)) if (["fill", "stroke", "textColor"].includes(k)) this.#set(n, `states.${name}.${k}`, v as string, to); else if (v !== undefined) to[k] = v;
    (n.states ??= {})[name] = to;
    this.rule(n, { when: { input: own, is }, ...(only ? { if: only } : {}), then: [{ state: name }, ...also] });
  }
  /** How it is until something happens. */
  rest(n: TeqNode, look: StateLook) { n.states = { idle: look, ...n.states }; }
  hover(n: TeqNode, look: States) {
    const to: Record<string, any> = {};
    for (const [k, v] of Object.entries(look)) if (["fill", "stroke", "textColor"].includes(k)) this.#set(n, `states.hover.${k}`, v as string, to); else to[k] = v;
    (n.states ??= {}).hover = { duration: 0.12, ...to };
    this.rule(n, { when: { hover: true }, then: [{ state: "hover" }] });
  }
  rule(n: TeqNode, rule: Rule) { const b = (n.behavior ??= {}); b.rules = [...(b.rules ?? []), rule]; }
  press(n: TeqNode, ...then: Action[]) { this.rule(n, { when: { press: true }, then }); }
  set(input: string, to: boolean | number | "flip", after?: number): Action { return { set: this.id(input), to, ...(after ? { after } : {}) }; }
  input(id: string, value: boolean | number) { this.inputs.set(id, value); return this.id(id); }
  /** Shut while the app says it is off: presses stop here. */
  shut(parent: string, w: number, h: number) {
    const n = this.box("shut", parent, 0, 0, w, h, { fill: "#FFFFFF01" }, { stops: true, access: { role: "none" } });
    this.rest(n, { opacity: 0, duration: 0 });
    this.when(n, "off", true, "off", { duration: 0 });
  }
  /** A movement of its own. Keys are [seconds, value, ease]. */
  moves(n: TeqNode, name: string, seconds: number, keys: Partial<Record<Property, [number, number, Key["ease"]?][]>>, loop = false) {
    const id = this.id(name);
    if (!this.timelines.some((t) => t.id === id)) this.timelines.push({ id, duration: seconds, ...(loop ? { loop: true } : {}) });
    n.tracks = [...(n.tracks ?? []), ...Object.entries(keys).map(([property, list]) => ({ timeline: id, property: property as Property, keys: list!.map(([t, v, ease]) => ({ t, v, ...(ease ? { ease } : {}) })) }))];
    return { play: id } as Action;
  }
  say(n: TeqNode, access: Access) { n.access = access; return n; }
  /** Words that run right to left turn the whole element round. */
  reads(...texts: string[]) { this.flip = rtl(texts.find((t) => t.trim()) ?? ""); }

  // ---- how the three looks differ

  /** A shadow of this look: by name when the whole design has the look, else worked out. */
  shadow(size: "low" | "middle" | "high"): From<Shadow> | undefined {
    if (this.look === "outline") return undefined;
    if (this.look === "clean") return size === "high" ? this.#own("high") : undefined;
    return this.look === this.style.look ? `shadow-${size}` : this.#own(size);
  }
  #own(size: string): From<Shadow> {
    if (this.look === this.style.look) return `shadow-${size}`;
    const t = resolved({ ...this.style, look: this.look, without: undefined }).find((x) => x.id === `shadow-${size}`);
    return t!.value as Shadow;
  }
  /** What a card, a row, a toast or a dialog is drawn on. */
  sheet(name: string, parent: string, x: number, y: number, w: number, h: number, size: "low" | "middle" | "high" = "middle", o: Paint = {}) {
    const edge: Paint = this.look === "bold" ? { stroke: "ink", line: 2.5 } : this.fun ? { stroke: "ink", line: 2 } : this.look === "outline" ? { stroke: "edge-strong", line: 1.5 } : this.look === "glass" ? { stroke: "edge", line: 1 } : this.clean ? { stroke: "card-edge", line: 1 } : {};
    const glass: Paint = this.look === "glass" ? { backBlur: 24 } as Paint : {};
    return this.box(name, parent, x, y, w, h, { fill: "card-fill", corners: "card-corners", shadow: this.shadow(size), ...edge, ...glass, ...o });
  }
  /** Colours for a button of a kind. */
  button(kind: string): { body: Paint; text: string; over: string } {
    const r: Record<string, () => { body: Paint; text: string; over: string }> = {
      main: () => ({ body: { fill: "button-fill" }, text: "button-text", over: "main-hover" }),
      danger: () => { const fill = this.on("#FFFFFF", 4.5, "error-500", "error-600", "error-700"); return { body: { fill }, text: "#FFFFFF", over: "error-700" }; },
      second: () => (this.soft ? { body: { fill: "soft" }, text: "ink", over: "edge" } : { body: { fill: "raised", stroke: this.fun ? "ink" : "button2-edge", line: this.fun ? 2 : 1.5 }, text: "button2-text", over: "soft" }),
      plain: () => ({ body: { fill: "#FFFFFF00" }, text: "link", over: "soft" }),
    };
    const out = (r[kind] ?? r.main)(), solid = kind !== "second" && kind !== "plain", fill = out.body.fill!;
    if (solid && this.soft) out.body.shadow = this.look === "glow" ? { x: 0, y: 0, blur: 18, color: `${this.color(fill).slice(0, 7)}8C` } : this.look === "raised" ? { x: 0, y: 7, blur: 16, color: `${this.color(fill).slice(0, 7)}5C` } : { x: 0, y: 4, blur: 12, color: `${this.color(fill).slice(0, 7)}47` };
    if (solid && this.fun) out.body.shadow = this.look === "bold" ? { x: 4, y: 4, blur: 0, color: this.color("ink").slice(0, 7) } : { x: 0, y: 4, blur: 0, color: this.mix(fill, "#000000", 0.38) };
    if (solid && this.look === "paper") out.body.shadow = { x: 0, y: 2, blur: 0, color: this.mix(fill, "#000000", 0.3) };
    if (kind === "second" && this.fun) out.body.shadow = { x: this.look === "bold" ? 3 : 0, y: 3, blur: 0, color: this.color("ink").slice(0, 7) };
    if (kind === "second" && this.look === "outline") out.body = { ...out.body, fill: "#FFFFFF00", stroke: "edge-strong", line: 1.5 };
    if (solid && this.look === "bold") { out.body.stroke = "ink"; out.body.line = 2.5; }
    return out;
  }

  // ---- into the document

  finish(height: number) {
    this.h = Math.max(1, height);
    // The keyboard goes to what can be pressed. Where the press is the whole element's, its button says so too.
    for (const n of this.parts) if (/^(button|link)$/.test(n.access?.role ?? "") && !n.behavior?.rules?.some((r) => "press" in r.when)) this.press(n);
  }
  /** The parts where they go: around the element's middle, turned as it is. */
  placed(): TeqNode[] {
    const { x, y, rotation = 0 } = this.top.look, a = (rotation * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), back = { left: "right", right: "left", center: "center" } as const;
    for (const n of this.parts) {
      const k = n.look;
      let dx = k.x - this.w / 2;
      const dy = k.y - this.h / 2;
      if (this.flip) {
        dx = -dx;
        if (k.align) k.align = back[k.align];
        for (const st of Object.values(n.states ?? {})) if (st.x) st.x = -st.x;
        for (const t of n.tracks ?? []) if (t.property === "x" || t.property === "rotation") for (const key of t.keys) key.v = -Number(key.v);
        for (const b of n.bind ?? []) if (b.property === "x") b.to = [-b.to[0] || 0, -b.to[1] || 0];
      }
      k.x = r2(x + dx * c - dy * s); k.y = r2(y + dx * s + dy * c); k.width = r2(k.width); k.height = r2(k.height);
      if (rotation) k.rotation = rotation;
      followTokens(n, this.values);
      fitText(n);
    }
    return this.parts;
  }
}

export interface Drawn { parts: TeqNode[]; timelines: Timeline[]; inputs: Map<string, number | boolean>; look: Look; access: Access }
/** One element, drawn. `typed` stands for something someone typed, for showing what that looks like. */
export function draw(doc: Doc, top: TeqNode, values: Map<string, TokenValue>, typed = ""): Drawn | null {
  const kind = kindOf(top.element!.kind);
  if (!kind) return null;
  const b = new Kit(doc, top, values, typed), was = top.look, p = { ...kind.start, ...top.element!.props };
  kind.build(b, p);
  const a = ((was.rotation ?? 0) * Math.PI) / 180, middle = Math.abs(was.x - doc.board.width / 2) < 2;
  // Which edges stay where they are.
  const dx = middle ? 0 : (b.w - was.width) / 2, dy = kind.keeps === "middle" ? 0 : ((b.h - was.height) / 2) * (kind.keeps === "bottom" ? -1 : 1);
  const look: Look = { ...was, x: r2(was.x + dx * Math.cos(a) - dy * Math.sin(a)), y: r2(was.y + dx * Math.sin(a) + dy * Math.cos(a)), width: r2(b.w), height: r2(b.h) };
  b.top = { ...top, look };
  return { parts: b.placed(), timelines: b.timelines, inputs: b.inputs, look, access: { role: "none" } };
}

/** Draw every element's parts again. Gives each one's width, which a frame may then change. */
export function syncElements(doc: Doc): [string, number][] {
  if (doc.nodes?.some((n) => n.part && !find(doc, n.part))) doc.nodes = doc.nodes.filter((n) => !n.part || find(doc, n.part));
  const nodes = doc.nodes ?? [];
  for (const n of nodes) if (n.part && !nodes.some((t) => t.id === n.part && t.element)) delete n.part;
  let tops = nodes.filter((n) => n.element && kindOf(n.element.kind));
  if (!tops.length) { tidy(doc); return []; }
  if (!doc.style) adopt(doc);
  const values = new Map((doc.tokens ?? []).map((t: Token) => [t.id, t.value])), out: [string, number][] = [];
  const copied = (n: TeqNode) => { const i = instanceOf(doc, n); return i && i !== n ? i : undefined; };
  for (const top of tops) {
    const inst = copied(top);
    if (inst) { // the copy's parts come from the main one; only its own inputs are needed
      const from = `${top.id.slice(inst.id.length + 1)}.`;
      for (const i of doc.inputs ?? []) if (i.id.startsWith(from) && !doc.inputs!.some((x) => x.id === `${inst.id}.${i.id}`)) doc.inputs = [...doc.inputs!, { ...i, id: `${inst.id}.${i.id}` }];
      continue;
    }
    const made = draw(doc, top, values)!;
    if (!same(top.look, made.look)) top.look = made.look;
    if (!same(top.access, made.access)) top.access = made.access;
    out.push([top.id, made.look.width]);
    const list = doc.nodes!, old = new Map(list.filter((n) => n.part === top.id).map((n) => [n.id, n])), ids = new Set(made.parts.map((n) => n.id));
    const parts = made.parts.map((n) => { const o = old.get(n.id); return o && same(o, n) ? o : n; });
    for (const n of list) if (n.rig && !n.part && old.has(n.rig.parent) && !ids.has(n.rig.parent)) n.rig = { ...n.rig, parent: top.id };
    const kept = list.filter((n) => n.part !== top.id), at = kept.indexOf(top) + 1, next = [...kept.slice(0, at), ...parts, ...kept.slice(at)];
    if (next.length !== list.length || next.some((n, i) => n !== list[i])) doc.nodes = next;
    const others = (doc.timelines ?? []).filter((t) => !t.id.startsWith(`${top.id}.`)), mine = (doc.timelines ?? []).filter((t) => t.id.startsWith(`${top.id}.`));
    if (!same(mine, made.timelines)) doc.timelines = [...others, ...made.timelines];
    for (const [k, value] of made.inputs) {
      const id = `${top.id}.${k}`, type = typeof value === "number" ? "number" : "boolean", has = doc.inputs?.find((i) => i.id === id);
      if (!has) doc.inputs = [...(doc.inputs ?? []), { id, type, default: value }];
      else if (has.type !== type || (has.default ?? (type === "number" ? 0 : false)) !== value) Object.assign(has, { type, default: value });
    }
  }
  tidy(doc);
  return out;
}
/** Movements of elements that have gone. */
function tidy(doc: Doc) {
  const lost = (doc.timelines ?? []).filter((t) => /^[^.]+\.\w+$/.test(t.id) && !doc.nodes?.some((n) => n.tracks?.some((x) => x.timeline === t.id)));
  if (lost.length) doc.timelines = doc.timelines!.filter((t) => !lost.includes(t));
}

/** An id an app can use: "email", "email2". Free on every screen. */
export function elementId(kind: string, taken: (id: string) => boolean): string {
  for (let i = 1; ; i++) { const id = i > 1 ? `${kind}${i}` : kind; if (!taken(id)) return id; }
}
export const isOurs = (doc: Doc, timeline: string) => !!find(doc, timeline.split(".")[0])?.element;
export const kinds = () => KINDS;

/** An input's name in words: "Toast: it shows". */
export function inputName(doc: Doc, id: string): string {
  const at = id.indexOf("."), n = at > 0 ? find(doc, id.slice(0, at)) : undefined, key = id.slice(at + 1);
  if (!n) return id;
  const own = n.element && kindOf(n.element.kind)?.sets?.find(([k]) => k === key)?.[1], name = n.name || n.element?.kind || "It";
  return own ? `${name}: ${own[0].toLowerCase()}${own.slice(1).replace(/ is 1.*| nothing, 1.*/, "")}` : key === "shown" ? `${name}: it is there` : `${name}: ${key}`;
}
/** Inputs people can switch or wait for. An element's workings aren't among them. */
export const offered = (doc: Doc) => (doc.inputs ?? []).filter((i) => { const at = i.id.indexOf("."), n = at > 0 ? find(doc, i.id.slice(0, at)) : undefined; return !n?.element || kindOf(n.element.kind)?.sets?.some(([k]) => k === i.id.slice(at + 1)); });
