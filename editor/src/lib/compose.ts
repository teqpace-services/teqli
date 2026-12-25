// Groups, frames, auto-layout and components. All of it is worked out here and
// written into plain nodes, so players never have to know how it was arranged.
import {
  boxOf, clone, copyNodes, type Doc, find, holderOf, holds, type Layout, type Look, moveNodes, partsOf, type Pin, type Rect,
  type TeqNode, type Token, uid, union, withParts,
} from "./model";
import { syncElements } from "./element-kit";
import { OWN, ownInputs, reinput } from "./uses";
import { curvePath } from "../../../bindings/web/player.js";
import { bounds, scale } from "./paths";
import { follow, isRich, layOut } from "./rich";
import { fillIn } from "./style";

const rad = (deg = 0) => (deg * Math.PI) / 180;
const near = (a: number, b: number) => Math.abs(a - b) < 0.005;
const r2 = (v: number) => +v.toFixed(2);

// ---- text ---------------------------------------------------------------------

export type Measure = (text: string, look: Look) => number;
let measure: Measure = (text, look) => text.length * (look.fontSize ?? 16) * 0.55;
/** The editor measures with a canvas; tests and scripts use the estimate. */
export const setMeasure = (f: Measure) => { measure = f; };
export const widthOf = (text: string, look: Partial<Look>) => measure(text, look as Look);
export const lineGap = (look: Look) => (look.fontSize ?? 16) * (look.lineHeight ?? 1.25);

/** Pieces of a word that is too wide: at its hyphens, then wherever it has to. */
function pieces(word: string, look: Look): string[] {
  const fits = (t: string) => measure(t, look) <= look.width + 0.01;
  return word.split(/(?<=[-/@._])/).flatMap((bit) => {
    const out: string[] = [];
    let now = "";
    for (const { segment } of new Intl.Segmenter().segment(bit)) { if (now && !fits(now + segment)) { out.push(now); now = ""; } now += segment; }
    return [...out, now];
  });
}

/** Break text to a width. A word wider than the box gets a line to itself, or with `hard` is broken too. */
export function breakLines(text: string, look: Look, hard = false): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/ +/)) {
      const next = line ? `${line} ${word}` : word;
      const wide = measure(next, look) > look.width + 0.01;
      if (wide && hard && measure(word, look) > look.width + 0.01) {
        if (line) { out.push(line); line = ""; }
        for (const bit of pieces(word, look)) if (line && measure(line + bit, look) > look.width + 0.01) { out.push(line); line = bit; } else line += bit;
      } else if (line && wide) { out.push(line); line = word; } else line = next;
    }
    out.push(line);
  }
  return out;
}

export function fitText(n: TeqNode) {
  const k = n.look;
  if (!isRich(k) || k.textPath || k.curve) delete k.pieces;
  if (!k.text) { delete k.lines; delete k.runs; return; }
  if (k.textPath && n.type === "text") {
    delete k.lines;
    const b = bounds(k.textPath);
    return resizeFrom(n, Math.max(1, b.width), Math.max(1, b.height), 0, 0);
  }
  if (isRich(k) && !k.textPath && !k.curve) {
    if (k.list) k.align = "left";
    const { lines, pieces, wide } = layOut(k, measure, !!n.part);
    if (JSON.stringify(lines) !== JSON.stringify(k.lines)) k.lines = lines;
    if (JSON.stringify(pieces) !== JSON.stringify(k.pieces)) k.pieces = pieces;
    if (n.type === "text") resizeFrom(n, k.wrap ? k.width : Math.max(1, Math.ceil(wide)), Math.ceil(lines.length * lineGap(k)), k.wrap ? 0 : k.align === "left" ? -1 : k.align === "right" ? 1 : 0, -1);
    return;
  }
  if (!k.wrap) {
    delete k.lines;
    if (n.type !== "text") return;
    const lines = k.text.split("\n");
    resizeFrom(n, Math.max(1, Math.ceil(Math.max(...lines.map((l) => measure(l, k))))), Math.ceil(lines.length * lineGap(k)) + Math.ceil(curvePath({ ...k, width: Math.max(...lines.map((l) => measure(l, k))) })?.bend ?? 0), k.align === "left" ? -1 : k.align === "right" ? 1 : 0, -1);
    return;
  }
  const lines = breakLines(k.text, k, !!n.part);
  if (JSON.stringify(lines) !== JSON.stringify(k.lines)) k.lines = lines;
  if (n.type === "text") resizeFrom(n, k.width, Math.ceil(lines.length * lineGap(k)), 0, -1);
}

/** New size, with one side (-1 start, 0 centre, 1 end) staying where it is. */
function resizeFrom(n: TeqNode, width: number, height: number, sx: number, sy: number) {
  const k = n.look;
  if (near(width, k.width) && near(height, k.height)) return;
  const [dx, dy] = turn((-sx * (width - k.width)) / 2, (-sy * (height - k.height)) / 2, k.rotation);
  k.x = r2(k.x + dx); k.y = r2(k.y + dy); k.width = r2(width); k.height = r2(height);
}

function turn(x: number, y: number, deg = 0): [number, number] {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return [x * c - y * s, x * s + y * c];
}

// ---- moving, turning and resizing with contents -----------------------------------

const toLocal = (f: Look, x: number, y: number) => turn(x - f.x, y - f.y, -(f.rotation ?? 0));
const toBoard = (f: Look, x: number, y: number): [number, number] => {
  const [a, b] = turn(x, y, f.rotation);
  return [f.x + a, f.y + b];
};

/** A copy of a node and everything in it, the node first. What `resizeTo` starts from. */
export const snapshot = (doc: Doc, id: string): TeqNode[] => {
  const all = withParts(doc, [id]);
  return clone([all.find((n) => n.id === id)!, ...all.filter((n) => n.id !== id)]);
};

/** Turn a node to an angle, and everything attached to it around its centre. */
export function rotateTo(doc: Doc, id: string, deg: number) {
  const top = find(doc, id)!, by = deg - (top.look.rotation ?? 0);
  if (!by) return;
  for (const n of withParts(doc, [id])) {
    if (n !== top) {
      const [x, y] = turn(n.look.x - top.look.x, n.look.y - top.look.y, by);
      n.look.x = r2(top.look.x + x); n.look.y = r2(top.look.y + y);
    }
    const a = r2(((((n.look.rotation ?? 0) + by + 180) % 360) + 360) % 360 - 180);
    if (a) n.look.rotation = a; else delete n.look.rotation;
  }
}

/**
 * Give a node a new place and size, starting from how it and its contents were
 * (`from`, the node first). A group scales its contents. A frame moves or
 * stretches them as their `pin` says.
 */
export function resizeTo(doc: Doc, from: TeqNode[], to: Partial<Pick<Look, "x" | "y" | "width" | "height">>) {
  const was = from[0], now = find(doc, was.id);
  if (!now) return;
  const k = { ...was.look, ...to };
  const sx = k.width / (was.look.width || 1), sy = k.height / (was.look.height || 1);
  Object.assign(now.look, { x: r2(k.x), y: r2(k.y), width: k.width, height: k.height });
  if (was.look.path) now.look.path = scale(was.look.path, sx, sy);
  if (was.look.textPath) now.look.textPath = scale(was.look.textPath, sx, sy);
  for (const child of from.filter((n) => n.rig?.parent === was.id)) {
    const own = [child, ...withParts({ nodes: from } as Doc, [child.id]).filter((n) => n !== child)];
    const [x, y] = toLocal(was.look, child.look.x, child.look.y);
    let { width, height } = child.look, lx = x, ly = y;
    if (was.type === "group") {
      // A part turned a quarter is stretched along its own directions, not the group's.
      const quarter = Math.round(((child.look.rotation ?? 0) - (was.look.rotation ?? 0)) / 90) % 2 !== 0;
      lx *= sx; ly *= sy; width *= quarter ? sy : sx; height *= quarter ? sx : sy;
    } else if (was.type === "frame" && !was.layout) {
      [lx, width] = pinned(child.pin?.x, x, width, was.look.width, k.width);
      [ly, height] = pinned(child.pin?.y, y, height, was.look.height, k.height);
    }
    const [bx, by] = toBoard(k, lx, ly);
    resizeTo(doc, own, { x: bx, y: by, width: Math.max(1, r2(width)), height: Math.max(1, r2(height)) });
  }
}

function pinned(to: Pin["x"], at: number, size: number, was: number, now: number): [number, number] {
  const grew = now - was;
  switch (to) {
    case "end": return [at + grew / 2, size];
    case "center": return [at, size];
    case "both": return [at, size + grew];
    case "scale": return [(at * now) / was, (size * now) / was];
    default: return [at - grew / 2, size]; // keep the distance from the left or top
  }
}

// ---- auto-layout and group boxes ----------------------------------------------------

export const defaultLayout = (): Layout => ({ direction: "row", gap: 12, padding: [16, 12], align: "center", justify: "start", hug: true });

function place(doc: Doc, n: TeqNode, frame: TeqNode, lx: number, ly: number, width: number, height: number) {
  const [x, y] = toBoard(frame.look, lx, ly);
  const turned = (frame.look.rotation ?? 0) - (n.look.rotation ?? 0);
  if (Math.abs(turned) > 0.01) rotateTo(doc, n.id, frame.look.rotation ?? 0);
  if (!near(width, n.look.width) || !near(height, n.look.height)) {
    resizeTo(doc, snapshot(doc, n.id), { x, y, width: r2(width), height: r2(height) });
  } else if (!near(x, n.look.x) || !near(y, n.look.y)) {
    moveNodes(doc, [n.id], r2(x) - n.look.x, r2(y) - n.look.y);
  }
}

function arrange(doc: Doc, frame: TeqNode) {
  const o = frame.layout!, parts = partsOf(doc, frame.id).filter((n) => !n.pin?.free);
  if (!parts.length) return;
  const row = o.direction === "row", [px, py] = o.padding;
  const right = o.right ?? px, bottom = o.bottom ?? py;
  // Both ends together, and how far uneven ends push the middle.
  const ends = row ? px + right : py + bottom, sides = row ? py + bottom : px + right, shiftA = (row ? px - right : py - bottom) / 2, shiftB = (row ? py - bottom : px - right) / 2;
  const within = (n: TeqNode, v: number, wide: boolean) => { const l = n.limits; return l ? Math.max((wide ? l.minW : l.minH) ?? 1, Math.min((wide ? l.maxW : l.maxH) ?? Infinity, v)) : v; };
  const along = (n: TeqNode) => (row ? n.look.width : n.look.height), across = (n: TeqNode) => (row ? n.look.height : n.look.width);
  const room = (row ? frame.look.width : frame.look.height) - ends;

  const lines: TeqNode[][] = [[]];
  let used = 0;
  for (const n of parts) {
    if (o.wrap && !o.hug && lines.at(-1)!.length && used + along(n) > room + 0.01) { lines.push([]); used = 0; }
    lines.at(-1)!.push(n);
    used += along(n) + o.gap;
  }
  const deep = lines.map((l) => Math.max(...l.map(across)));
  const content = Math.max(...lines.map((l) => l.reduce((s, n) => s + along(n), 0) + o.gap * (l.length - 1)));
  const depth = deep.reduce((a, b) => a + b, 0) + o.gap * (lines.length - 1);
  if (o.hug) {
    const a = content + ends, b = depth + sides;
    resizeFrom(frame, within(frame, row ? a : b, true), within(frame, row ? b : a, false), -1, -1);
  }
  const A = (row ? frame.look.width : frame.look.height) - ends, B = (row ? frame.look.height : frame.look.width) - sides;
  // One line gets the frame's whole depth; several are packed from the start.
  let at = lines.length > 1 ? -B / 2 : 0;
  lines.forEach((line, li) => {
    const size = lines.length > 1 ? deep[li] : B, middle = lines.length > 1 ? at + size / 2 : 0;
    at += size + o.gap;
    const spare = A - line.reduce((s, n) => s + along(n), 0) - o.gap * (line.length - 1);
    // Share what is left between those that grow. One that reaches its limit leaves the rest to the others.
    const long = new Map(line.map((n) => [n, along(n)])), growing = new Set(o.hug ? [] : line.filter((n) => n.pin?.grow));
    let left = spare;
    for (let turn = 0; growing.size && Math.abs(left) > 0.01 && turn < 20; turn++) {
      const each = left / growing.size;
      for (const n of [...growing]) { const was = long.get(n)!, to = within(n, Math.max(1, was + each), row); long.set(n, to); left -= to - was; if (Math.abs(to - was - each) > 0.001) growing.delete(n); }
    }
    const gap = o.justify === "between" && line.length > 1 && left > 0 ? o.gap + left / (line.length - 1) : o.gap;
    let p = -A / 2 + (o.justify === "center" ? left / 2 : o.justify === "end" ? left : 0);
    for (const n of line) {
      const a = Math.max(1, long.get(n)!), b = n.pin?.stretch ? within(n, Math.max(1, size), !row) : across(n);
      const q = o.align === "start" ? middle - size / 2 + b / 2 : o.align === "end" ? middle + size / 2 - b / 2 : middle;
      if (row) place(doc, n, frame, p + a / 2 + shiftA, q + shiftB, a, b);
      else place(doc, n, frame, q + shiftB, p + a / 2 + shiftA, b, a);
      p += a + gap;
    }
  });
}

/** Make a group's box fit what is in it, in the group's own direction. */
function hugGroup(doc: Doc, g: TeqNode) {
  const parts = partsOf(doc, g.id);
  if (!parts.length) return;
  const boxes = parts.map((n) => {
    const [x, y] = toLocal(g.look, n.look.x, n.look.y);
    return boxOf({ ...n, look: { ...n.look, x, y, rotation: (n.look.rotation ?? 0) - (g.look.rotation ?? 0) } });
  });
  const b = union(boxes)!, [x, y] = toBoard(g.look, b.x + b.width / 2, b.y + b.height / 2);
  const to = { x: r2(x), y: r2(y), width: Math.max(1, r2(b.width)), height: Math.max(1, r2(b.height)) };
  for (const [k, v] of Object.entries(to) as [keyof typeof to, number][]) if (!near(g.look[k], v)) g.look[k] = v;
}

const LETTERS = ["font", "fontSize", "lineHeight", "fontWeight", "letterSpacing"] as const;
/** Put each token's value into the looks that follow it. A key is a look property, `words` or `shadow`, `gap`, `sides` and `ends` of a layout, or `states.<name>.<property>`. */
export function applyTokens(doc: Doc) {
  if (!doc.tokens) return;
  const values = new Map(doc.tokens.map((t) => [t.id, t.value]));
  for (const at of [doc.board, ...(doc.nodes ?? [])]) followTokens(at, values);
}
export function followTokens(at: Doc["board"] | TeqNode, values: Map<string, Token["value"]>) {
  if (!at.tokens) return;
  const set = (to: Record<string, any>, k: string, v: unknown) => { if (typeof v === "object" ? JSON.stringify(to[k]) !== JSON.stringify(v) : to[k] !== v) to[k] = typeof v === "object" ? clone(v) : v; };
  {
    const n = "look" in at ? at : null, look = (n ? n.look : at) as unknown as Record<string, any>;
    for (const [k, id] of Object.entries(at.tokens)) {
      const v = values.get(id), layout = k === "gap" || k === "sides" || k === "ends";
      if (v === undefined) { if (layout && n && !values.has(id)) continue; delete at.tokens[k]; continue; }
      if (layout) { if (n?.layout) { if (k === "gap") set(n.layout as any, "gap", Number(v)); else set(n.layout.padding as any, k === "sides" ? "0" : "1", Number(v)); } }
      else if (k === "words") { if (typeof v === "object") for (const p of LETTERS) { const to = (v as Record<string, unknown>)[p]; if (to === undefined) { if (look[p] !== undefined) delete look[p]; } else set(look, p, to); } }
      else if (k === "hintColor") { if (n?.field) set(n.field as any, k, v); }
      else if (k.startsWith("states.")) { const [, name, p] = k.split("."), state = n?.states?.[name]; if (state) set(state as any, p, v); else delete at.tokens[k]; }
      else set(look, k, v);
    }
    if (!Object.keys(at.tokens).length) delete at.tokens;
  }
}

/** Bring everything that is worked out up to date. Run after every change. */
export function settle(doc: Doc, again = true) {
  fillIn(doc);
  const drawn = syncElements(doc);
  applyTokens(doc);
  syncInstances(doc);
  ownInputs(doc);
  for (const n of doc.nodes ?? []) fitText(n);
  const depth = (n: TeqNode) => { let d = 0; for (let p = holderOf(doc, n); p && d < 99; p = holderOf(doc, p)) d++; return d; };
  const holders = (doc.nodes ?? []).filter(holds).sort((a, b) => depth(b) - depth(a));
  // Inside out to find sizes, then once more because stretching a frame moves what is in it.
  for (const pass of [0, 1]) for (const n of holders) {
    if (n.type === "group") hugGroup(doc, n);
    else if (n.layout) arrange(doc, n);
    if (pass === 0 && n.layout) for (const p of partsOf(doc, n.id)) if (p.look.wrap) fitText(p);
  }
  // A frame that stretched an element: draw it again at that width.
  if (again && drawn.some(([id, w]) => { const n = find(doc, id); return n && !near(n.look.width, w); })) settle(doc, false);
}

// ---- grouping ---------------------------------------------------------------------------

/** Only the outermost of these: nothing whose holder is also in the list. */
export function outermost(doc: Doc, ids: string[]): TeqNode[] {
  return (doc.nodes ?? []).filter((n) => {
    if (!ids.includes(n.id)) return false;
    for (let p = find(doc, n.rig?.parent), i = 0; p && i < 99; p = find(doc, p.rig?.parent), i++) if (ids.includes(p.id)) return false;
    return true;
  });
}

/** Put nodes in a new group or frame, where the front one was. Returns its id. */
export function wrap(doc: Doc, ids: string[], type: "group" | "frame"): string {
  const picked = outermost(doc, ids);
  const holder = picked.every((n) => holderOf(doc, n) === holderOf(doc, picked[0])) ? holderOf(doc, picked[0]) : undefined;
  const b = union(picked.map(boxOf))!, pad = type === "frame" ? 16 : 0;
  const n = (doc.nodes ?? []).filter((x) => x.type === type).length + 1;
  const box: TeqNode = {
    id: uid(), type, name: `${type === "group" ? "Group" : "Frame"} ${n}`,
    look: { x: r2(b.x + b.width / 2), y: r2(b.y + b.height / 2), width: r2(b.width + pad * 2), height: r2(b.height + pad * 2), ...(type === "frame" ? { fill: "#FFFFFF", cornerRadius: 12 } : {}) },
    ...(holder ? { rig: { parent: holder.id } } : {}),
  };
  const all = withParts(doc, picked.map((p) => p.id)), set = new Set(all.map((p) => p.id));
  const front = doc.nodes!.findIndex((x) => x.id === picked.at(-1)!.id);
  const before = doc.nodes!.slice(0, front).filter((x) => !set.has(x.id)), after = doc.nodes!.slice(front).filter((x) => !set.has(x.id));
  for (const p of picked) p.rig = { parent: box.id };
  doc.nodes = [...before, box, ...all, ...after];
  return box.id;
}

/** Remove a group or frame but keep what is in it. Returns the freed ids. */
export function unwrap(doc: Doc, id: string): string[] {
  const box = find(doc, id);
  if (!holds(box)) return [];
  const parts = partsOf(doc, id);
  for (const p of parts) {
    if (box!.rig) p.rig = { parent: box!.rig.parent }; else delete p.rig;
    delete p.pin;
  }
  doc.nodes = doc.nodes!.filter((n) => n.id !== id);
  return parts.map((p) => p.id);
}

/** Move nodes into a frame or group (or out to the board), to the front of it. */
export function putIn(doc: Doc, ids: string[], holder?: string) {
  const picked = outermost(doc, ids).filter((n) => n.id !== holder && !(holder && withParts(doc, [n.id]).some((p) => p.id === holder)));
  const all = withParts(doc, picked.map((n) => n.id));
  for (const n of picked) {
    if (holderOf(doc, n)?.id !== holder) delete n.pin;
    if (holder) n.rig = { parent: holder }; else delete n.rig;
  }
  const rest = doc.nodes!.filter((n) => !all.includes(n));
  const inside = holder ? new Set(withParts({ ...doc, nodes: rest }, [holder]).map((n) => n.id)) : null;
  const at = inside ? rest.findLastIndex((n) => inside.has(n.id)) + 1 : rest.length;
  doc.nodes = [...rest.slice(0, at), ...all, ...rest.slice(at)];
}

/** Put nodes just in front of another, just behind it, or inside it. False when they can't go there. */
export function moveBeside(doc: Doc, ids: string[], target: string, where: "front" | "behind" | "into"): boolean {
  const tops = outermost(doc, ids), to = find(doc, target);
  if (!to || withParts(doc, ids).includes(to)) return false;
  const holder = where === "into" ? to : holderOf(doc, to), changes = tops.some((n) => holderOf(doc, n) !== holder);
  if (changes) {
    // Parts stuck on something that isn't a group or frame, like eyes, stay stuck to it.
    if (!tops.every((n) => !n.rig || holds(find(doc, n.rig.parent)))) return false;
    putIn(doc, tops.map((n) => n.id), holder?.id);
  }
  if (where === "into") return true;
  const block = (n: TeqNode) => (holds(n) || changes ? withParts(doc, [n.id]) : [n]);
  const moving = new Set(tops.flatMap(block)), rest = doc.nodes!.filter((n) => !moving.has(n));
  const around = new Set(holds(to) ? withParts(doc, [target]) : [to]);
  const at = where === "front" ? rest.findLastIndex((n) => around.has(n)) + 1 : rest.findIndex((n) => around.has(n));
  doc.nodes = [...rest.slice(0, at), ...doc.nodes!.filter((n) => moving.has(n)), ...rest.slice(at)];
  return true;
}

// ---- components -----------------------------------------------------------------------------

/** What is picked when this is pressed: the copy of a component or the element it is drawn for, or itself. */
export const wholeOf = (doc: Doc, n?: TeqNode): TeqNode | undefined => { const i = instanceOf(doc, n); return i ?? (n?.part ? find(doc, n.part) ?? n : n); };
/** The instance a node belongs to: itself, or the one it sits in. */
export function instanceOf(doc: Doc, n?: TeqNode): TeqNode | undefined {
  let found: TeqNode | undefined;
  for (let p = n, i = 0; p && i < 99; p = find(doc, p.rig?.parent), i++) if (p.instance) found = p;
  return found;
}
export const mainOf = (doc: Doc, n?: TeqNode) => find(doc, n?.instance?.of);
export const components = (doc: Doc) => (doc.nodes ?? []).filter((n) => n.component);
export const variantsOf = (doc: Doc, main?: TeqNode) => components(doc).filter((n) => main && n.component!.set === main.component!.set);

/** The id a part of an instance has in the main component. */
export const originalId = (inst: TeqNode, id: string) => (id === inst.id ? inst.instance!.of : id.slice(inst.id.length + 1));

/** Change looks. On an instance the change is also noted as its own, so updates keep it. */
export function setLook(doc: Doc, ids: string[], patch: Partial<Look>) {
  for (const id of ids) {
    const n = find(doc, id);
    if (!n) continue;
    // Words with a look of their own keep it while the words around them change.
    const now: Partial<Look> = "text" in patch && !("runs" in patch) && n.look.runs ? { ...patch, runs: follow(n.look.runs, n.look.text ?? "", patch.text ?? "") } : patch;
    const write = (to: Record<string, unknown>) => { for (const [k, v] of Object.entries(now)) v === undefined ? delete to[k] : (to[k] = v); };
    write(n.look as unknown as Record<string, unknown>);
    for (const k of Object.keys(patch)) if (n.tokens) { delete n.tokens[k]; if ((LETTERS as readonly string[]).includes(k)) delete n.tokens.words; } // a value of its own from here on
    const inst = instanceOf(doc, n);
    if (!inst) continue;
    const own = ((inst.instance!.overrides ??= {})[originalId(inst, id)] ??= {}) as Record<string, unknown>;
    // null stands for "taken away": undefined would be lost when the file is saved.
    for (const [k, v] of Object.entries(now)) own[k] = v === undefined ? null : clone(v);
  }
}

export function makeComponent(doc: Doc, id: string): string {
  let n = find(doc, id)!;
  if (!holds(n)) n = find(doc, wrap(doc, [id], "group"))!;
  const taken = new Set(components(doc).map((c) => c.component!.set));
  let set = n.name ?? "Component";
  for (let i = 2; taken.has(set); i++) set = `${n.name} ${i}`;
  n.component = { set, variant: "Default" };
  return n.id;
}

export function placeInstance(doc: Doc, main: TeqNode, x: number, y: number): string {
  const n: TeqNode = { id: uid(), type: main.type, name: main.component!.set, look: { ...clone(main.look), x, y }, instance: { of: main.id } };
  doc.nodes!.push(n);
  return n.id;
}

/** A copy of a main component to change into another variant, beside it. */
export function addVariant(doc: Doc, main: TeqNode): string {
  const taken = variantsOf(doc, main).map((n) => n.component!.variant);
  let variant = "";
  for (let i = taken.length + 1; !variant || taken.includes(variant); i++) variant = `Variant ${i}`;
  const source = withParts(doc, [main.id]), component = { ...main.component!, variant };
  const copies = copyNodes(source, 0), top = copies[source.indexOf(main)];
  delete top.instance;
  top.component = component;
  top.name = `${component.set}, ${variant}`;
  for (const n of copies) n.look.y += main.look.height + 40;
  const at = doc.nodes!.findLastIndex((n) => source.includes(n));
  doc.nodes!.splice(at + 1, 0, ...copies);
  return top.id;
}

export function detach(doc: Doc, id: string) {
  const inst = find(doc, id);
  if (!inst?.instance) return;
  // Give the parts ids of their own, so a later instance can't meet them.
  const ids = new Map(withParts(doc, [id]).filter((n) => n.id !== id).map((n) => [n.id, uid()]));
  for (const n of doc.nodes!) {
    if (n.rig) n.rig.parent = ids.get(n.rig.parent) ?? n.rig.parent;
    if (n.mask) n.mask = ids.get(n.mask) ?? n.mask;
    n.id = ids.get(n.id) ?? n.id;
  }
  delete inst.instance;
}

/** Rebuild every instance from its main component and its own changes. */
export function syncInstances(doc: Doc) {
  const todo = (doc.nodes ?? []).filter((n) => n.instance);
  if (!todo.length) return;
  const done = new Set<string>();
  const sync = (inst: TeqNode, chain: string[]) => {
    if (done.has(inst.id)) return;
    done.add(inst.id);
    const main = find(doc, inst.instance!.of);
    if (!main?.component || chain.includes(main.id)) { if (chain.length === 0 || !main) detach(doc, inst.id); return; }
    const source = withParts(doc, [main.id]);
    for (const n of source) if (n.instance) sync(n, [...chain, main.id]);
    bake(doc, inst, main);
  };
  for (const n of todo) if (find(doc, n.id) === n) sync(n, []);
}

const FROM_MAIN = ["type", "behavior", "states", "tracks", "clip", "layout", "tokens", "mask"] as const;

function bake(doc: Doc, inst: TeqNode, main: TeqNode) {
  const source = withParts(doc, [main.id]).filter((n) => n !== main);
  const overrides = inst.instance!.overrides ?? {};
  const own = (to: Look, id: string) => {
    for (const [k, v] of Object.entries(overrides[id] ?? {})) v === null ? delete (to as any)[k] : ((to as any)[k] = clone(v));
    return to;
  };
  const untie = (n: TeqNode, id: string) => { for (const k of Object.keys(overrides[id] ?? {})) if (n.tokens?.[k]) delete n.tokens[k]; };
  const name = (id: string) => (id === main.id ? inst.id : `${inst.id}.${id}`);
  const { x, y, rotation } = inst.look, ids = new Set(source.map((n) => n.id));
  const parts = clone(source).map((n) => {
    n.look.x += x - main.look.x; n.look.y += y - main.look.y;
    if (n.rig) n.rig.parent = name(n.rig.parent);
    own(n.look, n.id);
    untie(n, n.id);
    if (n.mask && source.some((p) => p.id === n.mask)) n.mask = name(n.mask);
    if (n.part) n.part = name(n.part);
    reinput(n, (i) => { const from = i.replace(OWN, ""); return from !== i && ids.has(from) ? name(i) : i; });
    n.id = name(n.id);
    delete n.instance;
    delete n.component;
    return n;
  });
  const top: TeqNode = { ...inst, look: { ...clone(main.look), x, y } };
  for (const k of FROM_MAIN) { delete top[k]; if (main[k] !== undefined) (top as any)[k] = clone(main[k]); }
  untie(top, main.id);

  const mine = new Set(withParts(doc, [inst.id]).map((n) => n.id));
  const kept = doc.nodes!.filter((n) => n.id === inst.id || !mine.has(n.id));
  kept.splice(kept.findIndex((n) => n.id === inst.id), 1, top, ...parts);
  const look = own(clone(top.look), main.id);
  const draft = { ...doc, nodes: kept } as Doc;
  if (look.width !== top.look.width || look.height !== top.look.height) {
    resizeTo(draft, clone([top, ...parts]), { width: look.width, height: look.height });
  }
  Object.assign(top.look, { ...look, x, y, width: top.look.width, height: top.look.height });
  for (const k of Object.keys(top.look) as (keyof Look)[]) if (!(k in look)) delete top.look[k];
  if (main.look.rotation !== rotation) rotateTo(draft, inst.id, rotation ?? 0);
  // Most of the time nothing has changed, and then nothing should look changed.
  if (JSON.stringify(withParts(doc, [inst.id])) !== JSON.stringify(withParts(draft, [inst.id]))) doc.nodes = kept;
}
