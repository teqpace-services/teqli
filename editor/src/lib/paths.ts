// Outlines: reading, writing, reshaping and combining them.
// In a document an outline is SVG path data in pixels around the node's centre,
// with absolute M, L, C and Z only.
import svgpath from "svgpath";
import type { Look, NodeType } from "./model";

/** A point on an outline. `in` and `out` are its curve handles, as offsets from the point. */
export interface Anchor { x: number; y: number; in?: [number, number]; out?: [number, number] }
export interface Sub { points: Anchor[]; closed: boolean }

const r = (v: number) => +v.toFixed(2);

/** Any SVG path data, as absolute M, L, C and Z. */
export function normalise(d: string, transform = ""): string {
  const p = svgpath(d);
  if (transform) p.transform(transform);
  const out: string[] = [];
  p.abs().unarc().unshort().iterate((s, _i, x, y) => {
    const a = s.slice(1) as number[];
    switch (s[0]) {
      case "M": out.push(`M${r(a[0])} ${r(a[1])}`); break;
      case "L": out.push(`L${r(a[0])} ${r(a[1])}`); break;
      case "H": out.push(`L${r(a[0])} ${r(y)}`); break;
      case "V": out.push(`L${r(x)} ${r(a[0])}`); break;
      case "C": out.push(`C${a.map(r).join(" ")}`); break;
      case "Q": out.push(`C${[x + (2 / 3) * (a[0] - x), y + (2 / 3) * (a[1] - y), a[2] + (2 / 3) * (a[0] - a[2]), a[3] + (2 / 3) * (a[1] - a[3]), a[2], a[3]].map(r).join(" ")}`); break;
      case "Z": case "z": out.push("Z");
    }
  });
  return out.join("");
}

export function parse(d: string): Sub[] {
  const subs: Sub[] = [];
  let sub: Sub | null = null;
  for (const [, c, args] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const a = (args.match(/-?[\d.]+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    const last = sub?.points.at(-1);
    if (c === "M") subs.push((sub = { points: [{ x: a[0], y: a[1] }], closed: false }));
    else if (!sub || !last) continue;
    else if (c === "L") sub.points.push({ x: a[0], y: a[1] });
    else if (c === "C") {
      if (a[0] !== last.x || a[1] !== last.y) last.out = [a[0] - last.x, a[1] - last.y];
      const p: Anchor = { x: a[4], y: a[5] };
      if (a[2] !== a[4] || a[3] !== a[5]) p.in = [a[2] - a[4], a[3] - a[5]];
      sub.points.push(p);
    } else if (c === "Z") {
      // A last point on top of the first is the same point.
      const first: Anchor = sub.points[0];
      if (sub.points.length > 1 && Math.hypot(last.x - first.x, last.y - first.y) < 0.02) {
        if (last.in) first.in = last.in;
        sub.points.pop();
      }
      sub.closed = true;
      sub = { points: [{ x: first.x, y: first.y }], closed: false }; // where the next command would start
    }
  }
  return subs;
}

export function write(subs: Sub[]): string {
  let d = "";
  const segment = (a: Anchor, b: Anchor) =>
    a.out || b.in
      ? `C${[a.x + (a.out?.[0] ?? 0), a.y + (a.out?.[1] ?? 0), b.x + (b.in?.[0] ?? 0), b.y + (b.in?.[1] ?? 0), b.x, b.y].map(r).join(" ")}`
      : `L${r(b.x)} ${r(b.y)}`;
  for (const { points: p, closed } of subs) {
    if (!p.length) continue;
    d += `M${r(p[0].x)} ${r(p[0].y)}`;
    for (let i = 1; i < p.length; i++) d += segment(p[i - 1], p[i]);
    if (closed) d += (p.at(-1)!.out || p[0].in ? segment(p.at(-1)!, p[0]) : "") + "Z";
  }
  return d;
}

/** The exact box around an outline, curves included. */
export function bounds(d: string) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  const at = (p: number[], t: number) => { const u = 1 - t; return u * u * u * p[0] + 3 * u * u * t * p[1] + 3 * u * t * t * p[2] + t * t * t * p[3]; };
  const turns = (p: number[]) => {
    const a = -p[0] + 3 * p[1] - 3 * p[2] + p[3], b = 2 * (p[0] - 2 * p[1] + p[2]), c = p[1] - p[0];
    if (Math.abs(a) < 1e-9) return Math.abs(b) < 1e-9 ? [] : [-c / b];
    const q = b * b - 4 * a * c;
    return q < 0 ? [] : [(-b + Math.sqrt(q)) / (2 * a), (-b - Math.sqrt(q)) / (2 * a)];
  };
  for (const { points: p, closed } of parse(d)) {
    for (let i = 0; i < p.length; i++) {
      add(p[i].x, p[i].y);
      const a = p[i], b = p[i + 1] ?? (closed ? p[0] : null);
      if (!b || (!a.out && !b.in)) continue;
      const xs = [a.x, a.x + (a.out?.[0] ?? 0), b.x + (b.in?.[0] ?? 0), b.x], ys = [a.y, a.y + (a.out?.[1] ?? 0), b.y + (b.in?.[1] ?? 0), b.y];
      for (const t of [...turns(xs), ...turns(ys)]) if (t > 0 && t < 1) add(at(xs, t), at(ys, t));
    }
  }
  return x0 === Infinity ? { x: 0, y: 0, width: 0, height: 0 } : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

const map = (d: string, f: (x: number, y: number) => [number, number]) =>
  d.replace(/([MLC])([^MLCZ]*)/g, (_, c, args) => {
    const a = (args.match(/-?[\d.]+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    const out: number[] = [];
    for (let i = 0; i + 1 < a.length; i += 2) out.push(...f(a[i], a[i + 1]));
    return c + out.map(r).join(" ");
  });
export const scale = (d: string, sx: number, sy: number) => map(d, (x, y) => [x * sx, y * sy]);
export const shift = (d: string, dx: number, dy: number) => map(d, (x, y) => [x + dx, y + dy]);

const turned = (x: number, y: number, deg = 0): [number, number] => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
};
/** From the node's own pixels to the board's, and back. */
export const toBoard = (look: Look, d: string) =>
  map(d, (x, y) => { const [a, b] = turned(x, y, look.rotation); return [a + look.x, b + look.y]; });
export const pointToNode = (look: Look, x: number, y: number) => turned(x - look.x, y - look.y, -(look.rotation ?? 0));

/** The look that puts an outline given in board pixels on the board. */
export function fromBoard(d: string): Pick<Look, "x" | "y" | "width" | "height" | "path"> {
  const b = bounds(d), x = b.x + b.width / 2, y = b.y + b.height / 2;
  return { x: r(x), y: r(y), width: Math.max(1, r(b.width)), height: Math.max(1, r(b.height)), path: shift(d, -r(x), -r(y)) };
}

/** After points have moved: make the box fit the outline again, without the outline moving on the board. */
export function recentre(look: Look, d: string): Partial<Look> {
  const b = bounds(d), cx = b.x + b.width / 2, cy = b.y + b.height / 2, [dx, dy] = turned(cx, cy, look.rotation);
  return { path: shift(d, -cx, -cy), width: Math.max(1, r(b.width)), height: Math.max(1, r(b.height)), x: r(look.x + dx), y: r(look.y + dy) };
}

/** A node's shape as an outline, for editing its points or combining it. */
export function outlineOf(type: NodeType, look: Look): string | null {
  const w = look.width / 2, h = look.height / 2;
  if (type === "path") return look.path ?? "";
  const k = 0.5523;
  if (type === "ellipse") {
    return write([{ closed: true, points: [
      { x: 0, y: -h, in: [-w * k, 0], out: [w * k, 0] }, { x: w, y: 0, in: [0, -h * k], out: [0, h * k] },
      { x: 0, y: h, in: [w * k, 0], out: [-w * k, 0] }, { x: -w, y: 0, in: [0, h * k], out: [0, -h * k] },
    ] }]);
  }
  if (type === "rect" || type === "frame" || type === "image") {
    const q = Math.min(look.cornerRadius ?? 0, w, h), c = q * k;
    if (!q) return `M${r(-w)} ${r(-h)}L${r(w)} ${r(-h)}L${r(w)} ${r(h)}L${r(-w)} ${r(h)}Z`;
    return write([{ closed: true, points: [
      { x: -w + q, y: -h, in: [-c, 0] }, { x: w - q, y: -h, out: [c, 0] }, { x: w, y: -h + q, in: [0, -c] }, { x: w, y: h - q, out: [0, c] },
      { x: w - q, y: h, in: [c, 0] }, { x: -w + q, y: h, out: [-c, 0] }, { x: -w, y: h - q, in: [0, c] }, { x: -w, y: -h + q, out: [0, -c] },
    ] }]);
  }
  return null;
}

export type ShapeKind = "polygon" | "star" | "line" | "arrow";
/** Ready-made outlines that fill a w × h box around (0, 0). */
export function shape(kind: ShapeKind, w: number, h: number, sides = kind === "star" ? 5 : 6): string {
  if (kind === "line") return `M${r(-w / 2)} 0L${r(w / 2)} 0`;
  if (kind === "arrow") { const q = Math.min(h / 2, w / 2); return `M${r(-w / 2)} 0L${r(w / 2)} 0M${r(w / 2 - q)} ${r(-q)}L${r(w / 2)} 0L${r(w / 2 - q)} ${r(q)}`; }
  const n = kind === "star" ? sides * 2 : sides;
  const raw = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, q = kind === "star" && i % 2 ? 0.45 : 1;
    return `${i ? "L" : "M"}${(Math.cos(a) * q * 1000).toFixed(3)} ${(Math.sin(a) * q * 1000).toFixed(3)}`;
  }).join("") + "Z";
  const b = bounds(raw);
  return scale(shift(raw, -(b.x + b.width / 2), -(b.y + b.height / 2)), w / b.width, h / b.height);
}

export type Combine = "unite" | "subtract" | "intersect" | "exclude";
let scope: Promise<any> | null = null;
/** paper.js, loaded the first time shapes are combined or simplified. */
const paper = () => (scope ??= import("paper/dist/paper-core").then((m) => {
  const p = (m as any).default ?? m;
  p.setup(new p.Size(1, 1));
  return p;
}));

/** Combine outlines given in board pixels, back to front. Subtract cuts the others out of the first. */
export async function combine(how: Combine, parts: { d: string; evenOdd?: boolean }[]): Promise<string> {
  const p = await paper();
  const items = parts.map((x) => new p.CompoundPath({ pathData: x.d, fillRule: x.evenOdd ? "evenodd" : "nonzero", insert: false }));
  const result = items.slice(1).reduce((a: any, b: any) => a[how](b, { insert: false }), items[0]);
  return normalise(result.pathData ?? "");
}

/** Whether the outline turns sharply at a point. */
function isCorner(before: Anchor, p: Anchor, after: Anchor): boolean {
  const a = p.in ?? [before.x + (before.out?.[0] ?? 0) - p.x, before.y + (before.out?.[1] ?? 0) - p.y];
  const b = p.out ?? [after.x + (after.in?.[0] ?? 0) - p.x, after.y + (after.in?.[1] ?? 0) - p.y];
  const turn = Math.atan2(-a[0] * b[1] + a[1] * b[0], -a[0] * b[0] - a[1] * b[1]);
  return Math.abs(turn) > 0.35;
}

/** Fewer points, nearly the same shape. Corners stay where they are; what's between them is smoothed. */
export async function simplify(d: string, tolerance = 1): Promise<string> {
  const p = await paper();
  const out = parse(d).map((s): Sub => {
    const pts = s.points, n = pts.length;
    if (n < 4) return s;
    const corners = pts.flatMap((x, i) => {
      if (!s.closed && (i === 0 || i === n - 1)) return [i];
      return isCorner(pts[(i - 1 + n) % n], x, pts[(i + 1) % n]) ? [i] : [];
    });
    // A closed outline with no corners starts anywhere; its first point is kept.
    if (!corners.length) corners.push(0);
    const result: Anchor[] = [];
    const runs = s.closed ? corners.length : corners.length - 1;
    for (let r = 0; r < runs; r++) {
      const from = corners[r], to = corners[r + 1] ?? corners[0] + n;
      const run = Array.from({ length: to - from + 1 }, (_, i) => pts[(from + i) % n]);
      let anchors = run;
      if (run.length > 2) {
        const path = new p.Path({ segments: run.map((a) => [[a.x, a.y], a.in ?? [0, 0], a.out ?? [0, 0]]), insert: false });
        path.simplify(tolerance);
        if (path.segments.length < run.length) {
          anchors = path.segments.map((g: any): Anchor => ({
            x: g.point.x, y: g.point.y,
            ...(g.handleIn.length > 0.01 ? { in: [g.handleIn.x, g.handleIn.y] } : {}), ...(g.handleOut.length > 0.01 ? { out: [g.handleOut.x, g.handleOut.y] } : {}),
          }));
        }
      }
      const last = result.at(-1), first = { ...anchors[0] };
      if (last) { if (first.out) last.out = first.out; else delete last.out; } else { if (s.closed) delete first.in; result.push(first); }
      result.push(...anchors.slice(1).map((a) => ({ ...a })));
    }
    if (s.closed) { const end = result.pop()!; if (end.in) result[0].in = end.in; else delete result[0].in; }
    return { points: result, closed: s.closed };
  });
  return write(out);
}
