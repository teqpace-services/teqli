// The steps between two shapes: outline, place, turn, colours and line, all part of the way.
import { clone, type Look, type TeqNode, uid } from "./model";
import { type Anchor, fromBoard, outlineOf, parse, type Sub, toBoard, write } from "./paths";

const DOTS = 72;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function mixColour(a: string, b: string, t: number): string {
  const ch = (c: string) => [1, 3, 5, 7].map((i) => (i === 7 && c.length < 9 ? 255 : parseInt(c.slice(i, i + 2), 16))), x = ch(a), y = ch(b);
  const out = x.map((v, i) => Math.round(mix(v, y[i], t)).toString(16).padStart(2, "0"));
  return `#${out.slice(0, 3).join("")}${out[3] === "ff" ? "" : out[3]}`.toUpperCase();
}

/** Points at equal distances along an outline. */
function walk({ points, closed }: Sub): [number, number][] {
  const line: [number, number][] = [], n = points.length;
  for (let i = 0; i < n - (closed ? 0 : 1); i++) {
    const a = points[i], b = points[(i + 1) % n], c = [a.x + (a.out?.[0] ?? 0), a.y + (a.out?.[1] ?? 0)], d = [b.x + (b.in?.[0] ?? 0), b.y + (b.in?.[1] ?? 0)];
    for (let k = 0; k < 24; k++) { const t = k / 24, u = 1 - t; line.push([u ** 3 * a.x + 3 * u * u * t * c[0] + 3 * u * t * t * d[0] + t ** 3 * b.x, u ** 3 * a.y + 3 * u * u * t * c[1] + 3 * u * t * t * d[1] + t ** 3 * b.y]); }
  }
  line.push(closed ? line[0] : [points[n - 1].x, points[n - 1].y]);
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const total = far.at(-1)!, out: [number, number][] = [];
  for (let i = 0, j = 1; i < DOTS; i++) {
    const want = (total * i) / (closed ? DOTS : DOTS - 1);
    while (j < far.length - 1 && far[j] < want) j++;
    const k = (want - far[j - 1]) / (far[j] - far[j - 1] || 1);
    out.push([mix(line[j - 1][0], line[j][0], k), mix(line[j - 1][1], line[j][1], k)]);
  }
  return out;
}
const area = (p: [number, number][]) => p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0);
const middle = (p: [number, number][]) => [0, 1].map((k) => p.reduce((s, v) => s + v[k], 0) / p.length);

/** Line the second outline's points up with the first's, so nothing twists on the way. */
function matched(a: [number, number][], b: [number, number][], closed: boolean): [number, number][] {
  const [ax, ay] = middle(a), [bx, by] = middle(b);
  const off = (q: [number, number][], s: number) => q.reduce((sum, _, i) => { const [x, y] = q[(i + s) % q.length]; return sum + (x - bx - a[i][0] + ax) ** 2 + (y - by - a[i][1] + ay) ** 2; }, 0);
  const way = area(a) * area(b) < 0 || (!closed && off([...b].reverse(), 0) < off(b, 0)) ? [...b].reverse() : b;
  if (!closed) return way;
  let best = 0, least = Infinity;
  for (let s = 0; s < way.length; s++) { const v = off(way, s); if (v < least) { least = v; best = s; } }
  return way.map((_, i) => way[(i + best) % way.length]);
}
/** A smooth line through some points, keeping the sharp corners. */
function smooth(p: [number, number][], closed: boolean): Sub {
  const n = p.length, at = (i: number) => p[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))];
  return { closed, points: p.map(([x, y], i): Anchor => {
    const [ax, ay] = at(i - 1), [bx, by] = at(i + 1), turn = Math.abs(Math.atan2((x - ax) * (by - y) - (y - ay) * (bx - x), (x - ax) * (bx - x) + (y - ay) * (by - y)));
    if (turn > 0.6) return { x, y };
    const dx = (bx - ax) / 6, dy = (by - ay) / 6;
    return { x, y, in: [-dx, -dy], out: [dx, dy] };
  }) };
}

/** `steps` new shapes between two, or null if either has no single outline. */
export function blend(a: TeqNode, b: TeqNode, steps: number): TeqNode[] | null {
  const [p, q] = [a, b].map((n) => { const d = outlineOf(n.type, n.look), subs = d ? parse(toBoard(n.look, d)).filter((s) => s.points.length > 1) : []; return subs.length === 1 ? subs[0] : null; });
  if (!p || !q || p.closed !== q.closed) return null;
  const from = walk(p), to = matched(from, walk(q), p.closed), A = a.look, B = b.look;
  const paint = (key: "fill" | "stroke", t: number) => { const x = A[key] ?? (key === "fill" ? A.gradient?.stops[0].color : undefined), y = B[key] ?? (key === "fill" ? B.gradient?.stops[0].color : undefined); return x || y ? mixColour(x ?? `${y!.slice(0, 7)}00`, y ?? `${x!.slice(0, 7)}00`, t) : undefined; };
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / (steps + 1), look = fromBoard(write([smooth(from.map(([x, y], j) => [mix(x, to[j][0], t), mix(y, to[j][1], t)]), p.closed)])) as Look;
    const fill = paint("fill", t), stroke = paint("stroke", t), o = mix(A.opacity ?? 1, B.opacity ?? 1, t);
    if (A.gradient && B.gradient && A.gradient.type === B.gradient.type && A.gradient.stops.length === B.gradient.stops.length) {
      look.gradient = { ...clone(A.gradient), stops: A.gradient.stops.map((s, j) => ({ at: mix(s.at, B.gradient!.stops[j].at, t), color: mixColour(s.color, B.gradient!.stops[j].color, t) })) };
      if (A.gradient.angle || B.gradient.angle) look.gradient.angle = Math.round(mix(A.gradient.angle ?? 0, B.gradient.angle ?? 0, t));
    } else if (fill) look.fill = fill;
    if (stroke) { look.stroke = stroke; look.strokeWidth = +mix(A.stroke ? A.strokeWidth ?? 0 : 0, B.stroke ? B.strokeWidth ?? 0 : 0, t).toFixed(2); look.cap = A.cap; look.join = A.join; if (!look.cap) delete look.cap; if (!look.join) delete look.join; }
    if (o < 1) look.opacity = +o.toFixed(3);
    return { id: uid(), type: "path", name: `Step ${i + 1}`, look };
  });
}
