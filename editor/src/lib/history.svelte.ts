// The versions of the project being worked on: kept by themselves, looked at, compared,
// and brought back. Nothing in here changes the design without keeping how it was first.
import { bring, type Change, compare, mend, summary } from "./compare";
import { editor } from "./editor.svelte";
import { desktop, keepFile } from "./files";
import { clone, type Doc } from "./model";
import { join, type Project, split } from "./project";
import { recent } from "./recent";
import { able, add, asGit, edit, load as loadHere, picture, type Shelf, startCopy, treeOf, type Version } from "./versions";
import { store } from "./store";
import { zip } from "../../../bindings/render/zip.js";

/** Kept when you stop for this long, and at least this often while you don't. */
const PAUSE = 25_000, MOST = 240_000;
export interface Past { v: Version; doc: Doc; project: Project }
/** A layer being followed back through the versions. */
export interface Trail { screen: string; id: string; name: string; rows: { v: Version; c: Change }[] | null }

/** Versions of a project that is in an account are kept there, with who made each. Filled in by online.svelte.ts. */
export const cloud: { on: (id: string) => boolean; list: (first: number) => Promise<Version[]>; load: (tree: string) => Promise<Doc>; name: (name: string, id?: string) => Promise<void> } = { on: () => false, list: async () => [], load: async () => { throw new Error("away"); }, name: async () => {} };
const load = (tree: string, light = false): Promise<Doc> => (tree.startsWith("online:") ? cloud.load(tree) : loadHere(tree, light));

class History {
  /** Only what this person did. */
  who = $state("");
  #here: Version[] = [];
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
    if (id !== this.#id) { this.list = []; this.#here = []; this.nowBy = []; this.who = ""; this.from = undefined; this.close(); this.since = null; }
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
  #take(s: Shelf) { this.#here = s.list; this.list = [...s.list, ...this.list.filter((v) => v.by)].sort((a, b) => a.at - b.at); this.from = s.from; }
  /** The account's list, told in words by comparing each with the one before. The newest first, since those are looked at first. */
  async fetch() {
    const id = this.#id;
    if (!cloud.on(id)) return;
    const got = await cloud.list(this.#here[0]?.at ?? Infinity).catch(() => null);
    if (!got || id !== this.#id) return;
    const kept = new Set(this.#here.map((v) => v.name).filter(Boolean));
    for (let i = got.length - 1; i >= 0; i--) if (kept.has(got[i].name)) got.splice(i, 1);
    const now = got.at(-1)?.id === "now" ? got.pop() : undefined, known = new Map(this.list.filter((v) => v.by).map((v) => [v.id, v]));
    this.nowBy = now?.by ?? [];
    this.list = [...this.#here, ...got.map((v) => ({ ...(known.get(v.id) ?? v), name: v.name, by: v.by }))].sort((a, b) => a.at - b.at);
    if (this.shown) { this.#now ??= editor.file(); this.#look(); }
    for (let i = got.length - 1; i >= 0; i--) {
      const v = got[i];
      if (known.get(v.id)?.text) continue;
      try {
        const key = `told ${v.id}`, kept = await store.get(key).catch(() => null);
        let told: Pick<Version, "text" | "count" | "pic"> | null = kept ? JSON.parse(kept) : null;
        if (!told) {
          const doc = await load(v.tree), before = i ? await load(got[i - 1].tree) : null, all = before ? compare(split(before), split(doc)) : [];
          told = { text: before ? summary(all) || "Small changes" : "Where this began", count: all.length, pic: await picture(doc, all[0]?.screen) };
          store.keep(key, JSON.stringify(told)).catch(() => {});
        }
        if (id !== this.#id) return;
        this.list = this.list.map((x) => (x.id === v.id ? { ...x, ...told } : x));
      } catch { return; }
    }
  }
  /** Who changed it since the newest version. */
  nowBy = $state.raw<string[]>([]);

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
    if (!file || (kept && !file.nodes?.length && !file.screens)) return Promise.resolve();
    if (!able) return Promise.resolve();
    this.#now = null; this.#first = 0;
    return add(id, file, { ...more, ...(kept && { kept }), ...(start && { start: start.doc, startAt: start.at }) }).then((s) => {
      if (id !== this.#id) return;
      this.#take(s);
      this.#look();
      // The others see a name too.
      if (more.name && cloud.on(id)) cloud.name(more.name).catch(() => {});
      // A named version goes into the project's Git folder too.
      if (more.name && this.folder) this.git(true).catch((e) => editor.say(typeof e === "string" ? e : "The Git folder couldn't be brought up to date."));
    }, () => { editor.say("This version couldn't be kept. The device may be full."); });
  }

  open() { this.shown = true; this.trail = null; editor.bare = editor.sheet = false; this.again++; if (this.#now) this.#look(); this.fetch(); }
  close() { this.shown = false; this.past = null; this.pair = null; this.trail = null; }
  toggle() { if (this.shown) this.close(); else this.open(); }

  compare(a: string, b = "") { editor.select([]); editor.message = ""; this.pair = { a, b }; }
  label(v: Version | undefined) { return v ? (v.name ?? v.kept ?? v.text) : "Now"; }
  byId(id: string) { return this.list.find((v) => v.id === id); }
  async doc(id: string): Promise<Doc> { const v = this.byId(id); return v ? load(v.tree) : editor.file(); }

  async look(v: Version) {
    try { const doc = await load(v.tree); editor.select([]); editor.message = ""; this.past = { v, doc, project: split(doc) }; } catch { editor.say("That version couldn't be opened."); }
  }
  async name(v: Version, name: string) { if (v.by) { if (name) await cloud.name(name, v.id).catch((e) => editor.say(e.message)); return this.fetch(); } this.#take(await edit(this.#id, (s) => { const it = s.list.find((x) => x.id === v.id); if (it) { if (name) it.name = name; else delete it.name; } })); }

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
    if (text && !cloud.on(this.#id)) await this.keep("", { text });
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

  /** In the desktop app, the folder each project is kept in, and the last version written there. */
  get folder() { return folders()[this.#id]?.folder ?? ""; }
  /** As a Git folder: in the desktop app a real folder, kept up to date with named versions; on the web a .zip. */
  async git(again = false) {
    const doc = editor.file(), dir = (doc.name || "design").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "design";
    const files = await asGit(this.#id, doc);
    if (!desktop) {
      await keepFile(doc, "git.zip", new Blob([zip(files.map((f) => ({ ...f, name: `${dir}/${f.name}` }))) as BlobPart], { type: "application/zip" }));
      return;
    }
    const was = folders()[this.#id], head = new TextDecoder().decode(files.find((f) => f.name === ".git/refs/heads/main")!.bytes);
    const headers: Record<string, string> = again && was ? { folder: encodeURIComponent(was.folder), was: was.head } : {};
    const folder = await desktop<string | null>("keep_folder", pack(files), { headers });
    if (!folder) return;
    setFolders({ ...folders(), [this.#id]: { folder, head: head.trim() } });
    if (!again) editor.say(`Kept in ${folder.split(/[\\/]/).pop()}. Any Git tool can open it, and named versions go there too.`);
  }
}

/** Files for the desktop app: each as a name and its bytes, with their lengths. */
function pack(files: { name: string; bytes: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder(), parts = files.flatMap((f) => [enc.encode(f.name), f.bytes]);
  const out = new Uint8Array(parts.reduce((n, p) => n + 4 + p.length, 0)), view = new DataView(out.buffer);
  let at = 0;
  for (const p of parts) { view.setUint32(at, p.length); out.set(p, at + 4); at += 4 + p.length; }
  return out;
}
const FOLDERS = "teqli-git-folders";
const folders = (): Record<string, { folder: string; head: string }> => { try { return JSON.parse(localStorage.getItem(FOLDERS) ?? "{}"); } catch { return {}; } };
const setFolders = (v: Record<string, { folder: string; head: string }>) => { try { localStorage.setItem(FOLDERS, JSON.stringify(v)); } catch { /* private window */ } };

export const history = new History();
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (document.hidden) { editor.flush(); history.keep(); } });
