// What a style puts on a design when asked: its way of moving, and its logo.
import { ALIVE, enliven } from "./alive";
import { outermost } from "./compose";
import { type Asset, type Doc, type Style, uid } from "./model";

/** Give a design the style's way of moving. What lives already keeps its own. */
export function giveMoves(doc: Doc, s: Style) {
  const life = ALIVE.find((a) => a.id === s.moves.rest), enter = ALIVE.find((a) => a.id === (s.moves.arrive ?? { still: "", bouncy: "bounce-in", gentle: "fade-in" }[s.moves.way])), still = (id: string) => { const n = doc.nodes!.find((x) => x.id === id)!; return !n.behavior && !n.tracks?.length && !n.element; };
  const tops = outermost(doc, (doc.nodes ?? []).map((n) => n.id)).filter((n) => !n.rig && still(n.id)), { width, height } = doc.board;
  // A layer that fills the board is its background: it stays put.
  const moving = tops.filter((n) => n.look.width < width * 0.95 || n.look.height < height * 0.95).map((n) => n.id);
  const buttons = (doc.nodes ?? []).filter((n) => n.type === "rect" && n.look.text && still(n.id)).map((n) => n.id);
  if (enter) moving.filter((id) => !life || !buttons.includes(id)).forEach((id, i, all) => enliven(doc, id, enter, i * Math.min(1, 12 / all.length)));
  if (life) for (const id of buttons) enliven(doc, id, life);
}

export function addLogo(doc: Doc, logo: Asset): string {
  const asset = uid("img"), id = uid(), { width: w, height: h } = doc.board;
  const k = Math.min((w * 0.22) / (logo.width || 1), (h * 0.14) / (logo.height || 1)), lw = (logo.width ?? 1) * k, lh = (logo.height ?? 1) * k, m = Math.min(w, h) * 0.05;
  doc.assets = { ...doc.assets, [asset]: logo };
  doc.nodes = [...(doc.nodes ?? []), { id, type: "image", name: "Logo", look: { x: Math.round(w - m - lw / 2), y: Math.round(m + lh / 2), width: Math.round(lw), height: Math.round(lh), image: asset, fit: "contain" } }];
  return id;
}
