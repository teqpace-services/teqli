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
interface Mood { eye: [number, number, number]; lid?: number; mouth: string; happy?: boolean; brow?: boolean }
const MOODS: Record<string, Mood> = {
  excited: { eye: [2, -1, 1.15], mouth: "wide" }, fear: { eye: [0, 2, 0.6], mouth: "shake" }, patient: { eye: [0, 4, 1], lid: 13, mouth: "calm" },
  bored: { eye: [5, 5, 1], lid: 17, mouth: "flat" }, near: { eye: [6, -3, 1.05], mouth: "side" }, done: { eye: [0, 0, 1], mouth: "wide", happy: true }, sorry: { eye: [-3, 6, 1], mouth: "sad", brow: true },
};
const MOUTHS: Record<string, [number, number, string, boolean]> = {
  wide: [28, 17, "M-14 -8.5L14 -8.5C14 2.5 7 8.5 0 8.5C-7 8.5 -14 2.5 -14 -8.5Z", true], shake: [24, 6, "M-12 0C-8 -5 -4 3 0 -1C4 -5 8 3 12 -1", false], calm: [16, 4, "M-8 -2C-3 2 3 2 8 -2", false],
  flat: [15, 1, "M-7.5 0L7.5 0", false], side: [18, 5, "M-9 -1C-3 5 4 4 9 -2", false], sad: [18, 4, "M-9 2C-4 -4 4 -4 9 2", false],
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
    feel(eye, (m) => !m.happy);
    const pupil = b.oval(`${side}-pupil`, `${side}-eye`, cx + (x + first.eye[0]) * k, cy + (first.eye[1] - 8) * k, 13 * k, 13 * k, { fill: DARK });
    for (const [s, m] of at) b.when(pupil, input, s, `look${s}`, { x: (m.eye[0] - first.eye[0]) * k, y: (m.eye[1] - first.eye[1]) * k, scale: m.eye[2], duration: 0.25 });
    for (const h of new Set(at.map(([, m]) => m.lid ?? 0).filter(Boolean))) feel(b.box(`${side}-lid${h}`, "body", cx + (x - 14) * k, cy - 26 * k, 28 * k, (h + 2) * k, { fill: colour }), (m) => m.lid === h);
    if (at.some(([, m]) => m.happy)) feel(b.path(`${side}-smile`, "body", cx + x * k, cy - 8 * k, 20 * k, 7 * k, grow("M-10 3.5C-6 -5.5 6 -5.5 10 3.5", k), { stroke: DARK, line: 5 * k }, { cap: "round" }), (m) => !!m.happy);
    if (at.some(([, m]) => m.brow)) feel(b.path(`${side}-brow`, "body", cx + x * 1.3 * k, cy - 26 * k, 14 * k, 5 * k, grow(x < 0 ? "M-7 2.5L7 -2.5" : "M7 2.5L-7 -2.5", k), { stroke: DARK, line: 4 * k }, { cap: "round" }), (m) => !!m.brow);
  }
  for (const id of new Set(at.map(([, m]) => m.mouth))) { const [w, h, d, solid] = MOUTHS[id]; feel(b.path(id, "body", cx, cy + 22 * k, w * k, Math.max(1, h * k), grow(d, k), solid ? { fill: DARK } : { stroke: DARK, line: 4.5 * k }, solid ? {} : { cap: "round", join: "round" }), (m) => m.mouth === id); }
  return body;
}

/** Squash around the feet: a smaller height also comes down. */
const feet = (s: number, half: number) => (1 - s) * half;
function living(id: string, name: string, about: string, icon: Kind["icon"], mood: string, colour: string, say: string[], move: (b: Kit, n: TeqNode, s: number, dots: TeqNode[]) => void): Kind {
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
        move(b, dots[0], s, dots);
      } else {
        const y = fear ? art - 3 - s * 0.44 + s * 0.22 : art - s * 0.5;
        const n = worn === "blob" ? b.path("body", parent, b.w / 2, y, 88 * 1.2, 88 * 1.2, grow(BODY, 1.2), { fill: color }) : face(b, parent, b.w / 2, y, s, color, { 1: mood, 2: mood === "excited" ? "bored" : mood, 3: "near", 4: "done", 5: "sorry" });
        move(b, n, s, []);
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
function finale(b: Kit, n: TeqNode, half: number) {
  acts(b, n, 3, "near", 0.8, { y: [[0, 4], [0.4, -10], [0.8, 4]] });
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
