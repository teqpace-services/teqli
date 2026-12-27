// Comments for Claude, beside a chat: press anything on the design, say what should change, and send it.
import { type Ask, message } from "./ask-words";
import { editor } from "./editor.svelte";
import { boxOf, find, uid, union } from "./model";

class Asks {
  /** The next press on the design leaves a comment. */
  on = $state(false);
  /** The one being written. */
  open = $state<Ask | null>(null);
  /** Written, not sent yet. */
  waiting = $state<Ask[]>([]);
  sending = $state(false);
  #key = "";

  /** Comments not sent yet are still there when the design is opened again. */
  start(design: string) {
    this.#key = `teqli.asks.${design}`;
    try { this.waiting = (JSON.parse(localStorage.getItem(this.#key) ?? "[]") as Ask[]).filter((a) => editor.part(a.screen)); } catch { /* none */ }
  }
  #save() { try { if (this.waiting.length) localStorage.setItem(this.#key, JSON.stringify(this.waiting)); else localStorage.removeItem(this.#key); } catch { /* just not remembered */ } }

  turn() { if (this.on) return this.stop(); editor.tool = "select"; editor.points = ""; editor.select([]); this.on = true; }
  stop() { this.keep(); this.on = false; }
  /** A press on the design: on a layer, or on a place where nothing is. */
  put(hit: string | undefined, x: number, y: number) {
    this.keep();
    const n = find(editor.doc, hit), whole = n?.part;
    this.open = { id: uid("a"), screen: editor.at, nodes: n ? [whole ?? n.id] : [], ...(whole && { piece: n!.id }), x, y, words: "" };
  }
  /** About what is picked. */
  picked() {
    const b = union(editor.selected.map(boxOf));
    if (!b) return;
    this.keep();
    this.open = { id: uid("a"), screen: editor.at, nodes: [...editor.selection], x: b.x + b.width / 2, y: b.y + b.height / 2, words: "" };
  }
  /** What was typed is never lost: it waits to be sent. Without words, it goes. */
  keep() {
    const a = this.open;
    this.open = null;
    if (!a) return;
    const words = a.words.trim(), rest = this.waiting.filter((w) => w.id !== a.id), at = this.waiting.findIndex((w) => w.id === a.id);
    this.waiting = !words ? rest : at < 0 ? [...rest, { ...a, words }] : this.waiting.map((w) => (w.id === a.id ? { ...a, words } : w));
    this.#save();
  }
  edit(a: Ask) { this.keep(); this.open = { ...a }; }
  drop(ids: string[]) { if (this.open && ids.includes(this.open.id)) this.open = null; this.waiting = this.waiting.filter((w) => !ids.includes(w.id)); this.#save(); }
  message(design: string, list: Ask[]) { return message(design, list, (id) => editor.part(id), editor.many); }
}
export const asks = new Asks();
