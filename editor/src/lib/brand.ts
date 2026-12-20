// A brand kit: colours, a font and logos that stay on this computer and can be put on any design.
import { ALIVE, enliven } from "./alive";
import { outermost } from "./compose";
import { contrast } from "./looks";
import { type Asset, type Doc, type Font, readableOn, type Token, uid } from "./model";
import { store } from "./store";
import { ROLES } from "./templates";

export interface Brand { name: string; main: string; accent: string; paper: string; ink: string; font?: Font[]; logos: Asset[]; /** How its buttons live and how things arrive: ids from alive.ts. */ life?: string; enter?: string }
const KEY = "teqli.brand";
export const START: Brand = { name: "My brand", main: "#BC2229", accent: "#011B33", paper: "#FFFFFF", ink: "#011B33", logos: [] };

export async function loadBrand(): Promise<Brand> {
  try { return { ...START, ...JSON.parse((await store.load(KEY)) ?? "{}") }; } catch { return { ...START }; }
}
export const saveBrand = (b: Brand) => store.save(KEY, JSON.stringify(b));

const mix = (a: string, b: string, t: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

/** The shared colours a brand gives a design. Text colours are chosen so they can be read. */
export function brandColours(b: Pick<Brand, "main" | "accent" | "paper" | "ink">): Record<string, string> {
  const ink = contrast(b.ink, b.paper) >= 4.5 ? b.ink : readableOn(b.paper);
  return { paper: b.paper, ink, main: b.main, onMain: readableOn(b.main), accent: b.accent, onAccent: readableOn(b.accent), soft: mix(b.paper, b.main, 0.14) };
}

/** Put a brand on a design. One made from a template changes colour everywhere; any other gets the colours to use. */
export function applyBrand(doc: Doc, b: Brand) {
  const colours = brandColours(b), tokens: Token[] = (doc.tokens ?? []).map((t) => ({ ...t }));
  for (const [id, name] of ROLES) {
    const t = tokens.find((x) => x.id === id);
    if (t) { t.value = colours[id]; delete t.dark; } else tokens.push({ id, name, type: "color", value: colours[id] });
  }
  doc.tokens = tokens;
  if (b.font?.length) {
    const family = b.font[0].family;
    doc.fonts = [...(doc.fonts ?? []).filter((f) => f.family !== family), ...b.font];
    for (const n of doc.nodes ?? []) if (n.look.text) n.look.font = family;
  }
}

/** Give a design the brand's way of moving. What lives already keeps its own. */
export function applyMoves(doc: Doc, b: Brand) {
  const life = ALIVE.find((a) => a.id === b.life), enter = ALIVE.find((a) => a.id === b.enter), still = (id: string) => { const n = doc.nodes!.find((x) => x.id === id)!; return !n.behavior && !n.tracks?.length; };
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
