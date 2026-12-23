// Where versions live: on this device, beside the projects. Each is a Git tree, so ten
// versions of a project full of photos keep every photo once.
import { documentSvg } from "../../../bindings/web/player.js";
import { type Change, compare, summary } from "./compare";
import { fromFiles, toFiles } from "./folder";
import { commit, gitFolder, keep, type Objects, open, reach } from "./git";
import type { Doc } from "./model";
import { split } from "./project";

export interface Version {
  id: string; at: number; tree: string;
  /** What changed since the one before, and how many things that was. */
  text: string; count: number;
  /** The name someone gave it. These are never cleared away. */
  name?: string;
  /** Kept by Teqli before something big: "Before the resize". */
  kept?: string;
  /** In a shared project: who made it so. */
  by?: string[];
  /** A small picture of the screen that changed. */
  pic?: string;
}
/** `from` is for a copy to try: the project it came from, and how that was. */
export interface Shelf { list: Version[]; from?: { id: string; name: string; tree: string } }

export const able = typeof indexedDB !== "undefined" && !!globalThis.crypto?.subtle && "CompressionStream" in globalThis;

let door: Promise<IDBDatabase> | null = null;
const db = () => (door ??= new Promise<IDBDatabase>((done, fail) => {
  const r = indexedDB.open("teqli-history", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("objects"); r.result.createObjectStore("lists"); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); door = null; }; r.result.onclose = () => { door = null; }; done(r.result); };
  r.onerror = () => { door = null; fail(r.error); };
}));
async function at<T>(store: "objects" | "lists", mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const d = await db();
  return new Promise<T>((done, fail) => {
    const t = d.transaction(store, mode), r = f(t.objectStore(store));
    t.oncomplete = () => done(r?.result as T);
    t.onerror = t.onabort = () => fail(t.error);
  });
}
const objects: Objects = {
  has: async (id) => (await at("objects", "readonly", (s) => s.getKey(id))) !== undefined,
  get: async (id) => (await at<Uint8Array | undefined>("objects", "readonly", (s) => s.get(id))) ?? null,
  put: (all) => at("objects", "readwrite", (s) => { for (const [id, b] of all) s.put(b, id); }),
};
export const shelf = async (id: string): Promise<Shelf> => (await at<Shelf | undefined>("lists", "readonly", (s) => s.get(id))) ?? { list: [] };
const put = (id: string, x: Shelf) => at("lists", "readwrite", (s) => s.put(x, id));

// One at a time, over every window: nothing is cleared away while something else is being kept.
let queue: Promise<unknown> = Promise.resolve();
function alone<T>(job: () => Promise<T>): Promise<T> {
  const run = () => (navigator.locks ? (navigator.locks.request("teqli-history", job) as Promise<T>) : job());
  const next = queue.then(run, run);
  queue = next.catch(() => {});
  return next;
}

/** The project as it was. `light` leaves the pictures and fonts behind, for when nobody is looking at it. */
export const load = async (tree: string, light = false): Promise<Doc> => fromFiles(await open(objects, tree, light ? (p) => p.endsWith(".json") : undefined));

export async function picture(doc: Doc, screen: string | undefined): Promise<string | undefined> {
  try {
    const { shared, parts, home } = split(doc), one = { ...shared, ...(parts[screen ?? ""] ?? parts[home]) } as Doc, img = new Image(), w = 96;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(documentSvg(one))}`;
    await img.decode();
    const c = document.createElement("canvas"), h = (w * one.board.height) / one.board.width;
    c.width = w; c.height = Math.round(Math.min(h, w * 1.4));
    c.getContext("2d")!.drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/webp", 0.8);
  } catch { return undefined; }
}

const day = (t: number) => new Date(t).setHours(0, 0, 0, 0), DAY = 86_400_000;
/** All of today, then the last of each day, and after a month the last of each week. Named ones, the first and the newest always stay. */
export function thin(list: Version[], now = Date.now()): Version[] {
  const today = day(now), seen = new Set<number>();
  return list.toReversed().filter((v, i) => {
    if (v.name || i === 0 || i === list.length - 1) return true;
    const d = day(v.at);
    if (d >= today) return true;
    const slot = today - d < 31 * DAY ? d : -Math.floor(d / (7 * DAY));
    return !seen.has(slot) && !!seen.add(slot);
  }).reverse();
}

const make = (doc: Doc, tree: string, changes: Change[]) => ({ id: `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), tree, text: summary(changes), count: changes.length });

/** Keep a project as it is now. `start` is how it was when it was opened, for a project with no versions yet. Gives back its shelf. */
export const add = (id: string, doc: Doc, more: { name?: string; kept?: string; text?: string; start?: Doc; startAt?: number } = {}): Promise<Shelf> => alone(async () => {
  const s = await shelf(id), tree = await keep(objects, toFiles(doc));
  let last = s.list.at(-1), before = last && last.tree !== tree ? await load(last.tree) : null;
  if (!last && more.start) {
    const first = await keep(objects, toFiles(more.start));
    s.list.push((last = { ...make(more.start, first, []), at: more.startAt ?? Date.now(), text: "Where this began", count: 0, pic: await picture(more.start, undefined) }));
    before = more.start;
  }
  const label = { ...(more.name && { name: more.name }), ...(more.kept && { kept: more.kept }) };
  if (last?.tree === tree) {
    if (!more.name && !more.kept && !more.text) return s;
    Object.assign(last, label);
  } else {
    const changes = before ? compare(split(before), split(doc)) : [];
    if (last && !changes.length && !more.name && !more.text) return s;
    s.list.push({ ...make(doc, tree, changes), ...(!last && { text: "Where this began" }), ...(more.text && { text: more.text }), ...label, pic: await picture(doc, changes[0]?.screen) });
  }
  const kept = thin(s.list), fewer = kept.length < s.list.length;
  s.list = kept;
  await put(id, s);
  if (fewer) await sweep();
  return s;
});
export const edit = (id: string, f: (s: Shelf) => void): Promise<Shelf> => alone(async () => { const s = await shelf(id); f(s); s.list = thin(s.list); if (s.list.length || s.from) await put(id, s); return s; });
export const startCopy = (id: string, from: Shelf["from"], doc: Doc) => alone(async () => {
  const tree = await keep(objects, toFiles(doc)), s: Shelf = { from, list: [{ ...make(doc, tree, []), text: "The copy was made", pic: await picture(doc, undefined) }] };
  await put(id, s);
});
export const treeOf = (doc: Doc) => alone(() => keep(objects, toFiles(doc)));
export const forget = (id: string) => (able ? alone(async () => { await at("lists", "readwrite", (s) => s.delete(id)); await sweep(); }).catch(() => {}) : Promise.resolve());

/** Clear away what no version is made of any more. Only called by whoever holds the lock. */
async function sweep() {
  const all = await at<Shelf[]>("lists", "readonly", (s) => s.getAll()), used = new Set<string>();
  // If one can't be read, nothing is cleared: better a little space lost than a version.
  try { for (const s of all) for (const t of [...s.list.map((v) => v.tree), ...(s.from ? [s.from.tree] : [])]) await reach(objects, t, used); } catch { return; }
  const gone = (await at<IDBValidKey[]>("objects", "readonly", (s) => s.getAllKeys())).filter((k) => !used.has(String(k)));
  if (gone.length) await at("objects", "readwrite", (s) => { for (const k of gone) s.delete(k); });
}

/** The project as an ordinary Git folder. Each named version is a commit. */
export const asGit = (id: string, doc: Doc) => alone(async () => {
  let head = "";
  const named = (await shelf(id)).list.filter((v) => v.name);
  for (const v of named.length ? named : [{ tree: await keep(objects, toFiles(doc)), name: doc.name || "Untitled", at: Date.now() }]) head = await commit(objects, { tree: v.tree, parents: head ? [head] : [], message: v.name!.replace(/\s+/g, " "), at: v.at });
  return gitFolder(objects, head, toFiles(doc));
});
