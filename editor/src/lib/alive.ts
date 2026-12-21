// One click, and a layer moves. Each of these is made of the same behaviors,
// rules and timelines that the Pro panels edit, so nothing here is a dead end.
import { writtenUnits } from "../../../bindings/web/player.js";
import { type BehaviorBlock, type Doc, type Ease, find, type Key, type Property, type TeqNode } from "./model";

type Beats = Partial<Record<Property, [number, number, Ease?][]>>;
interface Move { name: string; seconds: number; loop?: boolean; auto?: boolean; beats: Beats; hidden?: boolean }
export interface Alive {
  id: string; name: string; about: string; group: "Comes in" | "Goes away" | "At rest" | "Around people" | "For icons";
  /** Icons it was made for. */
  icons?: RegExp;
  behavior?: () => BehaviorBlock; move?: Move;
  /** The app input that starts it, besides a press. */
  when?: string;
  /** Pressing changes to this look, and pressing again changes back. */
  turns?: { fill?: string; scale?: number; says: [string, string] };
  /** For words only: they write themselves in, a letter or a word at a time. It takes as long as the words need. */
  writes?: "letters" | "words";
  /** For a layer with parts, such as a list: they come in one after another, from the top. */
  parts?: boolean;
}

const arrive = (beats: Beats, seconds = 0.7): Move => ({ name: "arrive", seconds, auto: true, beats });
const press = (name: string, seconds: number, beats: Beats): Move => ({ name, seconds, beats });
const rest = (name: string, seconds: number, beats: Beats): Move => ({ name, seconds, loop: true, auto: true, beats });
const alive = (amount?: number): BehaviorBlock => ({ personality: { preset: "playful" }, behaviors: [{ type: "breathe", ...(amount ? { amount } : {}) }, { type: "squash" }] });

export const ALIVE: Alive[] = [
  { id: "bounce-in", name: "Bounce in", about: "Pops up at the start", group: "Comes in", move: arrive({ scale: [[0, 0, "back"], [0.6, 1]], opacity: [[0, 0, "out"], [0.2, 1]] }) },
  { id: "slide-up", name: "Slide up", about: "Rises into its place", group: "Comes in", move: arrive({ y: [[0, 90, "out"], [0.7, 0]], opacity: [[0, 0, "out"], [0.5, 1]] }) },
  { id: "slide-in", name: "Slide in", about: "Arrives from the left", group: "Comes in", move: arrive({ x: [[0, -160, "out"], [0.7, 0]], opacity: [[0, 0, "out"], [0.4, 1]] }) },
  { id: "fade-in", name: "Fade in", about: "Appears quietly", group: "Comes in", move: arrive({ opacity: [[0, 0, "inOut"], [0.9, 1]] }, 0.9) },
  { id: "write-in", name: "Writes itself", about: "A letter at a time, as if typed", group: "Comes in", writes: "letters", move: { name: "write", seconds: 1, auto: true, beats: { write: [[0, 0, "linear"], [1, 1]] } } },
  { id: "word-by-word", name: "Word by word", about: "One word after another", group: "Comes in", writes: "words", move: { name: "words", seconds: 1, auto: true, beats: { write: [[0, 0, "linear"], [1, 1]] } } },
  { id: "one-by-one", name: "One by one", about: "Its rows come in one after another", group: "Comes in", parts: true },
  { id: "drop", name: "Drop", about: "Falls and settles", group: "Comes in", move: arrive({ y: [[0, -260, "in"], [0.35, 0, "out"], [0.5, -34, "in"], [0.65, 0]], scaleY: [[0, 1], [0.34, 1], [0.4, 0.82], [0.5, 1.05], [0.68, 1]], opacity: [[0, 0], [0.12, 1]] }, 0.8) },

  { id: "breathing", name: "Breathing", about: "Quietly alive, stays put", group: "At rest", behavior: () => ({ personality: { preset: "sleepy" }, behaviors: [{ type: "breathe" }] }) },
  { id: "floating", name: "Floating", about: "Drifts up and down", group: "At rest", move: rest("float", 4, { y: [[0, 0], [2, -14], [4, 0]], rotation: [[0, -1.5], [2, 1.5], [4, -1.5]] }) },
  { id: "swaying", name: "Swaying", about: "Leans side to side", group: "At rest", move: rest("sway", 3.2, { rotation: [[0, -5], [1.6, 5], [3.2, -5]] }) },
  { id: "pulsing", name: "Pulsing", about: "Asks to be pressed", group: "At rest", move: rest("pulse", 1.6, { scale: [[0, 1], [0.25, 1.08], [0.6, 1], [1.6, 1]] }) },
  { id: "turning", name: "Turning", about: "Goes round and round", group: "At rest", move: rest("turn", 9, { rotation: [[0, 0, "linear"], [9, 360]] }) },

  { id: "playful", name: "Playful", about: "Follows the pointer", group: "Around people", behavior: () => ({ personality: { preset: "playful" }, bounds: "board", behaviors: [{ type: "idle" }, { type: "breathe" }, { type: "attention" }, { type: "follow" }, { type: "squash" }], rules: [{ when: { press: true }, then: [{ pop: 1 }] }] }) },
  { id: "shy", name: "Shy", about: "Runs from the pointer", group: "Around people", behavior: () => ({ personality: { preset: "shy" }, bounds: "board", behaviors: [{ type: "breathe" }, { type: "avoid" }, { type: "squash" }] }) },
  { id: "bouncy", name: "Bouncy", about: "Squashes when pressed", group: "Around people", behavior: () => ({ ...alive(), rules: [{ when: { press: true }, then: [{ pop: 1 }, { emit: "pressed" }] }] }) },
  { id: "not-that", name: "Not that one", about: "Shakes its head when told it's wrong", group: "Around people", when: "wrong", behavior: () => alive(0.4), move: press("no", 0.5, { x: [[0, 0], [0.08, -11], [0.19, 10], [0.3, -7], [0.4, 4], [0.5, 0]], rotation: [[0, 0], [0.08, -2], [0.19, 2], [0.5, 0]] }) },
  { id: "curious", name: "Curious", about: "Leans towards you", group: "Around people", behavior: () => ({ personality: { preset: "curious" }, behaviors: [{ type: "idle" }, { type: "breathe" }, { type: "attention" }] }) },

  { id: "icon-ring", name: "Bell rings", about: "Rings when something new comes", group: "For icons", icons: /bell|alarm|phone|call|megaphone/, when: "news", behavior: () => alive(0.5), move: press("ringing", 1.1, { rotation: [[0, 0], [0.12, 18], [0.3, -15], [0.48, 11], [0.66, -8], [0.86, 4], [1.1, 0]] }) },
  { id: "icon-like", name: "Heart pops", about: "Fills with colour when liked", group: "For icons", icons: /heart|^like|thumb/, behavior: () => alive(0.5), move: press("pop", 0.5, { scale: [[0, 1, "out"], [0.12, 0.8, "back"], [0.5, 1]] }), turns: { fill: "#E0314B", says: ["liked", "unliked"] } },
  { id: "icon-star", name: "Star spins", about: "Turns gold when saved", group: "For icons", icons: /star|medal|trophy|crown|badge/, behavior: () => alive(0.5), move: press("spin", 0.7, { rotation: [[0, 0, "out"], [0.6, 360]], scale: [[0, 1], [0.2, 1.25], [0.6, 1]] }), turns: { fill: "#E9A400", says: ["saved", "unsaved"] } },
  { id: "icon-bin", name: "Bin shakes", about: "Shakes its head before deleting", group: "For icons", icons: /trash|delete|eraser|bang|warn|error/, behavior: () => alive(0.4), move: press("shake", 0.5, { x: [[0, 0], [0.08, -8], [0.18, 8], [0.28, -6], [0.38, 4], [0.5, 0]] }) },
  { id: "icon-send", name: "Plane flies", about: "Leaves, then comes back", group: "For icons", icons: /send|airplane|rocket|arrow-ne|share/, behavior: () => alive(0.4), move: press("fly", 1.1, { x: [[0, 0, "in"], [0.45, 130, "hold"], [0.5, -70, "out"], [1.1, 0]], y: [[0, 0, "in"], [0.45, -130, "hold"], [0.5, 70, "out"], [1.1, 0]], opacity: [[0, 1], [0.3, 1], [0.45, 0, "hold"], [0.5, 0], [0.9, 1]] }) },
  { id: "icon-sync", name: "Arrows turn", about: "Turns while the app is working", group: "For icons", icons: /refresh|repeat|sync|settings|rotate|loop|recycle|steering/, when: "working", behavior: () => alive(0.4), move: press("turn", 0.9, { rotation: [[0, 0, "inOut"], [0.9, 360]] }) },
  { id: "icon-cart", name: "Cart nudges", about: "Hops when something is added", group: "For icons", icons: /cart|bag|basket|box|gift|store/, when: "added", behavior: () => alive(0.5), move: press("hop", 0.7, { y: [[0, 0, "out"], [0.2, -22, "in"], [0.42, 0, "out"], [0.54, -6, "in"], [0.66, 0]], rotation: [[0, 0], [0.2, -8], [0.42, 0]] }) },
  { id: "icon-tick", name: "Tick lands", about: "Stamps down when done", group: "For icons", icons: /check|tick|verified|shield|task/, when: "done", behavior: () => alive(0.4), move: press("stamp", 0.55, { scale: [[0, 1.7, "in"], [0.22, 0.86, "out"], [0.36, 1.06], [0.55, 1]], opacity: [[0, 0.2], [0.2, 1]] }) },
  { id: "icon-mail", name: "Letter arrives", about: "Drops in with a wobble", group: "For icons", icons: /mail|message|inbox|chat|reply/, when: "news", behavior: () => alive(0.5), move: press("arrive", 0.9, { y: [[0, -60, "in"], [0.25, 0, "out"], [0.4, -10, "in"], [0.52, 0]], rotation: [[0, -10], [0.25, 6], [0.45, -4], [0.65, 2], [0.85, 0]] }) },
  { id: "icon-eye", name: "Eye blinks", about: "Closes for a moment", group: "For icons", icons: /eye|glasses|face/, behavior: () => ({ personality: { preset: "curious" }, behaviors: [{ type: "idle" }, { type: "attention" }, { type: "squash" }] }), move: press("blink", 0.4, { scaleY: [[0, 1], [0.12, 0.08], [0.18, 0.08], [0.36, 1]] }) },
  { id: "icon-lock", name: "Lock jumps", about: "Shows that it is open now", group: "For icons", icons: /lock|key|password|fingerprint/, behavior: () => alive(0.4), move: press("click", 0.5, { y: [[0, 0], [0.12, -14], [0.3, 4], [0.5, 0]], scaleY: [[0, 1], [0.12, 1.12], [0.3, 0.9], [0.5, 1]] }), turns: { fill: "#1F8A5B", says: ["unlocked", "locked"] } },
  { id: "icon-search", name: "Glass looks around", about: "Circles when pressed", group: "For icons", icons: /search|magnif|compass|location|map|pin/, behavior: () => alive(0.4), move: press("look", 1, { x: [[0, 0], [0.2, 10], [0.45, 0], [0.7, -10], [1, 0]], y: [[0, 0], [0.2, -6], [0.45, -12], [0.7, -6], [1, 0]], rotation: [[0, 0], [0.45, 10], [1, 0]] }) },
  { id: "icon-play", name: "Play pushes", about: "Nudges forward, ready to go", group: "For icons", icons: /play|forward|next|right|video/, behavior: () => alive(0.7), move: press("go", 0.45, { x: [[0, 0, "out"], [0.14, 14, "back"], [0.45, 0]], scaleX: [[0, 1], [0.14, 1.12], [0.45, 1]] }) },
  { id: "icon-music", name: "Note dances", about: "Keeps time while music plays", group: "For icons", icons: /music|vinyl|headphone|radio|speaker|podcast|mic/, move: rest("dance", 1, { rotation: [[0, -8], [0.5, 8], [1, -8]], y: [[0, 0, "out"], [0.25, -8, "in"], [0.5, 0, "out"], [0.75, -8, "in"], [1, 0]] }) },
  { id: "icon-sun", name: "Sun shines", about: "Turns slowly, all day", group: "For icons", icons: /sun|snowflake|sparkle|flower|wheel|planet/, move: rest("shine", 14, { rotation: [[0, 0, "linear"], [14, 360]], scale: [[0, 1], [3.5, 1.06], [7, 1], [10.5, 1.06], [14, 1]] }) },
  { id: "icon-fire", name: "Flame flickers", about: "Never quite still", group: "For icons", icons: /fire|flash|bolt|lightning|torch|bulb/, move: rest("flicker", 1.1, { scaleY: [[0, 1], [0.18, 1.1], [0.36, 0.97], [0.6, 1.07], [0.82, 0.95], [1.1, 1]], scaleX: [[0, 1], [0.18, 0.95], [0.36, 1.03], [0.6, 0.97], [0.82, 1.04], [1.1, 1]] }) },
  { id: "icon-cloud", name: "Cloud drifts", about: "Wanders a little each way", group: "For icons", icons: /cloud|wind|boat|ship|wave|balloon/, move: rest("drift", 6, { x: [[0, 0], [1.5, 12], [3, 0], [4.5, -12], [6, 0]], y: [[0, 0], [3, -5], [6, 0]] }) },
  { id: "icon-clock", name: "Clock ticks", about: "Jumps once a second", group: "For icons", icons: /clock|timer|watch|hourglass|history/, move: rest("tick", 2, { rotation: [[0, -4, "back"], [0.12, 4, "hold"], [1, 4, "back"], [1.12, -4, "hold"], [2, -4]] }) },
  { id: "icon-user", name: "Person waves", about: "Says hello when the pointer comes", group: "For icons", icons: /user|person|people|account|hand|emoji|handshake/, behavior: () => ({ personality: { preset: "curious" }, behaviors: [{ type: "idle" }, { type: "breathe" }, { type: "attention" }, { type: "squash" }] }), move: press("wave", 0.8, { rotation: [[0, 0], [0.15, 12], [0.35, -10], [0.55, 8], [0.8, 0]] }) },
  { id: "icon-down", name: "Arrow drops in", about: "Falls as the file arrives", group: "For icons", icons: /download|arrow-down|save|import/, when: "done", behavior: () => alive(0.4), move: press("fall", 0.8, { y: [[0, 0, "in"], [0.25, 40, "hold"], [0.28, -40, "out"], [0.8, 0]], opacity: [[0, 1], [0.25, 0, "hold"], [0.28, 0], [0.55, 1]] }) },
];

const going = (seconds: number, beats: Beats): Move => ({ name: "leave", seconds, beats });
/** Ways to go. A layer can have one of these as well as a life. */
export const LEAVES: Alive[] = [
  { id: "pop-out", name: "Pop out", about: "Swells, then is gone", group: "Goes away", move: going(0.4, { scale: [[0, 1, "out"], [0.14, 1.14, "in"], [0.4, 0]], opacity: [[0, 1], [0.28, 1], [0.4, 0]] }) },
  { id: "sink", name: "Sink", about: "Goes down and away", group: "Goes away", move: going(0.5, { y: [[0, 0, "in"], [0.5, 90]], opacity: [[0, 1, "in"], [0.5, 0]] }) },
  { id: "slide-out", name: "Slide out", about: "Leaves to the right", group: "Goes away", move: going(0.5, { x: [[0, 0, "in"], [0.5, 220]], opacity: [[0, 1], [0.2, 1], [0.5, 0]] }) },
  { id: "fade-out", name: "Fade out", about: "Slips off quietly", group: "Goes away", move: going(0.6, { opacity: [[0, 1, "inOut"], [0.6, 0]] }) },
  { id: "fly-off", name: "Fly off", about: "Ducks, then shoots up", group: "Goes away", move: going(0.65, { y: [[0, 0, "out"], [0.18, 18, "in"], [0.65, -320]], scaleY: [[0, 1, "out"], [0.18, 0.8, "in"], [0.4, 1.15], [0.65, 1.15]], opacity: [[0, 1], [0.45, 1], [0.65, 0]] }) },
];
const goes = (timeline: string) => /^leave( \d+)?$/.test(timeline);
const leaving = (r: { when: object; then?: object[] }) => ("input" in r.when && /\.shown$/.test(String(r.when.input))) || !!r.then?.some((a) => "set" in a && /\.shown$/.test(String(a.set)));
/** The way it goes, if it has one. */
export const leaveOf = (n: TeqNode) => { const t = (n.tracks ?? []).filter((x) => goes(x.timeline)); return t.length ? LEAVES.find((l) => Object.keys(l.move!.beats).sort().join() === t.map((x) => x.property).sort().join()) : undefined; };
/** Give a layer a way to go: when it's pressed, and when something turns off its `shown`. None takes it away. */
export function depart(doc: Doc, id: string, preset?: Alive) {
  const n = find(doc, id);
  if (!n) return;
  const shown = `${id}.shown`, old = new Set((n.tracks ?? []).map((t) => t.timeline).filter(goes));
  n.tracks = (n.tracks ?? []).filter((t) => !old.has(t.timeline));
  if (!n.tracks.length) delete n.tracks;
  if (n.behavior?.rules) { n.behavior.rules = n.behavior.rules.filter((r) => !leaving(r)); if (!n.behavior.rules.length) delete n.behavior.rules; if (!Object.keys(n.behavior).length) delete n.behavior; }
  dropUnused(doc, old);
  if (!preset) return void (doc.inputs = (doc.inputs ?? []).filter((i) => i.id !== shown));
  const { name, keys } = timelineFor(doc, n, preset.move!, 0);
  n.tracks = [...(n.tracks ?? []), ...keys];
  const b = (n.behavior ??= {});
  b.rules = [...(b.rules ?? []), { when: { press: true }, then: [{ set: shown, to: false }] }, { when: { input: shown, is: false }, then: [{ play: name }] }, { when: { input: shown, is: true }, then: [{ stop: name }] }];
  if (!doc.inputs?.some((i) => i.id === shown)) doc.inputs = [...(doc.inputs ?? []), { id: shown, type: "boolean", default: true }];
}
/** Try one on, or keep it: a life, or a way to go. */
export const giveLife = (doc: Doc, id: string, p: Alive) => (p.group === "Goes away" ? depart(doc, id, p) : enliven(doc, id, p));

/** What to call the way a layer lives: the preset it still matches, or just "Alive". Empty when it's still. */
export function lifeName(n: TeqNode): string {
  const only = !!n.behavior && Object.keys(n.behavior).join() === "rules" && n.behavior.rules!.every(leaving);
  const b = only ? undefined : n.behavior, tracks = (n.tracks ?? []).filter((t) => ours(t.timeline));
  if (!b && !tracks.length) return n.tracks?.some((t) => !goes(t.timeline)) ? "Moves" : leaveOf(n)?.name ?? "";
  const types = (x?: BehaviorBlock) => (x?.behaviors ?? []).map((k) => k.type).sort().join();
  const same = ALIVE.filter((a) => {
    const own = a.behavior?.(), moves = !!a.move && tracks.length > 0 && tracks.every((t) => t.timeline.replace(/ \d+$/, "") === a.move!.name) && Object.keys(a.move.beats).sort().join() === tracks.map((t) => t.property).sort().join();
    return !!own === !!b && (a.move ? moves : !tracks.length) && (!a.writes || a.writes === (n.look.writeBy ?? "letters")) && own?.personality?.preset === b?.personality?.preset && types(own) === types(b);
  });
  return same[0]?.name ?? (b?.personality?.preset ? b.personality.preset[0].toUpperCase() + b.personality.preset.slice(1) : b ? "Alive" : "Moves");
}

/** The presets made for an icon first, then the rest of them. */
export const iconPresets = (name: string) => {
  const all = ALIVE.filter((a) => a.group === "For icons"), fits = all.filter((a) => a.icons!.test(name));
  return { fits, rest: all.filter((a) => !fits.includes(a)) };
};

/** The movements the presets make. Any other was made by hand, so changing a layer's life leaves it alone. */
const ours = (timeline: string) => ALIVE.some((a) => a.move?.name === timeline.replace(/ \d+$/, ""));

/** Take away everything that makes a layer move. */
export function still(doc: Doc, id: string) {
  const n = find(doc, id);
  if (!n) return;
  const used = new Set((n.tracks ?? []).map((t) => t.timeline));
  delete n.behavior; delete n.tracks; delete n.states; delete n.look.writeBy;
  dropUnused(doc, used);
}
/** Timelines nothing is on any more go too. */
function dropUnused(doc: Doc, used: Set<string>) {
  const left = new Set((doc.nodes ?? []).flatMap((o) => (o.tracks ?? []).map((t) => t.timeline)));
  doc.timelines = (doc.timelines ?? []).filter((t) => !used.has(t.id) || left.has(t.id));
}

function timelineFor(doc: Doc, n: TeqNode, m: Move, nth: number): { name: string; keys: NonNullable<TeqNode["tracks"]> } {
  const taken = new Set((doc.timelines ?? []).map((t) => t.id)), wait = m.auto && !m.loop ? nth * 0.12 : 0;
  let name = m.name;
  for (let i = 2; taken.has(name); i++) name = `${m.name} ${i}`;
  doc.timelines = [...(doc.timelines ?? []), { id: name, duration: +(m.seconds + wait).toFixed(2), ...(m.loop ? { loop: true } : {}), ...(m.auto ? { autoplay: true } : {}) }];
  const size = Math.min(2.5, Math.max(0.4, Math.min(n.look.width, n.look.height) / 110));
  return { name, keys: Object.entries(m.beats).map(([property, keys]) => ({
    timeline: name, property: property as Property,
    keys: [...(wait ? [{ t: 0, v: keys![0][1], ease: "hold" as Ease }] : []), ...keys!.map(([t, v, ease]): Key => ({ t: +(t + wait).toFixed(2), v: property === "x" || property === "y" ? Math.round(v * size) : v, ...(ease ? { ease } : {}) }))],
  })) };
}

/** Writing takes as long as the words need: quick for a title, longer for a sentence, never more than a few seconds. */
function writeFor(n: TeqNode, m: Move, by: "letters" | "words"): Move {
  const seconds = +Math.min(3.5, Math.max(0.5, writtenUnits(n.look.text, by) * (by === "words" ? 0.16 : 0.045))).toFixed(2);
  return { ...m, seconds, beats: { write: [[0, 0, "linear"], [seconds, 1]] } };
}
/** Words a preset can write in: a text layer's. */
export const canWrite = (n: TeqNode | null | undefined) => n?.type === "text" && !!n.look.text?.trim();

/** What is attached straight to a layer, from the top down: the rows "one by one" brings in. */
export const partsOf = (doc: Doc, id: string) =>
  (doc.nodes ?? []).filter((x) => x.rig?.parent === id && !x.part).sort((a, b) => a.look.y - b.look.y || a.look.x - b.look.x);
/** A layer with rows of its own to bring in. An element's parts are its own business. */
export const canStagger = (doc: Doc, n: TeqNode | null | undefined) => !!n && !n.element && partsOf(doc, n.id).length > 1;

/** Bring a layer to life with one of the presets. Distances suit the layer's size. `nth` staggers several arriving together. */
export function enliven(doc: Doc, id: string, preset: Alive, nth = 0) {
  const n: TeqNode | undefined = find(doc, id);
  if (!n) return;
  if (preset.parts) {
    // Each row slides up a moment after the one above it. With no rows, the layer itself does.
    const up = ALIVE.find((a) => a.id === "slide-up")!, rows = partsOf(doc, id);
    if (rows.length) rows.forEach((r, i) => enliven(doc, r.id, up, nth + i));
    else enliven(doc, id, up, nth);
    return;
  }
  const go = leaveOf(n);
  if (go) { depart(doc, id); enliven(doc, id, preset, nth); return depart(doc, id, go); }
  const old = new Set((n.tracks ?? []).map((t) => t.timeline).filter(ours)), kept = (n.tracks ?? []).filter((t) => !old.has(t.timeline));
  delete n.behavior;
  if (kept.length) n.tracks = kept; else { delete n.tracks; delete n.states; }
  dropUnused(doc, old);
  if (preset.behavior) n.behavior = preset.behavior();
  if (preset.writes === "words") n.look.writeBy = "words";
  else delete n.look.writeBy;
  const m = preset.move && preset.writes ? writeFor(n, preset.move, preset.writes) : preset.move;
  if (!m) return;
  const { name, keys } = timelineFor(doc, n, m, nth);
  n.tracks = [...kept, ...keys];
  if (m.auto) return;

  const b = (n.behavior ??= {}), rules = (b.rules = [...(b.rules ?? [])]);
  if (preset.turns) {
    const { says, ...look } = preset.turns;
    n.states = { ...n.states, on: { ...look, duration: 0.15 } };
    rules.push({ when: { press: true }, if: [{ state: "idle" }], then: [{ state: "on" }, { play: name }, { emit: says[0] }] });
    rules.push({ when: { press: true }, if: [{ state: "on" }], then: [{ state: "idle" }, { pop: 0.6 }, { emit: says[1] }] });
  } else rules.push({ when: { press: true }, then: [{ play: name }, { pop: 0.6 }, { emit: "pressed" }] });
  if (preset.when) {
    const inputs = doc.inputs ?? [], had = inputs.find((i) => i.id === preset.when);
    if (!had) doc.inputs = [...inputs, { id: preset.when, type: "trigger" }];
    rules.push({ when: { input: preset.when, is: true }, then: [{ play: name }] });
  }
}
