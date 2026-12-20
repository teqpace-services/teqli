// The versions of the project being worked on: kept by themselves, looked at, compared,
// and brought back. Nothing in here changes the design without keeping how it was first.
import { bring, type Change, compare, mend, summary } from "./compare";
import { editor } from "./editor.svelte";
import { keepFile } from "./files";
import { clone, type Doc } from "./model";
import { join, type Project, split } from "./project";
import { recent } from "./recent";
import { able, add, asGit, edit, load, type Shelf, startCopy, treeOf, type Version } from "./versions";
import { zip } from "../../../bindings/render/zip.js";

/** Kept when you stop for this long, and at least this often while you don't. */
const PAUSE = 25_000, MOST = 240_000;
export interface Past { v: Version; doc: Doc; project: Project }
/** A layer being followed back through the versions. */
export interface Trail { screen: string; id: string; name: string; rows: { v: Version; c: Change }[] | null }

class History {
  able = able;
  /** The panel is open. */
  shown = $state(false);
  list = $state.raw<Version[]>([]);
  from = $state.raw<Shelf["from"]>(undefined);
  /** What changed since the newest version, or null. */
  since = $state.raw<{ text: string; count: number } | null>(null);
  /** The old version on the canvas. */
  past = $state.raw<Past | null>(null);
  /** Two versions beside each other, by id. "" is how it is now. */
  pair = $state.raw<{ a: string; b: string } | null>(null);
  trail = $state.raw<Trail | null>(null);
  /** A copy to try that is being brought in. */
  bringing = $state.raw<{ copy: string } | null>(null);
  /** Goes up each time there may be other copies to try. */
  again = $state(0);

  #id = "";
  #start: { doc: Doc; at: number } | null = null;
  #now: Doc | null = null; // changed since it was last kept
  #first = 0;
  #timer = 0;
  #last: { tree: string; doc: Doc } | null = null;

  /** Another project is open now. */
  begin(id: string, file: Doc) {
    clearTimeout(this.#timer);
    if (id !== this.#id) { this.list = []; this.from = undefined; this.close(); this.since = null; }
    this.#id = id;
    this.#start = { doc: file, at: Date.now() };
    this.#now = null; this.#first = 0; this.#last = null;
    if (!able) return;
    edit(id, () => {}).then((s) => {
      if (id !== this.#id) return;
      this.#take(s);
      // It may have changed after it was last kept, as when the window was closed at once.
      if (s.list.length) { this.#now ??= file; this.keep(); }
    }).catch(() => { this.able = false; });
  }
  #take(s: Shelf) { this.list = s.list; this.from = s.from; }

  /** The design changed. It is kept when there is a pause. */
  note(file: Doc) {
    if (!able) return;
    this.#now = file;
    this.#first ||= Date.now();
    clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => this.keep(), Math.max(0, Math.min(PAUSE, this.#first + MOST - Date.now())));
    if (this.shown) this.#look();
  }
  /** What's new since the last version, for the top of the list. */
  async #look() {
    const last = this.list.at(-1), file = this.#now;
    if (!file) return void (this.since = null);
    if (last && this.#last?.tree !== last.tree) { const doc = await load(last.tree).catch(() => null); if (!doc || last !== this.list.at(-1)) return; this.#last = { tree: last.tree, doc }; }
    const before = last ? this.#last!.doc : this.#start?.doc, all = before ? compare(split(before), split(file)) : [];
    this.since = all.length ? { text: summary(all), count: all.length } : null;
  }

  /** Keep how it is now. `kept` says what big thing is about to happen. */
  keep(kept = "", more: { name?: string; text?: string } = {}): Promise<void> {
    clearTimeout(this.#timer);
    const id = this.#id, start = this.#start;
    const file = kept || more.name || more.text ? editor.file() : this.#now;
    if (!able || !file || (kept && !file.nodes?.length && !file.screens)) return Promise.resolve();
    this.#now = null; this.#first = 0;
    return add(id, file, { ...more, ...(kept && { kept }), ...(start && { start: start.doc, startAt: start.at }) }).then((s) => {
      if (id !== this.#id) return;
      this.#take(s);
      this.#look();
    }, () => { editor.say("This version couldn't be kept. The device may be full."); });
  }

  open() { this.shown = true; this.trail = null; editor.bare = editor.sheet = false; this.again++; if (this.#now) this.#look(); }
  close() { this.shown = false; this.past = null; this.pair = null; this.trail = null; }
  toggle() { if (this.shown) this.close(); else this.open(); }

  compare(a: string, b = "") { editor.select([]); editor.message = ""; this.pair = { a, b }; }
  label(v: Version | undefined) { return v ? (v.name ?? v.kept ?? v.text) : "Now"; }
  byId(id: string) { return this.list.find((v) => v.id === id); }
  async doc(id: string): Promise<Doc> { const v = this.byId(id); return v ? load(v.tree) : editor.file(); }

  async look(v: Version) {
    try { const doc = await load(v.tree); editor.select([]); editor.message = ""; this.past = { v, doc, project: split(doc) }; } catch { editor.say("That version couldn't be opened."); }
  }
  async name(v: Version, name: string) { this.#take(await edit(this.#id, (s) => { const it = s.list.find((x) => x.id === v.id); if (it) { if (name) it.name = name; else delete it.name; } })); }

  /** The whole design, as it was. How it is now is kept first. */
  async back(v: Version, doc?: Doc) {
    const was = doc ?? (await load(v.tree)), label = this.label(v);
    await this.keep("Before going back");
    await this.#turn(was, `Back to ${label}`);
    this.past = null; this.pair = null;
    editor.say(`Back to “${label}”. Undo, or the version before it, brings the rest back.`);
  }
  /** One thing, as it was. */
  async one(was: Project, c: Change) {
    const now = split(editor.file());
    bring(now, was, c);
    await this.#turn(join(mend(now)));
    editor.say(`${c.name} is as it was. Undo changes it back.`);
  }
  async #turn(doc: Doc, text = "") {
    try { await editor.become(doc); } catch { return void editor.say("That couldn't be put together. Nothing was changed."); }
    if (text) await this.keep("", { text });
  }

  /** Every version where this layer changed. */
  async follow(screen: string, id: string, name: string) {
    const list = this.list, trail: Trail = { screen, id, name, rows: null };
    this.trail = trail; this.past = null; this.shown = true;
    const rows: NonNullable<Trail["rows"]> = [], docs = await Promise.all(list.map((v) => load(v.tree, true).then(split, () => null)));
    for (let i = 1; i < docs.length; i++) {
      const [a, b] = [docs[i - 1], docs[i]], c = a && b && compare(a, b).find((x) => x.id === `${screen}/layer/${id}`);
      if (c) rows.unshift({ v: list[i], c });
    }
    if (this.trail === trail) this.trail = { ...trail, rows };
  }

  // ---- copies to try ----------------------------------------------------------------

  /** Make a copy to experiment in, and go there. */
  async tryOut(name: string) {
    const file = editor.file(), from = { id: this.#id, name: file.name || "Untitled", tree: await treeOf(file) }, id = recent.fresh();
    await this.keep(`Before trying “${name}”`);
    const copy = clone({ ...file, name }) as Doc;
    await startCopy(id, from, copy);
    await editor.open(JSON.stringify(copy), id);
    recent.keep(id, copy, { id: from.id, name: from.name });
    this.again++;
    editor.say(`This is a copy. “${from.name}” stays as it was.`);
  }
  /** The copy, the project it came from, and how that was when the copy was made. */
  async both(copy: string) {
    editor.flush();
    const s = await edit(copy, () => {}), from = s.from;
    if (!from) throw new Error("This copy is a design of its own now.");
    const get = async (id: string) => { const d = id === editor.id ? editor.file() : await recent.open(id); if (!d) throw new Error("The design it came from isn't on this device any more."); return d; };
    const [theirs, mine, base] = await Promise.all([get(copy), get(from.id), load(from.tree)]);
    return { from, theirs, mine, base };
  }
  async bringIn(copy: string, from: NonNullable<Shelf["from"]>, theirs: Doc, done: Doc, n: number) {
    const name = theirs.name || "the copy";
    if (editor.id !== from.id) { const own = await recent.open(from.id); if (!own) throw new Error("The design it came from isn't on this device any more."); await editor.open(JSON.stringify(own), from.id); }
    await this.keep(`Before bringing in “${name}”`);
    await this.#turn(done, `Brought in “${name}”`);
    // From here on, only what is done to the copy after this is new.
    const tree = await treeOf(theirs);
    await edit(copy, (s) => { if (s.from) s.from = { ...s.from, tree }; });
    this.again++;
    editor.say(`${n} ${n === 1 ? "change" : "changes"} brought in. The copy is still in your projects.`);
  }

  async git() {
    const doc = editor.file(), dir = (doc.name || "design").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "design";
    const files = await asGit(this.#id, doc);
    await keepFile(doc, "git.zip", new Blob([zip(files.map((f) => ({ ...f, name: `${dir}/${f.name}` }))) as BlobPart], { type: "application/zip" }));
  }
}

export const history = new History();
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (document.hidden) { editor.flush(); history.keep(); } });
