// Turns an SVG into ordinary layers. Only shapes, text, gradients and embedded
// pictures are read; scripts, links and anything from the network are ignored.
import { type Asset, type Gradient, type Look, type TeqNode, uid } from "./model";
import { bounds, fromBoard, normalise } from "./paths";

export interface Imported { nodes: TeqNode[]; assets: Record<string, Asset>; skipped: string[] }

const STYLE = ["fill", "stroke", "stroke-width", "fill-rule", "stroke-linecap", "stroke-linejoin", "opacity", "fill-opacity", "stroke-opacity", "font-size", "font-weight", "text-anchor", "display", "visibility", "color", "stop-color", "stop-opacity"];
const INHERITED = new Set(STYLE.filter((s) => s !== "opacity" && s !== "display" && !s.startsWith("stop")));
type Styles = Record<string, string>;

const px = (v: string | null | undefined, or = 0) => { const n = parseFloat(v ?? ""); return Number.isFinite(n) ? n : or; };
let pen: CanvasRenderingContext2D | null = null;
/** Any CSS colour as #RRGGBB or #RRGGBBAA. */
function colour(v: string | undefined, opacity = 1, current = "#000000"): string | undefined {
  if (!v || v === "none" || v === "transparent") return undefined;
  if (v === "currentColor") v = current;
  pen ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  pen.fillStyle = "#010203"; pen.fillStyle = v;
  const s = String(pen.fillStyle), m = s.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/);
  let hex = m ? "#" + [1, 2, 3].map((i) => (+m[i]).toString(16).padStart(2, "0")).join("") : s;
  if (hex === "#010203" && !/^(#010203|rgb)/i.test(v)) return undefined;
  const a = opacity * (m?.[4] ? +m[4] : 1);
  if (a < 1) hex += Math.round(Math.max(0, a) * 255).toString(16).padStart(2, "0");
  return hex.toUpperCase();
}

export function importSvg(text: string): Imported {
  const xml = new DOMParser().parseFromString(text, "image/svg+xml");
  const root = xml.documentElement;
  if (root.nodeName.toLowerCase() !== "svg") throw new Error("That isn't an SVG file.");
  const nodes: TeqNode[] = [], assets: Record<string, Asset> = {}, skipped = new Set<string>();
  const rules: [string, Styles][] = [];
  const declared = (css: string): Styles => Object.fromEntries(css.split(";").map((x) => x.split(":").map((s) => s.trim())).filter((x) => x.length === 2 && STYLE.includes(x[0])).map(([k, v]) => [k, v.replace("!important", "").trim()]));
  for (const s of root.querySelectorAll("style")) {
    for (const [, names, css] of (s.textContent ?? "").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      for (const name of names.split(",")) if (/^\s*[.#]?[\w-]+\s*$/.test(name)) rules.push([name.trim(), declared(css)]);
    }
  }
  const styleOf = (el: Element, parent: Styles): Styles => {
    const own: Styles = Object.fromEntries(Object.entries(parent).filter(([k]) => INHERITED.has(k)));
    for (const k of STYLE) { const v = el.getAttribute(k); if (v !== null) own[k] = v.trim(); }
    for (const [sel, css] of rules) if (el.matches(sel)) Object.assign(own, css);
    return Object.assign(own, declared(el.getAttribute("style") ?? ""));
  };
  const target = (ref: string | null | undefined) => {
    const id = ref?.match(/^(?:url\(["']?)?#([^"')]+)/)?.[1];
    return id ? [...root.querySelectorAll("[id]")].find((e) => e.id === id) ?? null : null;
  };

  function gradient(el: Element, opacity: number, current?: string): Gradient | undefined {
    const type = el.nodeName === "linearGradient" ? "linear" : el.nodeName === "radialGradient" ? "radial" : null;
    if (!type) return;
    let from: Element | null = el;
    for (let i = 0; from && !from.querySelector("stop") && i < 5; i++) from = target(from.getAttribute("href") ?? from.getAttribute("xlink:href"));
    const stops = [...(from?.querySelectorAll("stop") ?? [])].map((s) => {
      const st = styleOf(s, {}), at = s.getAttribute("offset") ?? "0";
      return { at: Math.min(1, Math.max(0, at.endsWith("%") ? px(at) / 100 : px(at))), color: colour(st["stop-color"] ?? "#000", px(st["stop-opacity"], 1) * opacity, current) ?? "#00000000" };
    });
    if (stops.length < 2) return;
    const n = (k: string, or: number) => { const v = el.getAttribute(k); return v === null ? or : v.endsWith("%") ? px(v) / 100 : px(v); };
    const angle = type === "linear" ? Math.round((Math.atan2(n("y2", 0) - n("y1", 0), n("x2", 1) - n("x1", 0)) * 180) / Math.PI) : 0;
    return { type, ...(angle ? { angle } : {}), stops };
  }

  function outline(el: Element): string | null {
    const a = (k: string) => px(el.getAttribute(k));
    switch (el.nodeName) {
      case "path": return el.getAttribute("d");
      case "rect": {
        const [x, y, w, h] = [a("x"), a("y"), a("width"), a("height")];
        if (w <= 0 || h <= 0) return null;
        const rx = Math.min(px(el.getAttribute("rx") ?? el.getAttribute("ry")), w / 2), ry = Math.min(px(el.getAttribute("ry") ?? el.getAttribute("rx")), h / 2);
        return rx && ry
          ? `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${2 * rx - w}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${2 * ry - h}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`
          : `M${x} ${y}h${w}v${h}h${-w}Z`;
      }
      case "circle": case "ellipse": {
        const rx = a(el.nodeName === "circle" ? "r" : "rx"), ry = a(el.nodeName === "circle" ? "r" : "ry");
        return rx > 0 && ry > 0 ? `M${a("cx") - rx} ${a("cy")}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z` : null;
      }
      case "line": return `M${a("x1")} ${a("y1")}L${a("x2")} ${a("y2")}`;
      case "polyline": case "polygon": {
        const p = (el.getAttribute("points") ?? "").match(/-?[\d.]+(?:e[-+]?\d+)?/gi) ?? [];
        return p.length >= 4 ? `M${p.slice(0, p.length - (p.length % 2)).join(" ")}${el.nodeName === "polygon" ? "Z" : ""}` : null;
      }
      default: return null;
    }
  }

  /** How much a transform scales lengths, for line widths and text. */
  const sizeOf = (t: string) => { const b = bounds(normalise("M0 0L100 0L100 100L0 100Z", t)); return Math.sqrt((b.width * b.height) / 10000) || 1; };

  function walk(el: Element, turns: string, inherited: Styles, opacity: number, depth: number) {
    if (depth > 24 || nodes.length > 5000) return;
    const s = styleOf(el, inherited);
    if (s.display === "none" || s.visibility === "hidden") return;
    const t = `${turns} ${el.getAttribute("transform") ?? ""}`.trim(), o = opacity * px(s.opacity, 1);
    const name = el.getAttribute("id") ?? el.getAttribute("inkscape:label") ?? "";
    switch (el.nodeName) {
      case "svg": case "g": case "a": case "switch":
        for (const c of el.children) walk(c, t, s, o, depth + 1);
        return;
      case "use": {
        const to = target(el.getAttribute("href") ?? el.getAttribute("xlink:href"));
        const at = `${t} translate(${px(el.getAttribute("x"))} ${px(el.getAttribute("y"))})`;
        if (to?.nodeName === "symbol") for (const c of to.children) walk(c, at, styleOf(to, s), o, depth + 1);
        else if (to) walk(to, at, s, o, depth + 1);
        return;
      }
      case "text": {
        const value = [...el.querySelectorAll("tspan")].map((x) => x.textContent?.trim()).filter(Boolean).join("\n") || (el.textContent ?? "").trim().replace(/\s+/g, " ");
        if (!value) return;
        const first = el.querySelector("tspan"), size = px(s["font-size"], 16) * sizeOf(t);
        const p = normalise(`M${px(el.getAttribute("x") ?? first?.getAttribute("x"))} ${px(el.getAttribute("y") ?? first?.getAttribute("y"))}`, t).match(/-?[\d.]+/g)!.map(Number);
        const width = Math.max(...value.split("\n").map((l) => l.length)) * size * 0.55, align = { middle: "center", end: "right" }[s["text-anchor"]] ?? "left";
        const look: Look = {
          x: p[0] + (align === "left" ? width / 2 : align === "right" ? -width / 2 : 0), y: p[1] - size * 0.35, width, height: size * 1.25 * value.split("\n").length,
          text: value, fontSize: +size.toFixed(2), fontWeight: s["font-weight"] === "bold" ? 700 : px(s["font-weight"], 400), textColor: colour(s.fill ?? "#000", 1, s.color) ?? "#000000", align: align as Look["align"],
        };
        if (o < 1) look.opacity = +o.toFixed(3);
        nodes.push({ id: uid(), type: "text", name: name || value.slice(0, 24), look });
        return;
      }
      case "image": {
        const m = (el.getAttribute("href") ?? el.getAttribute("xlink:href") ?? "").match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/);
        const [x, y, w, h] = ["x", "y", "width", "height"].map((k) => px(el.getAttribute(k)));
        if (!m || !w || !h) { skipped.add("linked pictures"); return; }
        const id = uid("img"), b = bounds(normalise(`M${x} ${y}h${w}v${h}h${-w}Z`, t));
        assets[id] = { type: m[1], data: m[2].replace(/\s/g, "") };
        nodes.push({ id: uid(), type: "image", name: name || "Image", look: { x: b.x + b.width / 2, y: b.y + b.height / 2, width: b.width, height: b.height, image: id, fit: "contain" } });
        return;
      }
      case "defs": case "symbol": case "style": case "title": case "desc": case "metadata": case "linearGradient": case "radialGradient": return;
      case "clipPath": case "mask": case "filter": case "pattern": skipped.add("masks and effects"); return;
    }
    const raw = outline(el);
    if (!raw) { if (el.nodeName.includes(":") === false && !["path", "rect"].includes(el.nodeName)) skipped.add(el.nodeName); return; }
    if (el.getAttribute("mask") || el.getAttribute("clip-path") || el.getAttribute("filter")) skipped.add("masks and effects");
    const d = normalise(raw, t);
    if (!/[LC]/.test(d)) return;
    const look = { ...fromBoard(d) } as Look;
    const fill = s.fill ?? "#000000", paint = fill.startsWith("url(") ? target(fill) : null;
    if (paint) look.gradient = gradient(paint, px(s["fill-opacity"], 1), s.color);
    else { const c = colour(fill, px(s["fill-opacity"], 1), s.color); if (c) look.fill = c; }
    const stroke = s.stroke?.startsWith("url(") ? undefined : colour(s.stroke, px(s["stroke-opacity"], 1), s.color), width = px(s["stroke-width"], 1) * sizeOf(t);
    if (stroke && width > 0) {
      look.stroke = stroke; look.strokeWidth = +width.toFixed(2);
      if (s["stroke-linecap"] === "round" || s["stroke-linecap"] === "square") look.cap = s["stroke-linecap"];
      if (s["stroke-linejoin"] === "round" || s["stroke-linejoin"] === "bevel") look.join = s["stroke-linejoin"];
    }
    if (!look.gradient) delete look.gradient;
    if (!look.fill && !look.gradient && !look.stroke) return;
    if (s["fill-rule"] === "evenodd") look.evenOdd = true;
    if (o < 1) look.opacity = +o.toFixed(3);
    nodes.push({ id: uid(), type: "path", name: name || "Shape", look });
  }

  const box = (root.getAttribute("viewBox") ?? "").trim().split(/[\s,]+/).map(Number);
  const w = px(root.getAttribute("width")), h = px(root.getAttribute("height"));
  const fits = box.length === 4 && box[2] > 0 && box[3] > 0;
  const percent = /%/.test((root.getAttribute("width") ?? "") + (root.getAttribute("height") ?? ""));
  const k = fits && !percent && (w > 0 || h > 0) ? Math.min(w > 0 ? w / box[2] : Infinity, h > 0 ? h / box[3] : Infinity) : 1;
  walk(root, fits ? `scale(${k}) translate(${-box[0]} ${-box[1]})` : "", {}, 1, 0);
  if (!nodes.length) throw new Error("Nothing in that SVG can be brought in.");
  return { nodes, assets, skipped: [...skipped] };
}
