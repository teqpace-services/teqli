import { loadTeqli } from "../../../bindings/web/teqli.js";
import {
  align, type Align, blankDoc, boxOf, clone, copyNodes, type Doc, find, FORMAT_VERSION, makeFace, moveNodes,
  type NodeType, removeNodes, reorder, type TeqNode, union, withParts,
} from "./model";

export type Tool = "select" | NodeType;
const SAVED = "teqli.editor.doc";
const CLIP = "teqli.editor.clipboard";

class Editor {
  doc = $state<Doc>(blankDoc());
  selection = $state<string[]>([]);
  tool = $state<Tool>("select");
  panel = $state<"design" | "behave">("design");
  playing = $state(false);
  zoom = $state(1);
  pan = $state({ x: 0, y: 0 });
  message = $state("");
  canUndo = $state(false);
  canRedo = $state(false);

  selected = $derived(
    this.selection.map((id) => find(this.doc, id)).filter((n): n is TeqNode => !!n),
  );
  one = $derived(this.selected.length === 1 ? this.selected[0] : null);

  #undo: string[] = [];
  #redo: string[] = [];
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
    if (!tag || tag !== this.#tag || now - this.#tagAt > 900) this.#remember(JSON.stringify(this.doc));
    this.#tag = tag;
    this.#tagAt = now;
    edit(this.doc);
    this.#save();
  }

  /** For drags: returns a function to call when it ends, which makes the whole drag one undo step. */
  gesture() {
    const before = JSON.stringify(this.doc);
    this.#tag = "";
    return () => {
      if (JSON.stringify(this.doc) !== before) this.#remember(before);
      this.#save();
    };
  }

  #remember(json: string) {
    this.#undo.push(json);
    if (this.#undo.length > 200) this.#undo.shift();
    this.#redo = [];
    this.#flags();
  }

  #flags() {
    this.canUndo = this.#undo.length > 0;
    this.canRedo = this.#redo.length > 0;
  }

  #travel(from: string[], to: string[]) {
    const json = from.pop();
    if (!json) return;
    to.push(JSON.stringify(this.doc));
    this.doc = JSON.parse(json);
    this.selection = this.selection.filter((id) => find(this.doc, id));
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
    try {
      localStorage.setItem(SAVED, JSON.stringify(this.doc));
    } catch {
      this.say("This browser couldn't keep a copy of your work. Download the file to keep it.");
    }
  };

  async restore(): Promise<boolean> {
    const json = localStorage.getItem(SAVED);
    if (!json) return false;
    try {
      this.#show(await parse(json));
      return true;
    } catch {
      return false;
    }
  }

  /** Open a document, after the engine has agreed it's valid. Undo brings the old one back. */
  async open(json: string) {
    const doc = await parse(json);
    this.#remember(JSON.stringify(this.doc));
    this.#show(doc);
    this.#save();
  }

  #show(doc: Doc) {
    this.playing = false;
    this.selection = [];
    this.tool = "select";
    this.doc = doc;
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
  }

  remove = () => {
    if (!this.selection.length) return;
    this.change((d) => removeNodes(d, this.selection));
    this.selection = [];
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
  duplicate = () => this.selection.length && this.#insert(withParts(this.doc, this.selection), 20);
  copy = () => {
    if (this.selection.length) localStorage.setItem(CLIP, JSON.stringify(withParts(this.doc, this.selection)));
  };
  paste = () => {
    try {
      const nodes = JSON.parse(localStorage.getItem(CLIP) ?? "[]") as TeqNode[];
      if (nodes.length) this.#insert(nodes, 20);
    } catch { /* nothing usable on the clipboard */ }
  };

  nudge(dx: number, dy: number) {
    if (this.selection.length) this.change((d) => moveNodes(d, this.selection, dx, dy), "nudge");
  }
  order(to: "up" | "down" | "top" | "bottom") {
    if (this.selection.length) this.change((d) => reorder(d, this.selection, to));
  }
  align(how: Align) {
    this.change((d) => align(d, this.selection, how));
  }
  addFace() {
    const body = this.one;
    if (!body) return;
    this.change((d) => {
      const at = d.nodes!.findIndex((n) => n.id === body.id);
      d.nodes!.splice(at + 1, 0, ...makeFace(body));
    });
  }

  // ---- view -----------------------------------------------------------------

  /** Zoom about a point on the stage, in screen pixels. */
  zoomAt(x: number, y: number, factor: number) {
    const z = Math.min(16, Math.max(0.1, this.zoom * factor));
    this.pan = { x: x - ((x - this.pan.x) * z) / this.zoom, y: y - ((y - this.pan.y) * z) / this.zoom };
    this.zoom = z;
  }
  fit(width: number, height: number) {
    const b = this.doc.board;
    this.zoom = Math.max(0.1, Math.min(2, (width - 80) / b.width, (height - 80) / b.height));
    this.pan = { x: (width - b.width * this.zoom) / 2, y: (height - b.height * this.zoom) / 2 };
  }
  bounds() {
    return union(this.selected.map(boxOf));
  }
}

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
