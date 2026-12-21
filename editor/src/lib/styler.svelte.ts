// The Style page's own copy of the style: changed freely, and put on the design only when asked.
import { documentSvg, loadFonts } from "../../../bindings/web/player.js";
import { editor } from "./editor.svelte";
import { history } from "./history.svelte";
import { clone, type Doc, type Font, type Style, type Token, uid } from "./model";
import { asSheet, bare, isStandard, loadStyles, resolved, type Saved, saveStyle, saveStyles, type Sheet, sheetOf, since, TEQLI, usual, wear } from "./style";

export type Part = "palette" | "jobs" | "words" | "space" | "corners" | "lines" | "shadows" | "movement" | "icons" | "logo" | "elements" | "others";
class Styler {
  sheet = $state.raw<Sheet>({ style: clone(TEQLI), tokens: [] });
  saved = $state.raw<Saved[]>([]);
  fonts = $state.raw<Font[]>([]);
  advanced = $state(false);
  part = $state<Part>("palette");
  /** The name being looked at in Advanced. */
  at = $state("primary-500");
  dark = $state(false);
  /** The box that offers whole styles to start from. */
  starting = $state(false);
  canUndo = $state(false);
  canRedo = $state(false);
  /** Something here isn't in the design yet. */
  changed = $state(false);
  /** Names taken out, and what their layers follow instead once the style is used. */
  moved: Record<string, string> = {};
  #undo: Sheet[] = [];
  #redo: Sheet[] = [];
  #tag = "";
  #when = 0;
  #for = "";
  #ready: Promise<void> | null = null;

  /** Names by id, with what each comes to. */
  by = $derived(new Map(this.sheet.tokens.map((t) => [t.id, t])));
  /** Standard names changed by hand, which the choices leave alone. */
  hand = $derived(this.sheet.tokens.filter((t) => t.own && isStandard(this.sheet.style, t.id)));
  /** The saved style this design came from, when that one is newer. */
  newer = $derived.by(() => { const from = editor.doc.style?.from; return from && this.saved.find((s) => s.id === from.id && s.made > from.made); });

  ready() {
    return (this.#ready ??= loadStyles().then((list) => { this.saved = list; usual.now = list[0]; for (const s of list) if (s.fonts?.length) loadFonts({ fonts: s.fonts }); }));
  }
  async open() {
    await this.ready();
    const fresh = !editor.doc.style;
    if (this.#for !== editor.id || !this.changed) this.load(sheetOf(editor.file(), this.saved[0]?.style), false);
    this.#for = editor.id;
    this.starting = fresh && !editor.doc.tokens?.length && !this.changed;
    editor.select([]);
    editor.styling = true;
  }
  /** Work on this one from here. */
  load(sheet: Sheet, step = true) {
    if (step) this.#remember(); else { this.#undo = []; this.#redo = []; }
    this.sheet = { style: sheet.style, tokens: resolved(sheet.style, sheet.tokens) };
    this.changed = step;
    this.#flags();
  }
  #remember(tag = "") {
    const now = Date.now();
    if (!tag || tag !== this.#tag || now - this.#when > 900) { this.#undo.push(this.sheet); if (this.#undo.length > 100) this.#undo.shift(); this.#redo = []; }
    this.#tag = tag; this.#when = now;
  }
  #flags() { this.canUndo = this.#undo.length > 0; this.canRedo = this.#redo.length > 0; }
  #go(from: Sheet[], to: Sheet[]) { const s = from.pop(); if (!s) return; to.push(this.sheet); this.sheet = s; this.#tag = ""; this.changed = true; this.#flags(); }
  undo = () => this.#go(this.#undo, this.#redo);
  redo = () => this.#go(this.#redo, this.#undo);

  /** Change some of the choices. Everything made from them follows. */
  choose(patch: Partial<Style>, tag = Object.keys(patch).join()) {
    this.#remember(tag);
    const style = { ...this.sheet.style, ...patch };
    this.sheet = { style, tokens: resolved(style, this.sheet.tokens) };
    this.changed = true; this.#flags();
  }
  /** Change one name by hand. */
  token(id: string, patch: Partial<Token>, tag = `${id} ${Object.keys(patch)}`) {
    this.#remember(tag);
    const std = isStandard(this.sheet.style, id), byHand = std && Object.keys(patch).some((k) => k !== "name" && k !== "renamed");
    const tokens = this.sheet.tokens.map((t) => {
      if (t.id !== id) return t;
      const n = { ...t, ...patch, ...(byHand && { own: true }) };
      for (const k of ["of", "ofDark", "dark"] as const) if (n[k] === undefined) delete n[k];
      return n;
    });
    this.sheet = { ...this.sheet, tokens: resolved(this.sheet.style, tokens) };
    this.changed = true; this.#flags();
  }
  put(sheet: Sheet) { this.#remember(); this.sheet = sheet; this.changed = true; this.#flags(); }
  add(t: Omit<Token, "id">) { const id = uid("t"); this.put({ ...this.sheet, tokens: resolved(this.sheet.style, [...this.sheet.tokens, { id, ...t }]) }); this.at = id; return id; }
  /** Let the choices fill these in again. */
  release(ids: string[]) {
    this.put({ ...this.sheet, tokens: resolved(this.sheet.style, this.sheet.tokens.map((t) => { if (!ids.includes(t.id)) return t; const { own: _, ...rest } = t; return rest; })) });
  }
  async addFonts(fonts: Font[]) {
    await loadFonts({ fonts });
    this.fonts = [...this.fonts.filter((f) => !fonts.some((x) => x.family === f.family && x.weight === f.weight)), ...fonts];
  }
  #own() { const { head, body } = this.sheet.style.fonts, all = [...this.fonts, ...this.saved.flatMap((s) => s.fonts ?? []), ...(editor.doc.fonts ?? [])]; return all.filter((f, i) => (f.family === head || f.family === body) && all.findIndex((x) => x.family === f.family && x.weight === f.weight) === i); }

  use() {
    history.keep("Before the new style");
    editor.wearStyle(clone(bare(this.sheet)), clone($state.snapshot(this.#own()) as Font[]), this.moved);
    this.moved = {};
    this.load(sheetOf(editor.file()), false);
    editor.styling = false;
    editor.say(editor.many ? "Every screen follows this style now." : "This design follows your style now.");
  }
  /** The project's style with one choice changed, only to look at. */
  seen(patch: Partial<Style>): Sheet { const now = sheetOf(editor.file(), this.saved[0]?.style), style = { ...now.style, ...patch }; return { style, tokens: resolved(style, now.tokens) } as Sheet; }
  /** One choice for the whole project at once, without going to the Style page. */
  whole(patch: Partial<Style>) {
    if (!editor.doc.style) editor.change((d) => editor.needStyle(d));
    const now = sheetOf(editor.file()), style = { ...now.style, ...patch };
    editor.wearStyle({ style, tokens: resolved(style, now.tokens) });
    if (!this.changed) this.load(sheetOf(editor.file()), false);
  }
  async save(note = "") {
    const s = await saveStyle(this.sheet, clone($state.snapshot(this.#own()) as Font[]), note);
    this.saved = await loadStyles();
    usual.now = this.saved[0];
    const changed = this.changed;
    this.sheet = { ...this.sheet, style: { ...this.sheet.style, from: { id: s.id, made: s.made } } };
    this.changed = changed || !editor.doc.style;
    if (!changed && editor.doc.style) editor.change((d) => { d.style!.from = { id: s.id, made: s.made }; });
    editor.say(s.edition && s.edition > 1 ? `Saved “${s.style.name}” ${s.edition}. Designs that use it can update when they're ready.` : `Saved “${s.style.name}”. New designs can start from it.`);
  }
  async forget(id: string) { const list = this.saved.filter((s) => s.id !== id); await saveStyles(list); this.saved = list; usual.now = list[0]; }
  /** What each edition since this design's said, oldest first. */
  told = $derived.by(() => { const n = this.newer, from = editor.doc.style?.from; return n && from ? since(n, from.made) : []; });
  /** This design now, and with the newer edition, as pictures. */
  beforeAfter() {
    const s = this.newer;
    if (!s) return null;
    const now = editor.file(), then = clone(now), pic = (d: Doc) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(documentSvg(d))}`;
    try { wear(then, asSheet(s)); return { before: pic(now), after: pic(then) }; } catch { return null; }
  }
  /** Bring the design up to the newer edition of the style it came from. */
  update() {
    const s = this.newer;
    if (!s) return;
    history.keep("Before the newer style");
    editor.wearStyle(asSheet(s), s.fonts ?? []);
    this.load(sheetOf(editor.file()), false);
    editor.say(`This project has the newest “${s.style.name}”.`);
  }
  /** Keep the older edition, and don't ask again until the next one. */
  stay() { const s = this.newer; if (s) editor.change((d) => { d.style!.from = { id: s.id, made: s.made }; }); }
}
export const styler = new Styler();
