// The document, and every change that can be made to it without a screen.
import type { Piece, Run } from "./rich";
import { OWN, reinput } from "./uses";
// Field names match spec/teq-v0.schema.json.

export interface Look {
  x: number; y: number; width: number; height: number;
  rotation?: number; opacity?: number;
  fill?: string; stroke?: string; strokeWidth?: number; cornerRadius?: number;
  text?: string; textColor?: string; fontSize?: number; fontWeight?: number;
  /** When a track writes the words in: a letter at a time, or a word at a time. */
  writeBy?: "letters" | "words";
  font?: string; align?: "left" | "center" | "right"; lineHeight?: number; wrap?: boolean; lines?: string[];
  gradient?: Gradient;
  path?: string; evenOdd?: boolean; cap?: "butt" | "round" | "square"; join?: "miter" | "round" | "bevel";
  image?: string; fit?: "cover" | "contain" | "fill"; focus?: [number, number]; imageZoom?: number; flipX?: boolean; flipY?: boolean;
  icon?: Icon; mesh?: Mesh;
  shadow?: { x: number; y: number; blur: number; color: string }; blur?: number; /** Blurs what is behind it, inside its shape, like frosted glass. */ backBlur?: number; blend?: string; dash?: number[];
  textStroke?: string; textStrokeWidth?: number; letterSpacing?: number; curve?: number; textPath?: string;
  adjust?: Adjust;
  /** Each corner's own radius, clockwise from the top left, instead of `cornerRadius`. */
  corners?: [number, number, number, number];
  /** More fills on top of the first, in order. */
  fills?: Fill[];
  /** Which side of the edge the outline is on. Without it, half and half. */
  strokeAlign?: "inside" | "outside";
  /** More outlines, on top of the first. */
  strokes?: Outline[];
  /** More shadows. `inner` ones fall inside the shape. */
  shadows?: MoreShadow[];
  /** What the editor makes `lines` and `pieces` from. */
  runs?: Run[]; underline?: boolean; strike?: boolean; case?: "upper" | "lower" | "title"; list?: "bullets" | "numbers"; maxLines?: number;
  /** The lines in pieces with looks of their own. */
  pieces?: Piece[][];
}
export interface Fill { color?: string; gradient?: Gradient; opacity?: number }
export interface Outline { color: string; width: number; align?: "inside" | "outside" }
export interface MoreShadow { x: number; y: number; blur: number; color: string; spread?: number; inner?: boolean }
/** Lines to arrange things by, in the editor only. */
export interface Grid { columns: number; gap: number; margin: number; rows?: number }
/** Each from -1 to 1, 0 being unchanged; hue in degrees. `duotone` is the dark colour, then the light one. */
export interface Adjust { exposure?: number; brightness?: number; contrast?: number; warmth?: number; saturation?: number; hue?: number; duotone?: [string, string] }
/** A named value. `dark` is used when the app or page is dark. */
export interface Token {
  id: string; name: string; type: "color" | "number" | "words" | "shadow"; value: TokenValue; dark?: TokenValue;
  /** The token it points to, in light and in dark. `value` and `dark` always hold what that comes to, so players needn't look. */
  of?: string; ofDark?: string;
  /** One of the style's own names that was changed by hand: the style's choices leave it alone. */
  own?: boolean; renamed?: boolean;
}
export type TokenValue = string | number | Letters | Shadow;
export interface Letters { font?: string; fontSize: number; lineHeight: number; fontWeight: number; letterSpacing?: number }
export type Shadow = NonNullable<Look["shadow"]>;
/** The choices a whole style is made from: style.ts turns them into every name there is. */
/** How elements are drawn. The first three are the families the others are built on. */
export const LOOK_IDS = ["clean", "soft", "playful", "outline", "bold", "round", "raised", "glass", "paper", "glow"] as const;
export type LookId = (typeof LOOK_IDS)[number];
/** Each look's family: its shapes and how it moves. The look itself adds its own edges, corners and shadows. */
export const FAMILY: Record<LookId, "clean" | "soft" | "playful"> = { clean: "clean", soft: "soft", playful: "playful", outline: "clean", bold: "playful", round: "soft", raised: "soft", glass: "soft", paper: "clean", glow: "soft" };
/** Names and a few words for each look, in the order people see them. */
export const LOOK_NAMES: [LookId, string, string][] = [["clean", "Clean", "Flat and quiet"], ["soft", "Soft", "Gentle shadow"], ["playful", "Playful", "A little wobbly"], ["outline", "Outline", "Lines, no shadow"], ["bold", "Bold", "Strong lines, deep shadow"], ["round", "Round", "Round all over"], ["raised", "Raised", "Lifted off the page"], ["glass", "Glass", "See-through, blurred"], ["paper", "Paper", "Printed and crisp"], ["glow", "Glow", "Lit in the main colour"]];

export interface Style {
  name: string; primary: string; secondary: string; accent?: string; background: string; text: string;
  fonts: { head: string; body: string }; heads: "small" | "normal" | "large"; look: LookId;
  header: "left" | "center" | "big"; corners: "sharp" | "medium" | "round"; space: "tight" | "normal" | "roomy";
  icons: { style: string; weight: string; corners: string };
  moves: { way: "still" | "bouncy" | "gentle"; arrive?: string; leave?: string; rest?: string; personality?: Personality };
  /** False keeps it the same on a phone that is set to dark. */
  dark?: boolean; logos?: Asset[]; logoDark?: Asset;
  /** A buzz and a small sound when something is pressed. Both off unless turned on. */
  feel?: { buzz?: boolean; sound?: boolean };
  /** Names of the standard set that were taken out. */
  without?: string[];
  /** The saved style it came from, and which edition. */
  from?: { id: string; made: number };
}
export interface Gradient { type: "linear" | "radial" | "angular"; angle?: number; stops: { at: number; color: string }[] }
/** Colours at places in a box, 0 to 1 each way. Kept so the picture made from them can be changed. */
export interface Mesh { points: { x: number; y: number; color: string }[] }
export interface IconLayer {
  path: string; fill?: string; stroke?: string; strokeWidth?: number; opacity?: number; evenOdd?: boolean;
  sharp?: boolean; cut?: { path: string; width?: number; fill?: boolean }[];
}
export interface Icon {
  name: string; style: string; weight?: string; corners?: string; tile?: boolean;
  box: [number, number, number, number]; layers: IconLayer[];
}
export type NodeType = "rect" | "ellipse" | "text" | "path" | "image" | "teqon" | "frame" | "group";
export type BehaviorType = "idle" | "breathe" | "attention" | "follow" | "avoid" | "squash";
export interface Behavior {
  type: BehaviorType; id?: string; enabled?: boolean;
  wander?: number; blink?: boolean; radius?: number; gap?: number; amount?: number;
}
export interface Sliders { energy: number; curiosity: number; shyness: number; playfulness: number; calm: number }
export type Personality = { preset?: string } & Partial<Sliders>;
export interface Rect { x: number; y: number; width: number; height: number }
export type Condition =
  | { input: string; is: boolean | number | { input: string } } | { state: string } | { press: true } | { hover: boolean } | { mood: Mood } | { swipe: "left" | "right" | "up" | "down" };
export type Mood = "excited" | "bored" | "tired";
export type Action =
  | { set: string; to: boolean | number | "flip" | { input: string }; after?: number } | { set: string; by: number; after?: number }
  | { enable: string } | { disable: string } | { state: string } | { emit: string }
  | { impulse: [number, number] } | { pop: number } | { play: string } | { stop: string }
  | { feel: "tap" | "tick" | "done" | "oops" | "firm" };
export interface Rule { when: Condition; if?: Condition[]; then: Action[] }
export interface BehaviorBlock {
  personality?: Personality; behaviors?: Behavior[]; bounds?: "board" | Rect; rules?: Rule[];
  /** How strongly each mood can take hold, 0 to 1. */
  moods?: Partial<Record<Mood, number>>;
}
export interface TeqNode {
  id: string; type: NodeType; name?: string; look: Look;
  rig?: { parent: string; look?: number; blink?: boolean; sway?: number; hinge?: [number, number] };
  behavior?: BehaviorBlock;
  states?: Record<string, StateLook>; tracks?: Track[];
  clip?: boolean; layout?: Layout; pin?: Pin; component?: Component; instance?: Instance;
  /** On a main component: the library it came from, and which edition. */
  from?: { library: string; made: number };
  /** Kept still in the editor: clicks on the canvas go through it. */
  lock?: boolean;
  /** How opaque a hidden layer was, when it wasn't fully. Hidden means an opacity of 0. */
  shown?: number;
  /** The node whose outline cuts this one. */
  mask?: string;
  /** In a project: the screen that pressing this opens, or back to the one before. */
  link?: Link;
  /** Something to type in. `<id>.focused`, `.filled`, `.wrong` and `.off` are inputs rules can listen to. */
  field?: Field;
  /** Pressing it moves it: along `axis` inside `within`, and `input` goes from 0 to 1. */
  drag?: Drag;
  /** Looks that go up and down with a number. */
  bind?: Bind[];
  /** Its words show a number. */
  counts?: Counts;
  /** A press on it doesn't reach what it sits in. */
  stops?: boolean;
  /** Its parts scroll inside it, up and down or sideways. It hides what goes outside it. */
  scroll?: "x" | "y";
  /** Stays where it is when the screen scrolls, like a header or tabs. */
  fixed?: boolean;
  /** The smallest and largest an auto-layout may make it. */
  limits?: { minW?: number; maxW?: number; minH?: number; maxH?: number };
  /** Columns and rows to arrange things by. Only the editor shows them. */
  grid?: Grid;
  /** How it is saved as a picture, by Export. Only the editor reads this. */
  exports?: Out[];
  /** What a screen reader is told. */
  access?: Access;
  /** An element of the library: its parts are drawn from this. See elements.ts. */
  element?: ElementInfo;
  /** The element this was drawn for. It's drawn again whenever that changes, so it isn't changed by hand. */
  part?: string;
  /** Which token a look property follows, by property name. `gap` is the auto-layout gap. */
  tokens?: Record<string, string>;
}
export type How = "slide" | "push" | "rise" | "fade" | "grow" | "move" | "none";
/** Where a screen shown over another one sits. */
export type Over = "middle" | "top" | "bottom" | "left" | "right";
/** `time` is in seconds. Going back plays it in reverse unless `reverse` is false. */
export interface Link { to?: string; back?: true; how?: How; time?: number; reverse?: false; /** Only once every field on the screen is filled in right. */ check?: boolean;
  /** Shown over this screen instead of in its place, `dim` dark behind it (0 to 1). */ over?: Over; dim?: number;
  /** Takes the place of the one that is over already. */ swap?: boolean; /** Pressing outside doesn't close it. */ stay?: boolean }
export type FieldKind = "text" | "email" | "password" | "phone" | "number" | "amount" | "code" | "search" | "date" | "long";
export interface Field {
  kind?: FieldKind; label?: string; hint?: string; hintColor?: string; value?: string; required?: boolean; wrong?: string;
  autofill?: boolean; max?: number; currency?: string; pattern?: string;
}
export interface Drag { axis?: "x" | "y" | "both"; within?: Rect; input?: string; steps?: number; back?: boolean }
export interface Bind { input: string; property: Exclude<Property, "fill" | "stroke" | "textColor">; from: [number, number]; to: [number, number]; time?: number }
export interface Counts { input: string; times?: number; before?: string; after?: string; places?: number; /** time: seconds shown as 3:05. */ as?: "number" | "time" }
export type OutKind = "png" | "jpg" | "webp" | "svg" | "pdf";
/** One file to save. `size` is how many times its own size, or how wide or high in pixels; `end` goes after its name. */
export interface Out { kind: OutKind; size?: number | { width: number } | { height: number }; end?: string }
export interface Access { role?: string; label?: string; checked?: string; /** With `checked`: the number that input has when this one is picked. */ is?: number; off?: string; value?: string; says?: Record<string, string> }
export interface ElementInfo { kind: string; look?: Style["look"]; props: Record<string, string | number | boolean> }
export type Ease = "linear" | "in" | "out" | "inOut" | "back" | "hold" | [number, number, number, number];
export interface StateLook {
  x?: number; y?: number; rotation?: number; scale?: number; opacity?: number;
  fill?: string; stroke?: string; textColor?: string; duration?: number; ease?: Ease;
}
export interface Timeline { id: string; duration: number; loop?: boolean; autoplay?: boolean }
export type Property = "x" | "y" | "rotation" | "scale" | "scaleX" | "scaleY" | "opacity" | "fill" | "stroke" | "textColor" | "write";
export interface Key { t: number; v: number | string; ease?: Ease }
export interface Track { timeline: string; property: Property; keys: Key[] }
export interface Layout {
  direction: "row" | "column"; gap: number; padding: [number, number]; // left and right, then top and bottom
  align: "start" | "center" | "end"; justify: "start" | "center" | "end" | "between"; wrap?: boolean; hug?: boolean;
  /** The padding on the right and at the bottom, when it isn't the same as on the left and at the top. */
  right?: number; bottom?: number;
}
export type PinTo = "start" | "center" | "end" | "both" | "scale";
/** `grow` and `stretch` are for parts of an auto-layout: fill the space left along and across it. */
export interface Pin { x?: PinTo; y?: PinTo; grow?: boolean; stretch?: boolean; /** In an auto-layout, but placed by hand. */ free?: boolean }
export interface Component { set: string; variant: string }
export interface Instance { of: string; overrides?: Record<string, Partial<Look>> }
export interface Asset { type: string; data: string; name?: string; width?: number; height?: number }
export interface Font { family: string; weight?: number; type?: string; data: string }
/** What to print a colour with: cyan, magenta, yellow and black, 0 to 100, or a ready-mixed ink by name. */
export interface Ink { color: string; cmyk: [number, number, number, number]; spot?: string }
export interface Input { id: string; type: "boolean" | "number" | "trigger"; default?: boolean | number }
export interface Doc {
  format: "teq"; formatVersion: string; name?: string;
  board: { id: string; type?: string; width: number; height: number; background?: string; tokens?: Record<string, string>;
    /** In a project: what this screen is called and where it is on its page. `scroll` is how much of a taller one shows at once. */
    name?: string; x?: number; y?: number; scroll?: number;
    /** How this screen is saved as a picture, by Export. `clear` leaves its background out. */
    exports?: Out[]; clear?: boolean;
    /** Lines dragged out of the rulers, and columns and rows. Only the editor shows them. */
    guides?: { x?: number[]; y?: number[] }; grid?: Grid;
    /** For print: the finished width in millimetres, and how far colours run past the cut. */
    print?: { width: number; bleed?: number } };
  /** In a project: its pages, and every screen but the one the app opens on, which is this document itself. See project.ts. */
  pages?: { id: string; name: string; screens: string[] }[];
  screens?: Pick<Doc, "board" | "nodes" | "inputs" | "timelines" | "madeFrom">[];
  inks?: Ink[];
  tokens?: Token[]; style?: Style;
  /** What the players do: the style's `feel`, put on by Use in this design. */
  feel?: { buzz?: boolean; sound?: boolean };
  /** The library this design is the source of. */
  library?: string;
  /** The template it came from and the words it was last laid out with, so it can be laid out again for another size. */
  madeFrom?: { template: string; words: import("./templates").Words };
  inputs?: Input[]; timelines?: Timeline[]; assets?: Record<string, Asset>; fonts?: Font[]; nodes?: TeqNode[];
}

export const FORMAT_VERSION = "0.0.8";

/** The presets in core/src/personality.rs, so sliders can show them before anything runs. */
export const PRESETS: Record<string, Sliders> = {
  shy: { energy: 0.45, curiosity: 0.6, shyness: 0.9, playfulness: 0.3, calm: 0.5 },
  curious: { energy: 0.6, curiosity: 0.9, shyness: 0.15, playfulness: 0.5, calm: 0.5 },
  playful: { energy: 0.8, curiosity: 0.7, shyness: 0.1, playfulness: 0.95, calm: 0.25 },
  stubborn: { energy: 0.3, curiosity: 0.2, shyness: 0.3, playfulness: 0.1, calm: 0.9 },
  sleepy: { energy: 0.1, curiosity: 0.3, shyness: 0.3, playfulness: 0.2, calm: 0.95 },
  proud: { energy: 0.5, curiosity: 0.4, shyness: 0, playfulness: 0.2, calm: 0.8 },
  nervous: { energy: 0.9, curiosity: 0.6, shyness: 0.8, playfulness: 0.6, calm: 0.1 },
};
const DEFAULT_SLIDERS: Sliders = { energy: 0.5, curiosity: 0.5, shyness: 0.3, playfulness: 0.4, calm: 0.5 };

export function sliders(p?: Personality): Sliders {
  const { preset, ...own } = p ?? {};
  return { ...DEFAULT_SLIDERS, ...(preset ? PRESETS[preset] : {}), ...own };
}

export const uid = (prefix = "n") =>
  `${prefix}_${Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => (b % 36).toString(36)).join("")}`;

/** The same in every way that counts: the order of names and what is undefined don't. */
export function same(a: any, b: any): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
}

export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

export function blankDoc(width = 800, height = 560, type = "animated"): Doc {
  return {
    format: "teq", formatVersion: FORMAT_VERSION, name: "Untitled",
    board: { id: uid("b"), type, width, height, background: "#FFFFFF" },
    inputs: [], nodes: [],
  };
}

const NAMES: Record<NodeType, string> = {
  rect: "Rectangle", ellipse: "Ellipse", text: "Text", path: "Shape", image: "Image", teqon: "Icon", frame: "Frame", group: "Group",
};

export function createNode(doc: Doc, type: NodeType, box: Rect): TeqNode {
  const n = (doc.nodes ?? []).filter((x) => x.type === type).length + 1;
  const look: Look = {
    x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2),
    width: Math.round(box.width), height: Math.round(box.height),
  };
  if (type === "text") Object.assign(look, { text: "Text", textColor: "#011B33", fontSize: 24, fontWeight: 600 });
  else if (type === "frame") look.fill = "#FFFFFF";
  else if (type !== "group") look.fill = type === "rect" ? "#BC2229" : "#2E7D5B";
  if (type === "rect") look.cornerRadius = 12;
  return { id: uid(), type, name: `${NAMES[type]} ${n}`, look };
}

export const find = (doc: Doc, id?: string) => doc.nodes?.find((n) => n.id === id);

/** These nodes and everything attached to them, in document order. */
export function withParts(doc: Doc, ids: string[]): TeqNode[] {
  const set = new Set(ids);
  for (let grew = true; grew; ) {
    grew = false;
    for (const n of doc.nodes ?? []) {
      if (n.rig && set.has(n.rig.parent) && !set.has(n.id)) { set.add(n.id); grew = true; }
    }
  }
  return (doc.nodes ?? []).filter((n) => set.has(n.id));
}

export function moveNodes(doc: Doc, ids: string[], dx: number, dy: number) {
  for (const n of withParts(doc, ids)) { n.look.x += dx; n.look.y += dy; }
}

export function removeNodes(doc: Doc, ids: string[]) {
  const gone = new Set(withParts(doc, ids).map((n) => n.id));
  doc.nodes = (doc.nodes ?? []).filter((n) => !gone.has(n.id));
  for (const n of doc.nodes) if (n.mask && gone.has(n.mask)) delete n.mask;
}

/** Copy nodes (with parts) under new ids. A part copied without its parent stays on the original. */
export function copyNodes(source: TeqNode[], offset: number): TeqNode[] {
  const ids = new Map(source.map((n) => [n.id, uid(n.element?.kind)]));
  // An element's parts are named after it.
  for (const n of source) if (n.part && ids.has(n.part) && n.id.startsWith(`${n.part}.`)) ids.set(n.id, ids.get(n.part)! + n.id.slice(n.part.length));
  // What listened to a copied field or switch listens to the copy.
  const heard = (id: string) => { const from = id.replace(OWN, ""); return ids.has(from) && from !== id ? ids.get(from)! + id.slice(from.length) : id; };
  return clone(source).map((n) => {
    reinput(n, heard);
    // A copy of a main component is an instance of it.
    if (n.component) { n.instance = { of: n.id }; delete n.component; delete n.from; }
    n.id = ids.get(n.id)!;
    n.look.x += offset; n.look.y += offset;
    if (n.rig) n.rig.parent = ids.get(n.rig.parent) ?? n.rig.parent;
    if (n.mask) n.mask = ids.get(n.mask) ?? n.mask;
    if (n.part && ids.has(n.part)) { const was = n.part; n.part = ids.get(was)!; for (const t of n.tracks ?? []) if (t.timeline.startsWith(`${was}.`)) t.timeline = n.part + t.timeline.slice(was.length); } else delete n.part;
    return n;
  });
}

/** Nodes this one may be attached to: anything that isn't itself or one of its own parts. */
export function possibleParents(doc: Doc, id: string): TeqNode[] {
  const own = new Set(withParts(doc, [id]).map((n) => n.id));
  return (doc.nodes ?? []).filter((n) => !own.has(n.id));
}

/** Move nodes one place up or down among the others in their frame, or all the way. Contents come along. */
export function reorder(doc: Doc, ids: string[], to: "up" | "down" | "top" | "bottom") {
  const groups = new Map<string, TeqNode[]>();
  for (const n of doc.nodes ?? []) {
    const key = holderOf(doc, n)?.id ?? "";
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  for (const [key, list] of groups) if (list.some((n) => ids.includes(n.id))) groups.set(key, moved(list, ids, to));
  const out: TeqNode[] = [];
  const add = (key: string) => { for (const n of groups.get(key) ?? []) { out.push(n); add(n.id); } };
  add("");
  doc.nodes = out;
}

function moved(list: TeqNode[], ids: string[], to: "up" | "down" | "top" | "bottom"): TeqNode[] {
  const nodes = [...list];
  const on = (n?: TeqNode) => !!n && ids.includes(n.id);
  if (to === "top" || to === "bottom") {
    const picked = nodes.filter(on), rest = nodes.filter((n) => !on(n));
    return to === "top" ? [...rest, ...picked] : [...picked, ...rest];
  }
  const step = to === "up" ? 1 : -1;
  for (let i = to === "up" ? nodes.length - 2 : 1; i >= 0 && i < nodes.length; i -= step) {
    if (on(nodes[i]) && !on(nodes[i + step])) [nodes[i], nodes[i + step]] = [nodes[i + step], nodes[i]];
  }
  return nodes;
}

/** An element from the library holds only its own parts. */
export const holds = (n?: TeqNode) => (n?.type === "group" || n?.type === "frame") && !n.element;
/** The group or frame a node sits in, if any. */
export const holderOf = (doc: Doc, n?: TeqNode) => {
  const p = find(doc, n?.rig?.parent);
  return holds(p) ? p : undefined;
};
/** What is directly in a group or frame, back to front. */
export const partsOf = (doc: Doc, id: string) => (doc.nodes ?? []).filter((n) => n.rig?.parent === id);

/** White or navy, whichever reads better on this colour. */
export function readableOn(fill?: string): string {
  if (!fill) return "#011B33";
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(fill.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#011B33" : "#FFFFFF";
}

const rad = (deg = 0) => (deg * Math.PI) / 180;

/** The upright box around a node, allowing for its rotation. */
export function boxOf(n: TeqNode): Rect {
  const { x, y, width: w, height: h, rotation } = n.look;
  const c = Math.abs(Math.cos(rad(rotation))), s = Math.abs(Math.sin(rad(rotation)));
  const width = w * c + h * s, height = w * s + h * c;
  return { x: x - width / 2, y: y - height / 2, width, height };
}

export function union(boxes: Rect[]): Rect | null {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  return {
    x, y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  };
}

/**
 * Resize by dragging a handle. `hx`, `hy` are -1, 0 or 1: which side it is on.
 * (dx, dy) is how far the pointer moved. The opposite side stays where it was.
 */
export function resized(from: Look, hx: number, hy: number, dx: number, dy: number, keepRatio: boolean): Partial<Look> {
  const a = rad(from.rotation), c = Math.cos(a), s = Math.sin(a);
  const lx = dx * c + dy * s, ly = dy * c - dx * s; // the drag, in the node's own directions
  let w = Math.max(1, from.width + hx * lx), h = Math.max(1, from.height + hy * ly);
  if (keepRatio && from.width && from.height) {
    const k = hx && hy ? Math.max(w / from.width, h / from.height) : hx ? w / from.width : h / from.height;
    w = Math.max(1, from.width * k); h = Math.max(1, from.height * k);
  }
  w = Math.round(w); h = Math.round(h);
  const ox = (hx * (w - from.width)) / 2, oy = (hy * (h - from.height)) / 2;
  return { width: w, height: h, x: from.x + ox * c - oy * s, y: from.y + ox * s + oy * c };
}

/** Nudge a moving box so its edges or centre line up with others. */
export function snap(box: Rect, others: Rect[], reach: number) {
  const axis = (p: "x" | "y", size: "width" | "height") => {
    const mine = [box[p], box[p] + box[size] / 2, box[p] + box[size]];
    let best: { by: number; at: number } | null = null;
    for (const o of others) for (const at of [o[p], o[p] + o[size] / 2, o[p] + o[size]]) for (const m of mine) {
      const by = at - m;
      if (Math.abs(by) <= reach && (!best || Math.abs(by) < Math.abs(best.by))) best = { by, at };
    }
    return best;
  };
  const x = axis("x", "width"), y = axis("y", "height");
  return { dx: x?.by ?? 0, dy: y?.by ?? 0, guideX: x?.at ?? null, guideY: y?.at ?? null };
}

export type Align = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** Line nodes up with each other, or with the board when there is only one. */
export function align(doc: Doc, ids: string[], how: Align) {
  const picked = ids.map((id) => find(doc, id)).filter((n): n is TeqNode => !!n);
  const area = picked.length > 1 ? union(picked.map(boxOf))! : { x: 0, y: 0, width: doc.board.width, height: doc.board.height };
  // Work out every move first: moving a parent also moves its parts.
  const moves = picked.map((n) => {
    const b = boxOf(n);
    const to: Record<Align, [number, number]> = {
      left: [area.x - b.x, 0], right: [area.x + area.width - b.x - b.width, 0],
      center: [area.x + (area.width - b.width) / 2 - b.x, 0],
      top: [0, area.y - b.y], bottom: [0, area.y + area.height - b.y - b.height],
      middle: [0, area.y + (area.height - b.height) / 2 - b.y],
    };
    return { n, d: to[how] };
  });
  for (const { n, d } of moves) {
    if (n.rig && ids.some((id) => id !== n.id && withParts(doc, [id]).includes(n))) continue;
    moveNodes(doc, [n.id], d[0], d[1]);
  }
}

/** Even gaps between nodes. The two at the ends stay where they are. */
export function distribute(doc: Doc, ids: string[], axis: "x" | "y") {
  const size = axis === "x" ? "width" : "height";
  const row = ids.map((id) => find(doc, id)!).map((n) => ({ id: n.id, box: boxOf(n) })).sort((a, b) => a.box[axis] + a.box[size] / 2 - b.box[axis] - b.box[size] / 2);
  if (row.length < 3) return;
  const first = row[0].box, last = row.at(-1)!.box;
  const gap = (last[axis] + last[size] - first[axis] - row.reduce((sum, r) => sum + r.box[size], 0)) / (row.length - 1);
  let at = first[axis];
  for (const { id, box } of row) {
    const by = at - box[axis];
    moveNodes(doc, [id], axis === "x" ? by : 0, axis === "y" ? by : 0);
    at += box[size] + gap;
  }
}

const chain = (doc: Doc, n: TeqNode | undefined, is: (n: TeqNode) => boolean) => {
  for (let i = 0; n && i < 99; n = find(doc, n.rig?.parent), i++) if (is(n)) return true;
  return false;
};
export const isHidden = (doc: Doc, n?: TeqNode) => chain(doc, n, (x) => x.look.opacity === 0);
export const isLocked = (doc: Doc, n?: TeqNode) => chain(doc, n, (x) => !!x.lock);

/** Two eyes with pupils, sized for a body and attached to it. */
export function makeFace(body: TeqNode): TeqNode[] {
  const { x, y, width: w, height: h } = body.look;
  const size = Math.round(Math.min(w * 0.24, h * 0.36));
  const eyes: TeqNode[] = [], pupils: TeqNode[] = [];
  for (const [side, name] of [[-1, "Left"], [1, "Right"]] as const) {
    const at = { x: Math.round(x + side * w * 0.17), y: Math.round(y - h * 0.1) };
    const eye: TeqNode = {
      id: uid(), type: "ellipse", name: `${name} eye`, rig: { parent: body.id, look: Math.round(size * 0.12), blink: true },
      look: { ...at, width: size, height: Math.round(size * 1.1), fill: "#FFFFFF" },
    };
    eyes.push(eye);
    pupils.push({
      id: uid(), type: "ellipse", name: `${name} pupil`, rig: { parent: eye.id, look: Math.round(size * 0.22) },
      look: { ...at, width: Math.round(size * 0.46), height: Math.round(size * 0.5), fill: "#011B33" },
    });
  }
  return [...eyes, ...pupils];
}

/** Rename an input everywhere it's used. Returns false if the name is taken or empty. */
export function renameInput(doc: Doc, from: string, to: string): boolean {
  if (from === to) return true;
  if (!to || to === "reduceMotion" || doc.inputs?.some((i) => i.id === to)) return false;
  const input = doc.inputs?.find((i) => i.id === from);
  if (!input) return false;
  input.id = to;
  for (const n of doc.nodes ?? []) reinput(n, (id) => (id === from ? to : id));
  return true;
}

/** Remove an input and the rules that can no longer run without it. */
export function removeInput(doc: Doc, id: string) {
  doc.inputs = (doc.inputs ?? []).filter((i) => i.id !== id);
  const uses = (c: Condition) => "input" in c && c.input === id;
  for (const n of doc.nodes ?? []) {
    if (n.behavior?.rules) {
      for (const r of n.behavior.rules) r.then = r.then.filter((a) => !("set" in a) || a.set !== id);
      n.behavior.rules = n.behavior.rules.filter((r) => r.then.length && !uses(r.when) && !r.if?.some(uses));
    }
    if (n.drag?.input === id) delete n.drag.input;
    if (n.counts?.input === id) delete n.counts;
    if (n.bind) { n.bind = n.bind.filter((b) => b.input !== id); if (!n.bind.length) delete n.bind; }
    if (n.access?.value === id) delete n.access.value;
    if (n.access?.checked === id) delete n.access.checked;
  }
}
