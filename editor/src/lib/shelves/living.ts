// Elements on one shelf of the library. See element-parts.ts for the pieces they share, and elements.ts for how one is made.
// Living things: characters drawn from shapes in the style's colours. They breathe and blink at rest, slowly, and answer
// when pressed. With less motion asked for, the players hold every one of them still.
import type { Kind, Kit, Paint, Prop } from "../element-kit";
import { ALOUD, OFF, pick, t, words } from "../element-parts";
import type { Bind, Ease, Look, Property, TeqNode } from "../model";

const CLEAR = "#FFFFFF00";
const ROUND: Partial<Look> = { cap: "round", join: "round" };
type Keys = Partial<Record<Property, [number, number, Ease?][]>>;
const COLOUR: Prop = pick("colour", "Colour", [["main", "Main"], ["accent", "Second"], ["accent-500", "Third"]]);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** A drawing made on a square of 100, at another size. */
const grow = (d: string, k: number) => d.replace(/-?\d+(\.\d+)?/g, (v) => String(+(Number(v) * k).toFixed(2)));
const r2 = (v: number) => +v.toFixed(2);
/** Squash around the feet: a taller body also goes up, so its feet stay on the ground. */
const feet = (s: number, half: number) => r2((1 - s) * half);

/** A movement that goes round and round from the start, quietly. */
function loop(b: Kit, n: TeqNode, name: string, seconds: number, keys: Keys) {
  const go = b.moves(n, name, seconds, keys, true), line = b.timelines.find((x) => x.id === b.id(name))!;
  line.autoplay = true;
  return go;
}
/** Shown only while an input is one of these. */
function only(b: Kit, n: TeqNode, input: string, values: (number | boolean)[], look: Parameters<Kit["when"]>[4] = {}) {
  b.rest(n, { opacity: 0, duration: 0.25 });
  for (const v of values) b.when(n, input, v, `is${v}`, { duration: 0.35, ...look });
}
/** Where a part that hangs from a point, `len` from it, has its middle when turned to `deg`. */
const hang = (px: number, py: number, len: number, deg: number) => { const a = (deg * Math.PI) / 180; return [px - len * Math.sin(a), py + len * Math.cos(a)] as const; };
/** How far a part moves when it turns `deg` about a point that isn't its middle. `vx` `vy` go from that point to the middle. */
function about(vx: number, vy: number, deg: number) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return { x: r2(vx * c - vy * s - vx), y: r2(vx * s + vy * c - vy), rotation: r2(deg) };
}
/** Keys that turn a part about such a point, in small steps so it goes round and not across. */
function spin(vx: number, vy: number, keys: [number, number][]): Keys {
  const out: Keys = { x: [], y: [], rotation: [] };
  keys.forEach(([at, deg], i) => {
    const [was, from] = i ? keys[i - 1] : [at, deg], steps = Math.max(1, Math.ceil(Math.abs(deg - from) / 20));
    for (let s = i ? 1 : 0; s <= steps; s++) {
      const tt = was + ((at - was) * s) / steps, m = about(vx, vy, from + ((deg - from) * s) / steps);
      out.x!.push([r2(tt), m.x]); out.y!.push([r2(tt), m.y]); out.rotation!.push([r2(tt), m.rotation]);
    }
  });
  return out;
}
/** The outline a character's body has in this look. */
const skin = (b: Kit, fill: string): Paint => ({ fill, ...(b.fun ? { stroke: "ink", line: 2.5 } : {}), ...(b.soft ? { shadow: { x: 0, y: 6, blur: 14, color: "#00000024" } } : {}) });
const none = (b: Kit, ...n: TeqNode[]) => { for (const x of n) b.say(x, { role: "none" }); };
/** Turns now and then: idle, with no wandering, gives a blink every few seconds. */
const blinks = (n: TeqNode, more: NonNullable<TeqNode["behavior"]>["behaviors"] = []) => { const b = (n.behavior ??= {}); b.behaviors = [{ type: "idle", wander: 0, blink: true }, ...more]; };

const HEART = "M0 6.75C-6 2.75 -8 -0.25 -8 -2.75C-8 -5.25 -6 -6.75 -4 -6.75C-2 -6.75 -0.5 -5.75 0 -4.25C0.5 -5.75 2 -6.75 4 -6.75C6 -6.75 8 -5.25 8 -2.75C8 -0.25 6 2.75 0 6.75Z";
const DROP = "M0 -4.5C1.6 -2 3 0 3 1.8C3 3.4 1.6 4.5 0 4.5C-1.6 4.5 -3 3.4 -3 1.8C-3 0 -1.6 -2 0 -4.5Z";
const Z = "M-4 -4L4 -4L-4 4L4 4";
const MOODS = ["Happy", "Thinking", "Sad", "Sleeping"];

// ---- the mascot. Drawn on a body of 96 by 92 standing on the ground.

const GUMDROP = "M0 -46C30 -46 48 -24 48 6C48 32 30 46 0 46C-30 46 -48 32 -48 6C-48 -24 -30 -46 0 -46Z";
function mascot(b: Kit, p: Record<string, unknown>) {
  b.w = Math.max(170, b.w);
  const H = 176, ground = 166, cx = b.w / 2, half = 46, cy = ground - half - 2, colour = t(p as never, "colour") || "main", SH = 15;
  b.input("mood", clamp(Math.round(Number(p.mood) || 0), 0, 3));
  b.input("wave", false);
  const shadow = b.oval("shadow", "", cx, ground, 86, 10, { fill: "black", opacity: 0.1 });
  // Arms and feet are behind the body, so only their ends show.
  const arms = ([-1, 1] as const).map((side) => {
    const base = -25 * side, [sx, sy] = [cx + 40 * side, cy - 2], [ax, ay] = hang(sx, sy, SH, base), v: [number, number] = [ax - sx, ay - sy];
    const arm = b.box(side < 0 ? "left-arm" : "right-arm", "body", ax - 8, ay - 17, 16, 34, { fill: colour, corners: 8, ...(b.fun ? { stroke: "ink", line: 2.5 } : {}) });
    arm.look.rotation = base;
    none(b, arm);
    // Hanging down when sad or asleep.
    for (const m of [2, 3]) b.when(arm, "mood", m, `is${m}`, { ...about(...v, -8 * side - base), duration: 0.6 });
    return { arm, base, v };
  });
  const foot = ([-1, 1] as const).map((side) => b.oval(side < 0 ? "left-foot" : "right-foot", "body", cx + 21 * side, ground - 4, 28, 13, { fill: colour, ...(b.fun ? { stroke: "ink", line: 2.5 } : {}) }));
  none(b, shadow, ...foot);
  const body = b.path("body", "", cx, cy, 96, 92, GUMDROP, skin(b, colour));
  const says = Object.fromEntries(MOODS.map((m, i) => [i, m]));
  b.say(body, { role: "button", label: t(p as never, "aloud") || "Mascot. Press to say hello", value: b.id("mood"), says });
  blinks(body);
  const belly = b.oval("belly", "body", cx, cy + 30, 50, 26, { fill: "white", opacity: 0.2 });
  for (const side of [-1, 1]) {
    const name = side < 0 ? "left" : "right", ex = cx + 18 * side, ey = cy - 10;
    const eye = b.oval(`${name}-eye`, "body", ex, ey, 13, 17, { fill: "black" });
    eye.rig!.blink = true;
    b.when(eye, "mood", 1, "is1", { x: 4, y: -4, duration: 0.5 });
    b.when(eye, "mood", 2, "is2", { y: 3, scale: 0.88, duration: 0.5 });
    b.when(eye, "mood", 3, "is3", { opacity: 0, duration: 0.3 });
    const glint = b.oval(`${name}-glint`, `${name}-eye`, ex + 2.5, ey - 4, 5, 5, { fill: "white" });
    const shut = b.path(`${name}-shut`, "body", ex, ey + 2, 13, 4, "M-6.5 -2C-3 2 3 2 6.5 -2", { stroke: "black", line: 2.6 }, ROUND);
    only(b, shut, "mood", [3]);
    const sad = b.path(`${name}-brow`, "body", ex + 1 * side, ey - 15, 12, 3, side < 0 ? "M-6 1.5L6 -1.5" : "M-6 -1.5L6 1.5", { stroke: "black", line: 2.6 }, ROUND);
    only(b, sad, "mood", [2]);
    const cheek = b.oval(`${name}-cheek`, "body", cx + 31 * side, cy + 4, 13, 7, { fill: "error-300", opacity: 0.75 });
    b.when(cheek, "mood", 2, "is2", { opacity: 0, duration: 0.4 });
    none(b, eye, glint, shut, sad, cheek);
  }
  const wonder = b.path("wonder-brow", "body", cx + 19, cy - 27, 12, 3, "M-6 1.5C-2 -1.5 2 -1.5 6 0", { stroke: "black", line: 2.6 }, ROUND);
  only(b, wonder, "mood", [1]);
  // A mouth for every mood.
  const smile = b.path("smile", "body", cx, cy + 9, 22, 12, "M-11 -6C-5 -5 5 -5 11 -6C11 1 6 6 0 6C-6 6 -11 1 -11 -6Z", { fill: "black" }, ROUND);
  const tongue = b.oval("tongue", "smile", cx, cy + 12.4, 10, 4.4, { fill: "error-400" });
  only(b, smile, "mood", [0]);
  const hmm = b.path("hmm", "body", cx + 5, cy + 11, 12, 3, "M-6 0.5C-4 -1.5 -2 -1.5 0 0C2 1.5 4 1.5 6 -0.5", { stroke: "black", line: 2.6 }, ROUND);
  only(b, hmm, "mood", [1]);
  const frown = b.path("frown", "body", cx, cy + 13, 16, 5, "M-8 2.5C-4 -2.5 4 -2.5 8 2.5", { stroke: "black", line: 2.8 }, ROUND);
  only(b, frown, "mood", [2]);
  const snore = b.oval("snore", "body", cx, cy + 12, 7, 7, { fill: "black" });
  only(b, snore, "mood", [3]);
  none(b, belly, wonder, smile, tongue, hmm, frown, snore);
  // How it holds itself in each mood.
  b.when(body, "mood", 1, "is1", { rotation: -4, duration: 0.6 });
  b.when(body, "mood", 2, "is2", { y: 3, duration: 0.6 });
  b.when(body, "mood", 3, "is3", { rotation: 5, y: 2, duration: 0.8 });

  // Thinking: three little bubbles. Asleep: Zs that float away. Sad: a tear now and then.
  const bubbles = [[34, -42, 6], [45, -55, 9], [60, -71, 14]].map(([x, y, s], i) => {
    const n = b.oval(`bubble${i + 1}`, "", cx + x, cy + y, s, s, { fill: colour, opacity: 0.45 });
    only(b, n, "mood", [1]);
    loop(b, n, "think", 2.4, { opacity: [[0, 0.25], [0.25 + i * 0.3, 0.25], [0.55 + i * 0.3, 1], [1.9, 1], [2.4, 0.25]], scale: [[0, 0.7], [0.25 + i * 0.3, 0.7], [0.6 + i * 0.3, 1, "back"], [2.4, 1]] });
    return n;
  });
  const zs = [[36, -40, 1], [50, -58, 1.4]].map(([x, y, k], i) => {
    const n = b.path(`z${i + 1}`, "", cx + x, cy + y, 8 * k, 8 * k, grow(Z, k), { stroke: b.on("paper", 3, colour, "link", "ink"), line: 2.4 }, ROUND);
    only(b, n, "mood", [3]);
    const d = i * 1.6;
    loop(b, n, "sleep", 3.2, { y: [[0, 6], [d, 6], [d + 1.6, -10], [3.2, -10]], x: [[0, -3], [d, -3], [d + 1.6, 5], [3.2, 5]], opacity: [[0, 0], [d, 0], [d + 0.4, 1], [d + 1.2, 1], [d + 1.6, 0], [3.2, 0]] });
    return n;
  });
  loop(b, snore, "sleep", 3.2, { scale: [[0, 0.75], [1.6, 1.15], [3.2, 0.75]] });
  const tear = b.path("tear", "body", cx - 23, cy + 5, 6, 9, DROP, { fill: "info-400" });
  only(b, tear, "mood", [2]);
  loop(b, tear, "cry", 4, { y: [[0, 0], [1.6, 0], [3.2, 14], [4, 14]], opacity: [[0, 0], [1.6, 0], [2, 1], [2.8, 1], [3.2, 0], [4, 0]], scale: [[0, 0.4], [1.6, 0.4], [2, 1], [4, 1]] });
  none(b, ...bubbles, ...zs, tear);

  // Breathing, all the time: a little taller, a little narrower, and back.
  loop(b, body, "breathe", 3.6, { scaleY: [[0, 1], [1.8, 1.03], [3.6, 1]], scaleX: [[0, 1], [1.8, 0.985], [3.6, 1]], y: [[0, 0], [1.8, feet(1.03, half)], [3.6, 0]] });
  loop(b, shadow, "breathe", 3.6, { scaleX: [[0, 1], [1.8, 0.96], [3.6, 1]] });

  // Hello: the right arm goes up and waves.
  const right = arms[1], up = (deg: number) => deg - right.base;
  const wave = b.moves(right.arm, "wave", 1.5, spin(...right.v, [[0, 0], [0.3, up(-150)], [0.48, up(-122)], [0.66, up(-155)], [0.84, up(-122)], [1.04, up(-150)], [1.5, 0]]));
  b.moves(body, "wave", 1.5, { y: [[0, 0, "out"], [0.16, -7, "in"], [0.32, 0], [1.5, 0]], rotation: [[0, 0], [0.3, -3], [1.04, -3], [1.5, 0]] });
  const stir = b.moves(body, "stir", 0.7, { rotation: [[0, 0], [0.15, -3], [0.32, 2.5], [0.5, -1], [0.7, 0]] });
  for (const m of [0, 1, 2]) b.rule(body, { when: { press: true }, if: [{ input: b.id("mood"), is: m }], then: [wave, { emit: "pressed" }] });
  b.rule(body, { when: { press: true }, if: [{ input: b.id("mood"), is: 3 }], then: [stir, { emit: "pressed" }] });
  b.rule(body, { when: { input: b.id("wave"), is: true }, then: [wave, b.set("wave", false, 1.5)] });
  b.finish(H);
}

// ---- the pet. A round cat, or a blob with a sprout, sitting on the ground.

const LOAF = "M0 -40C32 -40 50 -18 50 10C50 30 36 40 0 40C-36 40 -50 30 -50 10C-50 -18 -32 -40 0 -40Z";
const EAR = "M-12 12C-13 0 -10 -9 -6 -12C-3 -13 6 -2 12 6Z";
const EAR2 = "M12 12C13 0 10 -9 6 -12C3 -13 -6 -2 -12 6Z";
function pet(b: Kit, p: Record<string, unknown>) {
  b.w = Math.max(170, b.w);
  const H = 156, ground = 146, cx = b.w / 2 - 6, half = 40, cy = ground - half, colour = t(p as never, "colour") || "accent-500", cat = t(p as never, "kind") !== "blob";
  b.input("purring", false);
  const shadow = b.oval("shadow", "", cx, ground, 92, 10, { fill: "black", opacity: 0.1 });
  none(b, shadow);
  const edge: Paint = b.fun ? { stroke: "ink", line: 2.5 } : {};
  let tail: TeqNode | null = null;
  if (cat) {
    tail = b.path("tail", "body", cx + 58, cy + 2, 20, 36, "M-8 18C6 16 10 6 8 -4C7 -12 2 -16 -2 -18", { stroke: colour, line: 9 }, ROUND);
    // The tail turns about where it leaves the body, at its bottom.
    loop(b, tail, "swish", 3.6, spin(8, -18, [[0, 0], [1.2, 9], [2.4, -5], [3.6, 0]]));
    for (const side of [-1, 1]) {
      const name = side < 0 ? "left" : "right", d = side < 0 ? EAR : EAR2, ex = cx + 27 * side, ey = cy - 34;
      const ear = b.path(`${name}-ear`, "body", ex, ey, 25, 25, d, { fill: colour, ...edge }, ROUND);
      const inner = b.path(`${name}-inner`, `${name}-ear`, ex + 1 * side, ey - 2, 12.5, 12.5, grow(d, 0.5), { fill: "error-300", opacity: 0.8 });
      none(b, ear, inner);
      // One ear twitches now and then.
      if (side > 0) loop(b, ear, "twitch", 6.5, { rotation: [[0, 0], [4.6, 0], [4.72, 12], [4.86, 0], [5, 8], [5.16, 0], [6.5, 0]] });
    }
  }
  const body = b.path("body", "", cx, cy, 100, 80, LOAF, skin(b, colour));
  b.say(body, { role: "button", label: t(p as never, "aloud") || (cat ? "Cat. Press to pet it" : "Pet. Press to pet it"), checked: b.id("purring") });
  // It notices a finger or the pointer and looks that way, leaning in a little.
  blinks(body, [{ type: "attention", radius: 260 }]);
  body.behavior!.personality = { preset: "curious" };
  if (tail) none(b, tail);
  if (!cat) {
    const stem = b.path("stem", "body", cx, cy - 46, 4, 14, "M0 7C0 2 0 -2 1 -7", { stroke: "good-text", line: 3 }, ROUND);
    const leaf = b.path("leaf", "stem", cx + 9, cy - 54, 18, 10, "M-9 5C-6 -3 3 -5 9 -5C7 2 0 6 -9 5Z", { fill: "success-500" });
    const leaf2 = b.path("leaf2", "stem", cx - 7, cy - 51, 14, 8, "M7 4C5 -2 -2 -4 -7 -4C-5 1 0 5 7 4Z", { fill: "success-400" });
    none(b, stem, leaf, leaf2);
    loop(b, stem, "swish", 4, { rotation: [[0, -6], [2, 6], [4, -6]], x: [[0, -0.7], [2, 0.7], [4, -0.7]] });
  }
  const paws = [-1, 1].map((side) => b.oval(side < 0 ? "left-paw" : "right-paw", "body", cx + 15 * side, ground - 4, 20, 10, { fill: "white", opacity: 0.35 }));
  none(b, ...paws);
  for (const side of [-1, 1]) {
    const name = side < 0 ? "left" : "right", ex = cx + 16 * side, ey = cy - 8;
    const eye = b.oval(`${name}-eye`, "body", ex, ey, 10, 12.5, { fill: "black" });
    eye.rig = { ...eye.rig!, blink: true, look: 3 };
    const glint = b.oval(`${name}-glint`, `${name}-eye`, ex + 2, ey - 3, 4, 4, { fill: "white" });
    const glad = b.path(`${name}-glad`, "body", ex, ey, 11, 4, "M-5.5 2C-3 -2 3 -2 5.5 2", { stroke: "black", line: 2.4 }, ROUND);
    b.when(eye, "purring", true, "glad", { opacity: 0, duration: 0.15 });
    only(b, glad, "purring", [true], { duration: 0.15 });
    const cheek = b.oval(`${name}-cheek`, "body", cx + 25 * side, cy + 3, 10, 5.5, { fill: "error-300", opacity: 0.6 });
    none(b, eye, glint, glad, cheek);
    if (cat) none(b, b.path(`${name}-whiskers`, "body", cx + 39 * side, cy + 2, 16, 8, side < 0 ? "M-8 -4L8 -1M-8 4L8 1" : "M8 -4L-8 -1M8 4L-8 1", { stroke: "black", line: 1.4, opacity: 0.35 }, ROUND));
  }
  const nose = cat ? b.path("nose", "body", cx, cy + 1, 7, 4.5, "M-3.5 -2.25L3.5 -2.25C3.5 0 1.5 2.25 0 2.25C-1.5 2.25 -3.5 0 -3.5 -2.25Z", { fill: "error-400" }) : null;
  const mouth = b.path("mouth", "body", cx, cy + 5, 12, 3, "M-6 -1.5C-6 1.5 -1 1.5 0 -1.5C1 1.5 6 1.5 6 -1.5", { stroke: "black", line: 2 }, ROUND);
  none(b, mouth, ...(nose ? [nose] : []));
  const heart = b.path("heart", "", cx + 44, cy - 44, 16, 13.5, HEART, { fill: "error-500" });
  only(b, heart, "purring", [true], { duration: 0 });
  none(b, heart);

  // At rest it breathes. Pressed, it squashes, purrs for a moment and a heart floats up.
  loop(b, body, "breathe", 4, { scaleY: [[0, 1], [2, 1.035], [4, 1]], scaleX: [[0, 1], [2, 0.985], [4, 1]], y: [[0, 0], [2, feet(1.035, half)], [4, 0]] });
  loop(b, shadow, "breathe", 4, { scaleX: [[0, 1], [2, 0.96], [4, 1]] });
  const jitter: [number, number][] = [[0, 0], [0.45, 0]];
  for (let i = 1; i <= 16; i++) jitter.push([r2(0.45 + i * 0.05), i === 16 ? 0 : i % 2 ? 0.7 : -0.7]);
  const purr = b.moves(body, "purr", 1.4, { scaleY: [[0, 1, "out"], [0.12, 0.88], [0.3, 1.08], [0.45, 0.98], [0.6, 1], [1.4, 1]], scaleX: [[0, 1, "out"], [0.12, 1.08], [0.3, 0.96], [0.45, 1.01], [0.6, 1], [1.4, 1]], y: [[0, 0, "out"], [0.12, feet(0.88, half)], [0.3, feet(1.08, half) - 6], [0.45, feet(0.98, half)], [0.6, 0], [1.4, 0]], x: jitter });
  b.moves(heart, "purr", 1.4, { y: [[0, 6, "out"], [1.4, -22]], scale: [[0, 0.4, "back"], [0.4, 1], [1.4, 1]], opacity: [[0, 0], [0.2, 1], [1, 1], [1.4, 0]], x: [[0, 0], [0.5, 3], [1, -2], [1.4, 1]] });
  b.press(body, purr, b.set("purring", true), b.set("purring", false, 1.6), { emit: "pressed" });
  b.rule(body, { when: { input: b.id("purring"), is: true }, then: [purr] });
  b.finish(H);
}

// ---- the mood face. One number from 0, sad, to 1, happy: the mouth turns from one to the next.

const MOUTHS: [string, number, number, string, boolean][] = [
  ["sad", 26, 10, "M-13 5C-7 -5 7 -5 13 5", false], ["low", 22, 5, "M-11 2.5C-5 -2 5 -2 11 2.5", false], ["flat", 20, 1, "M-10 0L10 0", false],
  ["glad", 24, 6, "M-12 -3C-5 3 5 3 12 -3", false], ["happy", 34, 17, "M-17 -8.5C-9 -7 9 -7 17 -8.5C16 2 9 8.5 0 8.5C-9 8.5 -16 2 -17 -8.5Z", true],
];
function moodFace(b: Kit, p: Record<string, unknown>) {
  b.w = Math.max(80, b.w);
  const s = clamp(b.w - 8, 72, 200), k = s / 100, cx = b.w / 2, cy = s / 2 + 4, colour = t(p as never, "colour") || "accent";
  const value = b.input("value", clamp(Number(p.value) || 0, 0, 1));
  const face = b.oval("face", "", cx, cy, s, s, skin(b, colour));
  b.say(face, { role: "image", label: t(p as never, "aloud") || "Mood", value, says: { 0: "Sad", 0.25: "A bit low", 0.5: "So so", 0.75: "Glad", 1: "Happy" } });
  blinks(face);
  const tie = (n: TeqNode, ...binds: [number, number, number, number, Bind["property"]?][]) => { n.bind = [...(n.bind ?? []), ...binds.map(([a, z, from, to, property = "opacity"]): Bind => ({ input: value, property, from: [a, z], to: [from, to], time: 0.5 }))]; };
  // A sad face hangs a little lower.
  tie(face, [0, 1, 4 * k, 0, "y"]);
  for (const side of [-1, 1]) {
    const name = side < 0 ? "left" : "right", ex = cx + 18 * side * k, ey = cy - 10 * k;
    const eye = b.oval(`${name}-eye`, "face", ex, ey, 12 * k, 15 * k, { fill: "black" });
    eye.rig!.blink = true;
    tie(eye, [0, 0.4, 3 * k, 0, "y"], [0.82, 0.97, 1, 0]);
    const glint = b.oval(`${name}-glint`, `${name}-eye`, ex + 2.3 * k, ey - 3.5 * k, 4.5 * k, 4.5 * k, { fill: "white" });
    const glad = b.path(`${name}-glad`, "face", ex, ey, 13 * k, 5 * k, grow("M-6.5 2.5C-3 -2.5 3 -2.5 6.5 2.5", k), { stroke: "black", line: 3 * k }, ROUND);
    tie(glad, [0.82, 0.97, 0, 1]);
    const brow = b.path(`${name}-brow`, "face", ex + side * k, ey - 15 * k, 13 * k, 4 * k, grow(side < 0 ? "M-6.5 2L6.5 -2" : "M-6.5 -2L6.5 2", k), { stroke: "black", line: 3 * k }, ROUND);
    tie(brow, [0.28, 0.45, 1, 0]);
    const cheek = b.oval(`${name}-cheek`, "face", cx + 30 * side * k, cy + 6 * k, 14 * k, 8 * k, { fill: "error-300", opacity: 0.65 });
    tie(cheek, [0.55, 0.9, 0, 1]);
    none(b, eye, glint, glad, brow, cheek);
  }
  // Five mouths, each strongest at its own place: between two, both show a little, so it turns smoothly.
  MOUTHS.forEach(([name, w, h, d, solid], i) => {
    const at = i / 4, m = b.path(`mouth-${name}`, "face", cx, cy + (solid ? 18 : 20) * k, w * k, Math.max(1, h * k), grow(d, k), solid ? { fill: "black" } : { stroke: "black", line: 3.4 * k }, ROUND);
    tie(m, ...([i > 0 && [at - 0.25, at, 0, 1], i < 4 && [at, at + 0.25, 1, 0]].filter(Boolean) as [number, number, number, number][]));
    none(b, m);
    if (solid) none(b, b.oval("tongue", m.id.slice(b.top.id.length + 1), cx, cy + 22.5 * k, 15 * k, 6 * k, { fill: "error-400" }));
  });
  const tear = b.path("tear", "face", cx - 25 * k, cy + 6 * k, 7 * k, 10.5 * k, grow(DROP, k * 1.15), { fill: "info-400" });
  tie(tear, [0, 0.2, 1, 0]);
  loop(b, tear, "cry", 4, { y: [[0, 0], [1.6, 0], [3.2, 14 * k], [4, 14 * k]], opacity: [[0, 0], [1.6, 0], [2, 1], [2.8, 1], [3.2, 0], [4, 0]] });
  none(b, tear);
  // Floats a little, slower when sad.
  loop(b, face, "float", 4.4, { y: [[0, 0], [2.2, -2 * k], [4.4, 0]], rotation: [[0, -1], [2.2, 1], [4.4, -1]] });
  b.finish(s + 8);
}

// ---- reactions. One of five, chosen at a time.

const REACTIONS = [["like", "Like"], ["love", "Love"], ["laugh", "Laugh"], ["wow", "Wow"], ["sad", "Sad"]] as const;
/** A small face, or a sign, for a reaction: `s` across. */
function reaction(b: Kit, kind: string, i: number, parent: string, mx: number, my: number, s: number) {
  const k = s / 100, name = `art${i}`;
  if (kind === "like") return { art: b.icon(name, parent, "like", mx, my, s, b.on("card-fill", 3, "link", "main", "ink"), undefined, "solid") };
  if (kind === "love") return { art: b.icon(name, parent, "heart", mx, my, s, b.on("card-fill", 3, "error-500", "bad-text"), undefined, "solid") };
  const face = b.oval(name, parent, mx, my, s, s, { fill: "accent", ...(b.fun ? { stroke: "ink", line: 1.5 } : {}) }), parts: TeqNode[] = [];
  const ink = { stroke: "black", line: 7 * k };
  for (const side of [-1, 1]) {
    const ex = mx + 18 * side * k, ey = my - 10 * k;
    if (kind === "laugh") parts.push(b.path(`${name}-eye${side}`, name, ex, ey, 16 * k, 8 * k, grow(side < 0 ? "M-8 4L6 0L-8 -4" : "M8 4L-6 0L8 -4", k), ink, ROUND));
    if (kind === "wow") { parts.push(b.oval(`${name}-eye${side}`, name, ex, ey - 2 * k, 14 * k, 20 * k, { fill: "black" })); parts.push(b.path(`${name}-brow${side}`, name, ex, ey - 22 * k, 16 * k, 4 * k, grow("M-8 2C-3 -2 3 -2 8 2", k), ink, ROUND)); }
    if (kind === "sad") { parts.push(b.oval(`${name}-eye${side}`, name, ex, ey, 12 * k, 14 * k, { fill: "black" })); parts.push(b.path(`${name}-brow${side}`, name, ex, ey - 17 * k, 16 * k, 5 * k, grow(side < 0 ? "M-8 2.5L8 -2.5" : "M-8 -2.5L8 2.5", k), ink, ROUND)); }
  }
  if (kind === "laugh") { const m = b.path(`${name}-mouth`, name, mx, my + 18 * k, 50 * k, 26 * k, grow("M-25 -13C-12 -10 12 -10 25 -13C24 3 13 13 0 13C-13 13 -24 3 -25 -13Z", k), { fill: "black" }); parts.push(m, b.oval(`${name}-tongue`, `${name}-mouth`, mx, my + 25 * k, 24 * k, 10 * k, { fill: "error-400" })); }
  if (kind === "wow") parts.push(b.oval(`${name}-mouth`, name, mx, my + 22 * k, 20 * k, 26 * k, { fill: "black" }));
  if (kind === "sad") {
    parts.push(b.path(`${name}-mouth`, name, mx, my + 24 * k, 32 * k, 12 * k, grow("M-16 6C-8 -6 8 -6 16 6", k), ink, ROUND));
    const tear = b.path(`${name}-tear`, name, mx - 24 * k, my + 4 * k, 14 * k, 21 * k, grow(DROP, k * 2.3), { fill: "info-400" });
    parts.push(tear);
    b.rest(tear, { opacity: 0, duration: 0.2 });
    b.when(tear, "value", i, "on", { duration: 0.3 });
  }
  none(b, ...parts);
  return { art: face };
}
function reactions(b: Kit, p: Record<string, unknown>) {
  const pad = 6, gap = 4;
  b.w = Math.max(5 * 48 + 4 * gap + pad * 2, b.w);
  const each = (b.w - pad * 2 - gap * 4) / 5, h = Math.max(48, Math.min(64, each)) + pad * 2, cell = h - pad * 2, s = Math.round(cell * 0.6);
  const value = b.input("value", clamp(Math.round(Number(p.at) || 0), 0, 5));
  const tray = b.sheet("tray", "", 0, 0, b.w, h, "low", { corners: "corner-round" });
  none(b, tray);
  const others = (i: number) => [0, 1, 2, 3, 4, 5].filter((v) => v !== i);
  REACTIONS.forEach(([kind, said], k) => {
    const i = k + 1, x = pad + k * (each + gap), mx = x + each / 2, my = h / 2;
    const hit = b.box(`reaction${i}`, "tray", x, pad, each, cell, { fill: CLEAR, corners: "corner-round" });
    b.say(hit, { role: "button", label: t(p as never, `a${i}`) || said, checked: value, is: i, off: b.id("off") });
    b.hover(hit, { fill: "soft" });
    const bubble = b.box(`bubble${i}`, `reaction${i}`, mx - cell / 2, pad, cell, cell, { fill: "soft", corners: "corner-round", ...(b.fun ? { stroke: "ink", line: 1.5 } : {}) });
    b.rest(bubble, { opacity: 0, scale: 0.6, duration: 0.2 });
    b.when(bubble, "value", i, "on", { duration: 0.35, ease: "back" });
    none(b, bubble);
    // A little burst of sparks around it. They wait behind it, so nothing shows until they fly.
    const sparks = { like: "link", love: "error-500" }[kind as string] ?? "accent";
    for (let d = 0; d < 6; d++) {
      const a = (d / 6) * Math.PI * 2 - Math.PI / 2, far = cell * 0.52, spark = b.oval(`spark${i}-${d + 1}`, `reaction${i}`, mx, my, 5, 5, { fill: sparks });
      only(b, spark, "value", [i], { duration: 0 });
      b.moves(spark, `pop${i}`, 0.5, { x: [[0, 0, "out"], [0.45, r2(Math.cos(a) * far)]], y: [[0, 0, "out"], [0.45, r2(Math.sin(a) * far)]], opacity: [[0, 1], [0.3, 1], [0.45, 0], [0.5, 0]], scale: [[0, 1], [0.45, 0.4]] });
      none(b, spark);
    }
    const { art } = reaction(b, kind, i, `reaction${i}`, mx, my, s);
    none(b, art);
    b.when(art, "value", i, "on", { scale: 1.12, y: -2, duration: 0.35, ease: "back" });
    const pop = b.moves(art, `pop${i}`, 0.5, { scale: [[0, 1, "out"], [0.1, 0.78], [0.3, 1.22, "out"], [0.5, 1]], rotation: [[0, 0], [0.12, -8], [0.32, 6], [0.5, 0]] });
    // The chosen one keeps a small movement of its own.
    const idle: Keys = kind === "like" ? { rotation: [[0, 0], [1.8, 0], [2.05, -12], [2.35, 0], [3, 0]] }
      : kind === "love" ? { scale: [[0, 1], [0.15, 1.1], [0.3, 1], [0.45, 1.07], [0.7, 1], [3, 1]] }
      : kind === "laugh" ? { rotation: [[0, 0], [1.6, 0], [1.75, -7], [1.9, 7], [2.05, -5], [2.2, 4], [2.35, 0], [3, 0]] }
      : kind === "wow" ? { scale: [[0, 1], [1.5, 1.07], [3, 1]] }
      : { y: [[0, 0], [1.5, 1.5], [3, 0]], rotation: [[0, 0], [1.5, -4], [3, 0]] };
    const rest = b.moves(art, `idle${i}`, 3, idle, true);
    b.rule(hit, { when: { input: value, is: i }, then: [rest] });
    for (const v of others(i)) b.rule(hit, { when: { input: value, is: v }, then: [{ stop: b.id(`idle${i}`) }] });
    b.press(hit, b.set("value", i), pop, { emit: "changed" }, { feel: "tick" });
    if (kind === "sad") {
      const tear = b.parts.find((n) => n.id === b.id(`art${i}-tear`))!;
      b.moves(tear, `idle${i}`, 3, { y: [[0, -2], [2.2, 12], [3, 12]], opacity: [[0, 0], [0.4, 1], [2, 1], [2.4, 0], [3, 0]] }, true);
    }
  });
  b.when(tray, "off", true, "off", { opacity: 0.45 });
  b.shut("", b.w, h);
  b.finish(h);
}

export const SHELF: Kind[] = [
  {
    id: "mascot", kin: "Living things", group: "Elements", name: "Mascot", about: "A friendly character for your app. It breathes, blinks, waves hello and has moods.", icon: "life", width: 200, keeps: "middle",
    props: [pick("mood", "Mood", MOODS.map((m, i) => [String(i), m] as [string, string])), COLOUR, ALOUD],
    start: { mood: "0", colour: "main", aloud: "" },
    sets: [["mood", "Its mood: happy 0, thinking 1, sad 2, sleeping 3"], ["wave", "It waves hello"]],
    states: [{ name: "Happy", set: { mood: 0 } }, { name: "Thinking", set: { mood: 1 } }, { name: "Sad", set: { mood: 2 } }, { name: "Sleeping", set: { mood: 3 } }, { name: "Waving", set: { wave: true } }],
    build: (b, p) => mascot(b, p),
  },
  {
    id: "pet", kin: "Living things", group: "Elements", name: "Pet", about: "A small cat that looks your way, and purrs when you pet it.", icon: "follow", width: 200, keeps: "middle",
    props: [pick("kind", "Kind", [["cat", "Cat"], ["blob", "Blob with a sprout"]]), COLOUR, ALOUD],
    start: { kind: "cat", colour: "accent-500", aloud: "" },
    sets: [["purring", "It purrs"]],
    states: [{ name: "Resting" }, { name: "Purring", set: { purring: true } }, { name: "Blob", props: { kind: "blob" } }],
    build: (b, p) => pet(b, p),
  },
  {
    id: "mood-face", kin: "Living things", group: "Elements", name: "Mood face", about: "A face your app sets, from sad to happy. It changes smoothly.", icon: "sun", width: 120, keeps: "middle",
    props: [{ id: "value", name: "Starts at", type: "range", hint: "Sad to happy" }, COLOUR, ALOUD],
    start: { value: 1, colour: "accent", aloud: "" },
    sets: [["value", "How happy, 0 sad to 1 happy"]],
    states: [{ name: "Sad", set: { value: 0 } }, { name: "A bit low", set: { value: 0.25 } }, { name: "So so", set: { value: 0.5 } }, { name: "Glad", set: { value: 0.75 } }, { name: "Happy", set: { value: 1 } }],
    build: (b, p) => moodFace(b, p),
  },
  {
    id: "reactions", kin: "Living things", group: "Elements", name: "Reactions", about: "Like, love, laugh, wow or sad. One at a time, and it pops when chosen.", icon: "star", width: 300,
    props: [pick("at", "Starts on", [["0", "None"], ...REACTIONS.map(([, n], i) => [String(i + 1), n] as [string, string])]), ...REACTIONS.map(([, n], i) => words(`a${i + 1}`, "Read as", { under: n, hint: n }))],
    start: { at: "0", a1: "Like", a2: "Love", a3: "Laugh", a4: "Wow", a5: "Sad" },
    sets: [["value", "The one chosen, 1 to 5, or 0 for none"], OFF],
    states: [{ name: "None", set: { value: 0 } }, { name: "Pointed at", set: { "~hover": true } }, { name: "Love", set: { value: 2 } }, { name: "Wow", set: { value: 4 } }, { name: "Sad", set: { value: 5 } }, { name: "Off", set: { off: true } }],
    build: (b, p) => reactions(b, p),
  },
];
