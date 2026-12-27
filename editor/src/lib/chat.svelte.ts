// A design open beside a chat with Claude. It lives in a file on the person's computer, which Claude changes too: what is
// done here is put in that file, and what Claude did there comes in here, value by value, the way two people's work joins.
import { asks } from "./asks.svelte";
import { type Cells, diff, type Patch, patched, quiet, rebase, toCells } from "./cells";
import { allows, beforeLeaving, claude, type Host, meet, onHost, sayInChat, tellClaude, tool } from "./claude";
import { around, editor } from "./editor.svelte";
import { dress } from "./look";
import { find, type Doc } from "./model";

/** Looks for what Claude did this often, and saves this long after a change. */
const OFTEN = 1500, SOON = 250;
/** Claude may drop a message that is too long, so big ones go in parts. */
const PART = 90_000;

class Chat {
  readonly on = claude;
  ready = $state(false);
  /** Why it couldn't be opened. */
  failed = $state("");
  host = $state.raw<Host>({});
  state = $state<"Saved" | "Saving…" | "Not saved">("Saved");
  /** Goes up when Claude changed something. */
  came = $state(0);
  file = "";
  /** Its short link, when it is in the person's Google Drive and not a file here. */
  link = "";
  /** For telling the person where it is. */
  get place() { return this.link ? "your Google Drive" : this.file.split("/").at(-1) ?? ""; }
  #often = OFTEN;
  #version = "";
  #base: Cells = new Map();
  #last: Cells = new Map();
  #dirty = false;
  #busy: Promise<void> | null = null;
  #timer = 0;
  #told = "";
  #byHand = false;

  /** In the conversation, not beside it: a picture and a button. */
  get small() { return this.host.displayMode !== "fullscreen" && !!this.host.availableDisplayModes?.includes("fullscreen"); }

  async start() {
    try {
      onHost((h) => { this.host = h; if (h.theme) dress(h.theme); });
      const { file, key, link, often } = await meet() as { file: string; key: string; link?: string; often?: number };
      this.file = file; this.link = link ?? ""; this.#often = Math.max(often ?? OFTEN, OFTEN);
      const got = await this.#read();
      await editor.open(JSON.stringify(got.doc), key);
      editor.begin();
      this.#version = got.version; this.#base = toCells(got.doc); this.#last = toCells(editor.file());
      around.saved = () => { this.#dirty = true; this.#later(SOON); };
      around.opened = undefined;
      beforeLeaving(() => { asks.keep(); return this.now(); });
      asks.start(this.link || this.file);
      this.ready = true;
      $effect.root(() => { $effect(() => { const text = this.#picked(); const t = setTimeout(() => this.#tell(text), 500); return () => clearTimeout(t); }); });
      document.addEventListener("visibilitychange", () => { if (!document.hidden) this.#later(0); });
      this.#later(this.#often);
    } catch (e) { this.failed = e instanceof Error ? e.message : String(e); }
  }

  /** Put everything done here in the file. */
  async now() { editor.flush(); this.#dirty = true; await this.#busy; await this.#sync(); }

  /** Everything done here is in the file, so Claude starts from what the person sees. */
  async #settled() {
    for (let tries = 0; tries < 20; tries++) { await this.now(); if (!this.#dirty && this.state === "Saved") return true; await new Promise((r) => setTimeout(r, 250)); }
    return false;
  }
  /** Sends the comments that are waiting into the chat. They stay here until the chat has them. */
  async send() {
    const list = [...asks.waiting];
    if (!list.length || asks.sending) return;
    asks.sending = true;
    const text = asks.message(this.link || this.file, list);
    try {
      if (!(await this.#settled())) return editor.say("Not sent yet: your last changes aren't saved. Try again in a moment.");
      this.#tell(this.#picked()); // so they aren't given to Claude twice
      await sayInChat(text);
      asks.drop(list.map((a) => a.id));
      editor.say("Sent to Claude. The changes will show here.");
    } catch {
      editor.say(`This chat didn't take ${list.length > 1 ? "them" : "it"}. ${allows("updateModelContext") ? "Write “do my comments” to Claude instead." : "Copy it into the chat instead."}`, { name: "Copy", run: () => { navigator.clipboard?.writeText(text).catch(() => {}); } });
    } finally { asks.sending = false; }
  }

  #later(ms: number) { clearTimeout(this.#timer); this.#timer = window.setTimeout(() => this.#sync(), ms); }
  #mine(): Patch { return quiet(diff(this.#last, toCells(editor.file())), this.#last); }
  #sync() { return (this.#busy ??= this.#both().finally(() => { this.#busy = null; })); }

  async #both() {
    let next = document.hidden ? this.#often * 10 : this.#often;
    try {
      if (!editor.still) { next = 200; return; }
      const { version } = await tool("teqli_panel_read", { path: this.file, part: -1 });
      if (version !== this.#version) {
        const got = await this.#read();
        if (!editor.still) { next = 200; return; }
        this.#take(toCells(got.doc));
        this.#version = got.version;
      }
      // Letters are added to a design by just opening it. That alone is no reason to write to somebody's file.
      const patch = this.#dirty && (editor.canUndo || editor.canRedo) ? this.#mine() : new Map<string, string | null>();
      this.#dirty = false;
      if (patch.size) {
        this.state = "Saving…";
        const version = await this.#send(patch).catch((e) => { this.#dirty = true; throw e; });
        if (!version) { this.#dirty = true; next = 0; return; } // Claude was just before us: take that in first
        this.#base = patched(this.#base, patch); this.#last = patched(this.#last, patch); this.#version = version;
        this.#byHand = true;
      }
      this.state = "Saved";
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      if (this.state !== "Not saved") editor.say(`This isn't saved yet: ${why}`);
      this.state = "Not saved"; next = 4000;
    } finally { this.#later(this.#dirty ? Math.min(next, OFTEN) : next); }
  }

  /** What Claude did. Where both changed the same thing, the person's own stays. */
  #take(all: Cells) {
    const theirs = diff(this.#base, all);
    if (!theirs.size) return;
    const now = toCells(editor.file()), r = rebase(this.#base, quiet(diff(this.#last, now), this.#last), theirs), was = this.#base;
    editor.receive(diff(now, patched(patched(this.#last, theirs), r.mine)), was);
    this.#base = all;
    this.#last = r.mine.size ? patched(this.#last, theirs) : toCells(editor.file());
    if (r.mine.size) this.#dirty = true;
    this.came++;
  }

  async #read(): Promise<{ doc: Doc; version: string }> {
    for (let tries = 0; tries < 4; tries++) {
      const first = await tool("teqli_panel_read", { path: this.file, part: 0 });
      let text: string = first.text, same = true;
      for (let part = 1; same && part < first.parts; part++) { const r = await tool("teqli_panel_read", { path: this.file, part }); same = r.version === first.version; text += r.text; }
      if (same) return { doc: JSON.parse(text), version: first.version };
    }
    throw new Error("The design keeps changing. Try again in a moment.");
  }
  /** The file's new version, or nothing when it had been changed meanwhile. */
  async #send(patch: Patch): Promise<string> {
    const text = JSON.stringify([...patch]), parts = Math.ceil(text.length / PART), id = Math.random().toString(36).slice(2);
    let r: { version?: string } = {};
    for (let part = 0; part < parts; part++) r = await tool("teqli_panel_save", { path: this.file, base: this.#version, id, part, parts, text: text.slice(part * PART, (part + 1) * PART) });
    return r.version ?? "";
  }

  /** So that "make this bigger" means what is picked. */
  #picked() {
    const names = editor.selection.slice(0, 8).map((id) => { const n = find(editor.doc, id); return `${JSON.stringify(n?.name ?? id)} (id ${id})`; });
    void this.state;
    return `The design ${this.link || this.file} is open in the Teqli editor beside this chat${editor.many ? `, at the screen ${JSON.stringify(editor.nameOf(editor.at))} (id ${editor.at})` : ""}. ${names.length ? `The person has picked: ${names.join(", ")}.` : "Nothing is picked."}${this.#byHand ? " They have changed it by hand, so read it with teqli_read before changing it." : ""} Changes made with teqli_edit show there within seconds.${asks.waiting.length && !asks.sending ? `\n\nThe person has written comments they haven't sent. Leave them alone unless they ask for them to be done. ${asks.message(this.link || this.file, asks.waiting)}` : ""}`;
  }
  #tell(text: string) { if (text !== this.#told && allows("updateModelContext")) { this.#told = text; tellClaude(text); } }
}
export const chat = new Chat();
