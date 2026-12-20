// A project as a folder of files, the way Git likes it: what is shared, one file for each
// screen, and pictures and fonts as files of their own. A small change is a small change here too.
import { bytes, type Files, text } from "./git";
import type { Doc } from "./model";
import { join, type Page, type Part, split } from "./project";

const MAIN = "teqli.json";
const KINDS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg", "font/ttf": "ttf", "font/otf": "otf" };
const neat = (v: unknown) => bytes(`${JSON.stringify(v, null, 1)}\n`);
const safe = (id: string) => encodeURIComponent(id).replace(/\./g, "%2E");

// Pictures rarely change and are big, so the last ones stay at hand both ways.
const ROOM = 60_000_000, pairs = new Map<string, Uint8Array>(), asText = new WeakMap<Uint8Array, string>();
let held = 0;
function hold(data: string, b: Uint8Array) {
  if (pairs.delete(data)) held -= b.length;
  asText.set(b, data);
  pairs.set(data, b);
  held += b.length;
  for (const [k, v] of pairs) { if (held <= ROOM || k === data) break; pairs.delete(k); held -= v.length; }
  return b;
}
function toText(b: Uint8Array): string {
  let s = asText.get(b);
  if (s === undefined) {
    s = "";
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    hold((s = btoa(s)), b);
  }
  return s;
}
function toBytes(data: string): Uint8Array | null {
  const was = pairs.get(data);
  if (was) return was;
  try {
    const b = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    return toText(b) === data ? b : null;
  } catch { return null; } // not written the usual way: it stays in the main file, as it is
}

export function toFiles(doc: Doc): Files {
  const { shared, pages, parts, home } = split(doc), { assets, fonts, ...rest } = shared, out: Files = {};
  const away = <T extends { data: string; type?: string }>(x: T, path: string) => {
    const b = toBytes(x.data), file = `${path}.${KINDS[x.type ?? ""] ?? "bin"}`;
    if (!b) return x;
    out[file] = b;
    const { data: _, ...about } = x;
    return { ...about, file };
  };
  out[MAIN] = neat({
    ...rest, home, pages,
    ...(assets && { assets: Object.fromEntries(Object.entries(assets).map(([id, a]) => [id, away(a, `media/${safe(id)}`)])) }),
    ...(fonts && { fonts: fonts.map((f, i) => away(f, `fonts/${safe(f.family)}-${f.weight ?? 400}${fonts.findIndex((x) => x.family === f.family && x.weight === f.weight) === i ? "" : `-${i}`}`)) }),
  });
  for (const [id, part] of Object.entries(parts)) out[`screens/${safe(id)}.json`] = neat(part);
  return out;
}

export function fromFiles(files: Files): Doc {
  const { home, pages, assets, fonts, ...shared } = JSON.parse(text(files[MAIN])) as Record<string, any>;
  const back = (x: any) => {
    if (!x.file) return x;
    const { file, ...about } = x;
    return { ...about, data: files[file] ? toText(files[file]) : "" };
  };
  const parts: Record<string, Part> = {};
  for (const id of (pages as Page[]).flatMap((p) => p.screens)) parts[id] = JSON.parse(text(files[`screens/${safe(id)}.json`]));
  return join({
    shared: { ...shared, ...(assets && { assets: Object.fromEntries(Object.entries(assets).map(([id, a]) => [id, back(a)])) }), ...(fonts && { fonts: fonts.map(back) }) } as any,
    pages, parts, home,
  });
}
