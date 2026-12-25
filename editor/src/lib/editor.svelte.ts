import { fontStack, loadFonts } from "../../../bindings/web/player.js";
import { loadTeqli } from "../../../bindings/web/teqli.js";
import { addTimeline, current, renameTimeline, setKey } from "./animate";
import {
  addVariant, defaultLayout, detach, instanceOf, makeComponent, moveBeside, outermost, placeInstance, putIn, rotateTo, setLook, setMeasure, settle, snapshot, unwrap, wrap,
} from "./compose";
import { pictureOf, readImage } from "./media";
import { type ElementInfo,
  align, type Align, type Asset, blankDoc, boxOf, clone, copyNodes, distribute, type Doc, find, type Font, FORMAT_VERSION, holderOf, holds, isHidden, isLocked, type Link, type Look, type Mesh, makeFace, moveNodes,
  type Property, removeNodes, reorder, type Style, type TeqNode, type Token, type TokenValue, uid, union, withParts,
} from "./model";
import { missing, ours } from "./fonts";
import { adopt, fillIn, type Sheet, shownName, slim, usual, wear } from "./style";
import { combine, type Combine, fromBoard, outlineOf, recentre, type ShapeKind, simplify, toBoard } from "./paths";
import { resizeTo } from "./compose";
import { blend } from "./blend";
import { withoutBackground } from "./media";
import { meshPicture, startMesh } from "./mesh";
import { panels } from "./panels.svelte";
import { history } from "./history.svelte";
import { freeName, join, type Page, type Part, partOf, placeBeside, rectOf, sharedOf, split, troubles, unlink } from "./project";
import { recent } from "./recent";
import { apply, type Cells, diff, joinOrder, type Patch, patched, toCells } from "./cells";
import { refit } from "./refit";
import type { Entry } from "./menus";
import { store } from "./store";
import { importSvg } from "./svg-import";
import { type Size, SIZES } from "./templates";
import { DEFAULT_COLOURS, type IconOptions, iconSvg, isPicture, loadTeqons, makeIcon } from "./teqons";
import { isOurs, elementId, type Kind, type Props } from "./element-kit";
import { newElement } from "./element-samples";
import { kindOf } from "./elements";

export type Tool = "select" | "hand" | "rect" | "ellipse" | "text" | "frame" | "pen" | ShapeKind;
/** Comes over the screen when it's told to, like a toast. */
export const opens = (n: Pick<TeqNode, "element">) => { const k = kindOf(n.element?.kind ?? ""); return !!k?.over && k.sets?.[0][0] === "open"; };
export const SIMPLE_TOOLS: Tool[] = ["select", "hand", "rect", "ellipse", "line", "text"];
if (typeof document !== "undefined") {
  const pen = document.createElement("canvas").getContext("2d")!;
  setMeasure((text, k) => {
    pen.font = `${k.fontWeight ?? 400} ${k.fontSize ?? 16}px ${fontStack(k.text ?? text, k.font)}`;
    return pen.measureText(text).width;
  });
}
const STYLE = ["fill", "gradient", "stroke", "strokeWidth", "dash", "opacity", "shadow", "blur", "blend", "textColor", "textStroke", "textStrokeWidth", "font", "fontSize", "fontWeight", "letterSpacing", "lineHeight", "corners", "cornerRadius", "fills", "strokeAlign", "strokes", "shadows", "underline", "strike", "case"] as const satisfies (keyof Look)[];
/** Any part of a copy, so `locked` explains why it can't change. */
const partsIn = (doc: Doc, copy: TeqNode) => doc.nodes?.find((n) => n.rig?.parent === copy.id)?.id ?? copy.id;
const SAVED = "teqli.editor.doc";
const MODE = "teqli.mode";
/** The screen last worked on, so coming back lands there. */
const SCREEN = "teqli.editor.screen";
const CLIP = "teqli.editor.clipboard";

/** A colour being picked. `kinds` are the other sorts of fill it could be instead. */
export interface Picking {
  label: string; x: number; y: number; value: () => string | undefined; set: (v: string | undefined) => void;
  solid?: boolean; kinds?: { id: "plain" | "gradient" | "soft" | "picture"; name: string; on: boolean; run: () => unknown }[];
}

/** What will follow the name that is picked. `value` is what it is now, for giving that a name. */
export interface Follow { label: string; prop: string; x: number; y: number; typed?: string; value?: TokenValue; now?: string; pick: (id: string) => void; back?: HTMLElement; tokens?: Token[]; style?: Style; not?: string }

/** A moment to go back to: the screen being worked on, packed, and the rest as it was. The others never change in place, so they cost nothing to keep. */
interface Step { doc: string; id: string; others: Record<string, Part>; pages: Page[]; home: string; seen: number }

/** What happens around the editor that it doesn't need to know about. */
export const around: { saved?: (id: string, file: Doc) => void; opened?: (id: string) => void } = {};

class Editor {
  /** Somebody else's, only to look at: nothing here changes it. */
  guest = $state(false);
  /** The screen being worked on, as a document with everything the project shares. */
  doc = $state<Doc>(blankDoc());
  /** Every other screen, by the id of its board. Each is replaced, never changed. */
  others = $state.raw<Record<string, Part>>({});
  pages = $state.raw<Page[]>([]);
  /** The screen the app opens on. */
  home = $state("");
  /** The screen whose name is being typed. */
  naming = $state("");
  selection = $state<string[]>([]);
  tool = $state<Tool>("select");
  panel = $state<"design" | "behave" | "inspect">("design");
  /** What the drawer by the menu shows. Empty when it's closed. */
  drawer = $state<"" | "templates" | "layers" | "insert" >("layers");
  /** The Style page is up. */
  styling = $state(false);
  /** The part of the Library panel that is open. */
  shelf = $state<"elements" | "loaders" | "screens" | "icons" | "yours">("elements");
  /** A page of the library over the canvas: an element, or one of the others. */
  library = $state.raw<{ page: string } | null>(null);
  /** A name being chosen for something to follow: where the list is, and what it changes. */
  follower = $state.raw<Follow | null>(null);
  /** On a phone, the sheet with Look and Life is up. */
  sheet = $state(false);
  /** Rulers along the canvas, and the guides, columns and rows to line things up with. */
  rulers = $state(typeof localStorage !== "undefined" && localStorage.getItem("teqli.rulers") === "on");
  aids = $state(true);
  showRulers(on = !this.rulers) { this.rulers = on; try { localStorage.setItem("teqli.rulers", on ? "on" : ""); } catch { /* just not remembered */ } }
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
  /** On a phone: all the screens of a page are up, not one of them. */
  overview = $state(false);
  /** The box that finds and does anything. */
  finding = $state(false);
  /** A right-click menu: where it is, and the layers under the pointer there. */
  menuAt = $state.raw<{ x: number; y: number; under: string[]; items?: Entry[][]; on?: [number, number]; field?: boolean } | null>(null);
  /** Home is open, at the projects, the templates or the bin. */
  choosing = $state<false | "projects" | "templates" | "bin">(false);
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
  /** One thing the message offers to do, such as Undo. */
  offer = $state.raw<{ name: string; run: () => void } | null>(null);
  canUndo = $state(false);
  canRedo = $state(false);

  selected = $derived(
    this.selection.map((id) => find(this.doc, id)).filter((n): n is TeqNode => !!n),
  );
  one = $derived(this.selected.length === 1 ? this.selected[0] : null);
  /** The id of the screen being worked on. */
  at = $derived(this.doc.board.id);
  page = $derived(this.pages.find((p) => p.screens.includes(this.at)));
  /** More than one screen: names, links and the way through start to matter. */
  many = $derived(Object.keys(this.others).length > 0);
  /** The screens of this page, in order. */
  screens = $derived((this.page?.screens ?? [this.at]).map((id) => this.part(id)));
  troubles = $derived(this.many ? troubles({ pages: this.pages, home: this.home, parts: { ...this.others, [this.at]: this.doc } }) : []);
  /** Movements people make. The ones inside an element are its own. */
  lines = $derived((this.doc.timelines ?? []).filter((t) => !isOurs(this.doc, t.id)));
  line = $derived(this.lines.find((t) => t.id === this.timeline) ?? null);

  #undo: Step[] = [];
  #redo: Step[] = [];
  /** Which of the projects kept on this device this is. */
  #id = recent.now();
  get id() { return this.#id; }
  #tag = "";
  #tagAt = 0;
  #saveTimer = 0;
  #messageTimer = 0;

  constructor() { this.pages = [{ id: "p_1", name: "Page 1", screens: [this.doc.board.id] }]; this.home = this.doc.board.id; }

  // ---- changes and history --------------------------------------------------

  /**
   * Every edit goes through here. Edits that share a `tag` and come quickly
   * after each other (a slider, typing) undo as one.
   */
  change(edit: (doc: Doc) => void, tag = "") {
    if (this.#no()) return;
    const now = Date.now();
    if (!tag || tag !== this.#tag || now - this.#tagAt > 900) this.#remember(this.#step());
    this.#tag = tag;
    this.#tagAt = now;
    const shared = () => JSON.stringify([this.doc.tokens, this.doc.style]), was = this.many && shared();
    edit(this.doc);
    settle(this.doc);
    if (was !== false && shared() !== was) this.#everyOther((d) => d);
    this.#save();
  }

  /** For drags: returns a function to call when it ends, which makes the whole drag one undo step. */
  gesture() {
    const before = this.#step();
    this.#tag = "";
    this.#held++;
    return () => {
      this.#held--;
      settle(this.doc);
      if (pack(this.doc) !== before.doc) this.#remember(before);
      this.#save();
    };
  }

  #no() { if (this.guest) this.say("You can look at this one, but not change it. Make a copy to work on."); return this.guest; }
  #held = 0;
  /** In the middle of a drag, or playing: what others did waits a moment. */
  get still() { return !this.#held && !this.busy && !this.playing; }

  // ---- what other people did -------------------------------------------------

  /** Everything others changed while this project was open, so that going back never takes their work away. */
  #others: { patch: Patch; was: Cells }[] = [];
  #seen = 0;
  /** Put somebody else's changes in. Not a step of ours: undo leaves them be. */
  receive(patch: Patch, was: Cells) {
    if (!patch.size) return;
    // Many small ones in a row, with nothing of mine in between, are one.
    const last = this.#others.at(-1);
    if (last && this.#others.length > this.#seen) for (const [k, v] of patch) last.patch.set(k, v); else this.#others.push({ patch: new Map(patch), was });
    const at = this.at, before = rectOf(this.doc), doc = this.doc, p = { shared: doc, pages: this.pages, parts: { ...this.others, [at]: doc }, home: this.home } as unknown as Parameters<typeof apply>[0];
    // The others are replaced, never changed in place.
    for (const id of new Set([...patch.keys()].filter((k) => /^[bmniol]#?\//.test(k)).map((k) => decodeURIComponent(k.split("/")[1])))) if (id !== at && p.parts[id]) p.parts[id] = { ...p.parts[id], board: { ...p.parts[id].board } };
    const told = apply(p, patch);
    if (told.tokens) fillIn(doc);
    if ([...patch.keys()].some((k) => k.startsWith("f/")) && doc.fonts?.length) loadFonts(clone($state.snapshot(doc) as Doc));
    this.pages = p.pages; this.home = p.home;
    const { [at]: here, ...others } = p.parts;
    this.others = others;
    if (!here && others[p.home]) { this.doc = { ...sharedOf($state.snapshot(doc) as Doc), ...clone(others[p.home]) } as Doc; const { [p.home]: _, ...rest } = others; this.others = rest; this.#fresh(); this.#stay(before, true); }
    else this.#stay(before);
    this.selection = this.selection.filter((id) => find(this.doc, id));
    if (!find(this.doc, this.points)) this.points = "";
    if (!find(this.doc, this.inside)) this.inside = "";
    this.#tag = "";
    this.#save();
  }
  /** A moment to go back to, with everything others did since. */
  #since(step: Step): Step {
    const later = step.id === this.#id ? this.#others.slice(step.seen) : [];
    if (!later.length) return step;
    const doc = unpack(step.doc), at = doc.board.id, p = { shared: sharedOf(doc), pages: [...step.pages], parts: { ...step.others, [at]: partOf(doc) } as Record<string, Part>, home: step.home }, first = toCells(p);
    let now = first;
    for (const { patch, was } of later) now = patched(now, new Map([...patch].map(([k, v]) => [k, k.includes("#") && v !== null && now.has(k) ? JSON.stringify(joinOrder(JSON.parse(was.get(k) ?? "[]"), JSON.parse(now.get(k)!), JSON.parse(v))) : v])));
    p.parts = Object.fromEntries(Object.entries(p.parts).map(([id, x]) => [id, { ...x, board: { ...x.board } }]));
    apply(p, diff(first, now));
    const on = p.parts[at] ? at : p.home, { [on]: part, ...others } = p.parts, next = { ...p.shared, ...part } as Doc;
    fillIn(next);
    return { ...step, doc: pack(next), others, pages: p.pages, home: p.home };
  }

  #step(): Step { this.#seen = this.#others.length; return { doc: pack(this.doc), id: this.#id, others: this.others, pages: this.pages, home: this.home, seen: this.#others.length }; }
  #remember(step: Step) {
    this.#undo.push(step);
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

  #travel(from: Step[], to: Step[]) {
    const popped = this.guest ? undefined : from.pop();
    if (!popped) return;
    const last = this.#since(popped);
    const was = rectOf(this.doc), page = this.page?.id, id = this.#id;
    to.push(this.#step());
    if (last.id !== this.#id) history.keep();
    this.#id = last.id;
    this.doc = unpack(last.doc);
    this.others = last.others;
    this.pages = last.pages;
    this.home = last.home;
    this.selection = this.selection.filter((id) => find(this.doc, id));
    if (!find(this.doc, this.points)) this.points = "";
    if (!find(this.doc, this.inside)) this.inside = "";
    if (!this.line) this.timeline = this.lines[0]?.id ?? "";
    this.#tag = "";
    this.#stay(was, id !== this.#id || page !== this.page?.id);
    if (id !== this.#id) { this.#others = []; this.#seen = 0; history.begin(this.#id, this.file()); around.opened?.(this.#id); }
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
    if (this.guest) return;
    this.#feed();
    const file = this.file();
    store.save(SAVED, JSON.stringify(file)).catch(() =>
      this.say("This browser couldn't keep a copy of your work. Save the file to keep it."));
    try { localStorage.setItem(SCREEN, this.at); } catch { /* it opens on the first screen */ }
    // What is shown before anyone has made a thing isn't theirs yet.
    if ((this.doc.nodes?.length || this.many) && (this.canUndo || recent.has(this.#id))) { recent.keep(this.#id, file); history.note(file); around.saved?.(this.#id, file); }
  };
  /** Letters that come with Teqli go in the design as soon as something uses them. Not a change of its own, so there is nothing to undo. */
  async #feed() {
    const want = missing([this.doc, ...Object.values(this.others)], this.doc.fonts);
    if (!want.length) return;
    const got = (await Promise.all(want.map((f) => ours(f).catch(() => [] as Font[])))).flat().filter((f) => !this.doc.fonts?.some((x) => x.family === f.family));
    if (!got.length) return;
    await loadFonts({ fonts: got });
    this.doc.fonts = [...(this.doc.fonts ?? []), ...got];
    settle(this.doc);
    this.#everyOther((d) => d);
    this.#save();
  }
  /** Everything a style needs, for something that will follow its names. What is drawn already doesn't change. */
  needStyle(d: Doc) { adopt(d, usual.now?.style); }
  /** Put a style on every screen. */
  wearStyle(sheet: Sheet, fonts: Font[] = [], moved: Record<string, string> = {}) {
    const own = fonts.filter((f) => !this.doc.fonts?.some((x) => x.family === f.family && x.weight === f.weight));
    if (own.length) loadFonts({ fonts: own });
    this.changeAll((d) => { if (own.length) d.fonts = [...(d.fonts ?? []).filter((f) => !own.some((x) => x.family === f.family && x.weight === f.weight)), ...own]; for (const at of [d.board, ...(d.nodes ?? [])]) for (const [k, id] of Object.entries(at.tokens ?? {})) if (moved[id]) at.tokens![k] = moved[id]; wear(d, sheet); });
    this.#repaintIcons((this.doc.nodes ?? []).map((n) => n.id));
  }
  /** The whole project as one document: what is saved, shared and sent. */
  file(): Doc {
    const now = $state.snapshot(this.doc) as Doc;
    return slim(join({ shared: sharedOf(now), pages: this.pages, parts: { ...this.others, [now.board.id]: partOf(now) }, home: this.home }));
  }
  /** Only the screen being worked on, named for both it and its project: what a picture or a film is made from. */
  alone(): Doc {
    const now = $state.snapshot(this.doc) as Doc;
    return this.many ? { ...now, name: `${now.name ?? ""} ${now.board.name ?? ""}`.trim() } : now;
  }

  async restore(): Promise<boolean> {
    const json = await store.load(SAVED);
    if (!json) return false;
    try {
      let at = "";
      try { at = localStorage.getItem(SCREEN) ?? ""; } catch { /* the first one */ }
      this.#show(await parse(json), at);
      history.begin(this.#id, this.file());
      around.opened?.(this.#id);
      return true;
    } catch {
      return false;
    }
  }

  /** Open a document, after the engine has agreed it's valid. Undo brings the old one back. */
  async open(json: string, id = "", guest = false) {
    const doc = await parse(json), was = this.guest;
    this.flush();
    history.keep();
    if (!was) this.#remember(this.#step());
    this.#id = id || recent.fresh();
    this.#others = []; this.#seen = 0;
    this.guest = guest;
    this.#show(doc);
    if (guest) this.begin(); else history.begin(this.#id, this.file());
    around.opened?.(this.#id);
    this.#save();
  }

  /** Put the open project down, so it can go in the bin: an empty one takes its place. */
  putDown() {
    this.#id = recent.fresh();
    this.#others = []; this.#seen = 0;
    this.guest = false;
    this.#show(blankDoc());
    history.begin(this.#id, this.file());
    around.opened?.(this.#id);
    this.begin();
    this.flush();
  }

  /** The whole project becomes another version of itself, on the same screen. One step to undo. */
  async become(file: Doc) {
    if (this.#no()) return;
    const doc = await parse(JSON.stringify(file)), { shared, pages, parts, home } = split(doc), was = rectOf(this.doc);
    for (const [id, part] of Object.entries(parts)) { const d = { ...clone(shared), ...part } as Doc; settle(d); parts[id] = partOf(d); if (id === home) Object.assign(shared, sharedOf(d)); }
    const at = parts[this.at] ? this.at : home, { [at]: part, ...others } = parts, far = at !== this.at;
    this.#remember(this.#step());
    this.#tag = "";
    this.pages = pages; this.home = home; this.others = others;
    this.doc = { ...shared, ...part } as Doc;
    this.selection = this.selection.filter((id) => find(this.doc, id));
    if (far) this.#fresh(); else { this.points = this.inside = ""; if (!this.line) this.timeline = this.lines[0]?.id ?? ""; }
    this.#stay(was, far);
    this.#save();
    if (doc.fonts?.length) loadFonts(clone(doc));
  }

  #show(file: Doc, at = "") {
    this.playing = false;
    this.styling = false;
    this.library = null;
    this.tool = "select";
    fillIn(file);
    const { shared, pages, parts, home } = split(file);
    this.pages = pages;
    this.home = home;
    const { [parts[at] ? at : home]: part, ...others } = parts, doc = { ...shared, ...part } as Doc;
    this.others = others;
    this.doc = doc;
    this.overview = this.many;
    this.#fresh();
    // Text was measured with whatever fonts were here before these ones.
    if (doc.fonts?.length) loadFonts(clone(doc));
  }
  /** Nothing picked, open or half done: for when another screen comes up. */
  #fresh() {
    this.selection = [];
    this.inside = this.points = this.stateShown = this.trying = this.hover = this.naming = "";
    this.animating = this.running = this.writing = false;
    this.picking = null;
    this.time = 0;
    this.timeline = this.lines[0]?.id ?? "";
    this.#tag = "";
    // Elements draw their icons again whenever something about them changes.
    if (this.elements.count) loadTeqons().catch(() => {});
  }

  // ---- pages and screens -------------------------------------------------------

  part(id: string): Part { return id === this.at ? this.doc : this.others[id]; }
  /** Every screen of the project, page by page. */
  all(): Part[] { return this.pages.flatMap((p) => p.screens.map((id) => this.part(id))); }
  nameOf(id: string) { return this.part(id)?.board.name || "Screen 1"; }
  pageOf(id: string) { return this.pages.find((p) => p.screens.includes(id)); }

  /** The screen worked on is drawn from its own corner, so when that changes the canvas moves under it and nothing seems to. */
  #stay(was: { x: number; y: number }, far = false) {
    if (far) return void this.refitted++;
    const now = rectOf(this.doc);
    this.pan = { x: this.pan.x + (now.x - was.x) * this.zoom, y: this.pan.y + (now.y - was.y) * this.zoom };
  }
  /** Move the screen being worked on over its page, under the same spot on the canvas. */
  shift(x: number, y: number) {
    const was = rectOf(this.doc);
    Object.assign(this.doc.board, { x: Math.round(x), y: Math.round(y) });
    this.#stay(was);
  }
  /** This screen grew: the ones beside it on its page move along instead of being covered. */
  makeRoom(was: { x: number; y: number; width: number; height: number }) {
    const now = rectOf(this.doc), by = now.width - was.width, high = Math.max(was.height, now.height);
    if (!this.many || by <= 0) return;
    const right = this.screens.map(rectOf).filter((r) => r.x >= was.x + was.width && r.y < was.y + high && r.y + r.height > was.y);
    if (!right.some((r) => r.x < now.x + now.width + 20)) return;
    const moved = this.screens.filter((p) => p.board.id !== this.at && right.some((r) => r.x === (p.board.x ?? 0) && r.y === (p.board.y ?? 0)));
    this.others = { ...this.others, ...Object.fromEntries(moved.map((p) => [p.board.id, { ...p, board: { ...p.board, x: (p.board.x ?? 0) + by } }])) };
  }
  /** Work on another screen. Not a change, so there is nothing to undo. */
  go(id: string) {
    if (id === this.at || !this.others[id]) return false;
    const was = rectOf(this.doc), page = this.page?.id, now = $state.snapshot(this.doc) as Doc, { [id]: next, ...rest } = this.others;
    this.others = { ...rest, [now.board.id]: partOf(now) };
    this.doc = { ...sharedOf(now), ...clone(next) } as Doc;
    this.#fresh();
    this.#stay(was, panels.phone || page !== this.page?.id);
    this.#save();
    return true;
  }
  goPage(id: string) { const p = this.pages.find((x) => x.id === id); if (p && p !== this.page) this.go(p.screens[0]); }

  /** Change every other screen the same way. Each gets what the project shares as it is now. */
  #everyOther(f: (d: Doc) => unknown) {
    if (!this.many || this.guest) return;
    const shared = sharedOf($state.snapshot(this.doc) as Doc);
    this.others = Object.fromEntries(Object.entries(this.others).map(([id, part]) => {
      const d = clone({ ...shared, ...part }) as Doc;
      f(d);
      settle(d);
      return [id, partOf(d)];
    }));
  }
  /** Change the whole project: this screen, then all the others. */
  changeAll(f: (d: Doc) => unknown) { this.change((d) => { f(d); }); this.#everyOther(f); this.#save(); }
  /** Change one screen, whichever is being worked on. */
  changeScreen(id: string, f: (p: Part) => unknown, tag = "") {
    if (id === this.at) {
      const was = rectOf(this.doc);
      this.change((d) => { f(d); }, tag);
      return this.#stay(was);
    }
    const part = clone(this.others[id]);
    f(part);
    this.#arrange(() => { this.others = { ...this.others, [id]: part }; }, tag);
  }
  /** A change to which screens there are, or where they go: one step to undo. */
  #arrange(job: () => void, tag = "") {
    if (this.#no()) return;
    const now = Date.now();
    if (!tag || tag !== this.#tag || now - this.#tagAt > 900) this.#remember(this.#step());
    this.#tag = tag;
    this.#tagAt = now;
    job();
    this.#save();
  }

  /** A new screen beside this one, as big as this one, or a design brought in as one. */
  addScreen(from?: Part, name = "", by = this.at) {
    const next = this.part(by), page = this.pageOf(by)!, { type, width, height, background, tokens } = next.board, id = uid("b");
    const made: Part = from ? clone($state.snapshot(from) as Part) : { board: { id, type, width, height, background, ...(tokens && { tokens: clone(tokens) }) }, nodes: [], inputs: [] };
    const taken = page.screens.map((s) => this.nameOf(s));
    made.board = { ...made.board, id, name: name || freeName(taken, "Screen"), ...placeBeside(rectOf(next), page.screens.map((s) => rectOf(this.part(s))), made.board) };
    this.#arrange(() => {
      this.doc.board.name ??= "Screen 1";
      this.others = { ...this.others, [id]: made };
      this.pages = this.pages.map((p) => (p === page ? { ...p, screens: [...p.screens.slice(0, p.screens.indexOf(by) + 1), id, ...p.screens.slice(p.screens.indexOf(by) + 1)] } : p));
    });
    this.go(id);
    this.refitted++;
    return id;
  }
  copyScreen(id = this.at) {
    const taken = this.pageOf(id)!.screens.map((s) => this.nameOf(s)), base = `${this.nameOf(id)}, copy`;
    return this.addScreen(this.part(id), taken.includes(base) ? freeName(taken, base) : base, id);
  }
  /** Bring a whole design in as another screen, with the pictures, fonts and shared values it needs. */
  addAsScreen(from: Doc, name: string) {
    const doc = clone($state.snapshot(from) as Doc), have = new Set(this.doc.tokens?.map((t) => t.id));
    settle(doc);
    // A shared value of the same name belongs to this project: the new screen takes it on.
    const id = this.addScreen(partOf(doc), name);
    Object.assign(this.doc, {
      ...(doc.assets && { assets: { ...doc.assets, ...this.doc.assets } }),
      ...(doc.fonts?.length && { fonts: [...(this.doc.fonts ?? []), ...doc.fonts.filter((f) => !this.doc.fonts?.some((x) => x.family === f.family && x.weight === f.weight))] }),
      ...(doc.tokens?.length && { tokens: [...(this.doc.tokens ?? []), ...doc.tokens.filter((t) => !have.has(t.id))] }),
    });
    settle(this.doc);
    this.#save();
    if (doc.fonts?.length) loadFonts(doc);
    return id;
  }
  /** Several screens that lead to each other, in this project's style. */
  addFlow(parts: Part[], names: string[]) {
    const made = parts.map((p, i) => this.addScreen(p, names[i])), real = new Map(parts.map((p, i) => [p.board.id, made[i]]));
    for (const id of made) this.changeScreen(id, (p) => { for (const n of p.nodes ?? []) if (n.link?.to && real.has(n.link.to)) n.link.to = real.get(n.link.to)!; });
    this.go(made[0]);
    this.refitted++;
    return made;
  }
  removeScreen(id = this.at) {
    const page = this.pageOf(id);
    if (!this.many || !page) return this.say("A project needs at least one screen.");
    const i = page.screens.indexOf(id), left = page.screens.filter((s) => s !== id), next = left[Math.max(0, i - 1)] ?? this.pages.find((p) => p !== page)!.screens[0];
    history.keep(`Before taking out ${this.nameOf(id)}`);
    this.#drop([id], next);
    this.gone("Screen taken out.");
  }
  #drop(ids: string[], next: string) {
    const gone = new Set(ids);
    this.#arrange(() => {
      if (gone.has(this.at)) this.go(next);
      const bare = (p: { nodes?: TeqNode[] }) => { for (const n of p.nodes ?? []) if (n.element) for (const [k, v] of Object.entries(n.element.props)) if (/^to\d$/.test(k) && gone.has(String(v))) delete n.element.props[k]; };
      const links = (p: Part) => { const to = unlink(p, gone); if (!to.nodes?.some((n) => n.element)) return to; const own = clone($state.snapshot(to) as Part); bare(own); return own; };
      this.others = Object.fromEntries(Object.entries(this.others).filter(([id]) => !gone.has(id)).map(([id, p]) => [id, links(p)]));
      for (const n of this.doc.nodes ?? []) if (n.link?.to && gone.has(n.link.to)) delete n.link;
      bare(this.doc);
      this.pages = this.pages.map((p) => ({ ...p, screens: p.screens.filter((s) => !gone.has(s)) })).filter((p) => p.screens.length);
      if (gone.has(this.home)) this.home = this.pages[0].screens[0];
    });
  }
  renameScreen(id: string, name: string) { name = name.trim(); if (name && name !== this.nameOf(id)) this.changeScreen(id, (p) => { p.board.name = name; }); }
  setHome(id: string) { if (id !== this.home) this.#arrange(() => { this.home = id; }); }

  addPage() {
    const { type, width, height, background, tokens } = this.doc.board, id = uid("b"), page = uid("p");
    this.#arrange(() => {
      this.doc.board.name ??= "Screen 1";
      this.others = { ...this.others, [id]: { board: { id, name: "Screen 1", x: 0, y: 0, type, width, height, background, ...(tokens && { tokens: $state.snapshot(tokens) }) }, nodes: [], inputs: [] } };
      this.pages = [...this.pages, { id: page, name: freeName(this.pages.map((p) => p.name), "Page"), screens: [id] }];
    });
    this.go(id);
    return page;
  }
  renamePage(id: string, name: string) { name = name.trim(); if (name && this.pages.find((p) => p.id === id)?.name !== name) this.#arrange(() => { this.pages = this.pages.map((p) => (p.id === id ? { ...p, name } : p)); }); }
  removePage(id: string) {
    const page = this.pages.find((p) => p.id === id), other = this.pages.find((p) => p.id !== id);
    if (!page || !other) return this.say("A project needs at least one page.");
    history.keep(`Before taking out ${page.name}`);
    this.#drop(page.screens, other.screens[0]);
    this.gone(`${page.name} and its ${page.screens.length === 1 ? "screen" : `${page.screens.length} screens`} taken out.`);
  }
  /** Put a screen on another page, after what is already there. */
  screenToPage(id: string, to: string) {
    const from = this.pageOf(id), page = this.pages.find((p) => p.id === to);
    if (!from || !page || from === page) return;
    const spot = placeBeside(rectOf(this.part(page.screens[0])), page.screens.map((s) => rectOf(this.part(s))), this.part(id).board);
    this.changeScreen(id, (p) => { Object.assign(p.board, spot); });
    this.pages = this.pages.map((p) => (p === from ? { ...p, screens: p.screens.filter((s) => s !== id) } : p === page ? { ...p, screens: [...p.screens, id] } : p)).filter((p) => p.screens.length);
    this.refitted++;
  }
  /** Move layers onto another screen, where they were let go. */
  carry(ids: string[], to: string) {
    const tops = outermost(this.doc, ids).map((n) => n.id), moving = withParts(this.doc, tops), a = rectOf(this.doc), b = rectOf(this.part(to));
    const taken = new Set((this.part(to).nodes ?? []).map((n) => n.id));
    let nodes = clone($state.snapshot(moving) as TeqNode[]), landed = tops;
    // A copy of a screen has the same ids as the first: what arrives there gets new ones.
    if (nodes.some((n) => taken.has(n.id))) { const was = nodes; nodes = copyNodes(nodes, 0); landed = tops.map((id) => nodes[was.findIndex((n) => n.id === id)].id); }
    const needs = JSON.stringify(nodes.map((n) => n.behavior)), inputs = clone($state.snapshot(this.doc.inputs ?? []) as NonNullable<Doc["inputs"]>).filter((i) => needs.includes(`"input":${JSON.stringify(i.id)}`));
    const own = new Set(nodes.map((n) => n.id));
    for (const n of nodes) { n.look.x += a.x - b.x; n.look.y += a.y - b.y; if (n.rig && !own.has(n.rig.parent)) delete n.rig; if (n.mask && !own.has(n.mask)) delete n.mask; }
    removeNodes(this.doc, tops);
    settle(this.doc);
    this.go(to);
    this.doc.nodes = [...(this.doc.nodes ?? []), ...nodes];
    this.doc.inputs = [...(this.doc.inputs ?? []), ...inputs.filter((i) => !this.doc.inputs?.some((x) => x.id === i.id))];
    const lines = new Set(this.doc.timelines?.map((t) => t.id));
    for (const n of this.doc.nodes) if (own.has(n.id) && n.tracks) n.tracks = n.tracks.filter((t) => lines.has(t.timeline));
    settle(this.doc);
    this.selection = landed;
  }

  link(id: string, link: Link | undefined) {
    this.change((d) => { const n = find(d, id)!; if (link) n.link = link; else delete n.link; }, `link ${id}`);
  }
  /** Change a link and keep the rest of it. Undefined takes a setting away. */
  relink(id: string, patch: Partial<Link>) {
    const now = { ...($state.snapshot(find(this.doc, id)?.link) ?? {}), ...patch };
    this.link(id, Object.fromEntries(Object.entries(now).filter(([, v]) => v !== undefined)) as Link);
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
    if (this.one?.element) this.openLook(); else if (this.simple || panels.phone || this.bare) this.writing = true; else this.openLook();
    setTimeout(() => { const t = document.getElementById("node-text") as HTMLTextAreaElement | null; t?.focus(); if (all) t?.select(); }, 30);
  }

  say(text: string, offer?: { name: string; run: () => void }) {
    this.message = text;
    this.offer = offer ?? null;
    clearTimeout(this.#messageTimer);
    this.#messageTimer = window.setTimeout(() => { this.message = ""; this.offer = null; }, offer ? 8000 : 5000);
  }
  /** Say what went, with a button that brings it back. */
  gone(text: string) { this.say(text, { name: "Undo", run: () => this.undo() }); }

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
    id = find(this.doc, id)?.part ?? id;
    const chain: TeqNode[] = [];
    for (let n = find(this.doc, id); n; n = holderOf(this.doc, n)) chain.unshift(n);
    const at = chain.findIndex((n) => n.id === this.inside);
    return (chain[at + 1] ?? chain.at(-1))?.id ?? id;
  }
  /** Go one step into a group towards this node. */
  enter(id: string) {
    id = find(this.doc, id)?.part ?? id;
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

  /** The name a property follows, on the selection or, with none, on the board. */
  following(prop: string) {
    return (this.selection.length ? this.selected[0]?.tokens : this.doc.board.tokens)?.[prop];
  }
  follow(prop: string, token: string) {
    const ids = this.selection;
    this.change((d) => {
      if (token && !d.tokens?.some((t) => t.id === token)) this.needStyle(d);
      for (const to of ids.length ? ids.map((id) => find(d, id)!) : [d.board]) {
        const { [prop]: _, ...rest } = to.tokens ?? {};
        if (prop === "words") for (const k of ["font", "fontSize", "fontWeight", "letterSpacing", "lineHeight"]) delete rest[k];
        to.tokens = token ? { ...rest, [prop]: token } : rest;
        if (prop === "fill" && token && "look" in to) delete to.look.gradient;
      }
    });
    this.#repaintIcons(ids);
  }
  /** Give a value a name of its own, and let what is picked follow it. */
  nameValue(prop: string, name: string, value: TokenValue) {
    const id = uid("t"), type = prop === "words" || prop === "shadow" ? prop : typeof value === "number" ? "number" : "color";
    name = name.split("/").map((x) => x.trim()).filter(Boolean).join("/");
    const there = this.doc.tokens?.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (there) return this.say(`${shownName(there.name)} is there already.`);
    this.change((d) => { this.needStyle(d); d.tokens = [...(d.tokens ?? []), { id, type, name, value: clone(value) }]; });
    this.follow(prop, id);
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
    const count = this.selection.length, name = count === 1 ? shownName(find(this.doc, this.selection[0])?.name ?? "") : "";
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
    this.gone(count > 1 ? `${count} layers deleted.` : name ? `${name} deleted.` : "Deleted.");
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
    this.select((this.doc.nodes ?? []).filter((n) => !n.part && (holderOf(this.doc, n)?.id ?? "") === this.inside && !isLocked(this.doc, n) && !isHidden(this.doc, n)).map((n) => n.id));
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
      const keep = STYLE.filter((p) => (n.type === "text" ? p !== "fill" && p !== "gradient" && p !== "stroke" && p !== "strokeWidth" : n.look.text || !/^(text|font|letter|line|underline|strike$|case)/.test(p)));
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

  /** Put an element from the library on the screen. Without a place it goes under what is there. */
  async insertElement(kind: Kind, o: { x?: number; y?: number; holder?: string; props?: Props; quiet?: boolean } = {}): Promise<string> {
    await loadTeqons().catch(() => {});
    const all = [this.doc, ...Object.values(this.others)], { width, height } = this.doc.board, small = width <= 600;
    const taken = (id: string) => all.some((p) => p.nodes?.some((n) => n.id === id) || p.inputs?.some((i) => i.id.startsWith(`${id}.`)) || p.timelines?.some((t) => t.id.startsWith(`${id}.`)));
    const id = elementId(kind.id, taken), edge = kind.id === "tabs" && (this.doc.style?.look ?? "soft") === "clean" ? 0 : small ? 24 : 16;
    const w = kind.over === "middle" || kind.id === "tabs" || (small && kind.width >= 300) ? Math.min(width - edge * 2, small ? 480 : Math.max(kind.width, 360)) : Math.min(kind.width, width - 32);
    const spot = this.#spotFor(kind, edge);
    this.change((d) => {
      if (!d.style) this.needStyle(d);
      const node = newElement(kind, id, o.x ?? spot.x, o.y ?? spot.y, w, o.props);
      if (kind.keeps === "bottom" && o.y === undefined) node.look.y = spot.y - 24; else if (kind.keeps !== "middle" && o.y === undefined) node.look.y = spot.y + 24;
      // What comes over a screen stays in front of it, and stays put while the screen scrolls.
      if (kind.over) node.fixed = true;
      const at = kind.over ? -1 : (d.nodes ?? []).findIndex((n) => !n.rig && kindOf(n.element?.kind ?? "")?.over);
      d.nodes = at < 0 ? [...(d.nodes ?? []), node] : [...d.nodes!.slice(0, at), node, ...d.nodes!.slice(at)];
      const holder = o.holder ?? (kind.over ? "" : this.inside);
      if (holder && find(d, holder)) putIn(d, [id], holder);
    });
    this.select([id]);
    if (!o.quiet && opens({ element: { kind: kind.id, props: {} } })) this.say(`It stays away until something opens it. Pick what should, then in Life add “pressed, it switches ${kind.name} shows”.`);
    return id;
  }
  #spotFor(kind: Kind, edge: number): { x: number; y: number } {
    const { width, height } = this.doc.board, mid = width / 2, tops = (this.doc.nodes ?? []).filter((n) => !n.rig && n.look.opacity !== 0 && !(opens(n) && n.element));
    const bar = tops.find((n) => n.element?.kind === "tabs");
    if (kind.id === "tabs") return { x: mid, y: height - edge };
    if (kind.over === "bottom") return { x: mid, y: (bar ? boxOf(bar).y : height) - (bar ? 12 : 24) };
    if (kind.over) return { x: mid, y: height / 2 };
    if (width > 600) {
      // Where people look, or beside what is already there.
      const c = this.centre(), w = kind.width + 24, h = 100, all = tops.map(boxOf).filter((b) => b.width < width * 0.8 || b.height < height * 0.8);
      const free = (x: number, y: number) => x - w / 2 >= 0 && x + w / 2 <= width && y - h / 2 >= 0 && y + h / 2 <= height && all.every((b) => b.x >= x + w / 2 || b.x + b.width <= x - w / 2 || b.y >= y + h / 2 || b.y + b.height <= y - h / 2);
      const near = all.filter((b) => Math.abs(b.x + b.width / 2 - c.x) < (b.width + w) / 2);
      const tries = [[c.x, c.y], ...near.flatMap((b) => [[c.x, b.y + b.height + h / 2], [c.x, b.y - h / 2]]), ...all.flatMap((b) => [[b.x + b.width + w / 2, c.y], [b.x - w / 2, c.y]])];
      const [x, y] = tries.find(([x, y]) => free(x, y)) ?? tries[0];
      return { x: Math.round(x), y: Math.round(y - 24) };
    }
    const boxes = tops.filter((n) => n !== bar).map(boxOf).filter((b) => b.height < height * 0.8), low = Math.max(boxes.length ? 0 : Math.min(80, height / 4), ...boxes.map((b) => b.y + b.height + 16));
    return { x: mid, y: low + 60 > (bar ? boxOf(bar).y : height) ? height / 2 : low };
  }
  /** Change what an element is set to. */
  setElement(id: string, patch: Props) {
    this.change((d) => { const e = find(d, id)!.element!; e.props = { ...e.props, ...patch }; }, `element ${id} ${Object.keys(patch)}`);
  }
  /** A look of its own, or none: it goes by the project's. */
  elementLook(id: string, look?: ElementInfo["look"]) { this.change((d) => { const e = find(d, id)!.element!; if (look) e.look = look; else delete e.look; }); }
  /** Elements in the whole project, and the screens they are on. */
  elements = $derived.by(() => { let count = 0, screens = 0; for (const p of [this.doc, ...Object.values(this.others)]) { const k = (p.nodes ?? []).filter((n) => n.element).length; count += k; if (k) screens++; } return { count, screens }; });
  /** Its parts as layers of their own, to change by hand. It stops following the library. */
  takeApart() {
    const id = this.one?.element && this.one.id;
    if (!id) return;
    this.change((d) => { const n = find(d, id)!; delete n.element; delete n.access; n.type = "group"; for (const p of d.nodes!) if (p.part === id) delete p.part; });
    this.gone("Its parts are ordinary layers now.");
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
  pictureOf(id: string) { return this.doc.assets?.[find(this.doc, id)?.look.image ?? ""]; }
  /** Another picture in the same place. */
  newPicture(id: string, asset: Asset) { const key = uid("img"); this.change((d) => { d.assets = { ...d.assets, [key]: asset }; setLook(d, [id], { image: key }); }); }
  /** The picture whose subject is being cut out. */
  cutting = $state("");
  async cutOut(id: string, reach: number) {
    const n = find(this.doc, id), asset = this.doc.assets?.[n?.look.image ?? ""];
    if (!n || !asset) return;
    const { asset: cut, part } = await withoutBackground(asset, reach);
    if (part < 0.01) return this.say("There's no plain background to take away. It works on one even colour, like a product on white.");
    this.newPicture(id, cut);
    part > 0.97 ? this.gone("Almost all of it went. Undo, and try with less.") : this.gone("Background taken away.");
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
    if (on && !this.line) this.timeline = this.lines[0]?.id ?? "";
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
      history.keep("Before the resize");
      const before = rectOf(this.doc), { id, name, x, y } = this.doc.board;
      this.change((d) => {
        Object.assign(d, { board: { ...doc.board, id, ...(name && { name }), ...(x !== undefined && { x, y }) }, nodes: doc.nodes, madeFrom: doc.madeFrom });
        if (!doc.madeFrom) delete d.madeFrom;
      });
      this.makeRoom(before);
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
  /** The whole page, measured from the corner of the screen being worked on. */
  around() {
    const { x, y } = rectOf(this.doc), b = union((panels.phone ? [this.doc] : this.screens).map(rectOf))!;
    // Room on the right for the button that adds another.
    return { ...b, x: b.x - x, y: b.y - y, width: b.width * (this.many && !panels.phone ? 1.05 : 1) };
  }
  fit(width: number, height: number) { this.frame(this.around(), width, height, 2); }
  /** Fill the canvas with a part of the board. */
  frame(b: { x: number; y: number; width: number; height: number }, width: number, height: number, most = 8) {
    const { l, r, t, b: foot, side } = this.room, w = width - l - r, h = height - t - foot;
    this.zoom = Math.max(0.05, Math.min(most, (w - side * 2) / b.width, (h - side * 1.4) / b.height));
    this.pan = { x: l + (w - b.width * this.zoom) / 2 - b.x * this.zoom, y: t + (h - b.height * this.zoom) / 2 - b.y * this.zoom };
  }
  /** The part of the board that shows between the panels: `frame` with this puts it there again. */
  seen(width: number, height: number) {
    const { l, r, t, b: foot, side } = this.room, w = width - l - r, h = height - t - foot;
    return { x: (l + side - this.pan.x) / this.zoom, y: (t + side * 0.7 - this.pan.y) / this.zoom, width: Math.max(1, w - side * 2) / this.zoom, height: Math.max(1, h - side * 1.4) / this.zoom };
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
  if (Array.isArray(doc.screens)) {
    const engine = await loadTeqli();
    for (const part of doc.screens) engine.load(JSON.stringify({ format: "teq", formatVersion: doc.formatVersion, ...partOf(part) })).free();
  }
  return doc;
}

export const editor = new Editor();
