import { fontStack, loadFonts } from "../../../bindings/web/player.js";
import { loadTeqli } from "../../../bindings/web/teqli.js";
import { addTimeline, current, renameTimeline, setKey } from "./animate";
import {
  addVariant, defaultLayout, detach, instanceOf, makeComponent, moveBeside, outermost, placeInstance, putIn, rotateTo, setLook, setMeasure, settle, snapshot, unwrap, wrap,
} from "./compose";
import { pictureOf, readImage } from "./media";
import {
  align, type Align, type Asset, blankDoc, boxOf, clone, copyNodes, distribute, type Doc, find, type Font, FORMAT_VERSION, holderOf, holds, isHidden, isLocked, type Look, type Mesh, makeFace, moveNodes,
  type Property, removeNodes, reorder, type TeqNode, uid, union, withParts,
} from "./model";
import { combine, type Combine, fromBoard, outlineOf, recentre, type ShapeKind, simplify, toBoard } from "./paths";
import { resizeTo } from "./compose";
import { blend } from "./blend";
import { withoutBackground } from "./media";
import { meshPicture, startMesh } from "./mesh";
import { panels } from "./panels.svelte";
import { recent } from "./recent";
import { refit } from "./refit";
import type { Entry } from "./menus";
import { store } from "./store";
import { importSvg } from "./svg-import";
import { type Size, SIZES } from "./templates";
import { DEFAULT_COLOURS, type IconOptions, iconSvg, isPicture, makeIcon } from "./teqons";

export type Tool = "select" | "hand" | "rect" | "ellipse" | "text" | "frame" | "pen" | ShapeKind;
export const SIMPLE_TOOLS: Tool[] = ["select", "hand", "rect", "ellipse", "line", "text"];
if (typeof document !== "undefined") {
  const pen = document.createElement("canvas").getContext("2d")!;
  setMeasure((text, k) => {
    pen.font = `${k.fontWeight ?? 400} ${k.fontSize ?? 16}px ${fontStack(k.text ?? text, k.font)}`;
    return pen.measureText(text).width;
  });
}
const STYLE = ["fill", "gradient", "stroke", "strokeWidth", "dash", "opacity", "shadow", "blur", "blend", "textColor", "textStroke", "textStrokeWidth", "font", "fontSize", "fontWeight", "letterSpacing", "lineHeight"] as const satisfies (keyof Look)[];
/** Any part of a copy, so `locked` explains why it can't change. */
const partsIn = (doc: Doc, copy: TeqNode) => doc.nodes?.find((n) => n.rig?.parent === copy.id)?.id ?? copy.id;
const SAVED = "teqli.editor.doc";
const MODE = "teqli.mode";
const CLIP = "teqli.editor.clipboard";

/** A colour being picked. `kinds` are the other sorts of fill it could be instead. */
export interface Picking {
  label: string; x: number; y: number; value: () => string | undefined; set: (v: string | undefined) => void;
  solid?: boolean; kinds?: { id: "plain" | "gradient" | "soft" | "picture"; name: string; on: boolean; run: () => unknown }[];
}

class Editor {
  doc = $state<Doc>(blankDoc());
  selection = $state<string[]>([]);
  tool = $state<Tool>("select");
  panel = $state<"design" | "behave">("design");
  /** What the drawer by the menu shows. Empty when it's closed. */
  drawer = $state<"" | "templates" | "layers" | "insert" | "brand">("layers");
  /** On a phone, the sheet with Look and Life is up. */
  sheet = $state(false);
  /** What floats over the canvas takes this much from each side. */
  room = $state({ l: 0, r: 0, t: 0, b: 0, side: 30 });
  /** Something is being dragged on the canvas: the bar beside it waits. */
  busy = $state(false);
  /** A life being tried on by the picked layer, before it is chosen. */
  trying = $state("");
  /** The colour picker: where it is and what it changes. */
  picking = $state.raw<Picking | null>(null);
  /** Fewer tools and plainer words, over the very same file. */
  simple = $state(typeof localStorage !== "undefined" && localStorage.getItem(MODE) === "simple");
  /** The layer under the pointer, on the canvas or in the list. */
  hover = $state("");
  /** Only the canvas and the tools. */
  bare = $state(false);
  /** The box that finds and does anything. */
  finding = $state(false);
  /** A right-click menu: where it is, and the layers under the pointer there. */
  menuAt = $state.raw<{ x: number; y: number; under: string[]; items?: Entry[][]; on?: [number, number]; field?: boolean } | null>(null);
  /** The template gallery is open. */
  choosing = $state(false);
  /** The group or frame being worked inside: clicks pick its contents. */
  inside = $state("");
  /** The path whose points are being edited. */
  points = $state("");
  animating = $state(false);
  timeline = $state("");
  time = $state(0);
  running = $state(false);
  /** A state look being shown on the canvas while it's edited. */
  stateShown = $state("");
  playing = $state(false);
  /** Show the design with its dark colours. */
  dark = $state(false);
  zoom = $state(1);
  pan = $state({ x: 0, y: 0 });
  message = $state("");
  canUndo = $state(false);
  canRedo = $state(false);

  selected = $derived(
    this.selection.map((id) => find(this.doc, id)).filter((n): n is TeqNode => !!n),
  );
  one = $derived(this.selected.length === 1 ? this.selected[0] : null);
  line = $derived(this.doc.timelines?.find((t) => t.id === this.timeline) ?? null);

  #undo: [string, string][] = [];
  #redo: [string, string][] = [];
  /** Which of the designs kept on this device this is. */
  #id = recent.now();
  #tag = "";
  #tagAt = 0;
  #saveTimer = 0;
  #messageTimer = 0;

  // ---- changes and history --------------------------------------------------

  /**
   * Every edit goes through here. Edits that share a `tag` and come quickly
   * after each other (a slider, typing) undo as one.
   */
  change(edit: (doc: Doc) => void, tag = "") {
    const now = Date.now();
    if (!tag || tag !== this.#tag || now - this.#tagAt > 900) this.#remember(pack(this.doc));
    this.#tag = tag;
    this.#tagAt = now;
    edit(this.doc);
    settle(this.doc);
    this.#save();
  }

  /** For drags: returns a function to call when it ends, which makes the whole drag one undo step. */
  gesture() {
    const before = pack(this.doc);
    this.#tag = "";
    return () => {
      settle(this.doc);
      if (pack(this.doc) !== before) this.#remember(before);
      this.#save();
    };
  }

  #remember(json: string) {
    this.#undo.push([json, this.#id]);
    if (this.#undo.length > 200) this.#undo.shift();
    this.#redo = [];
    this.#flags();
  }

  /** Nothing to go back to: for the design shown before anyone has made one. */
  begin() { this.#undo = []; this.#redo = []; this.#flags(); }

  #flags() {
    this.canUndo = this.#undo.length > 0;
    this.canRedo = this.#redo.length > 0;
  }

  #travel(from: [string, string][], to: [string, string][]) {
    const last = from.pop();
    if (!last) return;
    const [json, id] = last;
    to.push([pack(this.doc), this.#id]);
    this.#id = id;
    this.doc = unpack(json);
    this.selection = this.selection.filter((id) => find(this.doc, id));
    if (!find(this.doc, this.points)) this.points = "";
    if (!find(this.doc, this.inside)) this.inside = "";
    if (!this.doc.timelines?.some((t) => t.id === this.timeline)) this.timeline = this.doc.timelines?.[0]?.id ?? "";
    this.#tag = "";
    this.#flags();
    this.#save();
  }
  undo = () => this.#travel(this.#undo, this.#redo);
  redo = () => this.#travel(this.#redo, this.#undo);

  // ---- files ----------------------------------------------------------------

  #save() {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = window.setTimeout(this.flush, 300);
  }
  /** Keep a copy in this browser, so closing the tab loses nothing. */
  flush = () => {
    store.save(SAVED, JSON.stringify(this.doc)).catch(() =>
      this.say("This browser couldn't keep a copy of your work. Save the file to keep it."));
    if (this.doc.nodes?.length) recent.keep(this.#id, $state.snapshot(this.doc) as Doc);
  };

  async restore(): Promise<boolean> {
    const json = await store.load(SAVED);
    if (!json) return false;
    try {
      this.#show(await parse(json));
      return true;
    } catch {
      return false;
    }
  }

  /** Open a document, after the engine has agreed it's valid. Undo brings the old one back. */
  async open(json: string, id = "") {
    const doc = await parse(json);
    this.flush();
    this.#remember(pack(this.doc));
    this.#id = id || recent.fresh();
    this.#show(doc);
    this.#save();
  }

  #show(doc: Doc) {
    this.playing = false;
    this.selection = [];
    this.tool = "select";
    this.inside = this.points = this.stateShown = "";
    this.animating = this.running = false;
    this.time = 0;
    this.timeline = doc.timelines?.[0]?.id ?? "";
    this.doc = doc;
    // Text was measured with whatever fonts were here before these ones.
    if (doc.fonts?.length) loadFonts(clone(doc));
  }

  setSimple(on: boolean) {
    this.simple = on;
    this.drawer = on ? "" : "layers";
    panels.fold("look", on);
    if (on) { this.animate(false); this.points = ""; if (!SIMPLE_TOOLS.includes(this.tool)) this.tool = "select"; }
    try { localStorage.setItem(MODE, on ? "simple" : "pro"); } catch { /* it just won't be remembered */ }
  }

  /** Show how the picked layer lives. */
  openLife() { this.bare = false; this.panel = "behave"; this.drawer = panels.phone ? "" : this.drawer; this.sheet = true; panels.fold("look", false); }
  openLook() { this.bare = false; this.panel = "design"; this.drawer = panels.phone ? "" : this.drawer; this.sheet = true; panels.fold("look", false); }

  /** The words box in the bar beside a layer is open. */
  writing = $state(false);
  /** Go to the words of the picked layer: in its panel, or right beside it when there is no panel. */
  write(all = false) {
    if (this.simple || panels.phone || this.bare) this.writing = true; else this.openLook();
    setTimeout(() => { const t = document.getElementById("node-text") as HTMLTextAreaElement | null; t?.focus(); if (all) t?.select(); }, 30);
  }

  say(text: string) {
    this.message = text;
    clearTimeout(this.#messageTimer);
    this.#messageTimer = window.setTimeout(() => (this.message = ""), 5000);
  }

  // ---- commands -------------------------------------------------------------

  select(ids: string[], add = false) {
    this.selection = add
      ? [...this.selection.filter((i) => !ids.includes(i)), ...ids.filter((i) => !this.selection.includes(i))]
      : ids;
    this.stateShown = this.trying = "";
    this.writing = false;
    if (!ids.includes(this.points)) this.points = "";
  }

  /** What a click on a node picks: the outermost group it's in, below the one being worked inside. */
  pick(id: string): string {
    const chain: TeqNode[] = [];
    for (let n = find(this.doc, id); n; n = holderOf(this.doc, n)) chain.unshift(n);
    const at = chain.findIndex((n) => n.id === this.inside);
    return (chain[at + 1] ?? chain.at(-1))?.id ?? id;
  }
  /** Go one step into a group towards this node. */
  enter(id: string) {
    const now = this.pick(id), n = find(this.doc, now);
    if (!holds(n) || now === id) return false;
    this.inside = now;
    this.select([this.pick(id)]);
    return true;
  }
  leave() {
    const n = find(this.doc, this.inside);
    if (!n) return false;
    this.inside = holderOf(this.doc, n)?.id ?? "";
    this.select([n.id]);
    return true;
  }

  /** Change looks of whatever is selected. Undefined removes a property. */
  set(patch: Partial<Look>, ids = this.selection) {
    this.change((d) => setLook(d, ids, patch), `look ${ids} ` + ("text" in patch ? "text" : Object.keys(patch).join()));
    if ("fill" in patch || "stroke" in patch) this.#repaintIcons(ids);
  }

  /** The shared value a property follows, on the selection or, with none, on the board. */
  following(prop: string) {
    return (this.selection.length ? this.selected[0]?.tokens : this.doc.board.tokens)?.[prop];
  }
  follow(prop: string, token: string) {
    const ids = this.selection;
    this.change((d) => {
      for (const to of ids.length ? ids.map((id) => find(d, id)!) : [d.board]) {
        const { [prop]: _, ...rest } = to.tokens ?? {};
        to.tokens = token ? { ...rest, [prop]: token } : rest;
        if (prop === "fill" && token && "look" in to) delete to.look.gradient;
      }
    });
    this.#repaintIcons(ids);
  }

  /** Cut the other selected layers to the outline of the one in front. */
  mask() {
    const picked = outermost(this.doc, this.selection), top = picked.at(-1);
    if (picked.length < 2 || picked.some((n) => this.locked(n.id))) return;
    if (!top || !["rect", "ellipse", "path", "text", "frame"].includes(top.type)) return this.say("Put a shape or some text in front. It becomes the cut-out.");
    let id = "";
    this.change((d) => {
      id = wrap(d, picked.map((n) => n.id), "group");
      find(d, id)!.name = "Masked";
      for (const n of picked.slice(0, -1)) find(d, n.id)!.mask = top.id;
    });
    this.select([id]);
  }
  unmask() {
    const ids = new Set(withParts(this.doc, this.selection).map((n) => n.id));
    this.change((d) => { for (const n of d.nodes!) if (n.mask && (ids.has(n.id) || ids.has(n.mask))) delete n.mask; });
  }
  /** Run the selected text along the selected shape's outline. */
  textOnPath() {
    const text = this.selected.find((n) => n.type === "text"), line = this.selected.find((n) => n !== text), d = line && outlineOf(line.type, line.look);
    if (!text || !line || !d || this.locked(text.id)) return this.say("Select some text and one shape.");
    this.change((doc) => {
      const { path, ...box } = fromBoard(toBoard(line.look, d)), t = find(doc, text.id)!;
      Object.assign(t.look, box, { textPath: path });
      for (const k of ["curve", "wrap", "lines", "rotation"] as const) delete t.look[k];
    });
    this.select([text.id]);
  }

  /** True, with a message, when a node's own place or parts come from a main component. */
  locked(id: string) {
    const n = find(this.doc, id), inst = instanceOf(this.doc, n);
    if (!inst || inst === n) return false;
    this.say("This belongs to a component. Change the main component, or detach this copy.");
    return true;
  }

  remove = () => {
    if (!this.selection.length || this.selection.some((id) => this.locked(id))) return;
    this.change((d) => {
      const up = [...new Set(this.selection.map((id) => holderOf(d, find(d, id))?.id))];
      removeNodes(d, this.selection);
      // A group with nothing left in it goes too.
      for (let id of up) while (id && find(d, id)?.type === "group" && !d.nodes!.some((n) => n.rig?.parent === id)) {
        const next: string | undefined = holderOf(d, find(d, id))?.id;
        removeNodes(d, [id]);
        id = next;
      }
    });
    this.selection = [];
    this.points = "";
    if (!find(this.doc, this.inside)) this.inside = "";
  };

  #insert(nodes: TeqNode[], offset: number) {
    const copies = copyNodes(nodes, offset);
    const ids = new Set(copies.map((n) => n.id));
    this.change((d) => {
      // A part pasted where its parent doesn't exist stands on its own.
      for (const n of copies) if (n.rig && !ids.has(n.rig.parent) && !find(d, n.rig.parent)) delete n.rig;
      d.nodes = [...(d.nodes ?? []), ...copies];
    });
    this.selection = copies.filter((n) => !n.rig || !ids.has(n.rig.parent)).map((n) => n.id);
  }
  duplicate = () => {
    if (!this.selection.length || this.selection.some((id) => this.locked(id))) return;
    this.#insert(withParts(this.doc, this.selection), 20);
  };
  copy = () => {
    if (!this.selection.length) return;
    const nodes = withParts(this.doc, this.selection), used = new Set(nodes.map((n) => n.look.image));
    const assets = Object.fromEntries(Object.entries(this.doc.assets ?? {}).filter(([id]) => used.has(id)));
    store.save(CLIP, JSON.stringify({ nodes, assets })).catch(() => this.say("That's too large to copy."));
  };
  /** Put what was copied back, with its middle at `to` when a place was pointed at. */
  paste = async (to?: [number, number]) => {
    try {
      const { nodes, assets } = JSON.parse((await store.load(CLIP)) ?? "{}") as { nodes?: TeqNode[]; assets?: Record<string, Asset> };
      if (!nodes?.length) return;
      if (Object.keys(assets ?? {}).length) this.doc.assets = { ...assets, ...this.doc.assets };
      const b = to && union(nodes.map(boxOf));
      if (b) for (const n of nodes) { n.look.x += Math.round(to![0] - b.x - b.width / 2); n.look.y += Math.round(to![1] - b.y - b.height / 2); }
      this.#insert(nodes, b ? 0 : 20);
    } catch { /* nothing usable on the clipboard */ }
  };

  nudge(dx: number, dy: number) {
    if (!this.selection.length || this.selection.some((id) => this.locked(id))) return;
    if (this.animating) return this.keyMove(dx, dy);
    this.change((d) => moveNodes(d, outermost(d, this.selection).map((n) => n.id), dx, dy), "nudge");
  }
  order(to: "up" | "down" | "top" | "bottom") {
    if (this.selection.length) this.change((d) => reorder(d, this.selection, to));
  }
  distribute(axis: "x" | "y") {
    const ids = outermost(this.doc, this.selection).map((n) => n.id);
    if (!ids.some((id) => this.locked(id))) this.change((d) => distribute(d, ids, axis));
  }
  /** Drop layers next to another in the list, or inside it. */
  drop(ids: string[], target: string, where: "front" | "behind" | "into") {
    const to = find(this.doc, target), copy = instanceOf(this.doc, to);
    if (ids.some((id) => this.locked(id)) || (copy && (where === "into" || copy !== to) && this.locked(partsIn(this.doc, copy)))) return;
    let done = false;
    this.change((d) => { done = moveBeside(d, ids, target, where); });
    if (!done && !ids.includes(target)) this.say("That layer is attached to another. Detach it first, in Attached to.");
  }
  /** Hide, or show again. */
  toggleHidden(ids = this.selection) {
    const nodes = ids.map((id) => find(this.doc, id)).filter((n): n is TeqNode => !!n), hide = nodes.some((n) => n.look.opacity !== 0);
    this.change((d) => {
      for (const { id } of nodes) {
        const n = find(d, id)!, now = n.look.opacity ?? 1;
        if (hide && now === 0) continue;
        if (hide && now < 1) n.shown = now;
        const back = n.shown;
        if (!hide) delete n.shown;
        setLook(d, [id], { opacity: hide ? 0 : back });
      }
    });
  }
  toggleLock(ids = this.selection) {
    const lock = ids.some((id) => !find(this.doc, id)?.lock);
    this.change((d) => { for (const id of ids) { const n = find(d, id); if (!n) continue; if (lock) n.lock = true; else delete n.lock; } });
  }
  selectAll() {
    this.select((this.doc.nodes ?? []).filter((n) => (holderOf(this.doc, n)?.id ?? "") === this.inside && !isLocked(this.doc, n) && !isHidden(this.doc, n)).map((n) => n.id));
  }
  /** Colours, outline, effects and lettering, to put on something else. */
  #style: Partial<Look> | null = null;
  copyStyle() {
    const k = this.selected[0]?.look;
    if (!k) return;
    this.#style = Object.fromEntries(STYLE.map((p) => [p, k[p] === undefined ? undefined : clone(k[p])]));
    this.say("Style copied. Select something else and paste it.");
  }
  pasteStyle() {
    if (!this.#style) return this.say("Copy a style from another layer first.");
    for (const n of this.selected) {
      const keep = STYLE.filter((p) => (n.type === "text" ? p !== "fill" && p !== "gradient" && p !== "stroke" && p !== "strokeWidth" : n.look.text || !/^(text|font|letter|line)/.test(p)));
      this.set(Object.fromEntries(keep.map((p) => [p, this.#style![p]])), [n.id]);
    }
  }
  align(how: Align) {
    this.change((d) => align(d, this.selection, how));
  }
  rotate(id: string, deg: number) {
    if (!this.locked(id)) this.change((d) => rotateTo(d, id, deg), "turn");
  }
  addFace() {
    const body = this.one;
    if (!body) return;
    this.change((d) => {
      const at = d.nodes!.findIndex((n) => n.id === body.id);
      d.nodes!.splice(at + 1, 0, ...makeFace(body));
    });
  }

  // ---- groups, frames and components ------------------------------------------

  group(type: "group" | "frame") {
    if (!this.selection.length || this.selection.some((id) => this.locked(id))) return;
    let id = "";
    this.change((d) => { id = wrap(d, this.selection, type); });
    this.select([id]);
  }
  ungroup() {
    const ids = this.selected.filter((n) => holds(n) && !n.instance && !n.component).map((n) => n.id);
    if (!ids.length || ids.some((id) => this.locked(id))) return;
    let freed: string[] = [];
    this.change((d) => { freed = ids.flatMap((id) => unwrap(d, id)); });
    this.inside = "";
    this.select(freed);
  }
  /** Auto-layout on the selected frame, or on a new frame around the selection. */
  addLayout() {
    if (!this.selection.length || this.selection.some((id) => this.locked(id))) return;
    let id = this.one?.type === "frame" ? this.one.id : "";
    this.change((d) => {
      id ||= wrap(d, this.selection, "frame");
      const parts = d.nodes!.filter((n) => n.rig?.parent === id), b = union(parts.map(boxOf));
      find(d, id)!.layout = { ...defaultLayout(), direction: b && parts.length > 1 && b.height > b.width ? "column" : "row" };
    });
    this.select([id]);
  }
  makeComponent() {
    const n = this.one;
    if (!n || n.component || this.locked(n.id)) return;
    if (n.instance) return this.say("This is already a copy of a component. Detach it first to make a new one from it.");
    let id = "";
    this.change((d) => { id = makeComponent(d, n.id); });
    this.select([id]);
    this.say("Made a component. Place copies of it from the Insert tab.");
  }
  addVariant() {
    const n = this.one;
    if (!n?.component) return;
    let id = "";
    this.change((d) => { id = addVariant(d, find(d, n.id)!); });
    this.select([id]);
  }
  place(main: TeqNode) {
    if (this.inside && withParts(this.doc, [main.id]).some((n) => n.id === this.inside)) return this.say("A component can't hold a copy of itself.");
    const c = this.centre();
    let id = "";
    this.change((d) => {
      id = placeInstance(d, find(d, main.id)!, c.x, c.y);
      if (this.inside) putIn(d, [id], this.inside);
    });
    this.select([id]);
  }
  detach() {
    const n = this.one;
    if (n?.instance) this.change((d) => detach(d, n.id));
  }

  // ---- adding things --------------------------------------------------------------

  #size = { width: 800, height: 560 };
  /** The middle of the canvas that nothing floats over, in screen pixels. */
  middle(): [number, number] { const { l, r, t, b } = this.room; return [l + (this.#size.width - l - r) / 2, t + (this.#size.height - t - b) / 2]; }
  /** The middle of what's on screen, or of the board when that is off screen. */
  centre() {
    const { width, height } = this.doc.board;
    const [cx, cy] = this.middle(), x = (cx - this.pan.x) / this.zoom, y = (cy - this.pan.y) / this.zoom;
    const on = x > 0 && x < width && y > 0 && y < height;
    return on ? { x: Math.round(x), y: Math.round(y) } : { x: width / 2, y: height / 2 };
  }
  /** Add a new node, inside the frame it lands in or the one being worked in. */
  add(node: TeqNode, holder = this.inside) {
    this.change((d) => {
      d.nodes = [...(d.nodes ?? []), node];
      if (holder) putIn(d, [node.id], holder);
    });
    this.select([node.id]);
  }

  async addFiles(files: Iterable<File>, at = this.centre()) {
    for (const file of files) {
      if (file.type === "image/svg+xml" || /\.svg$/i.test(file.name)) this.addSvg(await file.text(), file.name.replace(/\.svg$/i, ""), at);
      else {
        const asset = await readImage(file, file.name), id = uid("img");
        const k = Math.min(1, (this.doc.board.width * 0.7) / asset.width, (this.doc.board.height * 0.7) / asset.height);
        this.doc.assets = { ...this.doc.assets, [id]: asset };
        this.add({ id: uid(), type: "image", name: file.name.replace(/\.\w+$/, "") || "Image", look: { ...at, width: Math.round(asset.width * k), height: Math.round(asset.height * k), image: id, fit: "cover" } });
      }
    }
  }
  async replaceImage(id: string, file: File) {
    const asset = await readImage(file, file.name), key = uid("img");
    this.doc.assets = { ...this.doc.assets, [key]: asset };
    this.set({ image: key, focus: undefined, imageZoom: undefined }, [id]);
  }
  async addFont(font: Font) {
    await loadFonts({ fonts: [font] });
    this.change((d) => { d.fonts = [...(d.fonts ?? []).filter((f) => f.family !== font.family || f.weight !== font.weight), font]; });
  }
  /** Put another whole design on this board, as one group. `paper` brings its background too. */
  addDoc(from: Doc, name: string, paper = true) {
    const doc = clone($state.snapshot(from) as Doc);
    settle(doc);
    const taken = new Set((this.doc.timelines ?? []).map((t) => t.id));
    for (const t of [...(doc.timelines ?? [])]) if (taken.has(t.id)) { let i = 2; while (taken.has(`${t.id} ${i}`)) i++; renameTimeline(doc, t.id, `${t.id} ${i}`); }
    for (const n of doc.nodes ?? []) { delete n.component; delete n.instance; delete n.from; delete n.tokens; }
    const { width, height, background } = doc.board;
    const nodes = copyNodes([...(paper && background ? [{ id: uid(), type: "rect", name: "Page", look: { x: width / 2, y: height / 2, width, height, fill: background } } as TeqNode] : []), ...(doc.nodes ?? [])], 0);
    if (!nodes.length) return;
    const b = union(nodes.map(boxOf))!, at = this.centre(), k = Math.min(1, (this.doc.board.width * 0.9) / b.width, (this.doc.board.height * 0.9) / b.height);
    let id = nodes.find((n) => !n.rig)!.id;
    this.change((d) => {
      d.assets = { ...doc.assets, ...d.assets };
      if (doc.fonts?.length) d.fonts = [...(d.fonts ?? []), ...doc.fonts.filter((f) => !d.fonts?.some((x) => x.family === f.family))];
      if (doc.inputs?.length) d.inputs = [...(d.inputs ?? []), ...doc.inputs.filter((f) => !d.inputs?.some((x) => x.id === f.id))];
      if (doc.timelines?.length) d.timelines = [...(d.timelines ?? []), ...doc.timelines];
      for (const n of nodes) { n.look.x += Math.round(at.x - b.x - b.width / 2); n.look.y += Math.round(at.y - b.y - b.height / 2); }
      d.nodes = [...(d.nodes ?? []), ...nodes];
      if (nodes.filter((n) => !n.rig).length > 1) { id = wrap(d, nodes.map((n) => n.id), "group"); }
      find(d, id)!.name = name;
      if (k < 1) resizeTo(d, snapshot(d, id), { width: b.width * k, height: b.height * k });
    });
    this.select([id]);
  }
  addSvg(text: string, name: string, at = this.centre()) {
    const { nodes, assets, skipped } = importSvg(text);
    const b = union(nodes.map(boxOf))!;
    let id = nodes[0].id;
    this.change((d) => {
      if (Object.keys(assets).length) d.assets = { ...d.assets, ...assets };
      moveNodes({ ...d, nodes }, nodes.map((n) => n.id), Math.round(at.x - b.x - b.width / 2), Math.round(at.y - b.y - b.height / 2));
      d.nodes!.push(...nodes);
      if (nodes.length > 1) { id = wrap(d, nodes.map((n) => n.id), "group"); find(d, id)!.name = name || "SVG"; }
      else if (name) find(d, id)!.name = name;
      if (this.inside) putIn(d, [id], this.inside);
    });
    this.select([id]);
    if (skipped.length) this.say(`Brought in. Left out: ${skipped.join(", ")}.`);
  }

  async addIcon(name: string, o: IconOptions, size = 48) {
    const icon = await makeIcon(name, o), { fill, stroke } = o;
    const look: Look = { ...this.centre(), width: size, height: size, fill, stroke, icon };
    const node: TeqNode = { id: uid(), type: "teqon", name, look };
    if (isPicture(o.style)) { node.type = "image"; look.image = await this.#iconPicture(name, o); look.fit = "contain"; }
    this.add(node);
  }
  async changeIcon(id: string, patch: Partial<IconOptions> & { name?: string }) {
    const n = find(this.doc, id);
    if (!n?.look.icon) return;
    const was = n.look.icon, { name = was.name, ...rest } = patch;
    const o: IconOptions = { style: was.style, weight: was.weight, corners: was.corners, tile: was.tile, fill: n.look.fill ?? DEFAULT_COLOURS.fill, stroke: n.look.stroke ?? DEFAULT_COLOURS.stroke, ...rest };
    const icon = await makeIcon(name, o), image = isPicture(o.style) ? await this.#iconPicture(name, o) : undefined;
    if (!find(this.doc, id)) return;
    this.change((d) => {
      const node = find(d, id)!;
      node.type = image ? "image" : "teqon";
      setLook(d, [id], { icon, image, fit: image ? "contain" : undefined });
    }, `icon ${id}`);
  }
  async #iconPicture(name: string, o: IconOptions) {
    const asset = await pictureOf(await iconSvg(name, o, 512), 512), id = uid("img");
    this.doc.assets = { ...this.doc.assets, [id]: { ...asset, name } };
    return id;
  }
  /** Icons that are pictures, or have a tinted tile, are drawn again when their colours change. */
  repaint(ids: string[]) { this.#repaintIcons(ids); }
  #repaintTimer = 0;
  #repaintIcons(ids: string[]) {
    const which = ids.filter((id) => { const i = find(this.doc, id)?.look.icon; return i && (isPicture(i.style) || i.tile); });
    if (!which.length) return;
    clearTimeout(this.#repaintTimer);
    this.#repaintTimer = window.setTimeout(() => which.forEach((id) => this.changeIcon(id, {})), 120);
  }

  // ---- outlines -------------------------------------------------------------------

  /** Make a shape's points editable, turning it into a path if it isn't one. */
  editPoints(id: string) {
    const n = find(this.doc, id);
    if (!n || this.locked(id)) return false;
    if (n.type !== "path") {
      const d = n.type === "rect" || n.type === "ellipse" ? outlineOf(n.type, n.look) : null;
      if (!d) return false;
      this.change((doc) => { const x = find(doc, id)!; x.type = "path"; x.look.path = d; delete x.look.cornerRadius; });
    }
    this.select([id]);
    this.points = id;
    return true;
  }
  setPath(id: string, d: string) {
    const n = find(this.doc, id);
    if (n) Object.assign(n.look, recentre(n.look, d));
  }
  async combine(how: Combine) {
    const picked = outermost(this.doc, this.selection), parts = picked.map((n) => ({ d: outlineOf(n.type, n.look), n }));
    if (parts.length < 2 || parts.some((p) => !p.d)) return this.say("Pick two or more shapes to combine. Text, icons and groups can't be combined.");
    const d = await combine(how, parts.map((p) => ({ d: toBoard(p.n.look, p.d!), evenOdd: p.n.look.evenOdd })));
    if (!d) return this.say("Nothing would be left of those shapes.");
    const base = picked[0], { rotation: _r, cornerRadius: _c, evenOdd: _e, ...look } = clone(base.look);
    const node: TeqNode = { ...clone(base), id: uid(), type: "path", name: base.name, look: { ...look, ...fromBoard(d) } };
    this.change((doc) => {
      const at = doc.nodes!.findIndex((n) => n.id === base.id);
      for (const n of doc.nodes!) if (n.rig?.parent === base.id) n.rig.parent = node.id;
      doc.nodes!.splice(at, 0, node);
      removeNodes(doc, picked.map((n) => n.id));
    });
    this.select([node.id]);
  }
  /** Shapes between two, all in a group with them. */
  blend(steps: number) {
    const picked = outermost(this.doc, this.selection), made = picked.length === 2 ? blend(picked[0], picked[1], steps) : null;
    if (!made) return this.say("Pick two shapes that each have one outline, both closed or both open.");
    this.change((d) => {
      const at = d.nodes!.findIndex((n) => n.id === picked[0].id), holder = holderOf(d, picked[0])?.id;
      d.nodes!.splice(at + 1, 0, ...made);
      if (holder) putIn(d, made.map((n) => n.id), holder);
    });
    this.select([picked[0].id, ...made.map((n) => n.id), picked[1].id]);
    this.group("group");
  }
  /** Fill a shape with colours that melt into each other. */
  softColours(id: string) {
    const n = find(this.doc, id);
    if (!n) return;
    if (n.look.text) return this.say("Make the words their own text layer first. A shape filled with soft colours can't hold them.");
    const mesh = startMesh(n.look.gradient?.stops.map((s) => s.color) ?? (n.look.fill ? [n.look.fill] : [])), key = uid("img"), asset = meshPicture(mesh);
    if (n.type === "rect" && !n.look.text && !n.states && !n.tracks?.some((t) => t.property === "fill")) return this.change((d) => {
      const x = find(d, id)!;
      d.assets = { ...d.assets, [key]: asset };
      x.type = "image";
      setLook(d, [id], { mesh, image: key, fit: "fill", gradient: undefined, fill: undefined });
      if (x.tokens?.fill) { const { fill: _, ...rest } = x.tokens; x.tokens = rest; }
    });
    // Anything else becomes the window the colours are seen through.
    const picture: TeqNode = { id: uid(), type: "image", name: "Soft colours", look: { x: n.look.x, y: n.look.y, width: n.look.width, height: n.look.height, ...(n.look.rotation && { rotation: n.look.rotation }), mesh, image: key, fit: "fill" } };
    this.#seenThrough(n, picture, key, asset);
  }
  /** Show a picture in the shape of a layer, with its words kept on top. */
  async pictureFill(id: string, file: File) {
    const n = find(this.doc, id);
    if (!n) return;
    if (n.look.text) return this.say("Make the words their own text layer first. A shape filled with a picture can't hold them.");
    const asset = await readImage(file, file.name), key = uid("img");
    if (n.type === "rect" && !n.states && !n.tracks?.some((t) => t.property === "fill")) return this.change((d) => {
      const x = find(d, id)!;
      d.assets = { ...d.assets, [key]: asset };
      x.type = "image";
      setLook(d, [id], { image: key, fit: "cover", gradient: undefined, fill: undefined });
      if (x.tokens?.fill) { const { fill: _, ...rest } = x.tokens; x.tokens = rest; }
    });
    const picture: TeqNode = { id: uid(), type: "image", name: "Picture", look: { x: n.look.x, y: n.look.y, width: n.look.width, height: n.look.height, image: key, fit: "cover" } };
    this.#seenThrough(n, picture, key, asset);
  }
  /** Anything that isn't a plain box becomes the window a picture is seen through. */
  #seenThrough(n: TeqNode, picture: TeqNode, key: string, asset: Asset) {
    this.change((d) => {
      const at = d.nodes!.findIndex((x) => x.id === n.id), holder = holderOf(d, n)?.id;
      d.assets = { ...d.assets, [key]: asset };
      d.nodes!.splice(at, 0, picture);
      if (holder) putIn(d, [picture.id], holder);
    });
    this.select([picture.id, n.id]);
    this.mask();
    this.select([picture.id]);
  }
  setMesh(id: string, mesh: Mesh) {
    const key = find(this.doc, id)?.look.image;
    if (!key) return;
    // A new name each time, so a copy of this layer keeps its own colours.
    const next = uid("img"), asset = meshPicture(mesh);
    this.change((d) => { const { [key]: was, ...rest } = d.assets ?? {}; d.assets = { ...(d.nodes!.some((n) => n.id !== id && n.look.image === key) ? { ...rest, [key]: was } : rest), [next]: asset }; setLook(d, [id], { mesh, image: next }); }, `mesh ${id}`);
  }
  async cutOut(id: string, reach: number) {
    const n = find(this.doc, id), asset = this.doc.assets?.[n?.look.image ?? ""];
    if (!n || !asset) return;
    const { asset: cut, part } = await withoutBackground(asset, reach);
    if (part < 0.01) return this.say("There's no plain background to take away. It works on one even colour, like a product on white.");
    const key = uid("img");
    this.change((d) => { d.assets = { ...d.assets, [key]: cut }; setLook(d, [id], { image: key }); });
    this.say(part > 0.97 ? "Almost all of it went. Undo, and try with less." : "Background taken away. Undo brings it back.");
  }
  async simplify() {
    const n = this.one;
    if (!n?.look.path) return;
    const d = await simplify(n.look.path, Math.max(0.5, Math.min(n.look.width, n.look.height) / 60));
    if (d) this.change(() => this.setPath(n.id, d));
  }

  // ---- animation ------------------------------------------------------------------

  animate(on: boolean) {
    this.animating = on;
    this.running = false;
    this.points = this.stateShown = "";
    this.tool = "select";
    if (on && !this.line) this.timeline = this.doc.timelines?.[0]?.id ?? "";
    if (this.line) this.time = Math.min(this.time, this.line.duration);
  }
  newTimeline() {
    this.change((d) => { this.timeline = addTimeline(d).id; });
    this.time = 0;
  }
  key(id: string, p: Property, v: number | string) {
    if (!this.line) this.newTimeline();
    this.change((d) => setKey(d, id, this.timeline, p, this.time, v), `key ${id} ${p} ${this.time}`);
  }
  /** For drags that set keys as they go: one undo step, like `gesture`. */
  keying() {
    if (!this.line) this.newTimeline();
    this.running = false;
    return { set: (id: string, p: Property, v: number) => setKey(this.doc, id, this.timeline, p, this.time, v), end: this.gesture() };
  }
  now(n: TeqNode, p: Property) {
    return this.line ? current(n, this.timeline, p, this.time) : current({ ...n, tracks: [] }, "", p, 0);
  }
  keyMove(dx: number, dy: number) {
    if (!this.line) this.newTimeline();
    this.change((d) => {
      for (const n of outermost(d, this.selection)) {
        if (dx) setKey(d, n.id, this.timeline, "x", this.time, (this.now(n, "x") as number) + dx);
        if (dy) setKey(d, n.id, this.timeline, "y", this.time, (this.now(n, "y") as number) + dy);
      }
    }, `nudge key ${this.time}`);
  }

  /** Lay the design out again for another size. */
  async refit(size: Size) {
    const was = pack(this.doc);
    try {
      const doc = await refit(clone(this.doc), size);
      if (pack(this.doc) !== was) return;
      this.change((d) => { Object.assign(d, { board: doc.board, nodes: doc.nodes, madeFrom: doc.madeFrom }); if (!doc.madeFrom) delete d.madeFrom; });
      this.selection = [];
      this.refitted++;
      this.say(`Laid out again for: ${SIZES[size][0]}.`);
    } catch { this.say("That couldn't be laid out again. Check your connection."); }
  }
  /** Goes up when the board changed size, so the stage can show all of it. */
  refitted = $state(0);
  /** Counts the times something asked to see what's picked up close. */
  closer = $state(0);

  // ---- view -----------------------------------------------------------------

  /** Zoom about a point on the stage, in screen pixels. */
  zoomAt(x: number, y: number, factor: number) {
    const z = Math.min(16, Math.max(0.1, this.zoom * factor));
    this.pan = { x: x - ((x - this.pan.x) * z) / this.zoom, y: y - ((y - this.pan.y) * z) / this.zoom };
    this.zoom = z;
  }
  sized(width: number, height: number) { this.#size = { width, height }; }
  fit(width: number, height: number) {
    const b = this.doc.board;
    this.frame({ x: 0, y: 0, width: b.width, height: b.height }, width, height, 2);
  }
  /** Fill the canvas with a part of the board. */
  frame(b: { x: number; y: number; width: number; height: number }, width: number, height: number, most = 8) {
    const { l, r, t, b: foot, side } = this.room, w = width - l - r, h = height - t - foot;
    this.zoom = Math.max(0.05, Math.min(most, (w - side * 2) / b.width, (h - side * 1.4) / b.height));
    this.pan = { x: l + (w - b.width * this.zoom) / 2 - b.x * this.zoom, y: t + (h - b.height * this.zoom) / 2 - b.y * this.zoom };
  }
  bounds() {
    return union(this.selected.map(boxOf));
  }
}

// Undo keeps many copies of the document. Pictures and fonts are kept once, on the side.
const heavy: string[] = [], seen = new Map<string, number>();
const pack = (doc: Doc) => JSON.stringify(doc, (k, v) => {
  if (k !== "data" || typeof v !== "string" || v.length < 2000) return v;
  if (!seen.has(v)) seen.set(v, heavy.push(v) - 1);
  return `@${seen.get(v)}`;
});
const unpack = (json: string): Doc => JSON.parse(json, (k, v) => (k === "data" && typeof v === "string" && v[0] === "@" ? heavy[+v.slice(1)] : v));

/** Let the engine judge the file, then fill in what the editor expects to be there. */
export async function parse(json: string): Promise<Doc> {
  (await loadTeqli()).load(json).free();
  const doc = clone(JSON.parse(json)) as Doc;
  doc.inputs ??= [];
  doc.nodes ??= [];
  doc.formatVersion = FORMAT_VERSION;
  return doc;
}

export const editor = new Editor();
