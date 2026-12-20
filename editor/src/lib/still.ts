// Screens drawn as they rest, for wherever one is seen but not worked on. Kept, since a screen that isn't being worked on never changes in place.
import { documentSvg, themed } from "../../../bindings/web/player.js";
import { editor } from "./editor.svelte";
import type { Doc } from "./model";
import { type Part, sharedOf } from "./project";

const kept = new WeakMap<Part, { key: string; svg: string }>();
export function still(part: Part): string {
  const { fonts: _, ...shared } = sharedOf(editor.doc), dark = editor.dark, key = dark ? `dark ${JSON.stringify(shared.tokens)}` : "light";
  const was = kept.get(part);
  if (was?.key === key) return was.svg;
  const doc = { ...shared, ...part } as Doc, svg = documentSvg(dark ? themed(doc, "dark") : doc);
  if (part.board.id !== editor.at) kept.set(part, { key, svg });
  return svg;
}
