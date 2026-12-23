// The designs worked on lately, kept on this device only.
import type { Doc } from "./model";
import { store } from "./store";
import { forget } from "./versions";

/** `screens` are the names of its screens, when it has more than one. `gone` is when it went in the bin. `from` is the project a copy to try came from. */
export interface Recent { id: string; name: string; from?: { id: string; name: string }; at: number; alive: boolean; pages?: number; screens?: string[]; gone?: number;
  /** Its place in somebody's account. Without one it has no link yet. */
  online?: Place;
  /** The person chose to keep it on this device only. */
  here?: boolean;
  /** Changed while there was no connection: it still has to be sent. */
  waits?: boolean }
export interface Place { pid: string; link: string; role: number; owner: string }
const LIST = "teqli.recent.designs", NOW = "teqli.editor.id";
const read = (): Recent[] => { try { return JSON.parse(localStorage.getItem(LIST) ?? "[]"); } catch { return []; } };
const write = (list: Recent[]) => { try { localStorage.setItem(LIST, JSON.stringify(list)); } catch { /* not remembered */ } };
const key = (id: string) => `design ${id}`;
const mark = (id: string, patch: Partial<Recent>) => write(read().map((r) => (r.id === id ? { ...r, ...patch } : r)));

/** Every project on this device. None is dropped to make room: only the person takes one away. */
export const recent = {
  list: () => read().filter((r) => !r.gone),
  bin: () => read().filter((r) => r.gone).sort((a, b) => b.gone! - a.gone!),
  has: (id: string) => read().some((r) => r.id === id && !r.gone),
  /** The one being worked on when the page was last open. */
  now() { try { return localStorage.getItem(NOW) || recent.fresh(); } catch { return recent.fresh(); } },
  fresh() { return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; },
  mark,
  byPlace: (pid: string) => read().find((r) => r.online?.pid === pid),
  get: (id: string) => read().find((r) => r.id === id),
  keep(id: string, doc: Doc, from = read().find((r) => r.id === id)?.from) {
    const { online, here, waits } = read().find((r) => r.id === id) ?? {};
    const parts = [doc, ...(doc.screens ?? [])], alive = parts.some((p) => p.nodes?.some((n) => n.behavior || n.tracks?.length)), list = read().filter((r) => r.id !== id);
    list.unshift({ id, name: doc.name || "Untitled", at: Date.now(), alive, ...(from && { from }), ...(online && { online }), ...(here && { here }), ...(waits && { waits }), ...(parts.length > 1 && { pages: doc.pages?.length ?? 1, screens: parts.map((p) => p.board.name ?? "") }) });
    write(list);
    try { localStorage.setItem(NOW, id); } catch { /* not remembered */ }
    store.keep(key(id), JSON.stringify(doc)).catch(() => {});
  },
  async open(id: string): Promise<Doc | null> { const text = await store.get(key(id)).catch(() => null); return text ? JSON.parse(text) : null; },
  async rename(id: string, name: string) {
    const doc = await recent.open(id);
    if (!doc) return;
    mark(id, { name, ...(read().find((r) => r.id === id)?.online && { waits: true }) });
    await store.keep(key(id), JSON.stringify({ ...doc, name }));
  },
  async copy(id: string) {
    const doc = await recent.open(id), found = read().find((r) => r.id === id), to = recent.fresh();
    if (!doc || !found) return;
    const { online: _, waits: __, ...was } = found; // a copy is a project of its own, with a link of its own
    const name = `${was.name}, copy`;
    await store.keep(key(to), JSON.stringify({ ...doc, name }));
    write([{ ...was, id: to, name, at: Date.now() }, ...read()]);
  },
  /** The copies to try made of a project. */
  copiesOf: (id: string) => read().filter((r) => !r.gone && r.from?.id === id),
  throwAway(id: string) { mark(id, { gone: Date.now() }); },
  back(id: string) { mark(id, { gone: undefined }); },
  /** For good. */
  forget(id: string) { write(read().filter((r) => r.id !== id)); store.drop(key(id)); store.drop(`online ${id}`); forget(id); },
};
