// Waiting, and how it ended. A wait is a story with one number: 0 nothing, 1 waits, 2 takes long,
// 3 nearly there, 4 done, 5 it failed. Waits under half a second show nothing at all.
import type { Kind, Kit, Prop, Props } from "./element-kit";
import type { Key, Property, TeqNode } from "./model";

const t = (p: Props, k: string) => String(p[k] ?? "").trim();
const words = (id: string, name: string, more: Partial<Prop> = {}): Prop => ({ id, name, type: "words", ...more });
type Keys = Partial<Record<Property, [number, number, Key["ease"]?][]>>;
const STAGES: [number, string, string][] = [[1, "wait", "Waits"], [2, "long", "Takes long"], [3, "near", "Nearly there"], [4, "done", "Done"], [5, "sorry", "Failed"]];
const DARK = "#1C1524";
const COLOUR: Prop = { id: "colour", name: "Colour", type: "pick", options: [["main", "Main"], ["accent", "Second"], ["accent-500", "Third"]] };
const SAYS: Prop[] = [words("say1", "Waits", { under: "What it says", hint: "Nothing" }), words("say2", "Takes long", { hint: "Nothing" }), words("say3", "Nearly there", { hint: "Nothing" }), words("say4", "Done", { hint: "Nothing" }), words("say5", "Failed", { hint: "Nothing" }), words("again", "Try again button", { hint: "None" })];
const STARTS: Prop = { id: "at", name: "Starts", type: "pick", options: [["1", "Waiting"], ["0", "When the app says"]] };
const SETS: Kind["sets"] = [["stage", "0 nothing, 1 waits, 2 takes long, 3 nearly there, 4 done, 5 failed"]];
const states = STAGES.map(([n, , name]) => ({ name, set: { stage: n, open: true, on: true } }));

/** The ground everything in a wait is on: there after half a second, and its words under it. */
function story(b: Kit, p: Props, art: number): { done: () => void } {
  const at = Number(p.at ?? 1), said = STAGES.map(([n]) => t(p, `say${n}`)), again = t(p, "again"), many = said.some(Boolean);
  b.reads(...said);
  if (many || again) b.w = Math.max(b.w, 200);
  const root = b.box("root", "", 0, 0, b.w, art, { fill: "#FFFFFF00" }), stage = b.input("stage", at), open = b.input("open", at > 0), seen = b.input("on", at > 0);
  b.rest(root, { opacity: 0, duration: 0.15 });
  (root.states ??= {}).on = { duration: 0.25 };
  for (const [n, id] of STAGES.slice(0, 3)) {
    b.rule(root, { when: { input: stage, is: n }, then: [b.set("open", true, id === "wait" ? 0.5 : 0)] });
    b.rule(root, { when: { input: open, is: true }, if: [{ input: stage, is: n }], then: [{ state: "on" }, b.set("on", true)] });
  }
  for (const n of [4, 5]) b.rule(root, { when: { input: stage, is: n }, if: [{ input: seen, is: true }], then: [{ state: "on" }] });
  b.rule(root, { when: { input: stage, is: 0 }, then: [b.set("open", false), b.set("on", false)] });
  b.say(root, { role: "status", label: said[0] || "Loading", value: stage, says: Object.fromEntries(STAGES.map(([n], i) => [n, said[i] || ["Loading", "Still loading", "Nearly there", "Done", "It didn't work"][i]])) });
  return {
    done() {
      let low = art;
      said.forEach((s, i) => {
        if (!s) return;
        const n = b.say(b.words(`say${i + 1}`, "root", s, 0, art + 16, b.w, "words-h6", "ink", "center"), { role: "none" });
        b.rest(n, { opacity: 0, y: 6, duration: 0.15 });
        b.when(n, "stage", i + 1, "now", { duration: 0.25 });
        low = Math.max(low, art + 16 + n.look.height);
      });
      if (again) {
        const w = b.wide(again, "words-label") + 40, c = b.button("main"), y = low + 14, body = b.box("again", "root", (b.w - w) / 2, y, w, 44, { corners: "button-corners", ...c.body }), word = b.words("again-text", "again", again, (b.w - w) / 2 + 20, y + (44 - b.tall(again, "words-label", w - 40)) / 2, w - 40, "words-label", c.text, "center");
        b.say(body, { role: "button", label: again }); b.say(word, { role: "none" }); b.hover(body, { fill: c.over });
        b.rest(body, { opacity: 0, y: 6, duration: 0.15 });
        b.when(body, "stage", 5, "now", { duration: 0.25 });
        b.press(body, { emit: "pressed" }, b.set("stage", 1));
        low = y + 44;
      }
      root.look.height = low; root.look.y = low / 2;
      b.finish(low);
    },
  };
}
/** Shown from one stage to another. */
function during(b: Kit, n: TeqNode, stages: number[], from: object = {}) {
  b.rest(n, { opacity: 0, ...from, duration: 0.15 });
  for (const s of stages) b.when(n, "stage", s, "now", { duration: 0.2 });
}
/** Movements that play while the story is at a stage, and stop after it. */
function acts(b: Kit, n: TeqNode, at: number, name: string, seconds: number, keys: Keys, loop = true, also: number[] = []) {
  const go = b.moves(n, name, seconds, keys, loop);
  for (const s of [at, ...also]) b.rule(n, { when: { input: b.id("stage"), is: s }, then: [go] });
  for (const s of [0, 1, 2, 3, 4, 5]) if (s !== at && !also.includes(s) && loop) b.rule(n, { when: { input: b.id("stage"), is: s }, then: [{ stop: b.id(name) }] });
}
/** How a small wait ends: a tick, or what went wrong. */
function ends(b: Kit, cx: number, cy: number, size: number) {
  for (const [n, icon, colour] of [[4, "check-circle", "good-text"], [5, "error", "bad-text"]] as const) during(b, b.icon(`end${n}`, "root", icon, cx, cy, size, b.on("paper", 3, colour), undefined, "line"), [n], { scale: 0.4 });
}

// ---- someone to wait with. Drawn on a square of 100.

const BODY = "M0 -44C26 -46 45 -28 44 0C43 28 24 45 -2 44C-28 43 -45 26 -44 -1C-43 -27 -25 -42 0 -44Z";
/** How a face feels: where its pupils look and how big they are, its lids, mouth and brows. Happy eyes smile; shut eyes sleep. */
interface Mood { eye: [number, number, number]; lid?: number; mouth: string; happy?: boolean; shut?: boolean; brow?: "sad" | "frown" | "up" | "one" }
const MOODS: Record<string, Mood> = {
  excited: { eye: [2, -1, 1.15], mouth: "wide" }, fear: { eye: [0, 2, 0.6], mouth: "shake" }, patient: { eye: [0, 4, 1], lid: 13, mouth: "calm" },
  bored: { eye: [5, 5, 1], lid: 17, mouth: "flat" }, near: { eye: [6, -3, 1.05], mouth: "side" }, done: { eye: [0, 0, 1], mouth: "wide", happy: true }, sorry: { eye: [-3, 6, 1], mouth: "sad", brow: "sad" },
  curious: { eye: [4, -3, 1.1], mouth: "o", brow: "up" }, nervous: { eye: [0, 1, 0.72], mouth: "zig", brow: "sad" }, hopeful: { eye: [0, -6, 1.1], mouth: "calm", brow: "up" },
  sleepy: { eye: [0, 4, 1], lid: 15, mouth: "calm" }, asleep: { eye: [0, 0, 1], shut: true, mouth: "o" }, focused: { eye: [0, 4, 0.95], lid: 9, mouth: "flat", brow: "frown" },
  determined: { eye: [6, 0, 1], mouth: "grit", brow: "frown" }, confused: { eye: [-4, -4, 1], mouth: "tilt", brow: "one" }, proud: { eye: [0, 0, 1], shut: true, mouth: "smug", brow: "up" },
};
const MOUTHS: Record<string, [number, number, string, boolean | "teeth"]> = {
  wide: [28, 17, "M-14 -8.5L14 -8.5C14 2.5 7 8.5 0 8.5C-7 8.5 -14 2.5 -14 -8.5Z", true], shake: [24, 6, "M-12 0C-8 -5 -4 3 0 -1C4 -5 8 3 12 -1", false], calm: [16, 4, "M-8 -2C-3 2 3 2 8 -2", false],
  flat: [15, 1, "M-7.5 0L7.5 0", false], side: [18, 5, "M-9 -1C-3 5 4 4 9 -2", false], sad: [18, 4, "M-9 2C-4 -4 4 -4 9 2", false],
  o: [11, 12, "M0 -6C3.6 -6 5.5 -3 5.5 0C5.5 3 3.6 6 0 6C-3.6 6 -5.5 3 -5.5 0C-5.5 -3 -3.6 -6 0 -6Z", true], zig: [22, 5, "M-11 0.5L-7 -2.5L-3 2.5L1 -2.5L5 2.5L9 -2.5L11 -1", false],
  grit: [22, 10, "M-8 -5L8 -5C10 -5 11 -4 11 -2L11 2C11 4 10 5 8 5L-8 5C-10 5 -11 4 -11 2L-11 -2C-11 -4 -10 -5 -8 -5ZM-11 0L11 0", "teeth"],
  tilt: [16, 5, "M-8 2.5C-4 1 -1 2 2 0C4 -1.5 6 -2 8 -2.5", false], smug: [22, 6, "M-11 -3C-5 4 5 4 11 -3", false],
};
/** Which brow each side wears for each kind of brow: its look, and where it is. */
const BROWS: Record<string, Record<"left" | "right", string>> = { sad: { left: "brow", right: "brow" }, frown: { left: "frown", right: "frown" }, up: { left: "arch", right: "arch" }, one: { left: "flat", right: "arch" } };
const BROW: Record<string, [number, number, number, number, string, string]> = {
  brow: [1.3, -26, 14, 5, "M-7 2.5L7 -2.5", "M7 2.5L-7 -2.5"], frown: [1.1, -25, 14, 6, "M-7 -3L7 3", "M7 -3L-7 3"],
  arch: [1, -31, 16, 4, "M-8 2C-4 -2 4 -2 8 2", "M-8 2C-4 -2 4 -2 8 2"], flat: [1, -27, 14, 1, "M-7 0L7 0", "M-7 0L7 0"],
};
const grow = (d: string, k: number) => d.replace(/-?\d+(\.\d+)?/g, (v) => String(+(Number(v) * k).toFixed(2)));

/** A face that can feel every one of `moods`: which mood at which stage, 0 being how it is when it isn't told. */
export function face(b: Kit, parent: string, cx: number, cy: number, size: number, colour: string, moods: Record<number, string>, input = "stage"): TeqNode {
  const k = size / 100, body = b.path("body", parent, cx, cy, 88 * k, 88 * k, grow(BODY, k), { fill: colour }), at = Object.entries(moods).map(([s, m]) => [Number(s), MOODS[m]] as const), first = at[0][1];
  const feel = (n: TeqNode, has: (m: Mood) => boolean) => {
    if (at.every(([, m]) => has(m))) return;
    b.rest(n, { opacity: has(first) ? 1 : 0, duration: 0.1 });
    for (const [s, m] of at) b.when(n, input, s, has(m) ? "here" : "gone", { opacity: has(m) ? 1 : 0, duration: 0.1 });
  };
  for (const [side, x] of [["left", -16], ["right", 16]] as const) {
    const eye = b.oval(`${side}-eye`, "body", cx + x * k, cy - 8 * k, 25 * k, 30 * k, { fill: "#FFFFFF" });
    eye.rig!.blink = true;
    feel(eye, (m) => !m.happy && !m.shut);
    const pupil = b.oval(`${side}-pupil`, `${side}-eye`, cx + (x + first.eye[0]) * k, cy + (first.eye[1] - 8) * k, 13 * k, 13 * k, { fill: DARK });
    for (const [s, m] of at) b.when(pupil, input, s, `look${s}`, { x: (m.eye[0] - first.eye[0]) * k, y: (m.eye[1] - first.eye[1]) * k, scale: m.eye[2], duration: 0.25 });
    for (const h of new Set(at.map(([, m]) => m.lid ?? 0).filter(Boolean))) feel(b.box(`${side}-lid${h}`, "body", cx + (x - 14) * k, cy - 26 * k, 28 * k, (h + 2) * k, { fill: colour }), (m) => m.lid === h);
    if (at.some(([, m]) => m.happy)) feel(b.path(`${side}-smile`, "body", cx + x * k, cy - 8 * k, 20 * k, 7 * k, grow("M-10 3.5C-6 -5.5 6 -5.5 10 3.5", k), { stroke: DARK, line: 5 * k }, { cap: "round" }), (m) => !!m.happy);
    if (at.some(([, m]) => m.shut)) feel(b.path(`${side}-shut`, "body", cx + x * k, cy - 5 * k, 18 * k, 5 * k, grow("M-9 -2.5C-5 2.5 5 2.5 9 -2.5", k), { stroke: DARK, line: 4.5 * k }, { cap: "round" }), (m) => !!m.shut);
    const brow = (m: Mood) => (m.brow ? BROWS[m.brow][side] : "");
    for (const look of new Set(at.map(([, m]) => brow(m)).filter(Boolean))) {
      const [far, y, w, h, l, r] = BROW[look];
      feel(b.path(look === "brow" ? `${side}-brow` : `${side}-${look}`, "body", cx + x * far * k, cy + y * k, w * k, Math.max(1, h * k), grow(x < 0 ? l : r, k), { stroke: DARK, line: 4 * k }, { cap: "round" }), (m) => brow(m) === look);
    }
  }
  for (const id of new Set(at.map(([, m]) => m.mouth))) {
    const [w, h, d, solid] = MOUTHS[id], paint = solid === "teeth" ? { fill: "#FFFFFF", stroke: DARK, line: 3 * k } : solid ? { fill: DARK } : { stroke: DARK, line: 4.5 * k };
    feel(b.path(id, "body", cx, cy + 22 * k, w * k, Math.max(1, h * k), grow(d, k), paint, solid === true ? {} : { cap: "round", join: "round" }), (m) => m.mouth === id);
  }
  return body;
}

/** Squash around the feet: a smaller height also comes down. */
const feet = (s: number, half: number) => (1 - s) * half;
/** Where the one who waits is: its middle, its colour and what it wears. */
interface At { x: number; y: number; colour: string; worn: string }
function living(id: string, name: string, about: string, icon: Kind["icon"], mood: string, colour: string, say: string[], move: (b: Kit, n: TeqNode, s: number, dots: TeqNode[], at: At) => void, o: { moods?: Record<number, string>; dx?: number } = {}): Kind {
  return {
    id, name, about, icon, group: "With a feeling", width: 240, keeps: "middle",
    props: [{ id: "worn", name: "Worn by", type: "pick", options: [["face", "Face"], ["blob", "Blob"], ["dots", "Dots"]] }, COLOUR, STARTS, ...SAYS],
    start: { worn: "face", colour, at: "1", say1: say[0], say2: say[1], say3: say[2], say4: say[3], say5: say[4], again: "Try again" }, sets: SETS, states,
    build(b, p) {
      b.w = Math.max(180, b.w);
      const s = 120, art = 170, fear = id === "fear", end = story(b, p, art), worn = t(p, "worn"), color = t(p, "colour") || colour, parent = fear && worn !== "dots" ? "hole" : "root";
      // The one that is afraid looks over an edge.
      if (parent === "hole") { b.part("frame", "hole", "root", b.w / 2 - 90, 0, 180, art - 3, { fill: "#FFFFFF00" }, { clip: true }); b.box("floor", "root", b.w / 2 - 80, art - 3, 160, 3, { fill: "edge", corners: 1.5 }); }
      if (worn === "dots") {
        const dots = [-1, 0, 1].map((i) => b.oval(`dot${i + 2}`, "root", b.w / 2 + i * 40, art / 2 + 20, 28, 28, { fill: color }));
        move(b, dots[0], s, dots, { x: b.w / 2, y: art / 2 + 20, colour: color, worn });
      } else {
        const y = fear ? art - 3 - s * 0.44 + s * 0.22 : art - s * 0.5, x = b.w / 2 + (o.dx ?? 0);
        const n = worn === "blob" ? b.path("body", parent, x, y, 88 * 1.2, 88 * 1.2, grow(BODY, 1.2), { fill: color }) : face(b, parent, x, y, s, color, { 1: mood, 2: mood === "excited" ? "bored" : mood, 3: "near", 4: "done", 5: "sorry", ...o.moods });
        move(b, n, s, [], { x, y, colour: color, worn });
      }
      end.done();
    },
  };
}
/** Three dots with a feeling: how high, how fast, and how they tremble. */
function hops(b: Kit, dots: TeqNode[], high: number, seconds: number) {
  dots.forEach((n, i) => {
    const d = i * seconds * 0.13;
    acts(b, n, 1, "wait", seconds, { y: [[0, 0], [d + 0.01, 0, "out"], [d + seconds * 0.22, -high, "in"], [d + seconds * 0.44, 0], [seconds, 0]] }, true, [2, 3]);
    acts(b, n, 4, "done", 0.7, { y: [[0, 0, "out"], [0.2 + i * 0.06, -high * 1.6, "in"], [0.45 + i * 0.06, 0], [0.7, 0]], scale: [[0, 1], [0.2 + i * 0.06, 1.2], [0.7, 1]] }, false);
    acts(b, n, 5, "sorry", 0.5, { x: [[0, 0], [0.08, -9], [0.2, 9], [0.32, -6], [0.5, 0]] }, false);
  });
}
/** What every one of them does at the end. */
function finale(b: Kit, n: TeqNode, half: number, near = true) {
  if (near) acts(b, n, 3, "near", 0.8, { y: [[0, 4], [0.4, -10], [0.8, 4]] });
  acts(b, n, 4, "done", 0.6, { scale: [[0, 0.7, "out"], [0.24, 1.15], [0.42, 0.97], [0.6, 1]], y: [[0, 0, "out"], [0.24, -18, "in"], [0.42, feet(0.97, half)], [0.6, 0]] }, false);
  acts(b, n, 5, "sorry", 0.5, { x: [[0, 0], [0.1, -11], [0.2, 11], [0.3, -11], [0.4, 11], [0.5, 0]], rotation: [[0, 0], [0.1, -3], [0.2, 3], [0.3, -3], [0.4, 3], [0.5, 0]] }, false);
}

/** Pieces of paper that fly out and fall. */
function confetti(b: Kit, parent: string, cx: number, cy: number, name: string, input: string, is: number | boolean) {
  const colours = ["main", "accent", "accent-500", "success-500", "info-500"];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2, far = 70 + ((i * 37) % 40), x = Math.cos(a) * far, y = Math.sin(a) * far - 24, n = i % 3 ? b.box(`bit${i}`, parent, cx - 4, cy - 6, 8, 12, { fill: colours[i % 5], corners: 2 }) : b.oval(`bit${i}`, parent, cx, cy, 9, 9, { fill: colours[i % 5] });
    b.say(n, { role: "none" });
    const go = b.moves(n, name, 1.3, { x: [[0, 0, "out"], [0.45, x], [1.3, x * 1.15]], y: [[0, 0, "out"], [0.45, y, "in"], [1.3, y + 90]], rotation: [[0, 0, "linear"], [1.3, i % 2 ? 300 : -240]], opacity: [[0, 1], [0.9, 1], [1.3, 0]] });
    b.rest(n, { opacity: 0, duration: 0 });
    b.when(n, input, is, "now", { duration: 0 }, i ? [] : [go]);
  }
}
const SHOWS: Prop = { id: "shows", name: "Shows", type: "pick", options: [["now", "At once"], ["told", "When told"]] };
function answer(id: string, name: string, about: string, icon: Kind["icon"], title: string, text: string, art: (b: Kit, open: string) => number): Kind {
  return {
    id, name, about, icon, group: "Answers", width: 300, keeps: "middle", props: [words("title", "Says"), words("text", "More words"), SHOWS], start: { title, text, shows: "now" }, sets: [["open", "It shows"]],
    states: [{ name: "Showing", set: { open: true } }],
    build(b, p) {
      const says = [t(p, "title"), t(p, "text")];
      b.reads(...says); b.w = Math.max(160, b.w);
      const root = b.box("root", "", 0, 0, b.w, 100, { fill: "#FFFFFF00" }), open = b.input("open", p.shows !== "told");
      b.rest(root, { opacity: 0, duration: 0.15 }); b.when(root, "open", true, "open", { duration: 0.2 });
      b.say(root, { role: id === "sorry" ? "alert" : "status", label: says.filter(Boolean).join(". ") || name });
      let y = art(b, open);
      says.forEach((s, i) => { if (!s) return; const n = b.say(b.words(i ? "text" : "title", "root", s, 0, y + (i ? 6 : 18), b.w, i ? "words-body" : "words-h4", i ? "quiet" : "ink", "center"), { role: "none" }); b.rest(n, { opacity: 0, y: 10, duration: 0.2 }); b.when(n, "open", true, "open", { duration: 0.45 + i * 0.2 }); y = n.look.y + n.look.height / 2; });
      root.look.height = y; root.look.y = y / 2;
      b.finish(y);
    },
  };
}

// ---- more simple shapes

type K = [number, number, Key["ease"]?][];
const QUIET: Props = { say1: "", say2: "", say3: "", say4: "", say5: "", again: "" };
/** Keys for a loop of `seconds` that follow `f` from 0 to 1, a key every `n`th of the way. */
const curve = (seconds: number, n: number, f: (u: number) => number): K => Array.from({ length: n + 1 }, (_, i) => [+(seconds * i / n).toFixed(3), +f(i / n).toFixed(2), "linear"]);
const bit = (b: Kit, name: string) => b.parts.find((n) => n.id === b.id(name));
/** A shape that waits, then ends with a tick or what went wrong: `art` high, drawn by `draw` around the middle. */
function shape(id: string, name: string, about: string, icon: Kind["icon"], width: number, art: number, draw: (b: Kit, mid: number, colour: string, art: number) => void, more: Partial<Kind> = {}): Kind {
  return {
    id, name, about, icon, group: "Simple", width, keeps: "middle", props: [COLOUR, STARTS, ...SAYS], start: { colour: "main", at: "1", ...QUIET }, sets: SETS, states, ...more,
    build(b, p) {
      const end = story(b, p, art);
      draw(b, b.w / 2, t(p, "colour") || "main", art);
      end.done();
    },
  };
}
const shown = (b: Kit, ...ns: TeqNode[]) => { for (const n of ns) { b.say(n, { role: "none" }); during(b, n, [1, 2, 3]); } };
/** A rounded bar from one point to another, drawn from its start within `from` to `to` of a loop of `seconds`. */
function stroke(b: Kit, name: string, parent: string, cx: number, cy: number, [x0, y0, x1, y1]: number[], thick: number, colour: string, seconds: number, from: number, to: number, keep: number, gone: number) {
  const len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), n = b.box(name, parent, cx + (x0 + x1) / 2 - len / 2 - thick / 2, cy + (y0 + y1) / 2 - thick / 2, len + thick, thick, { fill: colour, corners: thick / 2 });
  n.look.rotation = +((a * 180) / Math.PI).toFixed(2);
  const back = (v: number): K => [[0, v, "hold"], [from, v, "linear"], [to, 0], [seconds, 0]];
  acts(b, n, 1, "wait", seconds, { scaleX: [[0, 0, "hold"], [from, 0, "linear"], [to, 1], [seconds, 1]], x: back(-(x1 - x0) / 2), y: back(-(y1 - y0) / 2), opacity: [[0, 1], [keep, 1], [gone, 0], [seconds, 0]] }, true, [2, 3]);
  return n;
}

const SHAPES: Kind[] = [
  shape("pulse", "Pulse", "A quiet beat. Small places", "ellipse", 64, 64, (b, mid, c, s) => {
    const rings = [0, 1].map((i) => b.oval(`ring${i + 1}`, "root", mid, s / 2, 58, 58, { fill: c, opacity: 0.36 })), core = b.oval("core", "root", mid, s / 2, 22, 22, { fill: c });
    shown(b, ...rings, core);
    acts(b, rings[0], 1, "wait", 1.6, { scale: [[0, 0.38, "linear"], [1.6, 1]], opacity: [[0, 1, "linear"], [1.6, 0]] }, true, [2, 3]);
    acts(b, rings[1], 1, "wait", 1.6, { scale: [[0, 0.69, "linear"], [0.8, 1, "hold"], [0.81, 0.38, "linear"], [1.6, 0.69]], opacity: [[0, 0.5, "linear"], [0.8, 0, "hold"], [0.81, 1, "linear"], [1.6, 0.5]] }, true, [2, 3]);
    acts(b, core, 1, "wait", 1.6, { scale: [[0, 1], [0.3, 1.14], [0.8, 1], [1.1, 1.14], [1.6, 1]] }, true, [2, 3]);
    ends(b, mid, s / 2, 52);
  }),
  shape("wave", "Wave", "Bars that rise and fall. Voice, sound", "sliders", 88, 44, (b, mid, c, s) => {
    const tall = [18, 26, 32, 26, 18];
    tall.forEach((h, i) => {
      const n = b.box(`bar${i + 1}`, "root", mid + (i - 2) * 13 - 3, s / 2 - h / 2, 6, h, { fill: c, corners: 3 });
      shown(b, n);
      acts(b, n, 1, "wait", 1.2, { scaleY: curve(1.2, 12, (u) => (8 + 24 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (u - i * 0.13)))) / h) }, true, [2, 3]);
    });
    ends(b, mid, s / 2, 36);
  }),
  shape("bounce", "Bouncing ball", "Falls, squashes, springs up. Playful apps", "drop", 64, 64, (b, mid, c, s) => {
    const r = 9, floor = s - 6, shadow = b.oval("shadow", "root", mid, floor + 1, 24, 5, { fill: "edge" }), ball = b.oval("ball", "root", mid, floor - r, r * 2, r * 2, { fill: c });
    shown(b, shadow, ball);
    acts(b, ball, 1, "wait", 0.9, {
      y: [[0, -32, "in"], [0.42, (1 - 0.74) * r, "linear"], [0.47, 0, "out"], [0.9, -32]],
      scaleY: [[0, 1], [0.36, 1.08], [0.42, 0.74], [0.52, 1.05], [0.62, 1], [0.9, 1]], scaleX: [[0, 1], [0.36, 0.94], [0.42, 1.24], [0.52, 0.97], [0.62, 1], [0.9, 1]],
    }, true, [2, 3]);
    acts(b, shadow, 1, "wait", 0.9, { scale: [[0, 0.5, "in"], [0.42, 1.05, "out"], [0.9, 0.5]], opacity: [[0, 0.45, "in"], [0.42, 1, "out"], [0.9, 0.45]] }, true, [2, 3]);
    ends(b, mid, s / 2, 52);
  }),
  shape("orbit", "Orbit", "Two dots go round. Syncing", "restore", 64, 64, (b, mid, c, s) => {
    const track = b.oval("track", "root", mid, s / 2, 50, 50, { stroke: "edge", line: 2 }), core = b.oval("core", "root", mid, s / 2, 14, 14, { fill: c });
    const far = b.box("far", "root", mid - 25, s / 2 - 25, 50, 50, { fill: "#FFFFFF00" }), near = b.box("near", "root", mid - 15, s / 2 - 15, 30, 30, { fill: "#FFFFFF00" });
    const moon = b.oval("moon", "far", mid, s / 2 - 25, 12, 12, { fill: c }), small = b.oval("small", "near", mid, s / 2 + 15, 8, 8, { fill: c, opacity: 0.55 });
    shown(b, track, core, far, near); b.say(moon, { role: "none" }); b.say(small, { role: "none" });
    acts(b, far, 1, "wait", 2.4, { rotation: [[0, 0, "linear"], [2.4, 720]] }, true, [2, 3]);
    acts(b, near, 1, "wait", 2.4, { rotation: [[0, 0, "linear"], [2.4, -360]] }, true, [2, 3]);
    ends(b, mid, s / 2, 52);
  }),
  shape("blocks", "Blocks", "Squares that fold in turn. Building", "layout", 64, 64, (b, mid, c, s) => {
    const z = 22, gap = 6, round = b.clean ? 4 : b.fun ? 8 : 6;
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([i, j], k) => {
      const n = b.box(`block${k + 1}`, "root", mid - z - gap / 2 + i * (z + gap), s / 2 - z - gap / 2 + j * (z + gap), z, z, { fill: c, corners: round }), d = k * 0.2;
      shown(b, n);
      acts(b, n, 1, "wait", 1.6, { scale: [[0, 1], [d, 1], [d + 0.35, 0.5], [d + 0.7, 1], [1.6, 1]], rotation: [[0, 0], [d, 0], [d + 0.7, 90], [1.6, 90]], opacity: [[0, 1], [d, 1], [d + 0.35, 0.45], [d + 0.7, 1], [1.6, 1]] }, true, [2, 3]);
    });
    ends(b, mid, s / 2, 52);
  }),
  shape("blob", "Blob", "Changes shape as it thinks. AI answers", "soft", 72, 64, (b, mid, c, s) => {
    const shade = b.path("shade", "root", mid, s / 2, 60, 60, grow("M0 -40C24 -42 42 -24 40 2C38 26 18 42 -6 40C-30 38 -42 18 -40 -6C-38 -28 -22 -38 0 -40Z", 0.75), { fill: c, opacity: 0.3 });
    const blob = b.path("shape", "root", mid, s / 2, 48, 48, grow(BODY, 48 / 88), { fill: c });
    shown(b, shade, blob);
    acts(b, blob, 1, "wait", 3, { rotation: [[0, 0, "linear"], [3, 360]], scaleX: [[0, 1], [0.75, 1.14], [1.5, 0.9], [2.25, 1.1], [3, 1]], scaleY: [[0, 1], [0.75, 0.88], [1.5, 1.1], [2.25, 0.92], [3, 1]] }, true, [2, 3]);
    acts(b, shade, 1, "wait", 3, { rotation: [[0, 0, "linear"], [3, -360]], scaleX: [[0, 1.05], [1, 0.9], [2, 1.12], [3, 1.05]], scaleY: [[0, 0.95], [1, 1.1], [2, 0.92], [3, 0.95]] }, true, [2, 3]);
    ends(b, mid, s / 2, 52);
  }),
  shape("line", "Line that draws", "Draws itself again and again. Charts", "pen", 120, 44, (b, mid, c, s) => {
    const at = [[-48, 8], [-26, -6], [-6, 6], [18, -12], [48, 0]];
    for (let i = 0; i < 4; i++) shown(b, stroke(b, `stroke${i + 1}`, "root", mid, s / 2, [...at[i], ...at[i + 1]], 6, c, 2.2, 0.1 + i * 0.24, 0.34 + i * 0.24, 1.6, 2));
    ends(b, mid, s / 2, 36);
  }),
  shape("placeholder", "Skeleton", "Grey shapes where things will be", "list", 240, 52, (b, _mid, _c, s) => {
    const w = b.w - 60, parts = [b.oval("picture", "root", 22, s / 2, 44, 44, { fill: "edge" }), b.box("line1", "root", 60, 8, w * 0.8, 12, { fill: "edge", corners: 6 }), b.box("line2", "root", 60, 32, w * 0.5, 12, { fill: "edge", corners: 6 })];
    parts.forEach((n, i) => { shown(b, n); const d = i * 0.18; acts(b, n, 1, "wait", 1.6, { opacity: [[0, 1], [d, 1], [d + 0.45, 0.4], [d + 0.9, 1], [1.6, 1]] }, true, [2, 3]); });
    ends(b, b.w / 2, s / 2, 40);
  }),
  {
    id: "count", name: "Counting number", about: "Says how far it is. Downloads", icon: "ruler", group: "Simple", width: 160, keeps: "middle", props: [COLOUR, STARTS, ...SAYS], start: { colour: "main", at: "1", ...QUIET },
    sets: [...SETS!, ["far", "How far, 0 to 1. It counts by itself until the app says"]], states,
    build(b, p) {
      const s = 64, end = story(b, p, s), mid = b.w / 2, w = Math.min(120, b.w), far = b.input("far", 0), stage = b.id("stage"), c = t(p, "colour") || "main";
      const n = b.say(b.words("number", "root", "0%", 0, 0, b.w, "words-h3", "ink", "center"), { role: "none" });
      n.counts = { input: far, times: 100, places: 0, after: "%" };
      during(b, n, [1, 2, 3, 4]);
      b.when(n, "stage", 4, "done", { textColor: b.on("paper", 3, "good-text", "ink") });
      b.part("frame", "track", "root", mid - w / 2, s - 8, w, 6, { fill: "bar-track", corners: 3 }, { clip: true });
      const fill = b.box("fill", "track", mid - w / 2, s - 8, w, 6, { fill: c, corners: 3 });
      fill.bind = [{ input: far, property: "scaleX", from: [0, 1], to: [0, 1] }, { input: far, property: "x", from: [0, 1], to: [-w / 2, 0] }];
      const full = b.box("full", "track", mid - w / 2, s - 8, w, 6, { fill: "success-500", corners: 3 });
      during(b, bit(b, "track")!, [1, 2, 3, 4]); during(b, full, [4]);
      during(b, b.icon("end5", "root", "error", mid, s / 2, 52, b.on("paper", 3, "bad-text"), undefined, "line"), [5], { scale: 0.4 });
      // It creeps up by itself, slower and slower, until the app says how far it really is.
      const steps = [0, 0.04, 0.09, 0.15, 0.21, 0.27, 0.33, 0.38, 0.43, 0.48, 0.52, 0.56, 0.6, 0.63, 0.66, 0.69, 0.72, 0.75, 0.78, 0.8, 0.9, 0.93, 0.95, 0.97, 0.98, 0.99];
      // A step still on its way when the stage changes is put right at once: nearly there is 90 or more, done is 100.
      steps.forEach((v, i) => {
        const next = steps[i + 1] ?? 1;
        for (const [at, upto, wait] of [[1, 0.6, 0.3 + i * 0.04], [2, 0.8, 1.2], [3, 0.99, 0.9]] as const) if (next <= upto && (at === 3) === (v >= 0.9)) b.rule(n, { when: { input: far, is: v }, if: [{ input: stage, is: at }], then: [b.set("far", next, wait)] });
        if (v < 0.9) b.rule(n, { when: { input: far, is: v }, if: [{ input: stage, is: 3 }], then: [b.set("far", 0.9)] });
        b.rule(n, { when: { input: far, is: v }, if: [{ input: stage, is: 4 }], then: [b.set("far", 1)] });
      });
      b.rule(n, { when: { input: stage, is: 1 }, then: [b.set("far", 0)] });
      b.rule(n, { when: { input: stage, is: 4 }, then: [b.set("far", 1)] });
      b.rule(n, { when: { input: stage, is: 0 }, then: [b.set("far", 0)] });
      end.done();
    },
  },
];

// ---- more feelings

/** The face's own parts, when it wears a face. */
const pupils = (b: Kit) => ["left", "right"].map((side) => bit(b, `${side}-pupil`)).filter((n): n is TeqNode => !!n);
/** How three dots end: a hop for done, a shake for failed. */
function dotsEnd(b: Kit, dots: TeqNode[], high = 22) {
  dots.forEach((d, i) => {
    acts(b, d, 4, "done", 0.6, { y: [[0, 0, "out"], [0.25 + i * 0.06, -high, "in"], [0.6, 0]] }, false);
    acts(b, d, 5, "sorry", 0.5, { x: [[0, 0], [0.08, -9], [0.2, 9], [0.32, -6], [0.5, 0]] }, false);
  });
}
/** Something drawn beside the one who waits, there from one stage to another. */
function beside(b: Kit, n: TeqNode, stages: number[]) { b.say(n, { role: "none" }); during(b, n, stages, { scale: 0.6 }); return n; }
/** A little Z that floats up while it sleeps. */
const zed = (b: Kit, name: string, x: number, y: number, size: number, colour: string) => beside(b, b.path(name, "root", x, y, size, size, grow("M-5 -5L5 -5L-5 5L5 5", size / 10), { stroke: colour, line: 2.5 }, { cap: "round", join: "round" }), [2]);
/** A four pointed sparkle. */
const sparkle = (b: Kit, name: string, x: number, y: number, size: number, colour: string) => beside(b, b.path(name, "root", x, y, size, size, grow("M0 -10C1.2 -3 3 -1.2 10 0C3 1.2 1.2 3 0 10C-1.2 3 -3 1.2 -10 0C-3 -1.2 -1.2 -3 0 -10Z", size / 20), { fill: colour }), [1, 2, 3, 4]);
/** A question mark that hangs in the air. */
function wonder(b: Kit, x: number, y: number, colour: string) {
  const q = beside(b, b.path("wonder", "root", x, y, 14, 20, grow("M-6 -3C-6 -12 6 -12 6 -3C6 1 0 1.5 0 6", 1.2), { stroke: colour, line: 4 }, { cap: "round", join: "round" }), [1, 2]);
  b.say(b.oval("wonder-dot", "wonder", x, y + 14, 5, 5, { fill: colour }), { role: "none" });
  acts(b, q, 1, "wait", 3.6, { y: [[0, 0], [1.8, -5], [3.6, 0]], rotation: [[0, -8], [1.8, 8], [3.6, -8]] }, true, [2]);
}
const other = (colour: string) => (colour === "accent" ? "main" : "accent");

const FEELINGS: Kind[] = [
  living("curious", "Curious", "Leans in and looks around. Search", "search", "curious", "main", ["Looking around", "Still looking. There's a lot here", "Found a few things", "Here's what we found", "We couldn't search just now"], (b, n, s, dots) => {
    if (dots.length) {
      dots.forEach((d, i) => acts(b, d, 1, "wait", 3.4, {
        x: [[0, 0], [0.6 + i * 0.06, 8], [1.5, 8], [1.9 + (2 - i) * 0.06, -8], [2.8, -8], [3.4, 0]],
        y: i === 1 ? [[0, 0], [3.4, 0]] : i === 2 ? [[0, 0], [0.7, -9], [1.4, -9], [1.6, 0], [3.4, 0]] : [[0, 0], [1.9, 0], [2.1, -9], [2.7, -9], [2.9, 0], [3.4, 0]],
      }, true, [2, 3]));
      return dotsEnd(b, dots);
    }
    acts(b, n, 1, "wait", 3.4, { x: [[0, 0], [0.6, 10], [1.5, 10], [1.9, -8], [2.8, -8], [3.4, 0]], rotation: [[0, 0], [0.6, 8], [1.5, 8], [1.9, -6], [2.8, -6], [3.4, 0]], y: [[0, 0], [1.5, 0], [1.7, -6], [1.9, 0], [3.4, 0]] }, true, [2]);
    for (const e of pupils(b)) acts(b, e, 1, "wait", 3.4, { x: [[0, 0], [0.6, 2], [1.5, 2], [1.9, -9], [2.8, -9], [3.4, 0]] }, true, [2]);
    finale(b, n, s * 0.44);
  }),
  living("nervous", "Nervous", "Trembles a little, glances about. Results", "warn", "nervous", "accent-500", ["Getting your results", "Still getting them. Hang in there", "Almost here", "Your results are in", "We couldn't get your results"], (b, n, s, dots) => {
    const shiver = (u: number, k: number) => ((u * 2.6 > 0.1 && u * 2.6 < 0.7) || (u * 2.6 > 1.3 && u * 2.6 < 1.9) ? (Math.round(u * 52) % 2 ? k : -k) : 0);
    const glance = (u: number) => { const at = u * 2.6; return at < 0.5 ? -at / 0.5 : at < 1 ? -1 : at < 1.2 ? -1 + (at - 1) * 10 : at < 1.8 ? 1 : at < 2.1 ? 1 - (at - 1.8) / 0.3 : 0; };
    if (dots.length) {
      dots.forEach((d, i) => acts(b, d, 1, "wait", 2.6, { x: curve(2.6, 52, (u) => glance(u) * 4 + shiver(u + i * 0.01, 1.3)) }, true, [2, 3]));
      return dotsEnd(b, dots, 16);
    }
    acts(b, n, 1, "wait", 2.6, { x: curve(2.6, 52, (u) => shiver(u, 1.2)), rotation: [[0, 0], [0.6, -2], [1.2, -2], [1.8, 2], [2.6, 0]] }, true, [2]);
    for (const e of pupils(b)) acts(b, e, 1, "wait", 2.6, { x: curve(2.6, 52, (u) => glance(u) * 6) }, true, [2]);
    finale(b, n, s * 0.44);
  }),
  living("hopeful", "Hopeful", "Looks up and rises. Applications", "up", "hopeful", "accent", ["Sending your application", "Still sending. Fingers crossed", "Almost sent", "Sent. We'll let you know soon", "It didn't send"], (b, n, s, dots) => {
    const h = s * 0.44;
    if (dots.length) {
      dots.forEach((d, i) => acts(b, d, 1, "wait", 3.8, { y: [[0, 0], [1.5 + i * 0.12, i === 1 ? -16 : -10], [2.3, i === 1 ? -16 : -10], [3.4, 0], [3.8, 0]], scale: [[0, 1], [1.5, 1.06], [2.3, 1.06], [3.4, 1], [3.8, 1]] }, true, [2, 3]));
      return dotsEnd(b, dots);
    }
    acts(b, n, 1, "wait", 3.8, { y: [[0, 0], [1.5, -14], [2.3, -14], [3.4, feet(0.97, h)], [3.8, 0]], scaleY: [[0, 1], [1.5, 1.04], [2.3, 1.04], [3.4, 0.97], [3.8, 1]], scaleX: [[0, 1], [1.5, 0.98], [2.3, 0.98], [3.4, 1.03], [3.8, 1]] }, true, [2]);
    for (const e of pupils(b)) acts(b, e, 1, "wait", 3.8, { y: [[0, 0], [1.5, -2], [2.3, -2], [3.4, 0], [3.8, 0]] }, true, [2]);
    finale(b, n, h);
  }),
  living("bored", "Bored", "Sighs, taps, rolls over. Long waits", "history", "bored", "accent-500", ["Loading", "This is taking a while", "Nearly there, at last", "Finally. All done", "It didn't load"], (b, n, s, dots) => {
    const h = s * 0.44;
    if (dots.length) {
      dots.forEach((d, i) => {
        const at = (2 - i) * 0.12;
        acts(b, d, 1, "wait", 4.4, { y: [[0, 0], [0.2 + at, -6, "in"], [0.3 + at, 0], [0.7 + at, -6, "in"], [0.8 + at, 0], [1.8, 0], [2.4, 5], [3.2, 5], [3.8, 0], [4.4, 0]], scaleY: [[0, 1], [1.8, 1], [2.4, 0.8], [3.2, 0.8], [3.8, 1], [4.4, 1]] }, true, [2, 3]);
      });
      return dotsEnd(b, dots, 14);
    }
    acts(b, n, 1, "wait", 4.4, {
      scaleY: [[0, 1], [1, 1.05], [1.8, 0.9], [2.6, 0.9], [3.2, 1], [4.4, 1]], scaleX: [[0, 1], [1, 0.98], [1.8, 1.06], [2.6, 1.06], [3.2, 1], [4.4, 1]], rotation: [[0, 0], [1.8, -4], [2.6, -4], [3.2, 0], [4.4, 0]],
      y: [[0, 0], [1, feet(1.05, h)], [1.8, feet(0.9, h)], [2.6, feet(0.9, h)], [3.2, 0], [3.5, -4, "in"], [3.6, 0], [3.75, -4, "in"], [3.85, 0], [4, -4, "in"], [4.1, 0], [4.4, 0]],
    });
    // Waiting longer still, it rolls over onto its side and back.
    acts(b, n, 2, "long", 5, { rotation: [[0, 0], [1, -70], [2.6, -70], [3.6, 0], [5, 0]], x: [[0, 0], [1, -40], [2.6, -40], [3.6, 0], [5, 0]], y: [[0, 0], [1, 6], [2.6, 6], [3.6, 0], [5, 0]] });
    finale(b, n, h);
  }),
  living("sleepy", "Sleepy", "Nods off, wakes with a start. Night work", "shut", "sleepy", "main", ["Working in the background", "Still going. You can close this", "Almost done", "All done", "It stopped. Nothing was lost"], (b, n, s, dots, at) => {
    const h = s * 0.44, top = dots.length ? [at.x + 62, at.y - 30] : [at.x + 48, at.y - 52];
    for (const [i, size] of [[0, 12], [1, 8]]) {
      const z = zed(b, `z${i + 1}`, top[0] + i * 14, top[1] - i * 14, size, at.colour);
      acts(b, z, 2, "long", 4, i ? { y: [[0, 0], [1.6, 0], [4, -14]], opacity: [[0, 0], [1.6, 0], [2.2, 1], [3.6, 1], [4, 0]] } : { y: [[0, 0], [4, -18]], x: [[0, 0], [1, 3], [2, 0], [3, 3], [4, 0]], opacity: [[0, 0], [0.6, 1], [3, 1], [4, 0]] });
    }
    if (dots.length) {
      dots.forEach((d, i) => {
        const k = i * 0.1;
        acts(b, d, 1, "wait", 5.2, { y: [[0, 0], [2.8 + k, 6, "in"], [3.4, 8], [3.5, -6, "out"], [3.8, 0], [5.2, 0]], scale: [[0, 1], [2.8 + k, 0.86, "in"], [3.4, 0.8], [3.5, 1.12, "out"], [3.8, 1], [5.2, 1]] }, true, [3]);
        acts(b, d, 2, "long", 4, { y: [[0, 6], [2, 4], [4, 6]], scale: [[0, 0.82], [2, 0.9], [4, 0.82]] });
      });
      return dotsEnd(b, dots);
    }
    acts(b, n, 1, "wait", 5.2, { rotation: [[0, 0], [2.8, 9, "in"], [3.4, 12], [3.5, -4, "out"], [3.9, 0], [5.2, 0]], y: [[0, 0], [2.8, 5, "in"], [3.4, 7], [3.5, -10, "out"], [3.8, 0], [5.2, 0]], scaleY: [[0, 1], [3.4, 0.97], [3.5, 1.06], [3.8, 1], [5.2, 1]] });
    // Its lids fall as it nods off, and fly open when it wakes.
    for (const side of ["left", "right"]) {
      const lid = bit(b, `${side}-lid15`), half = (17 * s) / 200;
      if (lid) acts(b, lid, 1, "wait", 5.2, { scaleY: [[0, 1], [2.8, 1.6, "in"], [3.4, 1.85], [3.5, 0.45, "out"], [4.2, 1], [5.2, 1]], y: [[0, 0], [2.8, 0.6 * half, "in"], [3.4, 0.85 * half], [3.5, -0.55 * half, "out"], [4.2, 0], [5.2, 0]] });
    }
    acts(b, n, 2, "long", 4, { rotation: [[0, 6], [4, 6]], scaleY: [[0, 0.97], [2, 1.04], [4, 0.97]], scaleX: [[0, 1.01], [2, 0.98], [4, 1.01]], y: [[0, feet(0.97, h)], [2, feet(1.04, h)], [4, feet(0.97, h)]] });
    finale(b, n, h);
  }, { moods: { 2: "asleep" } }),
  living("focused", "Focused", "Frowns and works steadily. Saving", "focus", "focused", "main", ["Saving your work", "Still saving. It's a big one", "Nearly saved", "Saved", "We couldn't save it"], (b, n, s, dots) => {
    if (dots.length) {
      dots.forEach((d, i) => acts(b, d, 1, "wait", 1.8, { scale: [[0, 1], [i * 0.6, 1], [i * 0.6 + 0.3, 1.28], [i * 0.6 + 0.6, 1], [1.8, 1]] }, true, [2, 3]));
      return dotsEnd(b, dots, 16);
    }
    acts(b, n, 1, "wait", 2.4, { y: [[0, 0], [0.6, 2.5], [1.2, 0], [1.8, 2.5], [2.4, 0]] }, true, [2]);
    // Its eyes go along the work like reading a line, and back to the start of the next.
    for (const e of pupils(b)) acts(b, e, 1, "wait", 2.4, { x: [[0, -5, "linear"], [1.9, 5], [2.2, -5], [2.4, -5]] }, true, [2]);
    finale(b, n, s * 0.44);
  }),
  living("determined", "Determined", "Pushes something heavy along. Uploads", "next", "determined", "accent", ["Uploading 12 photos", "Still going. Big files", "Last few photos", "All 12 uploaded", "Upload stopped"], (b, n, s, dots, at) => {
    if (dots.length) {
      dots.forEach((d, i) => acts(b, d, 1, "wait", 1.6, { x: [[0, 0], [0.7 + i * 0.08, 7, "in"], [1.2, 0, "out"], [1.6, 0]], scaleX: [[0, 1], [0.7 + i * 0.08, 0.84], [1.2, 1.04], [1.6, 1]], scaleY: [[0, 1], [0.7 + i * 0.08, 1.12], [1.2, 0.97], [1.6, 1]] }, true, [2, 3]));
      return dotsEnd(b, dots);
    }
    const floor = at.y + s * 0.44, load = b.box("load", "root", at.x + s * 0.46, floor - 40, 40, 40, { fill: "edge-strong", corners: b.clean ? 4 : 8 });
    b.say(load, { role: "none" });
    b.say(b.box("band", "load", at.x + s * 0.46, floor - 26, 40, 6, { fill: other(at.colour) }), { role: "none" });
    // The ground goes by under them.
    b.part("frame", "ground", "root", b.w / 2 - 90, floor + 4, 180, 3, { fill: "#FFFFFF00" }, { clip: true });
    for (let i = 0; i < 8; i++) { const g = b.box(`step${i + 1}`, "ground", b.w / 2 - 90 + i * 30, floor + 4, 14, 3, { fill: "text-off", corners: 1.5 }); shown(b, g); acts(b, g, 1, "wait", 1.6, { x: [[0, 0, "linear"], [1.6, -60]] }, true, [2, 3]); }
    acts(b, n, 1, "wait", 1.6, { rotation: [[0, 10], [0.8, 12], [1.6, 10]], x: [[0, 0], [0.8, 3], [1.6, 0]], y: [[0, 0], [0.4, -3], [0.8, 0], [1.2, -3], [1.6, 0]], scaleX: [[0, 1], [0.8, 0.96], [1.6, 1]] }, true, [2]);
    acts(b, load, 1, "wait", 1.6, { x: [[0, 0], [0.8, 3], [1.6, 0]], rotation: [[0, 0], [0.8, 1.5], [1.6, 0]] }, true, [2, 3]);
    finale(b, n, s * 0.44);
  }, { dx: -26 }),
  living("confused", "Confused", "Tilts its head and wonders. Weak connection", "swap", "confused", "accent-500", ["Trying again", "Weak connection. Still trying", "Back on track", "Connected", "Still no connection"], (b, n, s, dots, at) => {
    wonder(b, dots.length ? at.x : at.x + 50, dots.length ? at.y - 40 : at.y - 60, at.colour);
    if (dots.length) {
      dots.forEach((d, i) => acts(b, d, 1, "wait", 3.6, i === 1 ? { y: [[0, 0], [0.9, 0], [1.2, -8], [1.5, 0], [2.7, 0], [3, -8], [3.3, 0], [3.6, 0]] } : { x: [[0, 0], [0.8, i ? 6 : -6], [1.8, i ? 6 : -6], [2.6, i ? -3 : 3], [3.6, 0]], y: [[0, 0], [0.8, i ? 6 : -6], [1.8, i ? 6 : -6], [2.6, 0], [3.6, 0]] }, true, [2, 3]));
      return dotsEnd(b, dots);
    }
    acts(b, n, 1, "wait", 3.6, { rotation: [[0, 0], [0.5, -14, "out"], [0.65, -11], [0.8, -14], [0.95, -11], [1.1, -14], [1.9, -14], [2.4, 10], [3, 10], [3.6, 0]], x: [[0, 0], [0.5, -3], [1.9, -3], [2.4, 3], [3, 3], [3.6, 0]] }, true, [2]);
    for (const e of pupils(b)) acts(b, e, 1, "wait", 3.6, { x: [[0, 0], [1.9, 0], [2.4, 7], [3, 7], [3.6, 0]], y: [[0, 0], [1.9, 0], [2.4, 2], [3, 2], [3.6, 0]] }, true, [2]);
    finale(b, n, s * 0.44);
  }),
  living("proud", "Proud", "Stands taller near the end. Long jobs", "good", "proud", "accent", ["Building your report", "Still building. It's a big one", "Nearly done. Looking good", "Your report is ready", "We couldn't finish it"], (b, n, s, dots, at) => {
    const h = s * 0.44, shine = other(at.colour), spots = dots.length ? [[at.x - 64, at.y - 34, 14], [at.x + 66, at.y - 44, 18]] : [[at.x - 54, at.y - 38, 16], [at.x + 54, at.y - 52, 20]];
    spots.forEach(([x, y, size], i) => acts(b, sparkle(b, `shine${i + 1}`, x, y, size, shine), 1, "wait", 3, { scale: i ? [[0, 1], [0.5, 0.4], [1.5, 0.4], [2, 1], [3, 1]] : [[0, 0.4], [1, 0.4], [1.5, 1], [2.5, 1], [3, 0.4]], rotation: [[0, 0, "linear"], [3, 90]] }, true, [2, 3]));
    if (dots.length) {
      dots.forEach((d, i) => acts(b, d, 1, "wait", 3, { y: [[0, 0], [0.4 + i * 0.15, -(4 + i * 6)], [2.2, -(4 + i * 6)], [2.8, 0], [3, 0]], scaleY: [[0, 1], [0.4 + i * 0.15, 1.12], [2.2, 1.12], [2.8, 1], [3, 1]] }, true, [2, 3]));
      return dotsEnd(b, dots);
    }
    acts(b, n, 1, "wait", 3, { scaleY: [[0, 1.03], [1.5, 1.07], [3, 1.03]], scaleX: [[0, 0.99], [1.5, 0.97], [3, 0.99]], y: [[0, feet(1.03, h)], [1.5, feet(1.07, h)], [3, feet(1.03, h)]], rotation: [[0, -2], [1.5, 2], [3, -2]] }, true, [2]);
    // Nearly there, it stands as tall as it can.
    acts(b, n, 3, "near", 2, { scaleY: [[0, 1.1], [1, 1.15], [2, 1.1]], scaleX: [[0, 0.95], [1, 0.93], [2, 0.95]], y: [[0, feet(1.1, h)], [1, feet(1.15, h)], [2, feet(1.1, h)]] });
    finale(b, n, h, false);
  }, { moods: { 3: "proud" } }),
];

export const LOADERS: Kind[] = [
  {
    id: "dots", name: "Dots", about: "For buttons and small places", icon: "more", group: "Simple", width: 72, keeps: "middle", props: [COLOUR, STARTS, ...SAYS], start: { colour: "main", at: "1", say1: "", say2: "", say3: "", say4: "", say5: "", again: "" }, sets: SETS, states,
    build(b, p) {
      const end = story(b, p, 44), mid = b.w / 2;
      for (const i of [-1, 0, 1]) {
        const n = b.oval(`dot${i + 2}`, "root", mid + i * 22, 24, 14, 14, { fill: t(p, "colour") || "main" }), d = (i + 1) * 0.14;
        during(b, n, [1, 2, 3]);
        acts(b, n, 1, "wait", 1.1, { y: [[0, 0], [0.01 + d, 0, "out"], [0.25 + d, -13, "in"], [0.5 + d, 0], [1.1, 0]] }, true, [2, 3]);
      }
      ends(b, mid, 22, 36);
      end.done();
    },
  },
  {
    id: "ring", name: "Ring", about: "When you can't say how long", icon: "timeline", group: "Simple", width: 64, keeps: "middle", props: [COLOUR, STARTS, ...SAYS], start: { colour: "main", at: "1", say1: "", say2: "", say3: "", say4: "", say5: "", again: "" }, sets: SETS, states,
    build(b, p) {
      const s = 64, r = 26, k = r * 0.5523, mid = () => b.w / 2, end = story(b, p, s);
      const track = b.oval("track", "root", mid(), s / 2, r * 2, r * 2, { stroke: "edge", line: 7 }), arc = b.path("arc", "root", mid(), s / 2, r * 2, r * 2, `M0 ${-r}C${k} ${-r} ${r} ${-k} ${r} 0C${r} ${k} ${k} ${r} 0 ${r}`, { stroke: t(p, "colour") || "main", line: 7 }, { cap: "round" });
      during(b, track, [1, 2, 3]); during(b, arc, [1, 2, 3]);
      acts(b, arc, 1, "wait", 1.1, { rotation: [[0, 0, "linear"], [1.1, 360]] }, true, [2, 3]);
      ends(b, mid(), s / 2, 52);
      end.done();
    },
  },
  {
    id: "bar", name: "Bar", about: "Along the top of a screen", icon: "minus", group: "Simple", width: 240, keeps: "middle", props: [COLOUR, STARTS, ...SAYS], start: { colour: "main", at: "1", say1: "", say2: "", say3: "", say4: "", say5: "", again: "" }, sets: SETS, states,
    build(b, p) {
      const end = story(b, p, 12), w = b.w, run = w * 0.4;
      b.part("frame", "track", "root", 0, 2, w, 8, { fill: "bar-track", corners: 4 }, { clip: true });
      const n = b.box("run", "track", w / 2 - run / 2, 2, run, 8, { fill: t(p, "colour") || "main", corners: 4 }), full = b.box("full", "track", 0, 2, w, 8, { fill: "success-500", corners: 4 }), bad = b.box("bad", "track", 0, 2, w, 8, { fill: "error-500", corners: 4 });
      during(b, n, [1, 2, 3]); during(b, full, [4]); during(b, bad, [5]);
      acts(b, n, 1, "wait", 1.5, { x: [[0, -(w + run) / 2], [1.5, (w + run) / 2]], scaleX: [[0, 0.7], [0.75, 1.4], [1.5, 0.7]] }, true, [2, 3]);
      end.done();
    },
  },
  ...SHAPES,
  living("excited", "Excited", "Can't keep still. Orders, rewards", "star", "excited", "main", ["Getting your table", "Still working. Sorry for the wait", "Almost ready", "It's yours. See you on Friday", "We could not reach the kitchen"], (b, n, s, dots) => {
    if (dots.length) return hops(b, dots, 34, 0.85);
    const h = s * 0.44;
    acts(b, n, 1, "wait", 0.95, { y: [[0, feet(0.88, h), "out"], [0.24, -30, "in"], [0.48, feet(0.88, h), "out"], [0.71, -22, "in"], [0.95, feet(0.88, h)]], scaleY: [[0, 0.88], [0.24, 1.07], [0.48, 0.88], [0.71, 1.06], [0.95, 0.88]], scaleX: [[0, 1.1], [0.24, 0.94], [0.48, 1.1], [0.71, 0.95], [0.95, 1.1]], rotation: [[0, 0], [0.24, -5], [0.48, 0], [0.71, 6], [0.95, 0]] });
    acts(b, n, 2, "long", 3.4, { scaleY: [[0, 1], [1.9, 1], [2.4, 0.88], [3.4, 1]], scaleX: [[0, 1], [1.9, 1], [2.4, 1.08], [3.4, 1]], y: [[0, 0], [1.9, 0], [2.4, feet(0.88, h)], [3.4, 0]], rotation: [[0, 0], [1.9, 0], [2.4, -4], [3.4, 0]] });
    finale(b, n, h);
  }),
  living("fear", "Fear of the unknown", "Peeks, jumps back, comes closer", "eye", "fear", "accent-500", ["Having a look", "It's dark in there. Still looking", "I can see it", "Found it", "Nothing there"], (b, n, s, dots) => {
    if (dots.length) return dots.forEach((d, i) => {
      acts(b, d, 1, "wait", 2.4, { y: [[0, 12], [0.5 + i * 0.1, -4], [1 + i * 0.1, -4, "out"], [1.15 + i * 0.1, 14], [1.6, 14], [2.4, 12]], x: [[0, 0], [1.2, 1.5], [2.4, 0]] }, true, [2, 3]);
      acts(b, d, 4, "done", 0.6, { y: [[0, 0, "out"], [0.25 + i * 0.06, -30, "in"], [0.6, 0]] }, false);
    });
    const deep = s * 0.7, peep = (k: number) => s * k;
    acts(b, n, 1, "wait", 5.5, { y: [[0, deep], [0.2, deep], [1.2, peep(0.1), "hold"], [2.4, peep(0.1), "out"], [2.7, s * 0.76], [3.4, s * 0.76], [4.5, peep(-0.02), "hold"], [5.1, peep(-0.02)], [5.5, deep]], rotation: [[0, 0], [1.4, -3], [2.7, 0], [4.6, 3], [5.5, 0]], x: [[0, 0], [1.4, 0], [1.5, 2], [1.6, -2], [1.7, 2], [1.8, -2], [1.9, 0], [4.6, 0], [4.7, 2], [4.8, -2], [4.9, 0], [5.5, 0]] });
    acts(b, n, 2, "long", 4, { y: [[0, peep(0.12)], [1, peep(0)], [2.6, peep(0), "out"], [2.8, peep(0.3)], [4, peep(0.12)]], x: [[0, 0], [1, 0], [1.1, 2], [1.2, -2], [1.3, 2], [1.4, -2], [1.5, 0], [4, 0]] });
    // Once there is something to see it comes all the way up.
    for (const at of [3, 4]) b.when(n, "stage", at, "up", { y: -s * 0.24, duration: 0.5, ease: "back" });
    finale(b, n, s * 0.44);
  }),
  living("patient", "Patient", "Breathes slowly. Long jobs", "moon", "patient", "accent", ["This one takes a while", "Go on, I'll wait here", "Nearly finished", "All done", "It didn't finish"], (b, n, s, dots) => {
    const h = s * 0.44;
    if (dots.length) return dots.forEach((d, i) => {
      acts(b, d, 1, "wait", 4.2, { scale: [[0, 0.9], [0.6 + i * 0.5, 0.9], [1.9 + i * 0.4, 1.15], [4.2, 0.9]] }, true, [2, 3]);
      acts(b, d, 4, "done", 0.6, { y: [[0, 0, "out"], [0.25 + i * 0.06, -20, "in"], [0.6, 0]] }, false);
    });
    acts(b, n, 1, "wait", 4.2, { scaleX: [[0, 1], [2.1, 1.05], [4.2, 1]], scaleY: [[0, 0.97], [2.1, 1.04], [4.2, 0.97]], y: [[0, feet(0.97, h)], [2.1, feet(1.04, h)], [4.2, feet(0.97, h)]] }, true, [2]);
    finale(b, n, h);
  }),
  ...FEELINGS,
  answer("done", "Done", "A tick that draws itself", "check", "Booked", "See you on Friday at seven", (b) => {
    const s = 88, mid = b.w / 2, c = b.oval("circle", "root", mid, s / 2, s, s, { fill: "good" });
    b.when(c, "open", true, "open", {}, [b.moves(c, "show", 0.8, { scale: [[0, 0.3, "back"], [0.35, 1]] })]);
    // Two strokes that grow from where a pen would start.
    for (const [name, x0, y0, x1, y1, from, to] of [["short", -19, 2, -6, 15, 0.25, 0.4], ["long", -6, 15, 20, -13, 0.4, 0.68]] as const) {
      const len = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), bar = b.box(name, "circle", mid + (x0 + x1) / 2 - len / 2 - 3.5, s / 2 + (y0 + y1) / 2 - 3.5, len + 7, 7, { fill: "good-text", corners: 3.5 });
      bar.look.rotation = (a * 180) / Math.PI;
      b.moves(bar, "show", 0.8, { scaleX: [[0, 0, "hold"], [from, 0], [to, 1]], x: [[0, -(x1 - x0) / 2, "hold"], [from, -(x1 - x0) / 2], [to, 0]], y: [[0, -(y1 - y0) / 2, "hold"], [from, -(y1 - y0) / 2], [to, 0]] });
    }
    return s;
  }),
  answer("hooray", "Hooray", "Paper flies. For big moments", "life", "You did it!", "Your first plant is growing", (b) => {
    const s = 110, mid = b.w / 2;
    confetti(b, "root", mid, s / 2, "fly", "open", true);
    const body = face(b, "root", mid, s / 2, s, "main", { 1: "done" }, "stage");
    b.when(body, "open", true, "open", {}, [b.moves(body, "jump", 0.9, { y: [[0, 30, "out"], [0.28, -26, "in"], [0.52, 4, "out"], [0.7, -6], [0.9, 0]], scaleY: [[0, 0.7], [0.28, 1.08], [0.52, 0.88], [0.9, 1]] })]);
    return s;
  }),
  answer("sorry", "Sorry", "Looks down, then up at you", "close", "That didn't work", "Nothing was taken. Try again in a minute", (b) => {
    const s = 110, mid = b.w / 2, body = face(b, "root", mid, s / 2, s, "main", { 1: "sorry" }, "stage");
    b.when(body, "open", true, "open", {}, [b.moves(body, "look", 2, { y: [[0, 0], [0.5, 8], [1.3, 8], [2, 0]], rotation: [[0, 0], [0.5, -5], [1.3, -5], [2, 0]] })]);
    for (const side of ["left", "right"]) b.moves(b.parts.find((n) => n.id === b.id(`${side}-pupil`))!, "look", 2, { y: [[0, 0], [0.4, 5], [1.3, 5], [1.7, -7], [2, -7]], x: [[0, 0], [1.3, 0], [1.7, 3], [2, 3]] });
    return s;
  }),
];
