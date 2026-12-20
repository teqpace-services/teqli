// Screens drawn as they rest, for wherever one is seen but not worked on. Kept, since a screen that isn't being worked on never changes in place.
import { documentSvg, themed } from "../../../bindings/web/player.js";
import { editor } from "./editor.svelte";
import type { Doc, Rect } from "./model";
import { type Part, type Project, sharedOf } from "./project";

const kept = new WeakMap<Part, { key: string; svg: string }>();
export function still(part: Part): string {
  const { fonts: _, ...shared } = sharedOf(editor.doc), dark = editor.dark, key = dark ? `dark ${JSON.stringify(shared.tokens)}` : "light";
  const was = kept.get(part);
  if (was?.key === key) return was.svg;
  const doc = { ...shared, ...part } as Doc, svg = documentSvg(dark ? themed(doc, "dark") : doc);
  if (part.board.id !== editor.at) kept.set(part, { key, svg });
  return svg;
}

/** One screen of any project as the address of a picture, so nothing in it can mix with what's on the canvas. `crop` shows only a part, in board pixels. */
export function pictureOf(p: Project, id: string, crop?: Rect): string {
  const doc = { ...p.shared, ...p.parts[id] } as Doc, { width, height } = doc.board;
  let svg = documentSvg(editor.dark ? themed(doc, "dark") : doc);
  if (crop) svg = svg.replace(/viewBox="[^"]*"/, `viewBox="${crop.x} ${crop.y} ${crop.width} ${crop.height}"`).replace(/(<svg[^>]*?) width="[^"]*"/, `$1 width="${crop.width}"`).replace(/(<svg[^>]*?) height="[^"]*"/, `$1 height="${crop.height}"`);
  return width && height ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : "";
}
