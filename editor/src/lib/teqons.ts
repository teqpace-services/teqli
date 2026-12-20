// Teqons, Teqpace's icons. Line, mono, solid and duo become layers of outlines,
// so they stay sharp and their colours can be animated. Aurora, frost and gel
// are made of blurs and glass, so those are placed as pictures.
import type { Icon, IconLayer } from "./model";
import { normalise } from "./paths";

/** One icon's drawing. The fields are explained in vendor/teqons/render.js. */
interface Drawing { b: string; i: string; o: string; l?: string; lo?: string; li?: string; c?: string; lc?: string; w?: number; a?: number; t?: number; m?: number; k?: number }
interface Library { icons: Record<string, Drawing>; names: string[]; categories: Record<string, string[]>; renderTeqon: (d: Drawing, o: object) => string; mix: (a: string, b: string, t: number) => string }

export const STYLES: [string, string][] = [
  ["line", "Line"], ["mono", "Mono"], ["solid", "Solid"], ["duo", "Duo"], ["aurora", "Aurora"], ["frost", "Frost"], ["gel", "Gel"],
];
export const isPicture = (style: string) => style === "aurora" || style === "frost" || style === "gel";
export const DEFAULT_COLOURS = { fill: "#011B33", stroke: "#BC2229" };

let library: Promise<Library> | null = null;
/** The drawings are 1 MB, so they load when the panel first opens. */
export const loadTeqons = () => (library ??= Promise.all([import("../../vendor/teqons/icons.js"), import("../../vendor/teqons/render.js")])
  .then(([a, b]) => (here = { ...a, ...b } as unknown as Library)));
let here: Library | null = null;
/** An icon drawn at once, if the library has loaded. */
export function iconNow(name: string, o: Omit<IconOptions, "fill" | "stroke">): Icon | null {
  const d = here?.icons[name];
  if (!here || !d || isPicture(o.style)) return null;
  return { name, style: o.style, ...(o.weight && o.weight !== "regular" ? { weight: o.weight } : {}), ...(o.corners === "sharp" ? { corners: o.corners } : {}), ...iconLayers(d, { ...o, tile: false, fill: "#000000", stroke: "#000000" }, here.mix) };
}

interface Shape { path: string; solid: boolean; width?: number; opacity?: number; evenOdd: boolean; attrs: Record<string, string> }

/** The markup in the drawings is only <path>, <circle> and <g transform>. */
export function shapes(markup = ""): Shape[] {
  const out: Shape[] = [], turns: string[] = [];
  for (const [, close, tag, text] of markup.matchAll(/<(\/?)([a-z]+)([^>]*)>/g)) {
    if (close) { turns.pop(); continue; }
    const attrs: Record<string, string> = Object.fromEntries([...text.matchAll(/([a-z-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    if (tag === "g") { turns.push(attrs.transform ?? ""); continue; }
    let d = attrs.d;
    if (tag === "circle") { const [x, y, r] = [attrs.cx, attrs.cy, attrs.r].map(Number); d = `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`; }
    if (!d) continue;
    out.push({
      path: normalise(d, turns.filter(Boolean).join(" ")), solid: "data-solid" in attrs, evenOdd: attrs["fill-rule"] === "evenodd", attrs,
      ...(attrs["stroke-width"] ? { width: +attrs["stroke-width"] } : {}), ...(attrs.opacity ? { opacity: +attrs.opacity } : {}),
    });
  }
  return out;
}

const LINE = 1.75; // how thick the drawings' lines are
export interface IconOptions { style: string; weight?: string; corners?: string; tile?: boolean; fill: string; stroke: string }

/** The layers for one of the flat styles. Matches renderTeqon in vendor/teqons/render.js. */
export function iconLayers(d: Drawing, o: IconOptions, mix: Library["mix"]): Pick<Icon, "box" | "layers"> {
  const k = { thin: 0.75, bold: 1.25 }[o.weight ?? ""] ?? 1, sharp = o.corners === "sharp" || undefined;
  const n = (v: number) => +v.toFixed(3);
  const cutter = (markup?: string) => shapes(markup).map((s) => ({
    path: s.path, ...(s.attrs.stroke && s.attrs.stroke !== "none" ? { width: +(s.attrs["stroke-width"] ?? 1) } : {}), ...(s.attrs.fill === "none" ? { fill: false } : {}),
  }));
  const lines = (markup: string | undefined, role: string, width = LINE, hollow = false, cut?: IconLayer["cut"]): IconLayer[] =>
    shapes(markup).map((s) => ({
      path: s.path, stroke: role, strokeWidth: n((s.width ?? width) * k), sharp, ...(s.solid && !hollow ? { fill: role } : {}),
      ...(s.opacity !== undefined ? { opacity: s.opacity } : {}), ...(s.evenOdd ? { evenOdd: true } : {}), ...(cut?.length ? { cut } : {}),
    }));
  const accent = d.a || (d.t ? d.w || 2.1 : LINE);
  let layers: IconLayer[];
  if (o.style === "line" || o.style === "mono") {
    const second = o.style === "mono" ? "primary" : "secondary", cut = d.m ? cutter(d.lc || d.c) : [];
    const main: IconLayer = { path: normalise(d.l || d.b), stroke: "primary", strokeWidth: n(LINE * k), sharp, ...(cut.length ? { cut } : {}) };
    const outer = shapes(d.lo ?? d.o).length ? lines((d.lo ?? d.o).replaceAll('data-solid="1"', ""), second) : [], inner = lines(d.li ?? d.i, second, LINE, false, cut);
    layers = d.k ? [...outer, main, ...inner] : [main, ...inner, ...outer];
  } else {
    const cut = cutter(d.c), duo = o.style === "duo";
    const body: IconLayer = {
      ...(d.w ? { path: normalise(d.l ?? d.b), strokeWidth: n(d.w * k) } : { path: normalise(d.b), fill: "primary", strokeWidth: LINE }),
      stroke: "primary", sharp, ...(cut.length ? { cut } : {}), ...(duo ? { opacity: 0.22 } : {}),
    };
    const outer = lines(d.o, "secondary", accent), inner = lines(d.i, duo ? "secondary" : "#FFFFFF", LINE, false, d.m ? cut : undefined);
    layers = d.k ? [...outer, body, ...inner] : [body, ...inner, ...outer];
  }
  layers = layers.map((l) => JSON.parse(JSON.stringify(l)));
  if (!o.tile) return { box: [-1, -1, 26, 26], layers };
  const q = sharp ? 7 : 10, c = q * 0.4477;
  // The 32-unit tile in the drawing's own units: the drawing sits at (5, 5), scaled by 0.9167.
  const tile = normalise(`M${q} 0H${32 - q}C${32 - c} 0 32 ${c} 32 ${q}V${32 - q}C32 ${32 - c} ${32 - c} 32 ${32 - q} 32H${q}C${c} 32 0 ${32 - c} 0 ${32 - q}V${q}C0 ${c} ${c} 0 ${q} 0Z`, "scale(1.0909) translate(-5 -5)");
  return { box: [-5.4545, -5.4545, 34.9091, 34.9091], layers: [{ path: tile, fill: mix(o.stroke, "#ffffff", 0.86).toUpperCase() }, ...layers] };
}

/** An icon as it should be saved. Pictures also need `iconPicture`. */
export async function makeIcon(name: string, o: IconOptions): Promise<Icon> {
  const lib = await loadTeqons(), d = lib.icons[name];
  if (!d) throw new Error(`There is no icon called "${name}".`);
  const { style, weight, corners, tile } = o;
  const about = { name, style, ...(weight && weight !== "regular" ? { weight } : {}), ...(corners === "sharp" ? { corners } : {}), ...(tile ? { tile } : {}) };
  return isPicture(style) ? { ...about, box: [0, 0, 32, 32], layers: [] } : { ...about, ...iconLayers(d, o, lib.mix) };
}

export async function iconSvg(name: string, o: IconOptions, size: number): Promise<string> {
  const lib = await loadTeqons();
  return lib.renderTeqon(lib.icons[name], { style: o.style, weight: o.weight, corners: o.corners, tile: o.tile, primary: o.fill, secondary: o.stroke, size });
}
