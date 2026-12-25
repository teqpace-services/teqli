// One design, another size. Things keep their own proportions; the space between them changes.
import { settle, widthOf } from "./compose";
import { boxOf, clone, type Doc, type Look, type Rect, type TeqNode, union, withParts } from "./model";
import { scale } from "./paths";

/** Make a node, and everything about how it looks and moves, `k` times as large. Its place is set by the caller. */
export function scaleNode(n: TeqNode, k: number) {
  const l = n.look;
  const times = (o: object, ...keys: string[]) => { const r = o as Record<string, number>; for (const key of keys) if (typeof r[key] === "number") r[key] = +(r[key] * k).toFixed(2); };
  times(l, "width", "height", "cornerRadius", "strokeWidth", "fontSize", "letterSpacing", "textStrokeWidth", "blur");
  if (l.path) l.path = scale(l.path, k, k);
  if (l.textPath) l.textPath = scale(l.textPath, k, k);
  if (l.corners) l.corners = l.corners.map((v) => +(v * k).toFixed(2)) as typeof l.corners;
  if (l.strokes) { l.strokes = clone(l.strokes); for (const s of l.strokes) times(s, "width"); }
  if (l.shadows) { l.shadows = clone(l.shadows); for (const s of l.shadows) times(s, "x", "y", "blur", "spread"); }
  if (l.runs) { l.runs = clone(l.runs); for (const r of l.runs) times(r, "fontSize"); }
  if (l.shadow) { l.shadow = { ...l.shadow }; times(l.shadow, "x", "y", "blur"); }
  if (l.dash) l.dash = l.dash.map((d) => +(d * k).toFixed(2));
  if (n.limits) times(n.limits, "minW", "maxW", "minH", "maxH");
  if (n.layout) { times(n.layout, "gap", "right", "bottom"); n.layout.padding = n.layout.padding.map((p) => +(p * k).toFixed(2)) as [number, number]; }
  if (n.rig) times(n.rig, "look");
  for (const b of n.behavior?.behaviors ?? []) times(b, "wander", "radius", "gap");
  for (const s of Object.values(n.states ?? {})) times(s, "x", "y");
  for (const t of n.tracks ?? []) if (t.property === "x" || t.property === "y") for (const key of t.keys) key.v = +(Number(key.v) * k).toFixed(2);
  for (const o of Object.values(n.instance?.overrides ?? {})) times(o, "width", "height", "cornerRadius", "strokeWidth", "fontSize");
}

const meet = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Where a layer's ink is. Text set to one side rarely fills its box. */
export function inkOf(n: TeqNode): Rect {
  const b = boxOf(n), l = n.look;
  if (n.type !== "text" || !l.lines?.length || l.rotation) return b;
  const w = Math.min(b.width, Math.max(...l.lines.map((t) => widthOf(t, l) + t.length * (l.letterSpacing ?? 0))));
  return { ...b, width: w, x: l.align === "left" ? b.x : l.align === "right" ? b.x + b.width - w : b.x + (b.width - w) / 2 };
}

/** Give the board a new size and lay everything out again to suit it. */
export function resizeBoard(doc: Doc, width: number, height: number) {
  if (doc.board.width === width && doc.board.height === height) return;
  // A taller or wider board may have room for larger things. Keep them only if nothing runs into anything else.
  const before = clone(doc);
  for (const grow of [1.35, 1.15, 1]) {
    const next = clone(before);
    if (lay(next, width, height, grow) || grow === 1) { doc.board = next.board; doc.nodes = next.nodes; break; }
  }
  settle(doc);
}

function lay(doc: Doc, width: number, height: number, most: number): boolean {
  const W = doc.board.width, H = doc.board.height, nodes = doc.nodes ?? [];
  doc.board.width = width; doc.board.height = height;
  const k = Math.min(width / W, height / H), near = Math.min(W, H) * 0.02, close = Math.min(W, H) * 0.035;
  const grow = Math.min(most, Math.sqrt(Math.max(width / W, height / H) / k));

  const tops = nodes.filter((n) => !n.rig);
  const about = tops.map((n) => {
    const all = withParts(doc, [n.id]), box = n.type === "group" ? boxOf(n) : union(all.map(inkOf))!;
    const left = box.x <= near, right = box.x + box.width >= W - near, top = box.y <= near, bottom = box.y + box.height >= H - near;
    return { n, all, box, left, right, top, bottom, fillsX: left && right, fillsY: top && bottom };
  });
  const place = (a: (typeof about)[0], s: number, x: number, y: number) => {
    const { box } = a, cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    for (const n of a.all) { n.look.x = +(x + (n.look.x - cx) * s).toFixed(2); n.look.y = +(y + (n.look.y - cy) * s).toFixed(2); scaleNode(n, s); }
  };
  /** Stretch something that reaches two opposite sides so that it still does. */
  const stretch = (a: (typeof about)[0]) => {
    const { box, n } = a, l = n.look as Look;
    const x0 = box.x * k, sx = a.fillsX ? width / W : k, sy = a.fillsY ? height / H : a.top || a.bottom ? Math.min(height / H, k * grow) : k;
    const w = box.width * sx, h = box.height * sy;
    const x = a.fillsX ? box.x * sx + w / 2 : a.left ? x0 + w / 2 : a.right ? width - (W - box.x - box.width) * k - w / 2 : ((box.x + box.width / 2) / W) * width;
    const y = a.fillsY ? box.y * sy + h / 2 : a.top ? box.y * k + h / 2 : a.bottom ? height - (H - box.y - box.height) * k - h / 2 : ((box.y + box.height / 2) / H) * height;
    Object.assign(l, { x: +x.toFixed(2), y: +y.toFixed(2), width: +w.toFixed(2), height: +h.toFixed(2) });
    if (l.path) l.path = scale(l.path, sx, sy);
    if (l.cornerRadius) l.cornerRadius = +(l.cornerRadius * k).toFixed(2);
    if (l.corners) l.corners = l.corners.map((v) => +(v * k).toFixed(2)) as typeof l.corners;
    if (l.strokeWidth) l.strokeWidth = +(l.strokeWidth * k).toFixed(2);
    return { from: box, to: { x: x - w / 2, y: y - h / 2, width: w, height: h } };
  };

  const plain = (a: (typeof about)[0]) => a.all.length === 1 && !a.n.look.rotation && ["rect", "path", "image"].includes(a.n.type) && !a.n.look.text;
  const wide = about.filter((a) => (a.fillsX || a.fillsY) && plain(a));
  const panels = wide.map(stretch);
  // Things that touch or nearly touch stay together: an icon on its circle, the lines of a heading.
  const groups: (typeof about)[] = [];
  for (const a of about.filter((a) => !wide.includes(a))) {
    const on = groups.filter((g) => g.some((b) => meet({ x: a.box.x - close, y: a.box.y - close, width: a.box.width + close * 2, height: a.box.height + close * 2 }, b.box)));
    const merged = [...on.flat(), a];
    for (const g of on) groups.splice(groups.indexOf(g), 1);
    groups.push(merged);
  }
  const placed: { was: Rect; is: Rect }[] = [];
  for (const g of groups) {
    const box = union(g.map((a) => a.box))!, cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    // What sits on a panel follows the panel; anything else follows the board.
    const on = panels.map((p) => p).reverse().find((p) => p.from.width * p.from.height < W * H * 0.95 && cx > p.from.x && cx < p.from.x + p.from.width && cy > p.from.y && cy < p.from.y + p.from.height);
    const from = on?.from ?? { x: 0, y: 0, width: W, height: H }, to = on?.to ?? { x: 0, y: 0, width, height };
    const room = Math.min(to.width / from.width, to.height / from.height);
    const s = Math.min(room * grow, (to.width * 0.98) / box.width, (to.height * 0.98) / box.height, k * grow * 1.6);
    const hold = (c: number, size: number, b0: number, bl: number, inside: boolean) => (inside ? Math.min(b0 + bl - size / 2, Math.max(b0 + size / 2, c)) : c);
    const along = (c: number, size: number, a0: number, al: number, b0: number, bl: number, start: boolean, end: boolean) => {
      const before = c - size / 2 - a0, after = a0 + al - c - size / 2;
      if (start && !end) return b0 + before * s + (size * s) / 2; // runs off one side: keep it there
      if (end && !start) return b0 + bl - after * s - (size * s) / 2;
      // Set close to the start: keep that margin.
      if (before > 0 && before < after * 0.45) return b0 + before * s + (size * s) / 2;
      if (after > 0 && after < before * 0.45) return b0 + bl - after * s - (size * s) / 2;
      // Else in the same place between the two sides, judged by the space left over.
      const spare = before + after;
      return b0 + (spare > 0 ? (before / spare) * (bl - size * s) : (bl - size * s) / 2) + (size * s) / 2;
    };
    const inX = box.x >= from.x && box.x + box.width <= from.x + from.width, inY = box.y >= from.y && box.y + box.height <= from.y + from.height;
    const x = hold(along(cx, box.width, from.x, from.width, to.x, to.width, g.some((a) => a.left), g.some((a) => a.right)), box.width * s, to.x, to.width, inX);
    const y = hold(along(cy, box.height, from.y, from.height, to.y, to.height, g.some((a) => a.top), g.some((a) => a.bottom)), box.height * s, to.y, to.height, inY);
    placed.push({ was: box, is: { x: x - (box.width * s) / 2, y: y - (box.height * s) / 2, width: box.width * s, height: box.height * s } });
    for (const a of g) {
      const ax = a.box.x + a.box.width / 2, ay = a.box.y + a.box.height / 2;
      place(a, s, x + (ax - cx) * s, y + (ay - cy) * s);
    }
  }
  return placed.every((a, i) => placed.slice(i + 1).every((b) => !meet(a.is, b.is)));
}
