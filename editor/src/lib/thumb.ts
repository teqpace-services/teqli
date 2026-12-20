import { documentSvg } from "../../../bindings/web/player.js";
import { settle } from "./compose";
import type { Doc } from "./model";

/** Draws a design's picture when it comes into view, and again when `key` changes. */
export function thumb(img: HTMLImageElement, arg: { key: string; make: () => Promise<Doc | null> }) {
  let seen = false, drawn: string | null = null;
  const draw = async () => {
    if (!seen || drawn === arg.key) return;
    const key = (drawn = arg.key), doc = await arg.make().catch(() => null);
    if (!doc || key !== arg.key) return;
    settle(doc);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(documentSvg(doc))}`;
  };
  const eye = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen = true; draw(); } }, { rootMargin: "300px" });
  eye.observe(img);
  return { update(next: typeof arg) { arg = next; draw(); }, destroy: () => eye.disconnect() };
}
