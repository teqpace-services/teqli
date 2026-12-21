// Timelines and keys. The engine plays them; this is what editing them needs.
import { type Doc, type Ease, find, type Key, type Property, type TeqNode, type Timeline, type Track } from "./model";

export const PROPERTIES: [Property, string][] = [
  ["x", "Across"], ["y", "Down"], ["rotation", "Turn"], ["scale", "Size"], ["scaleX", "Stretch across"], ["scaleY", "Stretch down"],
  ["opacity", "Opacity"], ["fill", "Fill"], ["stroke", "Outline"], ["textColor", "Colour of the words"],
  ["write", "Words written"],
];
export const EASES: [string, string][] = [
  ["inOut", "Soft"], ["linear", "Even"], ["in", "Starts slowly"], ["out", "Ends slowly"], ["back", "Springy"], ["hold", "Jumps"],
];
export const isColour = (p: Property) => p === "fill" || p === "stroke" || p === "textColor";
const CURVES: Record<string, [number, number, number, number]> = {
  linear: [0, 0, 1, 1], in: [0.42, 0, 1, 1], out: [0, 0, 0.58, 1], inOut: [0.42, 0, 0.58, 1], back: [0.34, 1.56, 0.64, 1],
};

/** What a property is when nothing animates it. */
export function atRest(n: TeqNode, p: Property): number | string {
  if (p === "fill") return n.look.fill ?? "#00000000";
  if (p === "stroke") return n.look.stroke ?? "#00000000";
  if (p === "textColor") return n.look.textColor ?? "#1D1B29";
  return p === "x" || p === "y" || p === "rotation" ? 0 : 1;
}

/** How far along an eased move is at time t, both from 0 to 1. Must match core/src/motion.rs. */
export function eased(ease: Ease | undefined, t: number): number {
  if (ease === "hold") return t >= 1 ? 1 : 0;
  if (t <= 0 || t >= 1) return Math.min(1, Math.max(0, t));
  const [x1, y1, x2, y2] = Array.isArray(ease) ? ease : CURVES[ease ?? "inOut"];
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (at(x1, x2, m) < t) lo = m; else hi = m; }
  return at(y1, y2, (lo + hi) / 2);
}

const channels = (c: string) => [1, 3, 5, 7].map((i) => (i < c.length ? parseInt(c.slice(i, i + 2), 16) : 255));
/** The value of a track at a moment. A key's ease shapes the way to the next key. */
export function valueAt(keys: Key[], t: number): number | string {
  const after = keys.findIndex((k) => k.t > t);
  if (after === 0) return keys[0].v;
  if (after < 0) return keys.at(-1)!.v;
  const a = keys[after - 1], b = keys[after], k = eased(a.ease, (t - a.t) / (b.t - a.t));
  if (typeof a.v === "number" && typeof b.v === "number") return a.v + (b.v - a.v) * k;
  const from = channels(String(a.v)), to = channels(String(b.v));
  return "#" + from.map((v, i) => Math.round(Math.min(255, Math.max(0, v + (to[i] - v) * k))).toString(16).padStart(2, "0")).join("").toUpperCase();
}

export const trackOf = (n: TeqNode | undefined, timeline: string, p: Property) => n?.tracks?.find((t) => t.timeline === timeline && t.property === p);
export const current = (n: TeqNode, timeline: string, p: Property, t: number) => {
  const track = trackOf(n, timeline, p);
  return track ? valueAt(track.keys, t) : atRest(n, p);
};

const SAME = 1 / 120; // closer than one step is the same moment
const tidy = (v: number) => +v.toFixed(3);

export function setKey(doc: Doc, id: string, timeline: string, property: Property, t: number, v: number | string) {
  const n = find(doc, id);
  if (!n) return;
  let track = trackOf(n, timeline, property);
  if (!track) {
    track = { timeline, property, keys: [] };
    // The first key away from the start also pins down where it came from.
    if (t > SAME) track.keys.push({ t: 0, v: atRest(n, property) });
    n.tracks = [...(n.tracks ?? []), track];
    track = n.tracks!.at(-1)!;
  }
  if (typeof v === "number") v = tidy(v);
  const same = track.keys.find((k) => Math.abs(k.t - t) < SAME);
  if (same) same.v = v;
  else { track.keys.push({ t: tidy(t), v }); track.keys.sort((a, b) => a.t - b.t); }
}

export function removeKey(doc: Doc, id: string, track: Track, at: number) {
  const n = find(doc, id), own = trackOf(n, track.timeline, track.property);
  if (!own) return;
  own.keys.splice(at, 1);
  if (!own.keys.length) n!.tracks = n!.tracks!.filter((t) => t !== own);
  if (!n!.tracks!.length) delete n!.tracks;
}

export function addTimeline(doc: Doc): Timeline {
  const taken = new Set((doc.timelines ??= []).map((t) => t.id));
  let id = doc.timelines.length ? "timeline" : "intro";
  for (let i = 2; taken.has(id); i++) id = `timeline ${i}`;
  doc.timelines.push({ id, duration: 1, ...(doc.timelines.length ? {} : { autoplay: true }) });
  return doc.timelines.at(-1)!;
}

function actions(doc: Doc) {
  return (doc.nodes ?? []).flatMap((n) => n.behavior?.rules ?? []).map((r) => r.then);
}
export function renameTimeline(doc: Doc, from: string, to: string): boolean {
  if (!to || doc.timelines?.some((t) => t.id === to)) return false;
  for (const t of doc.timelines ?? []) if (t.id === from) t.id = to;
  for (const n of doc.nodes ?? []) for (const t of n.tracks ?? []) if (t.timeline === from) t.timeline = to;
  for (const list of actions(doc)) for (const a of list) {
    if ("play" in a && a.play === from) a.play = to;
    if ("stop" in a && a.stop === from) a.stop = to;
  }
  return true;
}
export function removeTimeline(doc: Doc, id: string) {
  doc.timelines = (doc.timelines ?? []).filter((t) => t.id !== id);
  for (const n of doc.nodes ?? []) {
    if (n.tracks) n.tracks = n.tracks.filter((t) => t.timeline !== id);
    if (!n.tracks?.length) delete n.tracks;
    for (const r of n.behavior?.rules ?? []) r.then = r.then.filter((a) => !("play" in a && a.play === id) && !("stop" in a && a.stop === id));
  }
}

/** Every state a node's rules and looks mention, starting with the one it starts in. */
export function statesOf(n: TeqNode): string[] {
  const out = new Set(["idle", ...Object.keys(n.states ?? {})]);
  for (const r of n.behavior?.rules ?? []) {
    for (const c of [r.when, ...(r.if ?? [])]) if ("state" in c && c.state) out.add(c.state);
    for (const a of r.then) if ("state" in a && a.state) out.add(a.state);
  }
  return [...out];
}
