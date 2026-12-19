// Opens a Lottie animation as ordinary layers with a timeline. Every layer's place is worked out
// for every frame, then thinned to a few keys, so parents, precomps and any easing all come through.
import { widthOf } from "./compose";
import { keysOf, unwound } from "../../../bindings/render/frames.js";
import { type Asset, type Doc, FORMAT_VERSION, type Gradient, type Look, type TeqNode, type Track, uid } from "./model";
import { bounds, fromBoard, normalise, parse, write } from "./paths";

type M = [number, number, number, number, number, number];
type Frame = (t: number) => number;
const ALL = "M-9999 -9999L9999 -9999L9999 9999L-9999 9999Z", ONE: M = [1, 0, 0, 1, 0, 0], MOST_FRAMES = 3600;
/** b first, then a. */
const times = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const list = (v: any): number[] => (Array.isArray(v) ? v.map((x) => +x || 0) : [+v || 0]);

const moves = (p: any) => Array.isArray(p?.k) && typeof p.k[0] === "object" && p.k[0] !== null && "t" in p.k[0];
/** How far along a curve from (0,0) to (1,1) is at x. */
function eased(x: number, x1: number, y1: number, x2: number, y2: number) {
  let lo = 0, hi = 1, t = x;
  const at = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  for (let i = 0; i < 30; i++) { const v = at(t, x1, x2); if (Math.abs(v - x) < 1e-5) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
  return at(t, y1, y2);
}
const side = (v: any, j: number, or: number) => { const a = Array.isArray(v) ? v[j] ?? v[0] : v; return Number.isFinite(+a) ? +a : or; };

/** A Lottie property at a frame. */
export function value(p: any, f: number): any {
  if (p === undefined || p === null) return undefined;
  if (!moves(p)) return p.k;
  const k = p.k as any[];
  if (f <= k[0].t) return k[0].s;
  let i = k.length - 1;
  while (i > 0 && k[i].t > f) i--;
  const a = k[i], b = k[i + 1], from = a.s ?? k[i - 1]?.e;
  if (!b || a.h === 1) return from;
  const to = a.e ?? b.s, x = (f - a.t) / (b.t - a.t || 1);
  if (!Array.isArray(from) || typeof from[0] !== "number") return from; // outlines are not bent
  const bend = (j: number) => eased(x, side(a.o?.x, j, 0), side(a.o?.y, j, 0), side(a.i?.x, j, 1), side(a.i?.y, j, 1));
  if (a.to && a.ti && [...a.to, ...a.ti].some((v: number) => v)) { // along a curve, at an even pace
    const point = (t: number) => from.slice(0, 2).map((v: number, j: number) => {
      const c = v + (a.to[j] ?? 0), d = to[j] + (a.ti[j] ?? 0), u = 1 - t;
      return u ** 3 * v + 3 * u * u * t * c + 3 * u * t * t * d + t ** 3 * to[j];
    });
    const marks = Array.from({ length: 65 }, (_, i) => point(i / 64)), far = [0];
    for (let i = 1; i < 65; i++) far.push(far[i - 1] + Math.hypot(marks[i][0] - marks[i - 1][0], marks[i][1] - marks[i - 1][1]));
    const want = bend(0) * far[64];
    let n = far.findIndex((d) => d >= want);
    if (n < 0) n = 64;
    return n ? point((n - 1 + (want - far[n - 1]) / (far[n] - far[n - 1] || 1)) / 64) : point(0);
  }
  return from.map((v: number, j: number) => v + ((to[j] ?? v) - v) * bend(j));
}
const pair = (p: any, f: number, or: number[]) => (p?.s === true ? [list(value(p.x, f))[0], list(value(p.y, f))[0]] : p ? list(value(p, f)) : or);
const one = (p: any, f: number, or: number) => (p === undefined ? or : list(value(p, f))[0]);

function matrixAt(ks: any, f: number): M {
  if (!ks) return ONE;
  const [x, y = 0] = pair(ks.p, f, [0, 0]), [ax, ay = 0] = pair(ks.a, f, [0, 0]), [sx, sy = sx] = pair(ks.s, f, [100, 100]);
  const r = (one(ks.r ?? ks.rz, f, 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  let m: M = [c, s, -s, c, x, y];
  const sk = one(ks.sk, f, 0);
  if (sk) { const a = (one(ks.sa, f, 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a); m = times(times(times(m, [ca, sa, -sa, ca, 0, 0]), [1, 0, Math.tan((-sk * Math.PI) / 180), 1, 0, 0]), [ca, -sa, sa, ca, 0, 0]); }
  return times(times(m, [sx / 100, 0, 0, sy / 100, 0, 0]), [1, 0, 0, 1, -ax, -ay]);
}

const unturn = ([a, b, c, d, e, f]: M): M => { const k = a * d - b * c || 1e-9; return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k]; };
/** Old files count colours to 255. */
const hex = (c: number[] | undefined, o = 1): string => c?.slice(0, 3).some((v) => v > 1.01) ? hex(c.map((v) => v / 255), o) : "#" + [...(c ?? [0, 0, 0]).slice(0, 3), ...(o < 0.999 ? [o] : [])].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();

function curve(k: any, closed = false): string {
  if (Array.isArray(k)) k = k[0];
  if (!k?.v?.length) return "";
  const p = (i: number) => k.v[i] as number[], n = k.v.length, shut = k.c ?? closed;
  let d = `M${p(0)[0]} ${p(0)[1]}`;
  for (let i = 1; i < n + (shut ? 1 : 0); i++) {
    const a = i - 1, b = i % n, o = k.o?.[a] ?? [0, 0], q = k.i?.[b] ?? [0, 0];
    d += o[0] || o[1] || q[0] || q[1] ? `C${p(a)[0] + o[0]} ${p(a)[1] + o[1]} ${p(b)[0] + q[0]} ${p(b)[1] + q[1]} ${p(b)[0]} ${p(b)[1]}` : `L${p(b)[0]} ${p(b)[1]}`;
  }
  return d + (shut ? "Z" : "");
}
function outline(it: any, f: number): string {
  if (it.ty === "sh") return curve(value(it.ks, f), it.closed);
  const [x, y] = pair(it.p, f, [0, 0]);
  if (it.ty === "el") { const [w, h] = pair(it.s, f, [0, 0]).map((v) => v / 2); return `M${x} ${y - h}A${w} ${h} 0 0 1 ${x} ${y + h}A${w} ${h} 0 0 1 ${x} ${y - h}Z`; }
  if (it.ty === "rc") {
    const [w, h] = pair(it.s, f, [0, 0]).map((v) => v / 2), r = Math.min(w, h, one(it.r, f, 0)), a = r ? (ex: number, ey: number) => `A${r} ${r} 0 0 1 ${ex} ${ey}` : () => "";
    return `M${x - w + r} ${y - h}L${x + w - r} ${y - h}${a(x + w, y - h + r)}L${x + w} ${y + h - r}${a(x + w - r, y + h)}L${x - w + r} ${y + h}${a(x - w, y + h - r)}L${x - w} ${y - h + r}${a(x - w + r, y - h)}Z`;
  }
  const n = Math.max(3, Math.round(one(it.pt, f, 5))), star = it.sy !== 2, or = one(it.or, f, 0), ir = one(it.ir, f, 0), turn = one(it.r, f, 0), count = star ? n * 2 : n;
  return Array.from({ length: count }, (_, i) => { const a = ((turn - 90 + (360 / count) * i) * Math.PI) / 180, r = star && i % 2 ? ir : or; return `${i ? "L" : "M"}${x + Math.cos(a) * r} ${y + Math.sin(a) * r}`; }).join("") + "Z";
}

interface Part {
  name: string; d?: string; image?: string; size?: [number, number]; text?: any; clips?: Part[]; evenOdd?: boolean;
  place: (t: number) => M; seen: Frame; frame: Frame;
  fill?: any; stroke?: any; only?: boolean;
}

/** @param raw the parsed JSON. Pictures that aren't inside it are looked up in `files`. */
export function importLottie(raw: any, files = new Map<string, Uint8Array>()): { doc: Doc; skipped: string[] } {
  if (!Array.isArray(raw?.layers) || !(+raw.w > 0) || !(+raw.h > 0) || !(+raw.fr > 0)) throw new Error("That isn't a Lottie animation.");
  const formulas = JSON.stringify(raw).includes("$bm_rt");
  const W = +raw.w, H = +raw.h, skipped = new Set<string>(), start = +raw.ip || 0, long = Math.max(1, (+raw.op || 1) - start);
  const seconds = long / raw.fr, fps = Math.min(60, +raw.fr, MOST_FRAMES / seconds), count = Math.max(2, Math.round(seconds * fps) + 1);
  const when = (i: number) => start + Math.min(long - 1e-3, (i / fps) * raw.fr);
  const refs = new Map<string, any>((raw.assets ?? []).map((a: any) => [a.id, a]));
  const assets: Record<string, Asset> = {};

  /** The keyframe, of an outline that changes, where it's largest: a better still than one it grows from. */
  const fullest = (p: any, draw: (f: number) => string, or: number) => {
    if (!moves(p)) return or;
    let best = or, most = -1;
    for (const { t } of p.k) { const d = draw(t), b = d ? bounds(normalise(d)) : { width: 0, height: 0 }; if (b.width * b.height > most * 1.02) { most = b.width * b.height; best = t; } }
    return best;
  };
  function shapes(items: any[], place: Part["place"], seen: Frame, frame: Frame, name: string, out: Part[]) {
    const still = (its: any[], m: string, f: number): string => its.map((it) => {
      if (it.hd) return "";
      if (it.ty === "gr") { const tr = it.it?.find((x: any) => x.ty === "tr"); return still(it.it ?? [], `${m} matrix(${matrixAt(tr, f).join(" ")})`, f); }
      if (!["sh", "el", "rc", "sr"].includes(it.ty)) return "";
      if (moves(it.ks) || [it.s, it.r, it.or, it.ir, it.p].some(moves)) skipped.add("outlines that change shape");
      const d = outline(it, it.ty === "sh" ? fullest(it.ks, (t) => outline(it, t), f) : f);
      return d ? normalise(d, m.trim()) : "";
    }).join("");
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.hd) continue;
      if (it.ty === "gr") {
        const tr = it.it?.find((x: any) => x.ty === "tr");
        shapes(it.it ?? [], (t) => times(place(t), matrixAt(tr, frame(t))), (t) => seen(t) * (one(tr?.o, frame(t), 100) / 100), frame, it.nm && !/^(shape|group|gruppe|grupo)\b/i.test(it.nm) ? it.nm : name, out);
      } else if (["fl", "st", "gf", "gs"].includes(it.ty)) {
        let other = items[i + 1];
        const line = it.ty === "st" || it.ty === "gs";
        // An outline right above a fill is one layer here.
        if (!line || !other || other.hd || !["fl", "gf"].includes(other.ty)) other = null; else i++;
        const f = frame(start), d = still(items.slice(0, i), "", f);
        if (d) out.push({ name, d, place, seen, frame, stroke: line ? it : undefined, fill: line ? other : it });
      } else if (["tm", "rp", "mm", "rd", "pb", "zz", "op"].includes(it.ty)) skipped.add({ tm: "lines that draw themselves", rp: "repeats", rd: "rounded corners added on top" }[it.ty as "tm"] ?? "shape effects");
    }
  }

  function layers(all: any[], frame: Frame, place: Part["place"], seen: Frame, depth: number): Part[] {
    if (depth > 8) return [];
    const by = new Map(all.map((l) => [l.ind, l])), groups: Part[][] = [];
    let matte: Part[] | null = null;
    for (const l of all) {
      if (l.hd && !l.td) { groups.push([]); continue; }
      const chain: any[] = [];
      for (let p = l; p && chain.length < 64; p = by.get(p.parent)) chain.unshift(p.ks);
      const at: Part["place"] = (t) => chain.reduce((m, ks) => times(m, matrixAt(ks, frame(t))), place(t));
      const shown: Frame = (t) => { const f = frame(t); return f >= (l.ip ?? -Infinity) && f < (l.op ?? Infinity) ? (seen(t) * one(l.ks?.o, f, 100)) / 100 : 0; };
      const base = { name: l.nm || "Layer", place: at, seen: shown, frame }, out: Part[] = [];
      if (l.ty === 4) shapes(l.shapes ?? [], at, shown, frame, base.name, out);
      else if (l.ty === 1) out.push({ ...base, d: `M0 0L${l.sw} 0L${l.sw} ${l.sh}L0 ${l.sh}Z`, fill: { ty: "fl", c: { k: (String(l.sc).match(/[0-9a-f]{2}/gi) ?? []).map((h) => parseInt(h, 16) / 255) } } });
      else if (l.ty === 2) {
        const a = refs.get(l.refId), id = a && picture(a);
        if (id) out.push({ ...base, image: id, size: [+a.w, +a.h] }); else skipped.add("pictures that aren't in the file");
      } else if (l.ty === 5) out.push({ ...base, text: l.t?.d?.k?.[0]?.s });
      else if (l.ty === 0) {
        const comp = refs.get(l.refId)?.layers, st = l.st ?? 0, sr = l.sr || 1;
        if (comp) out.push(...layers(comp, (t) => (l.tm ? one(l.tm, frame(t), 0) * raw.fr : (frame(t) - st) / sr), at, shown, depth + 1));
      } else if (l.ty !== 3) skipped.add("sounds, cameras and other unusual layers");
      const clips: Part[] = [], cut = (l.masksProperties ?? []).filter((m: any) => m.mode !== "n" && m.mode !== "f");
      if (l.ty === 0 && l.w > 0 && (l.w !== W || l.h !== H || chain.some((ks) => matrixAt(ks, l.ip ?? 0).some((v, i) => Math.abs(v - ONE[i]) > 1e-3)))) clips.push({ ...base, d: `M0 0L${l.w} 0L${l.w} ${l.h}L0 ${l.h}Z`, seen: () => 1, only: true });
      if (cut.length) {
        if (cut.some((m: any) => !"as".includes(m.mode) || moves(m.pt ?? m.o))) skipped.add("some masks");
        const away = (m: any) => (m.mode === "s") !== !!m.inv, d = cut.map((m: any) => curve(value(m.pt, fullest(m.pt, (t) => curve(value(m.pt, t), m.cl ?? true), frame(start))), m.cl ?? true)).join("");
        if (d) clips.push({ ...base, d: normalise((away(cut[0]) ? ALL : "") + d), seen: () => 1, only: true, evenOdd: cut.some(away) });
      }
      if (l.ef?.length) skipped.add("layer effects");
      if (l.td) { matte = out; groups.push([]); continue; }
      if (l.tt && matte) {
        const m = l.tt <= 2 ? joined(matte, l.tt === 2) : null;
        if (m) clips.unshift(m); else if (l.tt > 2) skipped.add("some masks");
        // Nothing shows through a window that isn't there.
        if (l.tt === 1) for (const p of out) { const was = p.seen, through = matte; p.seen = (t) => (through.some((q) => q.seen(t) > 0.01) ? was(t) : 0); }
      }
      matte = null;
      for (const p of out) p.clips = [...clips, ...(p.clips ?? [])];
      groups.push(out);
    }
    return groups.flat();
  }

  /** Several shapes as one window, as far as they move as one. */
  function joined(parts: Part[], inside: boolean): Part | null {
    const a = parts.find((p) => p.d) ?? (parts[0]?.text && !inside ? parts[0] : null);
    if (!a || !a.d) return a ?? null;
    let d = inside ? ALL : "";
    const at = [0, 0.3, 0.6, 1].map((k) => start + long * k);
    for (const p of parts) {
      if (!p.d) { skipped.add("some masks"); continue; }
      const rel = at.map((t) => times(unturn(a.place(t)), p.place(t)));
      if (p !== a && rel.some((m) => m.some((v, i) => Math.abs(v - rel[0][i]) > 0.02))) { skipped.add("some masks"); continue; }
      d += p === a ? p.d : normalise(p.d, `matrix(${rel[0].join(" ")})`);
    }
    return { ...a, clips: undefined, d: normalise(d), seen: () => 1, fill: undefined, stroke: undefined, only: true, evenOdd: inside };
  }

  function picture(a: any): string | null {
    if (assets[a.id]) return a.id;
    const m = String(a.p ?? "").match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/s);
    const file = files.get(`images/${a.p}`) ?? files.get(`i/${a.p}`);
    if (m) assets[a.id] = { type: m[1], data: m[2] };
    else if (file) { let s = ""; for (let i = 0; i < file.length; i += 0x8000) s += String.fromCharCode(...file.subarray(i, i + 0x8000)); assets[a.id] = { type: /\.jpe?g$/i.test(a.p) ? "image/jpeg" : /\.webp$/i.test(a.p) ? "image/webp" : "image/png", data: btoa(s) }; }
    else return null;
    Object.assign(assets[a.id], { width: +a.w, height: +a.h });
    return a.id;
  }

  // ---- parts to nodes
  const nodes: TeqNode[] = [], made = new Map<Part, string>(), rooms = new Map<string, string>();
  const gradientOf = (g: any, f: number, o: number): Gradient | undefined => {
    const k = list(value(g.g?.k, f)), n = g.g?.p ?? Math.floor(k.length / 4), see = k.slice(n * 4);
    const stops = Array.from({ length: n }, (_, i) => {
      const at = k[i * 4];
      let a = 1;
      if (see.length >= 4) { let j = 0; while (j + 3 < see.length && see[j + 2] < at) j += 2; a = see[j + 1] + (see[j + 3] - see[j + 1]) * Math.min(1, Math.max(0, (at - see[j]) / (see[j + 2] - see[j] || 1))); }
      return { at: Math.min(1, Math.max(0, at)), color: hex(k.slice(i * 4 + 1, i * 4 + 4), a * o) };
    });
    if (stops.length < 2) return;
    const s = pair(g.s, f, [0, 0]), e = pair(g.e, f, [1, 0]), angle = Math.round((Math.atan2(e[1] - s[1], e[0] - s[0]) * 180) / Math.PI);
    return g.t === 2 ? { type: "radial", stops } : { type: "linear", ...(angle && { angle }), stops };
  };

  function add(p: Part): string | null {
    if (made.has(p)) return made.get(p)!;
    const frames = Array.from({ length: count }, (_, i) => { const t = when(i); return { m: p.place(t), o: Math.min(1, Math.max(0, p.seen(t))), f: p.frame(t) }; });
    const size = frames.map(({ m, o }) => o * Math.abs(m[0] * m[3] - m[1] * m[2])), most = Math.max(...size);
    if (!(most > 1e-6)) return null;
    // Drawn as it is when it's first fully there, so nothing is missing while editing.
    const at = size.findIndex((v) => v >= most * 0.99), rest = frames[at];
    let cx = 0, cy = 0, look: Partial<Look> = {};
    const parts = frames.map(({ m }) => { const sx = Math.hypot(m[0], m[1]), det = m[0] * m[3] - m[1] * m[2]; return { sx, sy: sx > 1e-6 ? det / sx : Math.hypot(m[2], m[3]), r: sx > 1e-6 ? (Math.atan2(m[1], m[0]) * 180) / Math.PI : NaN, slant: Math.abs(m[0] * m[2] + m[1] * m[3]) > 0.02 * sx * Math.hypot(m[2], m[3]) }; });
    if (parts.some((q) => q.slant)) skipped.add("slanting");
    const r0 = parts[at];
    let last = r0.r || 0;
    const turns = unwound(parts.map((q) => (last = Number.isNaN(q.r) ? last : q.r))), spin = turns[at];
    const grow = Math.sqrt(Math.abs(r0.sx * r0.sy)), f = rest.f;
    if (p.d) {
      const b = fromBoard(p.d);
      cx = b.x; cy = b.y;
      const { width, height, path, x, y } = fromBoard(normalise(b.path!, `scale(${r0.sx} ${r0.sy})`));
      cx += x / (r0.sx || 1); cy += y / (r0.sy || 1);
      look = { width, height, path: write(parse(path!)) };
      if (p.fill) {
        const o = one(p.fill.o, f, 100) / 100;
        if (p.fill.ty === "fl") look.fill = hex(list(value(p.fill.c, f)), o);
        else { look.gradient = gradientOf(p.fill, f, o); if (!look.gradient) delete look.gradient; }
        if (p.fill.r === 2) look.evenOdd = true;
      }
      if (p.stroke) {
        const w = one(p.stroke.w, f, 1) * grow;
        look.stroke = p.stroke.ty === "st" ? hex(list(value(p.stroke.c, f)), one(p.stroke.o, f, 100) / 100) : gradientOf(p.stroke, f, 1)?.stops[0].color ?? "#000000";
        look.strokeWidth = +w.toFixed(2);
        if (p.stroke.lc === 2) look.cap = "round"; else if (p.stroke.lc === 3) look.cap = "square";
        if (p.stroke.lj === 2) look.join = "round"; else if (p.stroke.lj === 3) look.join = "bevel";
        const dash = (p.stroke.d ?? []).filter((x: any) => x.n !== "o").map((x: any) => +(one(x.v, f, 0) * grow).toFixed(2));
        if (dash.length) look.dash = dash;
      }
      if (p.only) look.fill = "#000000";
      if (p.evenOdd) look.evenOdd = true;
    } else if (p.image) {
      const [w, h] = p.size!;
      cx = w / 2; cy = h / 2;
      look = { width: Math.abs(w * r0.sx), height: Math.abs(h * r0.sy), image: p.image, fit: "fill", ...(r0.sy < 0 && { flipY: true }) };
    } else if (p.text) {
      const s = p.text, text = String(s.t ?? "").replace(/\r|\u0003/g, "\n"), fontSize = +s.s || 16, lh = +s.lh || fontSize * 1.2, lines = text.split("\n");
      if (!text.trim()) return null;
      const k: Partial<Look> = { text, fontSize, fontWeight: /black|heavy/i.test(s.f) ? 900 : /bold/i.test(s.f) ? 700 : /medium|semi/i.test(s.f) ? 600 : 400 };
      const w = Math.max(...lines.map((l) => widthOf(l, k)));
      cx = s.j === 1 ? -w / 2 : s.j === 2 ? 0 : w / 2; cy = ((lines.length - 1) / 2) * lh - fontSize * 0.35;
      look = { ...k, fontSize: +(fontSize * grow).toFixed(2), lineHeight: +(lh / fontSize).toFixed(3), width: w * grow, height: lines.length * lh * grow, textColor: hex(s.fc), align: s.j === 1 ? "right" : s.j === 2 ? "center" : "left" };
    }
    const on = (m: M) => [m[0] * cx + m[2] * cy + m[4], m[1] * cx + m[3] * cy + m[5]], [x0, y0] = on(rest.m), r2 = (v: number) => +v.toFixed(2);
    const id = uid(), tracks: Track[] = [], slack = Math.max(W, H) / 1600;
    const track = (property: Track["property"], values: number[], rest: number, s: number) => { const keys = keysOf(values, rest, s, fps); if (keys) tracks.push({ timeline: "lottie", property, keys }); };
    track("x", frames.map((q) => on(q.m)[0] - x0), 0, slack);
    track("y", frames.map((q) => on(q.m)[1] - y0), 0, slack);
    track("rotation", turns.map((v) => v - spin), 0, 0.25);
    const gx = parts.map((q) => q.sx / (r0.sx || 1)), gy = parts.map((q) => q.sy / (r0.sy || 1));
    if (gx.every((v, i) => Math.abs(v - gy[i]) < 0.003)) track("scale", gx, 1, 0.004); else { track("scaleX", gx, 1, 0.004); track("scaleY", gy, 1, 0.004); }
    track("opacity", frames.map((q) => q.o / (rest.o || 1)), 1, 0.01);
    for (const [from, property] of [[p.fill, "fill"], [p.stroke, "stroke"]] as const) if (from && (from.ty === "fl" || from.ty === "st") && (moves(from.c) || moves(from.o))) {
      const all = frames.map((q) => hex(list(value(from.c, q.f)), one(from.o, q.f, 100) / 100)), keys = all.map((v, i) => ({ t: +(i / fps).toFixed(4), v, ease: "linear" as const })).filter((k, i) => !i || i === all.length - 1 || k.v !== all[i - 1] || k.v !== all[i + 1]);
      if (keys.some((k) => k.v !== keys[0].v)) tracks.push({ timeline: "lottie", property, keys });
    }
    const turn = r2(((((spin + 180) % 360) + 360) % 360) - 180);
    const node: TeqNode = { id, type: p.d ? "path" : p.image ? "image" : "text", name: p.name, look: { x: r2(x0), y: r2(y0), ...look, width: r2(look.width!), height: r2(look.height!), ...(turn && { rotation: turn }), ...(rest.o < 0.995 && { opacity: +rest.o.toFixed(3) }) } as Look };
    if (tracks.length) node.tracks = tracks;
    const windows = (p.clips ?? []).map(add).filter((c): c is string => !!c);
    if (windows.length) node.mask = windows.pop();
    // Windows around that one go on groups, shared by whatever else is seen through them.
    let parent = "";
    for (const w of windows) {
      const key = `${parent}>${w}`;
      if (!rooms.has(key)) {
        const g = uid();
        nodes.push({ id: g, type: "group", name: "Window", look: { x: W / 2, y: H / 2, width: W, height: H }, mask: w, ...(parent && { rig: { parent } }) });
        rooms.set(key, g);
      }
      parent = rooms.get(key)!;
    }
    if (parent) node.rig = { parent };
    made.set(p, id);
    nodes.push(node);
    return id;
  }
  // The first is on top in a Lottie file, and at the back here.
  for (const p of layers(raw.layers, (t) => t, () => ONE, () => 1, 0).reverse()) add(p);
  if (!nodes.length) throw new Error("Nothing in that animation can be brought in.");
  // A still sheet of one colour at the back is the board's own colour.
  const under = nodes[0]?.look;
  let background: string | undefined;
  if (nodes.length > 1 && !nodes[0].tracks && !nodes[0].mask && !nodes[0].rig && !under.rotation && !under.opacity && /^M[^C]*$/.test(under.path ?? "C") && under.fill?.length === 7 && !under.stroke && Math.abs(under.width - W) < 1 && Math.abs(under.height - H) < 1 && Math.abs(under.x - W / 2) < 1 && Math.abs(under.y - H / 2) < 1) { background = under.fill; nodes.shift(); }
  if (formulas) skipped.add("movement worked out by formulas");
  const doc: Doc = {
    format: "teq", formatVersion: FORMAT_VERSION, name: raw.nm || "Animation", board: { id: "board", type: "animated", width: W, height: H, ...(background && { background }) },
    ...(Object.keys(assets).length && { assets }), nodes, timelines: [{ id: "lottie", duration: +seconds.toFixed(3), loop: true, autoplay: true }],
  };
  return { doc, skipped: [...skipped] };
}

/** A .json or .lottie file. */
export async function readLottie(bytes: Uint8Array) {
  if (bytes[0] !== 0x50) {
    let raw;
    try { raw = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error("That isn't a Lottie animation."); }
    return importLottie(raw);
  }
  const { unzip } = await import("./zip"), files = await unzip(bytes), name = [...files.keys()].find((n) => /^(animations|a)\/.+\.json$/.test(n));
  if (!name) throw new Error("That .lottie file has no animation in it.");
  return importLottie(JSON.parse(new TextDecoder().decode(files.get(name)!)), files);
}
export const isLottie = (raw: any) => Array.isArray(raw?.layers) && raw.fr !== undefined && raw.format === undefined;
