// The open project, kept the same here and in its owner's Google Drive: saving what was changed, and taking in what
// was changed elsewhere. Working offline is the same thing with a longer pause.
//
// Google Drive keeps whole files and can't refuse a save that comes just after somebody else's. So each save says which
// saves it was built on (its trail). Whoever finds that theirs was passed over puts it back in, and so nothing is lost.
import { type Cells, type Clash, diff, docFrom, type Patch, patched, quiet, rebase, toCells } from "./cells";
import { drive, type File, linkTo, type Save, shortOf } from "./drive";
import { around, editor, parse } from "./editor.svelte";
import { desktop } from "./files";
import { able, ask, choose, forget, keepMe, keptMe, left, pass, prepare, prepared } from "./google";
import { cloud } from "./history.svelte";
import { clone, type Doc } from "./model";
import { type Place, recent } from "./recent";
import { InStep, Line, newKey, type Said, signer } from "./live";
import { linkHere, type Me, type Note, type Online, type Person, Trouble, why } from "./server";
import { store } from "./store";
import { fillIn, slim } from "./style";

/** Somebody else who has this project open now. `view` is the part of a screen they see. */
export interface Here { id: string; user?: string; name: string; role: number; follows?: string; at?: { x?: number; y?: number; screen?: string; picked?: string[]; view?: { x: number; y: number; width: number; height: number } } }
/** The same thing changed by two people. `mine` and `theirs` are the project each way. */
export interface Asking { clashes: Clash[]; mine: Doc; theirs: Doc; cells: Cells }
/** What Google Drive had when we last looked. `tag` is our own last save, and `undo` what was there before it. */
interface Kept { place: Place; rev: string; trail: string[]; tag: string; undo: [string, string | null][]; base: [string, string][] }

/** As the editor would have it after opening, so that opening alone is never a change. */
const usual = (cells: Cells): Cells => { const d = docFrom(cells); if (!d) return new Map(); d.inputs ??= []; d.nodes ??= []; fillIn(d); return toCells(slim(d)); };
const undoing = (patch: Patch, was: Cells): Patch => new Map([...patch.keys()].map((k) => [k, was.get(k) ?? null]));
const newTag = () => Math.random().toString(36).slice(2, 8).padEnd(6, "0");
const longer = (trail: string[], tag: string) => [...trail, tag].slice(-12);
const placeOf = (f: Online): Place => ({ pid: f.id, link: f.link, role: f.role, owner: f.owner });
const kindOf = (e: unknown) => (e as Trouble).kind ?? "";
const COLOURS = ["#ffb27a", "#8fd6b4", "#bfa4ff", "#86c5f7", "#f7a8c4", "#f3d06b", "#9fdc7c", "#ff9d8f"];
const given = new Map<string, number>();
/** Each person keeps one colour, and the first eight all have their own. */
export function colourOf(who: string) {
  let n = given.get(who);
  if (n === undefined) {
    n = [...who].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % COLOURS.length;
    const taken = new Set(given.values());
    if (taken.size < COLOURS.length) while (taken.has(n)) n = (n + 1) % COLOURS.length;
    given.set(who, n);
  }
  return COLOURS[n];
}
/** Away for this long, and a clash is asked about. Before that the last one wins, as when two hands hold one pencil. */
const AWAY = 20_000;
/** Saved when you stop for a moment, and at least this often while you don't. */
const PAUSE = 1200, MOST = 5000;
/** How often to see whether it was changed elsewhere: shared, or only mine. */
const OFTEN = 5000, SELDOM = 25_000;
/** Somebody else's change, come at once, is looked for in Google Drive for so long. Then I save it too, so it can't be lost. */
const LATE = 20_000, LEFT = 6000;
/** Google's hour is asked for again this long before it ends, at the press of any button. */
const SOON = 8 * 60_000;

class OnlineState {
  /** "none": Google sign-in isn't set up here, so everything stays on this device. "out": it could be used. */
  mode = $state<"finding" | "none" | "out" | "in">("finding");
  me = $state.raw<Me | null>(able ? keptMe() : null);
  /** The open project's file in Google Drive. Null means it has no link. */
  project = $state.raw<Online | null>(null);
  /** The last word from Google Drive was a good one. */
  live = $state(false);
  sending = $state(false);
  /** Changes not in Google Drive yet. */
  waiting = $state(false);
  /** Google's hour is over: one press goes on with it. */
  paused = $state(false);
  /** Something the person has to know: their Drive is full, or they may no longer change this. */
  stuck = $state("");
  asking = $state.raw<Asking | null>(null);
  /** Projects made before signing in: asked about once. */
  older = $state(0);
  /** A link was opened that can't be: why. */
  shut = $state.raw<{ link: string; kind: string } | null>(null);
  /** Goes up when what is in Google Drive may have changed. */
  again = $state(0);
  /** Something asked for the Share window. */
  wantShare = $state(false);

  /** Comments are kept with the file in Google Drive, so only for people it was shared with by name. */
  get talks(): boolean { return this.signedIn && !!this.project && !this.#open; }
  /** Looking the way anybody with the link does. Somebody who was invited can do more once they choose it. */
  get byLink() { return this.#open; }
  people = $state.raw<Here[]>([]);
  notes = $state.raw<Note[]>([]);
  note = $state.raw<{ id: string } | { screen: string; node?: string; x: number; y: number } | null>(null);
  noting = $state(false);
  notesShown = $state(false);

  #id = "";
  #rev = "";
  #trail: string[] = [];
  #tag = "";
  #undo: Patch = new Map();
  #base: Cells = new Map();
  #last: Cells = new Map();
  /** What is in Drive lacks something somebody saved, even if we have nothing new. */
  #owed = false;
  /** Opened the way anybody with the link does. */
  #open = $state(false);
  #left = 0; // when the connection was lost
  #tries = 0;
  #busy = false;
  #timer = 0;
  #first = 0; // when the oldest change that waits was made
  #making = "";
  /** On its way to the bin. */
  #leaving = "";

  get signedIn() { return this.mode === "in" && !!this.me; }
  /** The last save of the open project that is known here. */
  get rev() { return this.#rev; }
  /** Google sign-in can be offered here. */
  get able() { return this.mode === "in" || this.mode === "out"; }

  // ---- who ---------------------------------------------------------------------

  #heard = false;
  async start() {
    if (!able) { this.mode = "none"; return; }
    this.mode = this.me ? "in" : "out";
    this.paused = !!this.me && !pass();
    if (this.me) prepare().catch(() => {});
    if (this.#heard) return;
    this.#heard = true;
    addEventListener("online", () => { if (this.me) prepare().catch(() => {}); this.wake(); });
    addEventListener("storage", (e) => { if (e.key === "teqli.google" && this.paused && pass()) { this.paused = false; this.wake(); } });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this.wake(); });
    // Google only lets its window open at a press, so a press that was made anyway is used.
    document.addEventListener("click", (e) => { if (this.me && !this.#refused && left() < SOON && prepared() && navigator.onLine && editor.still && (e.target as Element).closest?.("button, summary") && !(e.target as Element).closest("[data-google]")) this.connect().catch(() => {}); }, true);
  }
  #refused = false;
  #asking: Promise<void> | null = null;
  /** Sign in, or go on after Google's hour is over. From a press only. */
  connect(): Promise<void> {
    return (this.#asking ??= (async () => {
      const was = this.me;
      try {
        await ask(was?.email);
        const me = await drive.me();
        if (was && was.id !== me.id) { forget(); throw new Trouble(`That is another Google account. Sign out first, or choose ${was.email}.`, "stopped"); }
        this.#refused = false; this.paused = false;
        this.#be(me);
        if (!was) { const olds = recent.list().filter((r) => !r.online && !r.here); this.older = olds.length === 1 && olds[0].id === editor.id ? 0 : olds.length; }
      } catch (e) { this.#refused = true; if (was && !pass()) this.paused = true; throw e; }
      const link = linkHere();
      if (this.shut || (link && !this.project)) await this.visit(this.shut?.link ?? link); else if (this.project) this.wake(); else await this.opened(editor.id);
      this.again++;
    })().finally(() => (this.#asking = null)));
  }
  #be(me: Me | null) { this.me = me; this.mode = me ? "in" : "out"; keepMe(me); }
  /** Keep the older projects in Google Drive too, or leave them on this device. */
  settleOlder(yes: boolean) {
    this.older = 0;
    if (!yes) for (const r of recent.list()) if (!r.online) recent.mark(r.id, { here: true });
    this.opened(editor.id);
    if (yes) this.sendAll();
  }
  async signOut() {
    editor.flush();
    if (this.#mine().size && this.project && !editor.guest) await this.sent();
    if (recent.list().some((r) => r.waits || (!r.online && !r.here))) await this.sendAll();
    if (this.waiting || recent.list().some((r) => r.waits || (!r.online && !r.here))) throw new Error("Some of your work isn't in Google Drive yet. Connect first, or save it as a file.");
    forget(); drive.forgetFolder();
    // What is in Google Drive stays there. This device forgets it.
    for (const r of [...recent.list(), ...recent.bin()]) if (r.online) recent.forget(r.id);
    const here = !!this.project;
    this.#clear();
    this.all = []; this.paused = false;
    this.#be(null);
    if (here) editor.putDown();
    this.address();
  }

  // ---- which project --------------------------------------------------------------

  #clear() {
    clearTimeout(this.#timer);
    this.#leaving = ""; this.project = null; this.asking = null; this.stuck = ""; this.live = this.waiting = this.sending = false;
    this.#rev = this.#tag = ""; this.#trail = []; this.#undo = new Map(); this.#base = new Map(); this.#last = new Map(); this.#owed = this.#open = false; this.#left = this.#tries = this.#first = 0;
    this.notes = []; this.note = null; this.noting = false; this.#heardAt = 0; this.#folk = null;
    this.#hangUp();
  }
  /** Another project is on the canvas. */
  async opened(id: string) {
    if (!this.able) return;
    if (id !== this.#id || !this.project) {
      this.#clear();
      this.#id = id;
      const r = recent.get(id);
      if (r?.online && this.me) {
        const kept = await keptOf(id);
        if (id !== this.#id) return;
        this.project = { id: r.online.pid, link: r.online.link, url: linkTo(r.online.pid), name: r.name, role: r.online.role, linkRole: 0, copies: true, preview: false, owner: r.online.owner, seq: 0, updated: "" };
        if (kept) { this.#rev = kept.rev; this.#trail = kept.trail; this.#tag = kept.tag; this.#undo = new Map(kept.undo); this.#base = new Map(kept.base); this.#last = usual(this.#base); this.waiting = this.#mine().size > 0; }
        this.#left = 1; // whatever is different by now was done while away
        this.address();
        this.#later(0);
      }
    }
    if (!this.project && this.signedIn) this.#make();
    this.address();
    this.sendAll();
  }
  /** The address of the page is the project's link, so it can be copied from there too. */
  address() {
    if (desktop || !this.able || typeof window === "undefined" || !/^\/(editor|p)\//.test(location.pathname)) return;
    const to = this.project?.link ? `/p/${this.project.link}` : "/editor/";
    if (location.pathname !== to || /^#p=/.test(location.hash)) window.history.replaceState(null, "", to);
  }
  /** A project gets its file, and with it its link, as soon as there is something in it. */
  async #make() {
    const id = this.#id, r = recent.get(id);
    if (!this.signedIn || !r || r.here || r.gone || this.older || this.project || this.#making === id || !pass()) return;
    this.#making = id;
    try {
      const doc = clone(editor.file()), tag = newTag(), { file, fresh } = await drive.make(id, doc, [tag]);
      const cells = fresh ? toCells(doc) : new Map(await drive.read(file.id).then(toCells)), kept: Kept = { place: placeOf(file), rev: file.rev, trail: file.trail, tag: fresh ? tag : "", undo: [], base: [...cells] };
      recent.mark(id, { online: kept.place, ...(!fresh && { waits: true }) });
      await store.keep(`online ${id}`, JSON.stringify(kept));
      if (id !== this.#id) return;
      this.project = file;
      this.#rev = kept.rev; this.#trail = kept.trail; this.#tag = kept.tag; this.#base = cells; this.#last = fresh ? cells : usual(cells);
      this.live = true; this.#left = 0; this.stuck = "";
      this.address();
      this.#later(200);
    } catch (e) {
      if (id !== this.#id) return;
      if (kindOf(e) === "sign-in") this.paused = true; else if (kindOf(e) === "full") this.stuck = why(e);
      this.#timer = window.setTimeout(() => this.#make(), this.#wait());
    } finally { if (this.#making === id) this.#making = ""; }
  }
  /** Put this one in Google Drive now, whatever was chosen before. */
  async share() {
    recent.mark(this.#id, { here: undefined }); editor.flush(); this.older = 0;
    await this.#make();
    for (let i = 0; i < 100 && !this.project && this.#making; i++) await new Promise((r) => setTimeout(r, 100));
    if (!this.project) throw new Trouble(this.stuck || (this.paused ? "Google needs you to connect again." : "Google Drive can't be reached. The link is made as soon as you're back online."), "away");
  }

  /** Open somebody's link, or one of my own projects that isn't on this device. */
  async visit(key: string): Promise<boolean> {
    this.shut = null;
    const mine = recent.list().find((r) => r.online?.pid === key);
    try {
      let open = !pass(), p: File;
      try { p = await drive.look(key, open); } catch (e) { if (open || !["gone", "may-not", "sign-in"].includes(kindOf(e))) throw e; open = true; p = await drive.look(key, true); }
      if (p.deleted) throw new Trouble("", "gone");
      if (open) p = { ...p, role: 1 };
      const role = p.role, was = p.localId ? recent.get(p.localId) : undefined, id = mine?.id ?? (role === 4 && p.localId && !(was?.online && was.online.pid !== p.id) ? p.localId : `o-${p.id}`);
      if (id === editor.id && this.project?.id === p.id && editor.guest === role < 3) { this.project = p; return true; }
      if (mine && (role >= 3 || (open && mine.online!.role >= 3))) { const here = await recent.open(id); if (here) { await editor.open(JSON.stringify(here), id); editor.refitted++; return true; } }
      const doc = await drive.read(key, open).catch((e) => { throw e instanceof SyntaxError ? new Trouble("", "odd") : e; }), cells = toCells(doc);
      if (role >= 3) {
        recent.keep(id, doc);
        const kept: Kept = { place: placeOf(p), rev: p.rev, trail: p.trail, tag: "", undo: [], base: [...cells] };
        recent.mark(id, { online: kept.place, at: Date.parse(p.updated) || Date.now(), waits: undefined, here: undefined });
        await store.keep(`online ${id}`, JSON.stringify(kept));
      }
      this.#clear();
      this.#id = id;
      this.project = p; this.#open = open; this.#rev = p.rev; this.#trail = p.trail; this.#base = cells; this.#last = usual(cells); this.live = true;
      await editor.open(JSON.stringify(doc), id, role < 3);
      editor.refitted++;
      this.address();
      this.#later(OFTEN);
      return true;
    } catch (e) {
      let kind = kindOf(e) || "odd";
      if (mine) { const doc = await recent.open(mine.id); if (doc) { await editor.open(JSON.stringify(doc), mine.id); return true; } }
      // Google Drive says the same about a private file and one that was never there.
      if ((kind === "gone" || kind === "may-not") && !pass()) kind = "sign-in";
      this.shut = { link: key, kind };
      return false;
    }
  }
  /** Every project of theirs in Google Drive, those made on other devices too. */
  all = $state.raw<Online[]>([]);
  async refreshAll() {
    if (!this.signedIn || !pass()) return;
    try { this.all = await drive.list(); } catch { return; }
    // The bin is the same everywhere.
    for (const p of this.all) { const r = recent.byPlace(p.id); if (r && !!r.gone !== !!p.deleted) recent.mark(r.id, { gone: p.deleted ? Date.now() : undefined }); }
  }
  /** In Google Drive's bin, out of it, or gone for good. */
  async bin(pid: string, how: "in" | "back" | "good") {
    // The open one is saved first, and then left alone: seeing it gone would make it a project of its own.
    const mine = how === "in" && this.project?.id === pid;
    if (mine) { await this.sent(); this.#leaving = pid; }
    try { await (how === "in" ? drive.bin(pid) : how === "back" ? drive.back(pid) : drive.erase(pid)); } catch (e) { this.#leaving = ""; if (mine) this.#later(0); throw e; }
    await this.refreshAll();
  }
  /** Someone else's project, off my list. */
  async leave(pid: string) { if (this.me) await drive.leave(pid, this.me.id); const r = recent.byPlace(pid); if (r) { if (r.id === editor.id) editor.putDown(); recent.forget(r.id); } await this.refreshAll(); }
  /** Whether anyone with the link can look. */
  async allow(yes: boolean) { const p = this.project; if (!p) return; const f = await drive.open(p.id, yes); if (this.project?.id === p.id) this.project = f; }

  /** Mine now, with a file of its own. */
  async copy() {
    if (this.project && this.project.role < 3 && !this.project.copies) throw new Error("The owner doesn't allow copies of this one.");
    const doc = clone(editor.file());
    this.#clear();
    await editor.open(JSON.stringify({ ...doc, name: `${doc.name || "Untitled"}, copy` }), recent.fresh());
    recent.keep(editor.id, editor.file());
    await this.opened(editor.id);
  }

  // ---- keeping both the same ------------------------------------------------------------

  /** The editor saved something. */
  saved(id: string) {
    if (!this.able) return;
    if (id !== this.#id) { if (recent.get(id)?.online) recent.mark(id, { waits: true }); return; }
    if (!this.project) return void this.#make();
    if (editor.guest) return;
    this.#say();
    if (!this.waiting) return;
    this.#first ||= Date.now();
    this.#later(Math.max(0, Math.min(PAUSE, this.#first + MOST - Date.now())));
  }
  /** Back online, or looking at the page again: no need to wait for the next try. */
  wake() {
    if (!this.able) return;
    this.#tries = 0;
    this.#line?.wake();
    if (this.me && !pass()) this.paused = true;
    if (this.project) this.#later(0); else if (this.me) this.#make();
    this.sendAll();
  }
  #later(ms: number) { clearTimeout(this.#timer); this.#timer = window.setTimeout(() => this.#sync(), ms); }
  #wait() { return Math.min(60_000, 1500 * 2 ** this.#tries++) * (0.7 + Math.random() * 0.6); }
  #mine(): Patch { const now = toCells(editor.file()); return quiet(diff(this.#last, now), this.#last); }

  async #sync() {
    const id = this.#id, p = this.project;
    if (!p || this.#busy) return; // the one that's busy plans the next
    if (p.id === this.#leaving) return;
    if (!editor.still) return this.#later(300);
    if (!this.#open && !pass()) { this.live = false; this.paused = true; this.#left ||= Date.now(); this.#say(); return; }
    const same = () => id === this.#id && this.project?.id === p.id && this.#leaving !== p.id;
    let next = -1;
    this.#busy = true;
    try {
      const f = await drive.look(p.id, this.#open);
      if (!same()) return;
      if (f.deleted) return void this.#lost(f);
      this.#know(f);
      if (f.rev !== this.#rev) {
        const doc = await drive.read(p.id, this.#open);
        if (!same()) return;
        if (!editor.still || this.asking) next = 300;
        else {
          if (this.#tag && !f.trail.includes(this.#tag)) this.#putBack();
          this.#take(toCells(doc), this.#left > 0 && Date.now() - this.#left > AWAY);
          if (!same()) return;
          this.#rev = f.rev; this.#trail = f.trail; this.#tag = ""; this.#undo = new Map();
          this.#store();
        }
      }
      if (next < 0) {
        this.live = true; this.paused = false; this.#left = this.#tries = 0;
        if (await this.#save(same)) next = 100;
        if (same()) this.stuck = "";
        if (same() && this.talks && Date.now() - this.#heardAt > (this.notesShown || this.note ? OFTEN : SELDOM) - 500) await this.refreshNotes();
      }
    } catch (e) {
      if (!same()) return;
      this.sending = false;
      const kind = kindOf(e);
      if (kind === "gone") return void this.#lost();
      if (kind === "sign-in") { this.live = false; this.paused = true; this.#left ||= Date.now(); this.#say(); return; }
      if (kind === "away" || kind === "busy") { this.live = false; this.#left ||= Date.now(); } else this.stuck = kind ? why(e) : "This couldn't be saved to Google Drive. It's safe on this device.";
      next = this.#wait();
    } finally {
      this.#busy = false;
      if (!same()) { if (this.project) this.#later(0); } else if (this.project && !this.paused) {
        this.#say();
        this.#later(next >= 0 ? next : this.waiting ? PAUSE : document.hidden ? 5 * 60_000 : this.project.linkRole || this.project.role < 4 || (this.project as File).shared ? OFTEN : SELDOM);
      }
    }
  }
  /** Say what waits, here and in the list of projects. */
  #say() {
    if (editor.guest || !this.project) return;
    this.waiting = this.#mine().size > 0 || this.#owed;
    if (!this.waiting) this.#first = 0;
    if (recent.get(this.#id)?.waits !== (this.waiting || undefined)) recent.mark(this.#id, { waits: this.waiting || undefined });
  }
  #know(f: File) {
    const was = this.project!;
    if (this.#open) f = { ...f, role: 1 };
    this.project = f;
    this.#meet(f);
    if (recent.get(this.#id)?.online && !this.#open) recent.mark(this.#id, { online: placeOf(f) });
    if (editor.guest && f.role >= 3) this.visit(f.id).then(() => editor.say("You can change this now."));
    else if (!editor.guest && f.role < 3 && was.role >= 3) { editor.say("You can look at this now, but not change it."); this.visit(f.id); }
  }
  /** Our last save was passed over by somebody who hadn't seen it. It counts as not sent. */
  #putBack() {
    this.#base = patched(this.#base, this.#undo);
    this.#last = patched(this.#last, this.#undo);
  }
  /** What was changed elsewhere. `all` is everything that is there now. */
  #take(all: Cells, away: boolean) {
    const theirs = diff(this.#base, all);
    for (const [k, a] of this.#ahead) { if ((all.get(k) ?? null) === a.v) this.#ahead.delete(k); else if (!this.#late(a)) theirs.delete(k); } // here already, and newer
    if (!theirs.size) { this.#base = all; return; }
    const now = toCells(editor.file()), mine = quiet(diff(this.#last, now), this.#last), lost = !this.#base.size;
    const r = lost ? { mine: new Map() as Patch, clashes: [] } : rebase(this.#base, mine, theirs), want = patched(patched(this.#last, theirs), r.mine), was = this.#base;
    this.#base = all;
    this.#last = patched(this.#last, theirs);
    this.#step?.aside(diff(now, want));
    try { editor.receive(diff(now, want), was); } catch { return void this.#afresh(); }
    if (!r.mine.size) this.#last = toCells(editor.file());
    if (away && r.clashes.length) this.#ask(r.clashes);
  }
  /** Something didn't fit. The one in Google Drive counts; mine is kept beside it. */
  async #afresh() {
    const key = this.project?.link;
    if (!key || editor.guest) return;
    const mine = editor.file(), id = recent.fresh(), old = this.#id;
    recent.keep(id, { ...mine, name: `${mine.name || "Untitled"}, from this device` });
    recent.mark(id, { here: true });
    this.#clear();
    recent.forget(old);
    if (await this.visit(key)) editor.say("This had to be opened again. Your copy is in your projects.");
  }
  /** True when there is more to do at once. */
  async #save(same: () => boolean): Promise<boolean> {
    const p = this.project!;
    if (p.role < 3 || editor.guest || this.asking) return false;
    if (!editor.still) return true;
    this.#adopt();
    const patch = this.#mine();
    if (!patch.size && !this.#owed) return false;
    const doc = docFrom(patched(this.#base, patch));
    if (!doc) return false;
    this.waiting = this.sending = true;
    recent.mark(this.#id, { waits: true });
    this.#first = 0;
    const tag = newTag(), rev = this.#rev, f = await drive.save(p.id, doc, longer(this.#trail, tag));
    if (!same()) return false;
    this.sending = false;
    const cells = toCells(doc);
    this.#undo = undoing(diff(this.#base, cells), this.#base);
    this.#base = cells;
    this.#last = patched(this.#last, patch);
    this.#rev = f.rev; this.#trail = f.trail; this.#tag = tag; this.#owed = false;
    this.#store();
    this.#know(f);
    this.#line?.say({ saved: true });
    // Did somebody save between our looking and our saving? Then theirs is what came just before, and ours covers it.
    const before = await drive.before(p.id, f.rev).catch(() => "");
    if (!before || before === rev || !same()) return false;
    const theirs = toCells(await drive.old(p.id, before));
    if (!same()) return false;
    while (!editor.still) { await new Promise((r) => setTimeout(r, 100)); if (!same()) return false; }
    this.#putBack();
    this.#owed = true;
    this.#take(theirs, false);
    this.#tag = ""; this.#undo = new Map();
    this.#store();
    return true;
  }
  /** Everything done here is in Google Drive, or a while has passed. */
  async sent() { editor.flush(); this.#later(0); for (let i = 0; i < 150; i++) { if (!this.#busy && !this.#mine().size && !this.#owed) { this.#say(); return; } if (this.paused) return; await new Promise((r) => setTimeout(r, 100)); } }
  #store() {
    const id = this.#id, r = recent.get(id);
    if (editor.guest || !r?.online || !this.#base.size) return;
    store.keep(`online ${id}`, JSON.stringify({ place: r.online, rev: this.#rev, trail: this.#trail, tag: this.#tag, undo: [...this.#undo], base: [...this.#base] } satisfies Kept)).catch(() => {});
  }
  /** It isn't there any more, or not for them. What is on this device stays, as a project of its own. */
  #lost(f?: File) {
    const p = this.project, id = this.#id;
    this.#clear();
    if (!p) return;
    if (editor.guest) { this.shut = { link: p.link, kind: "gone" }; return; }
    recent.mark(id, { online: undefined, here: true, waits: undefined });
    store.drop(`online ${id}`);
    this.address();
    this.again++;
    editor.say(p.role === 4 ? `This project was ${f ? "put in the bin" : "deleted"} in Google Drive. It's still here, on this device only.` : `${p.owner || "The owner"} stopped sharing this with you. What you had stays here as your own copy.`);
  }

  /** Projects that aren't open: new ones get their file, and what was done to others while away is saved. */
  #all: Promise<void> | null = null;
  sendAll() { if (this.signedIn && !this.older && pass()) this.#all ??= this.#sendAll().finally(() => (this.#all = null)); return this.#all; }
  async #sendAll() {
    let some = false;
    for (const r of recent.list()) {
      if (r.id === this.#id || r.id === this.#making || r.here || (r.online && !r.waits)) continue;
      try {
        const doc = await recent.open(r.id);
        if (!doc) continue;
        const keep = (k: Kept) => store.keep(`online ${r.id}`, JSON.stringify(k));
        if (!r.online) {
          const tag = newTag(), { file, fresh } = await drive.make(r.id, doc, [tag]), was = fresh ? doc : await drive.read(file.id);
          await keep({ place: placeOf(file), rev: file.rev, trail: file.trail, tag: fresh ? tag : "", undo: [], base: [...toCells(was)] });
          recent.mark(r.id, { online: placeOf(file), ...(!fresh && { waits: true }) });
          some = true;
          continue;
        }
        const kept = await keptOf(r.id), f = await drive.look(r.online.pid);
        if (!kept || f.rev !== kept.rev || f.deleted || f.role < 3) continue; // changed elsewhere too: joined when it's opened
        const base: Cells = new Map(kept.base), mine = quiet(diff(usual(base), toCells(slim(doc))), base), next = docFrom(patched(base, mine));
        if (mine.size && next) {
          const tag = newTag(), g = await drive.save(f.id, next, longer(f.trail, tag)), cells = toCells(next);
          await keep({ place: placeOf(g), rev: g.rev, trail: g.trail, tag, undo: [...undoing(diff(base, cells), base)], base: [...cells] });
          // Somebody saved in between. Opening it finds that out from an older `rev`, and joins the two.
          const before = await drive.before(f.id, g.rev).catch(() => "");
          if (before && before !== kept.rev) { await joined(f.id, before, base, cells, g); }
        }
        if (r.id !== this.#id) recent.mark(r.id, { waits: undefined });
        some = true;
      } catch (e) { if (["away", "sign-in", "busy", "full"].includes(kindOf(e))) break; }
    }
    if (some) this.again++;
  }

  // ---- the same thing, changed twice ------------------------------------------------------

  #ask(clashes: Clash[]) {
    const now = toCells(editor.file()), theirs = patched(now, new Map(clashes.flatMap((c) => c.keys.map((k) => [k, this.#base.get(k) ?? null] as const))));
    const mine = editor.file(), other = docFrom(theirs);
    if (other) this.asking = { clashes, mine, theirs: other, cells: theirs };
  }
  /** What was chosen for each, by id. */
  choose(theirs: Set<string>) {
    const a = this.asking;
    if (!a) return;
    const now = toCells(editor.file()), back: Patch = new Map(a.clashes.filter((c) => theirs.has(c.id)).flatMap((c) => c.keys.map((k) => [k, a.cells.get(k) ?? null] as const)).filter(([k, v]) => (now.get(k) ?? null) !== v));
    this.asking = null;
    editor.receive(back, now);
    this.#later(0);
  }

  // ---- people ---------------------------------------------------------------------------------

  #folk: { at: number; list: Promise<Person[]> } | null = null;
  /** Everybody who was let in. Google tells only those who may change it. */
  folk(again = false): Promise<Person[]> {
    const p = this.project;
    if (!p || !this.talks) return Promise.resolve([]);
    if (again || !this.#folk || Date.now() - this.#folk.at > 60_000) this.#folk = { at: Date.now(), list: drive.people(p.id).catch(() => this.#talkers()) };
    return this.#folk.list;
  }
  #talkers(): Person[] { return [...new Map(this.notes.map((n) => [n.userId ?? n.name, { id: n.userId, name: n.name, role: 2 }])).values()]; }
  async invite(email: string, role: number) {
    const p = this.project!;
    await this.sent(); // they should find what is here now
    await drive.invite(p.id, email, role, `Open it in Teqli: ${p.url}`);
    this.#folk = null; this.#later(0);
  }
  async allowed(person: string, role: number) {
    const p = this.project!.id;
    await (role ? drive.roleOf(p, person, role) : drive.letGo(p, person));
    this.#folk = null;
    // Their word no longer counts, and what is said from now on is not for somebody who was taken out.
    if (role < 3) await drive.livePart(p, { [`k.${person}`]: null, ...(!role && { live: newKey() }) }).catch(() => {});
    this.#later(0);
  }
  /** An invited person chooses the file once, and from then on it just opens. From a press only. */
  async chosen(key: string) {
    if (!pass()) await this.connect();
    if (!(await choose(key))) return false;
    if (this.project?.id === key) this.#clear();
    this.#id = "";
    return this.visit(key);
  }

  // ---- comments ---------------------------------------------------------------------------------

  #heardAt = 0;
  async refreshNotes() {
    const p = this.project;
    if (!p || !this.talks || !pass()) return;
    this.#heardAt = Date.now();
    try { const got = await drive.notes(p.id, this.me!.id); if (this.project?.id === p.id && JSON.stringify(got) !== JSON.stringify(this.notes)) this.notes = got; } catch { /* the next time */ }
  }
  async say(body: string, more: { mentions?: string[]; parent?: string; screen?: string; node?: string; x?: number; y?: number }): Promise<string> {
    const p = this.project!.id, id = more.parent ? await drive.answer(p, more.parent, body) : await drive.comment(p, body, { screen: more.screen, node: more.node, x: more.x ?? 0.5, y: more.y ?? 0.5 });
    await this.refreshNotes();
    return id;
  }
  async changeNote(id: string, patch: { body?: string; done?: boolean }) {
    const p = this.project!.id;
    if (patch.body !== undefined) await drive.reword(p, id, patch.body);
    if (patch.done !== undefined) await drive.answer(p, id, "", patch.done ? "resolve" : "reopen");
    await this.refreshNotes();
  }
  async dropNote(id: string) { await drive.unsay(this.project!.id, id); await this.refreshNotes(); }

  // ---- at the same moment --------------------------------------------------------------------------

  /** Whose screen mine goes along with, by the number of their line. */
  following = $state("");
  #line: Line | null = null;
  #lineKey = "";
  #meeting = "";
  #step: InStep | null = null;
  /** What came at once and isn't in Google Drive yet, as far as I know. */
  #ahead = new Map<string, { v: string | null; from: string; at: number }>();
  #left_ = new Map<string, number>(); // when somebody left
  #queue: [string, [string, string | null][]][] = [];
  #where: Here["at"] & { follows?: string } = {};
  #tellAt = 0;
  #beat = 0;

  /** Whoever may change it makes the key, once it is shared, and leaves a signature. Then all who have it open meet. */
  async #meet(f: File) {
    if (this.#open || !this.me || !f.shared || !pass()) return this.#hangUp();
    const me = this.me, key = `${f.id} ${f.live} ${f.role >= 3}`;
    if ((f.live && key === this.#lineKey) || this.#meeting === key) return;
    this.#meeting = key;
    try {
      const mine = f.role >= 3 ? await signer() : null, had = f.signers[me.id] ?? [], part: Record<string, string> = {};
      if (!f.live) { if (f.role < 3) return; part.live = newKey(); }
      if (mine && !had.includes(mine.name)) part[`k.${me.id}`] = [mine.name, ...had].slice(0, 2).join(" "); // two devices each
      if (Object.keys(part).length) f = await drive.livePart(f.id, part);
      if (this.project?.id !== f.id || !f.live) return;
      this.project = f;
      this.#hangUp();
      this.#lineKey = `${f.id} ${f.live} ${f.role >= 3}`;
      this.#line = new Line({
        project: f.id, key: f.live, me: me.id, signer: mine,
        names: (who) => (this.project as File | null)?.signers?.[who] ?? [],
        up: (_, others) => { this.people = []; this.#step = new InStep(toCells(editor.file())); if (others.length) { this.#line!.say({ hi: true, at: this.#whole() }); this.#again(); } this.#listen(); },
        down: () => { const now = Date.now(); for (const p of this.people) this.#left_.set(p.id, now); this.people = []; this.#step = null; this.#queue = []; this.following = ""; },
        came: () => { this.#tell(true); this.#later(100); }, // their signature came just before them
        gone: (id) => { this.#left_.set(`${id}`, Date.now()); this.people = this.people.filter((p) => p.id !== `${id}`); if (this.following === `${id}`) this.follow(""); },
        heard: (from, m, own) => this.#hear(`${from}`, m, own),
        strange: () => { if (Date.now() - this.#tellAt > 3000) { this.#tellAt = Date.now(); this.#later(0); setTimeout(() => this.#line?.say({ hi: true, at: this.#whole() }), 1500); } }, // look who they are, and have it said again
      });
    } catch { /* it comes by Google Drive */ } finally { this.#meeting = ""; }
  }
  #hangUp() {
    this.#line?.close(); this.#line = null; this.#lineKey = ""; this.#step = null; this.#queue = []; this.#ahead.clear(); this.#left_.clear();
    clearTimeout(this.#beat); this.#beat = 0; this.people = []; this.following = "";
  }
  /** What I did that isn't in Google Drive yet, for somebody who just came. */
  #again() {
    if (editor.guest || !this.#step) return;
    const mine = [...this.#mine()].filter(([, v]) => (v?.length ?? 0) < 60_000).slice(0, 2000);
    if (mine.length) this.#step.sent(this.#line!.say({ do: mine }), mine);
  }
  #hear(from: string, m: Said, own: boolean) {
    if (own) { if (m.do) this.#step?.back(m.n); return; }
    if (m.at) {
      const a = m.at as Here["at"] & { name?: string; role?: number; follows?: string }, was = this.people.find((p) => p.id === from), { name, role, follows, ...at } = a, who = { id: from, user: m.u, name: String(name || was?.name || "Somebody").slice(0, 60), role: role ?? was?.role ?? 1, follows, at: { ...was?.at, ...at } };
      this.people = was ? this.people.map((p) => (p === was ? who : p)) : [...this.people, who];
    }
    if (m.hi) { this.#tell(true); this.#again(); }
    if (m.saved && this.project) this.#later(300);
    if (m.do && Array.isArray(m.do)) { this.#queue.push([from, m.do]); this.#hearAll(); }
  }
  /** Not while something is held: it would be pulled out of the hand. */
  #hearAll() {
    if (!this.#queue.length || !this.#step || !editor.still || this.asking) return;
    this.#news();
    const at = Date.now(), first = toCells(editor.file());
    let now = first; const put: Patch = new Map();
    for (const [from, p] of this.#queue.splice(0)) {
      const r = this.#step.take(p, now);
      now = patched(now, r.put);
      for (const [k, v] of r.put) put.set(k, v);
      this.#last = patched(this.#last, r.theirs);
      for (const [k, v] of r.theirs) if ((this.#base.get(k) ?? null) === v) this.#ahead.delete(k); else this.#ahead.set(k, { v, from, at });
    }
    for (const [k, v] of put) if ((first.get(k) ?? null) === v) put.delete(k);
    try { editor.receive(put, first); } catch { this.#later(0); }
  }
  /** Tell the others what changed here since the last time. */
  #news() {
    if (editor.guest || !this.#step || !this.#line?.open || !this.people.length) return;
    const p = this.#step.news(toCells(editor.file()));
    if (p) this.#step.sent(this.#line.say({ do: p }), p);
  }
  /** While others are here: look a few times a second, less often when a project is so big that looking takes long. */
  #listen() {
    clearTimeout(this.#beat);
    const go = () => {
      const t = performance.now();
      if (this.people.length) { if (this.#touched) { this.#touched = false; this.#news(); } this.#hearAll(); }
      this.#beat = window.setTimeout(go, Math.max(100, (performance.now() - t) * 8));
    };
    this.#beat = window.setTimeout(go, 100);
  }
  #touched = false;
  /** Something may have been changed. */
  touch = () => { this.#touched = true; };
  #late(a: { from: string; at: number }) { const gone = this.#left_.get(a.from); return Date.now() - a.at > LATE || (gone !== undefined && Date.now() - Math.max(gone, a.at) > LEFT); }
  /** What somebody else did and never saved is mine to save. So is what my own change stands on. */
  #adopt() {
    if (!this.#ahead.size) return;
    const holder = (k: string) => { const [a, b, c] = k.split("/"); return a === "n" ? `n/${b}/${c}` : /^[bmil]#?$|^n#$/.test(a) ? `b/${b}` : ""; }, stands = new Set<string>();
    for (const k of this.#mine().keys()) { const h = holder(k), b = `b/${k.split("/")[1]}`; for (const x of [h, h && b]) if (x && !this.#base.has(`${x}/id`) && this.#last.has(`${x}/id`)) stands.add(x); }
    const last = new Map(this.#last);
    for (const [k, a] of this.#ahead) {
      const was = this.#base.get(k);
      if (!this.#late(a) && !stands.has(holder(k))) continue;
      this.#ahead.delete(k);
      if (was === undefined) last.delete(k); else last.set(k, was);
    }
    this.#last = last;
  }
  #whole() { return { ...this.#where, name: this.me?.name, role: this.project?.role }; }
  #telling = 0;
  #tell(all = false) {
    if (!this.#line?.open) return;
    if (all) { this.#line.say({ at: this.#whole() }); return; }
    this.#telling ||= window.setTimeout(() => { this.#telling = 0; if (this.people.length) this.#line?.say({ at: this.#whole() }); }, 50);
  }
  /** Where I am, for the others. */
  at(where: Here["at"]) { this.#where = { ...this.#where, ...where }; if (this.people.length) this.#tell(); }
  /** Go along with somebody's screen, or with nobody's. */
  follow(id: string) { this.following = id; this.#where = { ...this.#where, follows: id || undefined }; this.#tell(); }
  /** Whether they go along with mine. */
  followed(p: Here) { return !!p.follows && p.follows === `${this.#line?.id}`; }

  // ---- who changed what ---------------------------------------------------------------------------

  /** Whether the open project has a history in Google Drive that this person may see. */
  told(id: string) { return id === this.#id && this.talks && (this.project?.role ?? 0) >= 3 && !!pass(); }
  /** What I did on this device is kept here already, from `first` on. */
  async sittings(first: number) {
    const p = this.project!, { saves, names } = await drive.saves(p.id);
    return sittings(saves, names).filter((v) => v.name || v.others || v.at < first).map(({ others: _, ...v }) => ({ ...v, tree: `online:${p.id}:${v.id}` }));
  }

  tell = (e: unknown) => editor.say(why(e));
}

const keptOf = async (id: string): Promise<Kept | null> => { const text = await store.get(`online ${id}`).catch(() => null), k = text ? JSON.parse(text) : null; return k?.rev && k.base?.length ? k : null; };
/** Ours covered somebody's save, in a project that isn't open. Both are put together and saved again. */
async function joined(id: string, before: string, base: Cells, mine: Cells, f: File) {
  const theirs = toCells(await drive.old(id, before)), both = docFrom(patched(theirs, rebase(base, diff(base, mine), diff(base, theirs)).mine));
  if (!both) return;
  await drive.save(id, both, longer(f.trail, newTag())); // what is kept here stays one save behind: opening it takes the other's changes in
}

/** Saves that belong together, as one version: until somebody stops for a while, somebody else goes on, or it was given a name. Its last save is how it was. */
const STOP = 15 * 60_000;
export function sittings(saves: Save[], names: Record<string, string>) {
  const out: { id: string; at: number; text: string; count: number; by: string[]; name?: string; others: boolean }[] = [];
  for (const s of saves) {
    const last = out.at(-1), name = names[shortOf(s.id)];
    if (last && !last.name && s.at - last.at < STOP && last.by[0] === s.who) { last.id = s.id; last.at = s.at; if (name) last.name = name; }
    else out.push({ id: s.id, at: s.at, text: "", count: 0, by: [s.who], others: !s.me, ...(name && { name }) });
  }
  return out;
}

export const online = new OnlineState();
cloud.on = (id) => online.told(id);
cloud.list = (first) => online.sittings(first);
cloud.load = (tree) => { const [, pid, ...rev] = tree.split(":"); return drive.old(pid, rev.join(":")); };
cloud.name = async (name, id) => { const p = online.project; if (!p) return; if (!id) await online.sent(); await drive.nameSave(p.id, id ?? online.rev, name); };
around.saved = (id) => online.saved(id);
around.opened = (id) => void online.opened(id);
/** For opening a file that came from elsewhere: the engine agrees first. */
export const checked = parse;
