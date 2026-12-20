// The designs worked on lately, kept on this device only.
import type { Doc } from "./model";
import { store } from "./store";

export interface Recent { id: string; name: string; at: number; alive: boolean }
const LIST = "teqli.recent.designs", NOW = "teqli.editor.id", MOST = 24;
const read = (): Recent[] => { try { return JSON.parse(localStorage.getItem(LIST) ?? "[]"); } catch { return []; } };
const write = (list: Recent[]) => { try { localStorage.setItem(LIST, JSON.stringify(list)); } catch { /* not remembered */ } };
const key = (id: string) => `design ${id}`;

export const recent = {
  list: read,
  /** The one being worked on when the page was last open. */
  now() { try { return localStorage.getItem(NOW) || recent.fresh(); } catch { return recent.fresh(); } },
  fresh() { return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; },
  keep(id: string, doc: Doc) {
    const alive = !!doc.nodes?.some((n) => n.behavior || n.tracks?.length), list = read().filter((r) => r.id !== id);
    list.unshift({ id, name: doc.name || "Untitled", at: Date.now(), alive });
    for (const old of list.splice(MOST)) store.drop(key(old.id));
    write(list);
    try { localStorage.setItem(NOW, id); } catch { /* not remembered */ }
    store.keep(key(id), JSON.stringify(doc)).catch(() => {});
  },
  async open(id: string): Promise<Doc | null> { const text = await store.get(key(id)).catch(() => null); return text ? JSON.parse(text) : null; },
  forget(id: string) { write(read().filter((r) => r.id !== id)); store.drop(key(id)); },
};
