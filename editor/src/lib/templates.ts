// Templates are drawn by code: a layout, a set of colours and some words make a
// design, so each one fits every size. Their colours and fonts are shared
// values, which is what the brand kit changes.
import { breakLines, settle, widthOf } from "./compose";
import { clone, type Doc, FORMAT_VERSION, type Look, readableOn, type TeqNode, type Token, uid } from "./model";
import { contrast } from "./looks";
import { fromBoard } from "./paths";
import { makeIcon } from "./teqons";

// ---- sizes ---------------------------------------------------------------------

export const SIZES = {
  square: ["Square post", 1080, 1080, "graphic"], portrait: ["Portrait post", 1080, 1350, "graphic"],
  story: ["Story or status", 1080, 1920, "graphic"], wide: ["Wide banner", 1600, 900, "graphic"],
  flyer: ["Flyer, A5", 1240, 1754, "print"], card: ["Business card", 1063, 591, "print"],
  badge: ["Name badge", 850, 1200, "print"], certificate: ["Certificate, A4", 1754, 1240, "print"],
  rollup: ["Roll-up banner", 1000, 2350, "print"],
} as const satisfies Record<string, readonly [string, number, number, string]>;
export type Size = keyof typeof SIZES;
/** How wide the printed ones are, in millimetres. */
export const PRINT_WIDTH: Partial<Record<Size, number>> = { flyer: 148, card: 90, badge: 85, certificate: 297, rollup: 850 };

// ---- colours -------------------------------------------------------------------

type Role = "paper" | "ink" | "main" | "onMain" | "accent" | "onAccent" | "soft";
export const ROLES: [Role, string][] = [["paper", "Page"], ["ink", "Text"], ["main", "Main"], ["onMain", "Text on main"], ["accent", "Accent"], ["onAccent", "Text on accent"], ["soft", "Soft"]];
const palette = (paper: string, ink: string, main: string, accent: string, soft: string) =>
  ({ paper, ink, main, accent, soft, onMain: readableOn(main), onAccent: readableOn(accent) }) as Record<Role, string>;
export const PALETTES = {
  teqpace: palette("#FFFFFF", "#011B33", "#BC2229", "#011B33", "#F3E9E4"),
  navy: palette("#011B33", "#FFFFFF", "#BC2229", "#FFC857", "#0D2F50"),
  forest: palette("#F5F1E6", "#12352A", "#1F6B4F", "#E9A23B", "#DDE6D5"),
  sun: palette("#FFD23F", "#2B1A12", "#E4572E", "#2B1A12", "#FFE38A"),
  berry: palette("#FFF4F1", "#3D0B2E", "#A3195B", "#FF8A5B", "#FADCE0"),
  ocean: palette("#EAF6F6", "#06303A", "#0B7A89", "#FF6B4A", "#CBE7E8"),
  royal: palette("#2A1458", "#FFFFFF", "#7B4DFF", "#FFD36E", "#3C2178"),
  clay: palette("#F7EDE2", "#4A2419", "#B5532F", "#2F5D50", "#EBD5C1"),
  night: palette("#0F1115", "#F4F1EA", "#F4F1EA", "#E6B54A", "#20242C"),
  mint: palette("#DFF5E8", "#0C2B22", "#0C2B22", "#FF5D5D", "#BFE9D0"),
  sky: palette("#FFFFFF", "#0B2A5B", "#2463EB", "#FFB703", "#E3EDFF"),
  gold: palette("#FBF6EA", "#33270F", "#8A6A1F", "#33270F", "#EFE3C4"),
};
export type Palette = keyof typeof PALETTES;

// ---- what a template says ---------------------------------------------------------

export interface Words {
  over?: string; title: string; sub?: string; icon?: string; big?: string; unit?: string; button?: string; foot?: string; by?: string;
  /** An icon and a line, or for a price list a name and a price. */
  rows?: [string, string][];
}
export interface Template { id: string; name: string; category: string; size: Size; layout: Layout; palette: Palette; words: Words }

// ---- drawing ------------------------------------------------------------------------

type Side = "left" | "center" | "right";
interface TextOptions { size: number; weight?: number; color?: Role; align?: Side; lh?: number; spacing?: number; lines?: number; name?: string; curve?: number; opacity?: number; caps?: boolean }

class Sheet {
  nodes: TeqNode[] = [];
  u: number;
  /** The colour for small headings: the main one, if it can be read on the page. */
  hi: Role;
  /** How much a stack was too tall for its space. */
  over = 0;
  #named: Record<string, number> = {};
  private icons: Promise<void>[] = [];
  constructor(public w: number, public h: number, public p: Record<Role, string>, shrink = 1) {
    // Tall sheets are read from further away, or fill a phone: everything on them is larger.
    this.u = (Math.min(w, h, 1240) / 1080) * Math.min(1.4, Math.max(1, (h / w) ** 0.6)) * shrink;
    const reads = (r: Role) => contrast(p[r], p.paper) >= 3 && contrast(p[r], p.soft) >= 2.8;
    this.hi = reads("main") ? "main" : reads("accent") ? "accent" : "ink";
  }

  private add(type: TeqNode["type"], name: string, look: Partial<Look>, tokens: Record<string, Role> = {}): TeqNode {
    for (const [k, role] of Object.entries(tokens)) (look as Record<string, unknown>)[k] = this.p[role];
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_"), nth = (this.#named[slug] = (this.#named[slug] ?? 0) + 1);
    // The same part has the same id at every size, so a design can be drawn again around what was changed.
    const n: TeqNode = { id: nth > 1 ? `${slug}_${nth}` : slug, type, name, look: look as Look, ...(Object.keys(tokens).length ? { tokens } : {}) };
    for (const k of ["x", "y", "width", "height"] as const) n.look[k] = Math.round(n.look[k] * 10) / 10;
    this.nodes.push(n);
    return n;
  }
  rect(x: number, y: number, w: number, h: number, fill: Role, o: Partial<Look> = {}, name = "Panel") {
    return this.add("rect", name, { x: x + w / 2, y: y + h / 2, width: w, height: h, ...o }, { fill });
  }
  box(x: number, y: number, w: number, h: number, stroke: Role, width: number, r = 0) {
    return this.add("rect", "Border", { x: x + w / 2, y: y + h / 2, width: w, height: h, strokeWidth: width, cornerRadius: r }, { stroke });
  }
  oval(cx: number, cy: number, w: number, h: number, fill: Role, o: Partial<Look> = {}, name = "Circle") {
    return this.add("ellipse", name, { x: cx, y: cy, width: w, height: h, ...o }, { fill });
  }
  ring(cx: number, cy: number, d: number, stroke: Role, width: number, o: Partial<Look> = {}) {
    return this.add("ellipse", "Ring", { x: cx, y: cy, width: d, height: d, strokeWidth: width, ...o }, { stroke });
  }
  path(d: string, fill: Role, name: string, o: Partial<Look> = {}) { return this.add("path", name, { ...fromBoard(d), ...o }, { fill }); }
  line(x: number, y: number, w: number, h: number, fill: Role = "accent") { return this.rect(x, y, w, h, fill, { cornerRadius: Math.min(w, h) / 2 }, "Line"); }
  photo(x: number, y: number, w: number, h: number, r = 0) {
    return this.add("image", "Your picture", { x: x + w / 2, y: y + h / 2, width: w, height: h, cornerRadius: r, fit: "cover" });
  }
  icon(name: string, cx: number, cy: number, size: number, fill: Role, accent: Role = "accent", style = "duo") {
    const n = this.add("teqon", name, { x: cx, y: cy, width: size, height: size }, { fill, stroke: accent });
    this.icons.push(makeIcon(name, { style, fill: n.look.fill!, stroke: n.look.stroke! }).then((i) => { n.look.icon = i; }));
    return n;
  }
  rule(x: number, y: number, w: number, h: number) { this.rect(x, y, w, h, "soft", {}, "Rule"); }
  ready() { return Promise.all(this.icons); }

  /** The size text will have: smaller when a word is too wide or there are too many lines. */
  fit(text: string, w: number, o: TextOptions) {
    let size = o.size;
    const lh = o.lh ?? 1.2;
    for (let i = 0; i < 40; i++) {
      const look = { width: w, fontSize: size, fontWeight: o.weight ?? 400, letterSpacing: o.spacing } as Look;
      const wide = (t: string) => widthOf(t, look) + t.length * (o.spacing ?? 0);
      const lines = breakLines(text, look);
      if (Math.max(...lines.map(wide)) <= w * 1.001 && lines.length <= (o.lines ?? 99)) return { size, lines, height: Math.ceil(lines.length * size * lh) };
      size *= 0.95;
    }
    return { size, lines: [text], height: Math.ceil(size * lh) };
  }
  /** Text in a box `w` wide whose top is y. Returns where it ends. */
  text(text: string, x: number, y: number, w: number, o: TextOptions): number {
    if (o.caps) text = text.toUpperCase();
    const f = this.fit(text, w, o), align = o.align ?? "left", size = Math.round(f.size * 10) / 10;
    this.add("text", o.name ?? "Text", {
      x: x + w / 2, y: y + f.height / 2, width: w, height: f.height, text, fontSize: size, fontWeight: o.weight ?? 400, lineHeight: o.lh ?? 1.2, wrap: true, lines: f.lines,
      ...(align === "center" ? {} : { align }), ...(o.spacing ? { letterSpacing: o.spacing } : {}), ...(o.opacity ? { opacity: o.opacity } : {}),
    }, { textColor: o.color ?? "ink" });
    return y + f.height;
  }
  pill(text: string, x: number, y: number, o: { size: number; fill: Role; color: Role; align?: Side; name?: string }): number {
    const w = widthOf(text, { fontSize: o.size, fontWeight: 700 }) + o.size * 2.6, h = o.size * 2.5;
    const left = o.align === "center" ? x - w / 2 : o.align === "right" ? x - w : x;
    const n = this.rect(left, y, w, h, o.fill, { cornerRadius: h / 2, text, fontSize: o.size, fontWeight: 700 }, o.name ?? "Button");
    n.look.textColor = this.p[o.color]; n.tokens!.textColor = o.color;
    return y + h;
  }

  /** Blocks one under the other, placed as a whole at the top, middle or bottom of a space. */
  stack(y0: number, y1: number, blocks: { h: number; gap?: number; draw: (y: number) => void }[], at: "top" | "middle" | "bottom" = "middle") {
    const total = blocks.reduce((s, b, i) => s + b.h + (i ? b.gap ?? 0 : 0), 0);
    this.over = Math.max(this.over, total - (y1 - y0));
    let y = at === "top" ? y0 : at === "bottom" ? y1 - total : y0 + (y1 - y0 - total) / 2;
    blocks.forEach((b, i) => { if (i) y += b.gap ?? 0; b.draw(y); y += b.h; });
    return y;
  }
  words(text: string | undefined, x: number, w: number, o: TextOptions, gap = 0) {
    if (!text) return [];
    const t = o.caps ? text.toUpperCase() : text;
    return [{ h: this.fit(t, w, o).height, gap, draw: (y: number) => void this.text(text, x, y, w, o) }];
  }
  rows(rows: [string, string][] | undefined, x: number, w: number, o: { size: number; color?: Role; accent?: Role; align?: Side }, gap = 0) {
    const step = o.size * 1.95, indent = o.size * 1.9;
    return (rows ?? []).map(([icon, text], i) => {
      const f = this.fit(text, w - indent, { size: o.size, lines: 2 });
      return {
        h: Math.max(step, f.height), gap: i ? 0 : gap,
        draw: (y: number) => {
          const tw = o.align === "center" ? Math.min(w - indent, Math.max(...f.lines.map((l) => widthOf(l, { fontSize: f.size }))) + 4) : w - indent;
          const left = o.align === "center" ? x + (w - tw - indent) / 2 : x, mid = y + Math.max(step, f.height) / 2;
          this.icon(icon, left + o.size * 0.65, mid, o.size * 1.35, o.color ?? "ink", o.accent ?? "accent", "line");
          this.text(text, left + indent, mid - f.height / 2, tw, { size: o.size, color: o.color, lines: 2, name: "Detail" });
        },
      };
    });
  }
}

// ---- outlines for decoration ------------------------------------------------------------

const K = 0.5523;
const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}C${cx - r} ${cy - r * K} ${cx - r * K} ${cy - r} ${cx} ${cy - r}C${cx + r * K} ${cy - r} ${cx + r} ${cy - r * K} ${cx + r} ${cy}C${cx + r} ${cy + r * K} ${cx + r * K} ${cy + r} ${cx} ${cy + r}C${cx - r * K} ${cy + r} ${cx - r} ${cy + r * K} ${cx - r} ${cy}Z`;
const rays = (cx: number, cy: number, r: number, n: number) => {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = a + Math.PI / n;
    d += `M${cx} ${cy}L${cx + Math.cos(a) * r} ${cy + Math.sin(a) * r}L${cx + Math.cos(b) * r} ${cy + Math.sin(b) * r}Z`;
  }
  return d;
};
/** Rays that stop at the edges of the sheet. */
const raysIn = (s: Sheet, cx: number, cy: number, n: number) => {
  const edge = (t: number): [number, number] => {
    const c = Math.cos(t), q = Math.sin(t);
    const k = Math.min(c > 0 ? (s.w - cx) / c : c < 0 ? -cx / c : Infinity, q > 0 ? (s.h - cy) / q : q < 0 ? -cy / q : Infinity);
    return [cx + c * k, cy + q * k];
  };
  const corners = [[0, 0], [s.w, 0], [s.w, s.h], [0, s.h]].map(([x, y]) => ({ x, y, t: (Math.atan2(y - cy, x - cx) + Math.PI * 2) % (Math.PI * 2) }));
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = a + Math.PI / n, between = corners.filter((c) => c.t > a && c.t < b).sort((p, q) => p.t - q.t);
    d += `M${cx} ${cy}L${edge(a).join(" ")}${between.map((c) => `L${c.x} ${c.y}`).join("")}L${edge(b).join(" ")}Z`;
  }
  return d;
};
const scallop = (cx: number, cy: number, r: number, n = 16, depth = 0.09) => {
  const at = (i: number, k: number) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]; };
  let d = `M${at(0, 1 - depth).join(" ")}`;
  for (let i = 0; i < n; i++) d += `C${at(i + 0.2, 1 + depth * 0.9).join(" ")} ${at(i + 0.8, 1 + depth * 0.9).join(" ")} ${at(i + 1, 1 - depth).join(" ")}`;
  return `${d}Z`;
};
const dots = (x: number, y: number, cols: number, rows: number, gap: number, r: number) => {
  let d = "";
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) d += circle(x + i * gap, y + j * gap, r);
  return d;
};
const arch = (x: number, y: number, w: number, h: number) => { const r = w / 2; return `M${x} ${y + h}L${x} ${y + r}C${x} ${y + r - r * K} ${x + r - r * K} ${y} ${x + r} ${y}C${x + r + r * K} ${y} ${x + w} ${y + r - r * K} ${x + w} ${y + r}L${x + w} ${y + h}Z`; };
const wave = (w: number, h: number, y: number, rise: number) => `M0 ${y}C${w * 0.25} ${y - rise} ${w * 0.4} ${y + rise} ${w * 0.62} ${y}C${w * 0.8} ${y - rise * 0.8} ${w * 0.92} ${y - rise * 0.2} ${w} ${y - rise * 0.5}L${w} ${h}L0 ${h}Z`;
const poly = (...p: number[]) => { let d = `M${p[0]} ${p[1]}`; for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`; return `${d}Z`; };
/** A repeatable scatter, so a template always looks the same. */
const chance = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ---- layouts -------------------------------------------------------------------------------

const LAYOUTS = {
  /** Words very large along the left, a picture-sized icon running off the corner. */
  bold(s: Sheet, t: Words) {
    const { w, h, u } = s, m = 84 * u, tall = h > w * 1.2;
    s.rect(0, 0, w, h, "main", {}, "Background");
    const size = Math.min(w, h) * (tall ? 0.95 : 0.8);
    s.oval(w - size * 0.2, h - size * 0.14, size * 1.02, size * 1.02, "accent", { opacity: 0.16 });
    if (t.icon) s.icon(t.icon, w - size * (tall ? 0.25 : 0.3), h - size * (tall ? 0.25 : 0.3), size * (tall ? 0.4 : 0.52), "onMain", "accent");
    if (t.over) s.text(t.over, m, m, w - m * 2, { size: 34 * u, weight: 700, color: "onMain", spacing: 3 * u, caps: true, lines: 1, name: "Small heading" });
    const wide = w > h * 1.3 ? w * 0.62 : w - m * 2;
    const end = s.text(t.title, m, m + (t.over ? 76 : 0) * u, wide, { size: (tall ? 178 : 158) * u, weight: 900, color: "onMain", lh: 0.98, lines: tall && h > w * 1.6 ? 4 : 3, name: "Title" });
    if (t.sub) s.text(t.sub, m, end + 28 * u, Math.min(wide, 700 * u), { size: 38 * u, color: "onMain", lh: 1.35, lines: 4, name: "About" });
    const room = w * 0.52;
    s.stack(h * 0.5, h - m, [...s.rows(t.rows, m, room, { size: (tall ? 26 : 30) * u, color: "onMain" }), ...(t.button ? [{ h: 70 * u, gap: 28 * u, draw: (y: number) => void s.pill(t.button!, m, y, { size: 28 * u, fill: "accent", color: "onAccent" }) }] : [])], "bottom");
  },
  /** A block of colour with the icon, and the words beside or under it. */
  split(s: Sheet, t: Words) {
    const { w, h, u } = s, side = w > h * 1.15, m = 80 * u;
    s.rect(0, 0, w, h, "paper", {}, "Background");
    const bw = side ? w * 0.42 : w, bh = side ? h : h * 0.44;
    s.rect(0, 0, bw, bh, "main", {}, "Block");
    const c = Math.min(bw, bh);
    s.path(dots(36 * u, 36 * u, 6, 4, 34 * u, 5 * u), "onMain", "Dots", { opacity: 0.35 });
    s.oval(bw / 2, bh / 2, c * 0.68, c * 0.68, "accent", { opacity: 0.9 });
    if (t.icon) s.icon(t.icon, bw / 2, bh / 2, c * 0.42, "onAccent", "main", "duo").tokens!.stroke = "onAccent";
    const x = side ? bw + m : m, rw = w - x - m;
    s.stack(side ? m : bh + m * 0.7, h - m * 0.9, [
      ...s.words(t.over, x, rw, { size: 28 * u, weight: 700, color: s.hi, spacing: 3 * u, caps: true, lines: 1, name: "Small heading" }),
      ...s.words(t.title, x, rw, { size: 104 * u, weight: 900, lh: 1.02, lines: 3, name: "Title" }, 18 * u),
      ...s.words(t.sub, x, rw, { size: 34 * u, lh: 1.4, lines: 4, name: "About" }, 22 * u),
      ...s.rows(t.rows, x, rw, { size: 30 * u, accent: "main" }, 26 * u),
      ...(t.button ? [{ h: 72 * u, gap: 30 * u, draw: (y: number) => void s.pill(t.button!, x, y, { size: 29 * u, fill: "main", color: "onMain" }) }] : []),
    ]);
  },
  /** Room for a photo, with a card of words over its edge. */
  photo(s: Sheet, t: Words) {
    const { w, h, u } = s, m = 64 * u, side = w > h * 1.15;
    s.rect(0, 0, w, h, "soft", {}, "Background");
    if (side) s.photo(w * 0.46, 0, w * 0.54, h); else s.photo(0, 0, w, h * 0.6);
    const cw = side ? w * 0.5 : w - m * 2, x = m, y0 = side ? h * 0.12 : h * 0.5, y1 = side ? h * 0.88 : h - m, p = 52 * u;
    s.rect(x, y0, cw, y1 - y0, "paper", { cornerRadius: 28 * u, shadow: { x: 0, y: 14 * u, blur: 18 * u, color: "#01152933" } }, "Card");
    s.stack(y0 + p * 0.7, y1 - p * 0.7, [
      ...s.words(t.over, x + p, cw - p * 2, { size: 26 * u, weight: 700, color: s.hi, spacing: 2 * u, caps: true, lines: 1, name: "Small heading" }),
      ...s.words(t.title, x + p, cw - p * 2, { size: 84 * u, weight: 900, lh: 1.04, lines: 2, name: "Title" }, 14 * u),
      ...s.words(t.sub, x + p, cw - p * 2, { size: 31 * u, lh: 1.4, lines: 3, name: "About" }, 18 * u),
      ...s.rows(t.rows, x + p, cw - p * 2, { size: 28 * u, accent: "main" }, 18 * u),
      ...(t.button ? [{ h: 65 * u, gap: 24 * u, draw: (y: number) => void s.pill(t.button!, x + p, y, { size: 26 * u, fill: "main", color: "onMain" }) }] : []),
    ]);
  },
  /** Sun rays and a seal with a big number. */
  sale(s: Sheet, t: Words) {
    const { w, h, u } = s, side = w > h * 1.15, cx = side ? w * 0.7 : w / 2, cy = side ? h / 2 : h * 0.44, d = Math.min(side ? h * 0.8 : w * 0.72, h * 0.46 + (side ? h : 0));
    s.rect(0, 0, w, h, "paper", {}, "Background");
    s.path(raysIn(s, cx, cy, 18), "soft", "Rays");
    s.path(scallop(cx, cy, d / 2, 18), "main", "Seal");
    s.ring(cx, cy, d * 0.82, "onMain", 3 * u, { dash: [10 * u, 10 * u] });
    const bw = d * 0.7, left = cx - bw / 2;
    s.stack(cy - d * 0.36, cy + d * 0.36, [
      ...s.words(t.over ?? "Up to", left, bw, { size: 40 * u, weight: 700, color: "onMain", align: "center", lines: 1, name: "Small heading" }),
      ...s.words(t.big ?? "50%", left, bw, { size: 250 * u, weight: 900, color: "onMain", align: "center", lh: 0.95, lines: 1, name: "Number" }),
      ...s.words(t.unit ?? "off", left, bw, { size: 62 * u, weight: 900, color: "onMain", align: "center", lh: 1, lines: 1, caps: true, name: "Unit" }),
    ]);
    const m = 72 * u, x = m, tw = side ? w * 0.42 - m : w - m * 2, align: Side = side ? "left" : "center";
    if (side) s.stack(m, h - m, [
      ...s.words(t.title, x, tw, { size: 120 * u, weight: 900, lh: 1, lines: 3, name: "Title" }), ...s.words(t.sub, x, tw, { size: 34 * u, lh: 1.35, lines: 3, name: "About" }, 22 * u),
      ...(t.button ? [{ h: 72 * u, gap: 30 * u, draw: (y: number) => void s.pill(t.button!, x, y, { size: 29 * u, fill: "ink", color: "paper" }) }] : []),
    ]);
    else {
      s.stack(m * 0.6, cy - d / 2 - 10 * u, s.words(t.title, x, tw, { size: 112 * u, weight: 900, lh: 1, align, lines: 2, name: "Title" }));
      s.stack(cy + d / 2 + 20 * u, h - m * 0.7, [...s.words(t.sub, x, tw, { size: 35 * u, lh: 1.35, align, lines: 3, name: "About" }),
        ...(t.button ? [{ h: 72 * u, gap: 22 * u, draw: (y: number) => void s.pill(t.button!, w / 2, y, { size: 29 * u, fill: "ink", color: "paper", align: "center" }) }] : [])]);
    }
  },
  /** Thin double border, everything in the middle. For invitations and certificates. */
  formal(s: Sheet, t: Words) {
    const { w, h, u } = s, a = 44 * u, b = 62 * u, x = w * 0.14, iw = w * 0.72;
    s.rect(0, 0, w, h, "paper", {}, "Background");
    s.box(a, a, w - a * 2, h - a * 2, "main", 5 * u);
    s.box(b, b, w - b * 2, h - b * 2, "main", 1.5 * u);
    for (const [cx, cy] of [[b, b], [w - b, b], [b, h - b], [w - b, h - b]]) { s.oval(cx, cy, 58 * u, 58 * u, "paper", {}, "Corner"); s.path(scallop(cx, cy, 19 * u, 8, 0.2), "main", "Corner flower"); }
    s.stack(b + 60 * u, h - b - 60 * u, [
      ...(t.icon ? [{ h: 130 * u, draw: (y: number) => void s.icon(t.icon!, w / 2, y + 65 * u, 130 * u, "main", "accent", "line") }] : []),
      ...s.words(t.over, x, iw, { size: 30 * u, color: "ink", align: "center", spacing: 2 * u, lines: 2, name: "Small heading" }, 26 * u),
      ...s.words(t.title, x, iw, { size: 104 * u, weight: 700, color: "main", align: "center", lh: 1.08, lines: 3, name: "Title" }, 18 * u),
      { h: 3 * u, gap: 30 * u, draw: (y) => void s.line(w / 2 - 90 * u, y, 180 * u, 3 * u, "accent") },
      ...s.words(t.sub, x, iw, { size: 34 * u, align: "center", lh: 1.5, lines: 5, name: "About" }, 30 * u),
      ...s.rows(t.rows, x, iw, { size: 30 * u, align: "center", accent: "main" }, 28 * u),
      ...s.words(t.foot, x, iw, { size: 27 * u, weight: 600, align: "center", lines: 2, name: "Foot" }, 30 * u),
      ...(t.by ? [{ h: 92 * u, gap: 44 * u, draw: (y: number) => { for (const [i, who] of t.by!.split("|").entries()) { const c = t.by!.includes("|") ? w * (i ? 0.7 : 0.3) : w / 2; s.line(c - 150 * u, y + 40 * u, 300 * u, 2 * u, "ink"); s.text(who, c - 170 * u, y + 52 * u, 340 * u, { size: 25 * u, align: "center", lines: 1, name: "Signed by" }); } } }] : []),
    ]);
  },
  /** A saying, with a very large quote mark. */
  quote(s: Sheet, t: Words) {
    const { w, h, u } = s, m = 96 * u;
    s.rect(0, 0, w, h, "paper", {}, "Background");
    s.path(poly(0, h, 0, h * 0.82, w, h * 0.66, w, h), "soft", "Slope");
    s.icon(t.icon ?? "quote-open", m + 78 * u, m + 78 * u, 190 * u, "main", "main", "solid");
    const y = s.stack(m + 190 * u, h - m - 110 * u, [...s.words(t.title, m, w - m * 2, { size: 92 * u, weight: 800, lh: 1.14, lines: h > w * 1.3 ? 9 : 6, name: "Title" }), ...s.words(t.sub, m, w - m * 2, { size: 35 * u, lh: 1.4, lines: 4, name: "About" }, 26 * u)], "top");
    s.line(m, Math.max(y + 34 * u, h - m - 84 * u), 90 * u, 8 * u, "accent");
    if (t.by) s.text(t.by, m, Math.max(y + 62 * u, h - m - 54 * u), w - m * 2, { size: 32 * u, weight: 700, lines: 1, name: "Who said it" });
  },
  /** The day as the largest thing on the sheet. */
  date(s: Sheet, t: Words) {
    const { w, h, u } = s, m = 80 * u, side = w > h * 1.15;
    s.rect(0, 0, w, h, "paper", {}, "Background");
    const bw = side ? w * 0.36 : w - m * 2, bh = side ? h - m * 2 : h * 0.36, r = 36 * u;
    s.rect(m, m, bw, bh, "main", { cornerRadius: r }, "Date block");
    s.rect(m, m, bw, 92 * u, "accent", { cornerRadius: r }, "Date top");
    s.rect(m, m + 50 * u, bw, 42 * u, "accent", {}, "Date top edge");
    for (const k of [0.25, 0.75]) s.rect(m + bw * k - 9 * u, m - 26 * u, 18 * u, 62 * u, "ink", { cornerRadius: 9 * u }, "Ring");
    s.text(t.unit ?? "December", m, m + 24 * u, bw, { size: 40 * u, weight: 800, color: "onAccent", align: "center", lines: 1, spacing: 3 * u, caps: true, name: "Month" });
    const num = s.fit(t.big ?? "24", bw * 0.9, { size: Math.min(bh * 0.72, 400 * u), weight: 900, lh: 1, lines: 1 });
    s.text(t.big ?? "24", m + bw * 0.05, m + 92 * u + (bh - 92 * u - num.height) / 2, bw * 0.9, { size: Math.min(bh * 0.72, 400 * u), weight: 900, lh: 1, color: "onMain", align: "center", lines: 1, name: "Day" });
    const x = side ? m * 2 + bw : m, tw = w - x - m;
    s.stack(side ? m : m + bh + 44 * u, h - m, [
      ...s.words(t.over, x, tw, { size: 28 * u, weight: 700, color: s.hi, spacing: 3 * u, caps: true, lines: 1, name: "Small heading" }),
      ...s.words(t.title, x, tw, { size: 112 * u, weight: 900, lh: 1, lines: 3, name: "Title" }, 14 * u),
      ...s.words(t.sub, x, tw, { size: 33 * u, lh: 1.4, lines: 3, name: "About" }, 20 * u),
      ...s.rows(t.rows, x, tw, { size: 31 * u, accent: "main" }, 24 * u),
    ], side ? "middle" : "top");
  },
  /** Pieces of paper in the air. For birthdays and good news. */
  party(s: Sheet, t: Words) {
    const { w, h, u } = s, next = chance(t.title.length * 977 + 13), tall = h > w * 1.2;
    s.rect(0, 0, w, h, "main", {}, "Background");
    const bits: Record<string, string> = { accent: "", onMain: "", soft: "" }, kinds = Object.keys(bits);
    for (let i = 0; i < 74; i++) {
      const x = next() * w, y = next() * h, k = kinds[i % 3], r = (9 + next() * 15) * u, a = next() * Math.PI;
      // Keep the middle clear for the words.
      if (Math.abs(x - w / 2) < w * 0.39 && Math.abs(y - h / 2) < h * (tall ? 0.36 : 0.43)) continue;
      if (i % 4 === 0) bits[k] += circle(x, y, r * 0.7);
      else { const c = Math.cos(a) * r, q = Math.sin(a) * r, f = i % 4 === 1 ? 1 : 0.4; bits[k] += poly(x - c + q * f, y - q - c * f, x + c + q * f, y + q - c * f, x + c - q * f, y + q + c * f, x - c - q * f, y - q + c * f); }
    }
    for (const k of kinds) if (bits[k]) s.path(bits[k], k as Role, "Confetti");
    const x = w * 0.12, tw = w * 0.76, ic = (tall ? 250 : 190) * u;
    s.stack(h * 0.08, h * 0.92, [
      ...(t.icon ? [{ h: ic * 1.3, draw: (y: number) => { s.oval(w / 2, y + ic * 0.65, ic * 1.3, ic * 1.3, "accent"); s.icon(t.icon!, w / 2, y + ic * 0.65, ic * 0.8, "onAccent", "onAccent", "duo"); } }] : []),
      ...s.words(t.over, x, tw, { size: 44 * u, weight: 600, color: "onMain", align: "center", lines: 1, name: "Small heading" }, 34 * u),
      ...s.words(t.title, x, tw, { size: 150 * u, weight: 900, color: "onMain", align: "center", lh: 1, lines: 3, name: "Title" }, 10 * u),
      ...s.words(t.sub, x + tw * 0.06, tw * 0.88, { size: 36 * u, color: "onMain", align: "center", lh: 1.4, lines: 4, name: "About" }, 26 * u),
      ...s.rows(t.rows, x, tw, { size: 31 * u, color: "onMain", align: "center" }, 22 * u),
      ...s.words(t.foot, x, tw, { size: 32 * u, weight: 700, color: "onMain", align: "center", lines: 1, name: "Foot" }, 24 * u),
    ]);
  },
  /** An arch like a window, words under it. */
  arch(s: Sheet, t: Words) {
    const { w, h, u } = s, m = 84 * u, side = w > h * 1.15;
    s.rect(0, 0, w, h, "soft", {}, "Background");
    const aw = side ? h * 0.66 : w * 0.56, ah = side ? h * 0.86 : h * 0.47, ax = side ? w - aw - m * 1.4 : (w - aw) / 2, ay = side ? h - ah : h * 0.07;
    s.path(arch(ax - 22 * u, ay - 22 * u, aw + 44 * u, ah + 22 * u), "accent", "Arch edge");
    s.path(arch(ax, ay, aw, ah), "main", "Arch");
    s.oval(ax + aw / 2, ay + aw * 0.5, aw * 0.62, aw * 0.62, "soft", { opacity: 0.28 }, "Glow");
    if (t.icon) s.icon(t.icon, ax + aw / 2, ay + aw * 0.5, aw * 0.42, "onMain", "accent", "duo").tokens!.stroke = "onMain";
    const x = m, tw = side ? ax - m * 1.8 : w - m * 2, align: Side = side ? "left" : "center";
    s.stack(side ? m : ay + ah + 30 * u, h - m * 0.8, [
      ...s.words(t.over, x, tw, { size: 28 * u, weight: 700, color: s.hi, spacing: 3 * u, caps: true, align, lines: 1, name: "Small heading" }),
      ...s.words(t.title, x, tw, { size: 104 * u, weight: 800, align, lh: 1.03, lines: 3, name: "Title" }, 14 * u),
      ...s.words(t.sub, x, tw, { size: 33 * u, align, lh: 1.4, lines: 3, name: "About" }, 18 * u),
      ...s.rows(t.rows, x, tw, { size: 29 * u, align: side ? "left" : "center", accent: "main" }, 20 * u),
    ]);
  },
  /** Names on the left, prices on the right. */
  prices(s: Sheet, t: Words) {
    const { w, h, u } = s, m = 88 * u, top = h * (h > w * 1.2 ? 0.27 : 0.3);
    s.rect(0, 0, w, h, "paper", {}, "Background");
    s.path(wave(w, top, 0, 0).replace(/^M0 0.*$/, `M0 0L${w} 0L${w} ${top}C${w * 0.75} ${top + 60 * u} ${w * 0.6} ${top - 70 * u} ${w * 0.4} ${top - 10 * u}C${w * 0.22} ${top + 40 * u} ${w * 0.1} ${top + 20 * u} 0 ${top - 20 * u}Z`), "main", "Top");
    const ic = 150 * u;
    if (t.icon) s.icon(t.icon, w - m - ic / 2, top * 0.46, ic, "onMain", "accent", "duo").tokens!.stroke = "onMain";
    s.stack(m * 0.4, top - 60 * u, [...s.words(t.over, m, w - m * 2 - ic, { size: 27 * u, weight: 700, color: "onMain", spacing: 3 * u, caps: true, lines: 1, name: "Small heading" }), ...s.words(t.title, m, w - m * 2 - ic, { size: 100 * u, weight: 900, color: "onMain", lh: 1, lines: 2, name: "Title" }, 10 * u)]);
    const rows = t.rows ?? [], foot = t.foot ? 92 * u : 20 * u, y0 = top + 66 * u, step = Math.min(112 * u, (h - y0 - foot - m * 0.5) / rows.length), size = Math.min(36 * u, step * 0.42);
    rows.forEach(([name, price], i) => {
      const y = y0 + i * step;
      s.text(name, m, y, (w - m * 2) * 0.66, { size, weight: 600, lines: 1, name: "Item" });
      s.text(price, w - m - (w - m * 2) * 0.33, y, (w - m * 2) * 0.33, { size, weight: 800, color: s.hi, align: "right", lines: 1, name: "Price" });
      if (i < rows.length - 1) s.rule(m, y + step * 0.72, w - m * 2, 2 * u);
    });
    if (t.foot) s.text(t.foot, m, h - m * 0.55 - 40 * u, w - m * 2, { size: 27 * u, align: "center", lines: 1, name: "Foot" });
  },
  /** Numbered or ticked points. */
  points(s: Sheet, t: Words) {
    const { w, h, u } = s, m = 84 * u, side = w > h * 1.15;
    s.rect(0, 0, w, h, "paper", {}, "Background");
    s.oval(w, 0, 620 * u, 620 * u, "soft", {}, "Corner");
    const tw = side ? w * 0.42 : w - m * 2 - (t.icon ? 190 * u : 0);
    if (t.icon) s.icon(t.icon, w - m - 70 * u, m + 70 * u, 150 * u, "main", "accent", "duo");
    const end = s.stack(m, side ? h - m : h * 0.4, [
      ...s.words(t.over, m, tw, { size: 28 * u, weight: 700, color: s.hi, spacing: 3 * u, caps: true, lines: 1, name: "Small heading" }),
      ...s.words(t.title, m, tw, { size: 102 * u, weight: 900, lh: 1.02, lines: 4, name: "Title" }, 14 * u),
      ...s.words(t.sub, m, side ? tw : w - m * 2, { size: 33 * u, lh: 1.4, lines: 3, name: "About" }, 20 * u),
    ], side ? "middle" : "top");
    const rows = t.rows ?? [], x = side ? w * 0.52 : m, rw = w - x - m, y0 = side ? m + 150 * u : end + 50 * u, y1 = h - m - (t.foot ? 70 * u : 0), gap = 18 * u, rh = Math.min(170 * u, (y1 - y0 - gap * (rows.length - 1)) / rows.length);
    rows.forEach(([icon, text], i) => {
      const y = y0 + i * (rh + gap), d = rh * 0.62;
      s.rect(x, y, rw, rh, "soft", { cornerRadius: 22 * u }, "Row");
      s.oval(x + rh / 2, y + rh / 2, d, d, "main");
      s.icon(icon, x + rh / 2, y + rh / 2, d * 0.6, "onMain", "onMain", "line");
      const f = s.fit(text, rw - rh - 24 * u, { size: 33 * u, weight: 600, lines: 2 });
      s.text(text, x + rh, y + (rh - f.height) / 2, rw - rh - 24 * u, { size: 33 * u, weight: 600, lines: 2, name: "Point" });
    });
    if (t.foot) s.text(t.foot, m, h - m - 36 * u, w - m * 2, { size: 29 * u, weight: 700, color: s.hi, lines: 1, name: "Foot" });
  },
  /** For business cards: a name, what they do, how to reach them. */
  contact(s: Sheet, t: Words) {
    const { w, h } = s, k = h / 591, m = 58 * k;
    s.rect(0, 0, w, h, "paper", {}, "Background");
    s.path(poly(w * 0.66, 0, w, 0, w, h, w * 0.54, h), "main", "Side");
    s.path(poly(w * 0.64, 0, w * 0.66, 0, w * 0.54, h, w * 0.52, h), "accent", "Edge");
    if (t.icon) s.icon(t.icon, w * 0.81, h * 0.42, 170 * k, "onMain", "accent", "duo").tokens!.stroke = "onMain";
    if (t.foot) s.text(t.foot, w * 0.64, h * 0.64, w * 0.34, { size: 30 * k, weight: 800, color: "onMain", align: "center", lines: 2, name: "Business" });
    s.stack(m, h - m, [
      ...s.words(t.title, m, w * 0.46, { size: 58 * k, weight: 800, lh: 1.05, lines: 2, name: "Name" }),
      ...s.words(t.sub, m, w * 0.44, { size: 25 * k, color: s.hi, weight: 600, lines: 1, name: "Role" }, 6 * k),
      ...s.rows(t.rows, m, w * 0.46, { size: 23 * k, accent: "main" }, 34 * k),
    ]);
  },
  /** For name badges: an event, a big name, a role. */
  pass(s: Sheet, t: Words) {
    const { w, h } = s, k = w / 850, m = 60 * k;
    s.rect(0, 0, w, h, "paper", {}, "Background");
    s.path(`M0 0L${w} 0L${w} ${h * 0.34}C${w * 0.7} ${h * 0.42} ${w * 0.3} ${h * 0.42} 0 ${h * 0.34}Z`, "main", "Top");
    s.rect(w / 2 - 70 * k, 34 * k, 140 * k, 20 * k, "paper", { cornerRadius: 10 * k }, "Slot");
    s.stack(84 * k, h * 0.3, [...s.words(t.over, m, w - m * 2, { size: 54 * k, weight: 900, color: "onMain", align: "center", lh: 1.05, lines: 2, name: "Event" }), ...s.words(t.foot, m, w - m * 2, { size: 28 * k, color: "onMain", align: "center", lines: 1, name: "When" }, 12 * k)]);
    s.oval(w / 2, h * 0.41, 190 * k, 190 * k, "accent");
    if (t.icon) s.icon(t.icon, w / 2, h * 0.41, 112 * k, "onAccent", "onAccent", "duo");
    s.stack(h * 0.51, h * 0.84, [...s.words(t.title, m, w - m * 2, { size: 110 * k, weight: 900, align: "center", lh: 1.02, lines: 2, name: "Name" }), ...s.words(t.sub, m, w - m * 2, { size: 38 * k, align: "center", lines: 2, name: "Role" }, 16 * k)]);
    s.pill(t.button ?? "Guest", w / 2, h - 150 * k, { size: 34 * k, fill: "main", color: "onMain", align: "center", name: "Kind" });
  },
} satisfies Record<string, (s: Sheet, t: Words) => void>;
export type Layout = keyof typeof LAYOUTS;

/** Make a template into a design, at its own size or another. */
export async function build(t: Pick<Template, "id" | "name" | "size" | "layout" | "palette" | "words">, size: Size = t.size): Promise<Doc> {
  const [, w, h, type] = SIZES[size], p = PALETTES[t.palette];
  // Long words may need more room than there is: draw it a little smaller until it all fits.
  let s = new Sheet(w, h, p);
  LAYOUTS[t.layout](s, t.words);
  for (let k = 0.94; s.over > 1 && k > 0.5; k *= 0.94) { s = new Sheet(w, h, p, k); LAYOUTS[t.layout](s, t.words); }
  await s.ready();
  // The first thing drawn is the background. It is the board's own colour instead.
  const back = s.nodes.shift()!, role = back.tokens!.fill as Role;
  const tokens: Token[] = ROLES.map(([id, name]) => ({ id, name, type: "color", value: p[id] }));
  for (const n of s.nodes) for (const [k, r] of Object.entries(n.tokens ?? {})) (n.look as unknown as Record<string, unknown>)[k] = p[r as Role];
  const doc: Doc = {
    format: "teq", formatVersion: FORMAT_VERSION, name: t.name, tokens,
    board: { id: uid("b"), type, width: w, height: h, background: p[role], tokens: { background: role }, ...(PRINT_WIDTH[size] && { print: { width: PRINT_WIDTH[size] } }) }, inputs: [], nodes: s.nodes, madeFrom: { template: t.id, words: t.words },
  };
  settle(doc);
  return clone(doc);
}
