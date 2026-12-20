// The letters that come with Teqli. A design carries the ones it uses, so it looks the same everywhere.
import INTER_400 from "../../../bindings/render/fonts/Inter-400.ttf?url";
import INTER_600 from "../../../bindings/render/fonts/Inter-600.ttf?url";
import INTER_700 from "../../../bindings/render/fonts/Inter-700.ttf?url";
import HEAD_700 from "../fonts/Bricolage-700.ttf?url";
import BODY_400 from "../fonts/PublicSans-400.ttf?url";
import BODY_600 from "../fonts/PublicSans-600.ttf?url";
import BODY_700 from "../fonts/PublicSans-700.ttf?url";
import type { Doc, Font } from "./model";

export const OURS: Record<string, [number, string][]> = {
  Bricolage: [[700, HEAD_700]], "Public Sans": [[400, BODY_400], [600, BODY_600], [700, BODY_700]], Inter: [[400, INTER_400], [600, INTER_600], [700, INTER_700]],
};
const loading = new Map<string, Promise<Font[]>>();
export function ours(family: string): Promise<Font[]> {
  if (!loading.has(family)) loading.set(family, Promise.all(OURS[family].map(async ([weight, url]) => {
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    let text = "";
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { family, weight, type: "font/ttf", data: btoa(text) };
  })).catch((e) => { loading.delete(family); throw e; }));
  return loading.get(family)!;
}
/** Families these parts use that come with Teqli and aren't in the design yet. */
export function missing(parts: Pick<Doc, "nodes">[], have: Font[] = []): string[] {
  const used = new Set(parts.flatMap((p) => (p.nodes ?? []).filter((n) => n.look.text || n.field).map((n) => n.look.font)));
  return Object.keys(OURS).filter((f) => used.has(f) && !have.some((x) => x.family === f));
}
