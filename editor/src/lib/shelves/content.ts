// Elements on one shelf of the library. See element-parts.ts for the pieces they share, and elements.ts for how one is made.
import type { Kind, Kit, Paint, Prop, Props } from "../element-kit";
import { button, hug, icon, on, pick, t, turn, words } from "../element-parts";
import type { Action, TeqNode } from "../model";

const NONE = "#FFFFFF00";
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));
const upTo = (from: number, to: number): [string, string][] => Array.from({ length: to - from + 1 }, (_, k) => [String(from + k), String(from + k)]);
/** Settings for each of several things: what it says, and more. */
const each = (most: number, make: (i: number, when: (p: Props) => boolean) => Prop[]) =>
  Array.from({ length: most }, (_, k) => make(k + 1, (p: Props) => Number(p.count) >= k + 1)).flat();
const ease = (b: Kit) => (b.style.moves.way === "bouncy" ? "back" : "out");
/** How tall one line of these letters is. */
const line = (b: Kit, as: string) => Math.ceil(b.letters(as).fontSize * b.letters(as).lineHeight);
/** The first of these that can be read on every one of these backs. */
function onAll(b: Kit, backs: string[], need: number, ...ids: string[]) {
  const worst = (id: string) => Math.min(...backs.map((x) => b.apart(id, x)));
  return ids.find((id) => worst(id) >= need) ?? ids.reduce((a, x) => (worst(x) > worst(a) ? x : a));
}
/** An arrow that points on, or back, whichever way the words run. */
const arrow = (b: Kit, forward: boolean) => (forward !== b.flip ? "chevron-right" : "chevron-left");

// ---- faces

/** Soft colours for a face, each with the colour its letters are in. */
const TINTS: [string, string][] = [["primary-100", "primary-700"], ["accent-100", "accent-700"], ["secondary-200", "secondary-800"], ["info-100", "info-700"], ["success-100", "success-700"], ["error-100", "error-700"]];
const segments = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter() : null;
const firstOf = (w: string) => (segments ? [...segments.segment(w)][0]?.segment ?? "" : Array.from(w)[0] ?? "");
/** Up to two first letters of a name: "Ada Okafor" is AO. */
function initials(name: string) {
  const parts = name.split(/[\s-]+/).map((w) => w.replace(/^[^\p{L}\p{N}]+/u, "")).filter(Boolean);
  return parts.slice(0, 2).map((w) => firstOf(w).toLocaleUpperCase()).join("");
}
const hashed = (s: string) => Array.from(s).reduce((a, c) => (a * 31 + c.codePointAt(0)!) >>> 0, 7);
/** The letters, and how they are written, that fit in a circle this big. */
function fitted(b: Kit, letters: string, d: number, most = d): [string, string] | null {
  const ways = d >= 64 ? ["words-h3", "words-h5", "words-label", "words-caption"] : d >= 44 ? ["words-h6", "words-label", "words-caption"] : ["words-label", "words-caption"];
  for (const text of [letters, firstOf(letters)]) for (const as of ways) if (b.wide(text, as) <= Math.min(d * 0.78, most) && line(b, as) <= d) return [text, as];
  return null;
}
/** A round face: a picture, or first letters on a soft colour, or a person drawn as an icon. */
function face(b: Kit, name: string, parent: string, cx: number, cy: number, d: number, o: { who: string; label?: string; icon?: boolean; picture?: string; ring?: string; most?: number; quiet?: boolean }) {
  const [fill, want] = TINTS[hashed(o.who) % TINTS.length], ink = b.on(fill, 4.5, want, "ink", "black");
  const ring: Paint = o.ring ? { stroke: o.ring, line: 2 } : b.fun ? { stroke: "ink", line: 1.5 } : {};
  const circle = b.oval(name, parent, cx, cy, d, d, { fill, ...ring });
  b.say(circle, o.quiet ? { role: "none" } : { role: "img", label: o.label || o.who || "Person" });
  if (o.picture && b.doc.assets?.[o.picture]) {
    b.say(b.part("image", `${name}-picture`, name, cx - d / 2, cy - d / 2, d, d, { corners: "corner-round" }, { look: { image: o.picture, fit: "cover" } as never }), { role: "none" });
    return circle;
  }
  const fit = o.icon ? null : fitted(b, initials(o.who), d, o.most);
  if (fit) {
    const [text, as] = fit, w = Math.min(d, b.wide(text, as)), h = b.tall(text, as, w);
    b.say(b.words(`${name}-text`, name, text, cx - w / 2, cy - h / 2, w, as, ink, "center"), { role: "none" });
  } else b.say(b.icon(`${name}-icon`, name, "user", cx, cy, Math.round(d * 0.5), ink), { role: "none" });
  return circle;
}

// ---- open and shut

/** A press that opens this one, or shuts it if it is open already. */
function opener(b: Kit, hit: TeqNode, input: string, i: number, n: number) {
  for (let v = 0; v <= n; v++) b.rule(hit, { when: { press: true }, if: [{ input: b.id(input), is: v }], then: [b.set(input, v === i ? 0 : i), { emit: "changed" }, { feel: "tick" }] });
}
/** Moves something down by how much is open above it, for each thing that can be open. */
function shifts(b: Kit, n: TeqNode, input: string, most: number, at: number, by: (v: number) => number) {
  b.rest(n, { duration: 0.25 });
  for (let v = 0; v <= most; v++) { const d = by(v) - by(at); if (d) b.when(n, input, v, `open${v}`, { y: d, duration: 0.28, ease: "out" }); }
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const COLOURS: Record<string, [string, string, string]> = {
  blue: ["info", "info-text", "info"], green: ["good", "good-text", "success"], orange: ["warn", "warn-text", "warning"],
  red: ["bad", "bad-text", "error"], teal: ["accent-100", "accent-700", "accent"], grey: ["edge", "text", "neutral"],
};

export const SHELF: Kind[] = [
  {
    id: "avatar", kin: "Content", group: "Elements", name: "Avatar", about: "A person's picture, or their first letters on a soft circle.", icon: "ellipse", width: 240,
    props: [
      words("label", "Name"), pick("shows", "Shows", [["letters", "First letters"], ["icon", "A person"]]), { id: "picture", name: "Picture", type: "picture" },
      pick("size", "Size", [["small", "Small"], ["middle", "Middle"], ["large", "Large"]]), turn("dot", "Shows they are here now"),
      turn("named", "Shows the name beside it"), words("note", "Under the name", { hint: "None", when: (p) => on(p, "named") }),
    ],
    start: { label: "Ada Okafor", shows: "letters", picture: "", size: "middle", dot: false, named: false, note: "Plant doctor" },
    states: [{ name: "Letters" }, { name: "A person", props: { shows: "icon" } }, { name: "Here now", props: { dot: true, size: "large" } }, { name: "With the name", props: { named: true } }, { name: "Small", props: { size: "small" } }],
    build(b, p) {
      const who = t(p, "label"), note = t(p, "note"), d = ({ small: 32, middle: 48, large: 72 } as Record<string, number>)[t(p, "size")] ?? 48, named = on(p, "named") && !!(who || note), dot = on(p, "dot"), gap = 12;
      b.reads(who, note);
      if (named) hug(b, p, d + gap + Math.max(b.wide(who, "words-button"), note ? b.wide(note, "words-body-small") : 0)); else b.w = d;
      b.w = Math.max(b.w, d + (named ? gap + 40 : 0));
      const room = b.w - d - gap, a = named && who ? b.tall(who, "words-button", room) : 0, c = named && note ? b.tall(note, "words-body-small", room) + (a ? 2 : 0) : 0, h = Math.max(d, a + c), cy = h / 2;
      face(b, "face", "", d / 2, cy, d, { who, label: `${who || "Person"}${dot ? ", here now" : ""}`, icon: t(p, "shows") === "icon", picture: t(p, "picture") });
      if (dot) { const s = Math.max(10, Math.round(d * 0.24)); b.say(b.oval("dot", "face", d / 2 + d * 0.35, cy + d * 0.35, s, s, { fill: "success-500", stroke: "paper", line: 2 }), { role: "none" }); }
      if (named && who) b.say(b.words("name", "", who, d + gap, (h - a - c) / 2, room, "words-button", "ink"), { role: "none" });
      if (named && note) b.say(b.words("note", "", note, d + gap, (h - a - c) / 2 + a + (a ? 2 : 0), room, "words-body-small", "quiet"), { role: "none" });
      b.finish(h);
    },
  },
  {
    id: "avatar-group", kin: "Content", group: "Elements", name: "Avatar group", about: "A few people together, overlapping, and how many more there are.", icon: "group", width: 300,
    props: [
      pick("count", "How many faces", upTo(2, 5)), ...each(5, (i, when) => [words(`t${i}`, "Name", { under: `Person ${i}`, when })]),
      words("more", "How many more", { hint: "0" }), words("text", "Words beside", { hint: "None" }), pick("size", "Size", [["small", "Small"], ["middle", "Middle"]]),
    ],
    start: { count: "4", t1: "Ada Okafor", t2: "Tunde Bello", t3: "Mei Lin", t4: "Sara Haddad", t5: "Jon Berg", more: "3", text: "7 friends are going", size: "middle" },
    states: [{ name: "Normal" }, { name: "Small, no words", props: { size: "small", text: "" } }, { name: "No more", props: { count: "3", more: "0" } }],
    build(b, p) {
      const n = clamp(Number(p.count) || 4, 2, 5), d = t(p, "size") === "small" ? 32 : 40, step = Math.round(d * 0.75), names = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`));
      const more = clamp(Number(t(p, "more")) || 0, 0, 999), text = t(p, "text"), plus = `+${more}`, gap = 12;
      b.reads(text, ...names);
      const as = ["words-label", "words-caption"].find((x) => line(b, x) <= d - 4) ?? "words-caption", mw = more ? Math.max(d, b.wide(plus, as) + 12) : 0;
      const W = more ? n * step + mw : (n - 1) * step + d;
      if (!text) b.w = W; else hug(b, p, W + gap + b.wide(text, "words-label"));
      b.w = Math.max(b.w, W);
      const beside = text && b.w - W - gap >= 96, room = beside ? b.w - W - gap : b.w, tall = text ? b.tall(text, "words-label", room) : 0;
      const h = beside ? Math.max(d, tall) : d + (text ? 8 + tall : 0), cy = beside ? h / 2 : d / 2;
      const who = names.filter(Boolean), said = who.length ? `${who.join(", ")}${more ? ` and ${more} more` : ""}` : `${n + more} people`;
      const row = b.say(b.box("faces", "", 0, cy - d / 2, W, d, { fill: NONE }), { role: "img", label: said });
      names.forEach((name, k) => face(b, `face${k + 1}`, "faces", k * step + d / 2, cy, d, { who: name, ring: "paper", most: 2 * (step - d / 2) - 2, quiet: true }));
      if (more) {
        const pill = b.say(b.box("more", "faces", n * step, cy - d / 2, mw, d, { fill: "edge", stroke: "paper", line: 2, corners: "corner-round" }), { role: "none" });
        const pw = Math.min(mw, b.wide(plus, as)), th = b.tall(plus, as, pw);
        b.say(b.words("more-text", "more", plus, n * step + (mw - pw) / 2, cy - th / 2, pw, as, b.on("edge", 4.5, "ink", "text")), { role: "none" });
        pill.look.width = mw;
      }
      if (text) b.say(b.words("text", "", text, beside ? W + gap : 0, beside ? (h - tall) / 2 : d + 8, room, "words-label", "text"), { role: "none" });
      void row;
      b.finish(h);
    },
  },
  {
    id: "table", kin: "Content", group: "Elements", name: "Table", about: "Rows and columns under a header. Long words wrap.", icon: "column", width: 342,
    props: [words("title", "Title", { hint: "None" }), { id: "rows", name: "Rows", type: "long", hint: "A row on each line, with | between cells. The first line is the header" }],
    start: { title: "Watering", rows: "Plant | Water | Light\nFern | Weekly | Shade\nBasil | Every day | Full sun\nAloe vera | Monthly | Bright" },
    states: [{ name: "Normal" }, { name: "Numbers", props: { title: "Orders", rows: "Order | Date | Items | Total\n#1042 | 12 Dec | 3 | ₦18,500\n#1043 | 14 Dec | 1 | ₦4,200\n#1044 | 15 Dec | 6 | ₦32,750" } }],
    build(b, p) {
      const title = t(p, "title"), lines = String(p.rows ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 8);
      const cols = clamp(Math.max(1, ...lines.map((l) => l.split("|").length)), 1, 4), grid = lines.map((l) => Array.from({ length: cols }, (_, c) => (l.split("|")[c] ?? "").trim()));
      b.reads(title, ...grid.flat());
      const head = "words-label", cell = "words-body-small", px = 12, py = 10, inset = b.clean ? 0 : 4, W = b.w - inset * 2;
      // Columns as wide as their words, shared out to fit.
      // Each column gets room for its longest word first, then for whole cells, as far as the width goes.
      const span = (c: number, f: (s: string, as: string) => number) => Math.max(...grid.map((r, i) => f(r[c], i ? cell : head))) + px * 2;
      const nat = Array.from({ length: cols }, (_, c) => span(c, (s, as) => b.wide(s, as))), need = Array.from({ length: cols }, (_, c) => Math.min(nat[c], span(c, (s, as) => Math.max(0, ...s.split(/\s+/).map((x) => b.wide(x, as))))));
      const needed = need.reduce((a, x) => a + x, 0), extra = nat.reduce((a, x, c) => a + x - need[c], 0);
      const wide = needed >= W ? need.map((x) => (W * x) / needed) : need.map((x, c) => x + (extra ? Math.min(1, (W - needed) / extra) * (nat[c] - x) : 0));
      const rest = W - wide.reduce((a, x) => a + x, 0);
      for (let c = 0; c < cols; c++) wide[c] += rest / cols;
      const left = wide.map((_, c) => inset + wide.slice(0, c).reduce((a, x) => a + x, 0));
      const numeric = Array.from({ length: cols }, (_, c) => grid.length > 1 && grid.slice(1).every((r) => !r[c] || /^[-+#₦$€£]?\s?[\d.,:%\s]+[a-z%]{0,2}$/i.test(r[c])));
      let y = 0;
      if (title) y = b.say(b.words("title", "", title, 0, 0, b.w, "words-h6", "ink"), { role: "none" }).look.height + 10;
      const top = y, body = b.sheet("body", "", 0, top, b.w, 100, "low", { corners: "corner-2" });
      b.say(body, { role: "table", label: title || "Table" });
      const band = b.clean ? "card-fill" : "soft", headInk = onAll(b, [band], 4.5, b.clean ? "quiet" : "ink", "text", "ink"), ink = b.on("card-fill", 4.5, "text", "ink");
      y += inset;
      grid.forEach((r, i) => {
        const as = i ? cell : head, h = Math.max(i ? 40 : 36, Math.max(...r.map((s, c) => (s ? b.tall(s, as, wide[c] - px * 2) : 0))) + py * 2);
        const row = b.say(i || b.clean ? b.box(`row${i + 1}`, "body", inset, y, W, h, { fill: NONE }) : b.box(`row${i + 1}`, "body", inset, y, W, h, { fill: band, corners: "corner-1" }), { role: "none" });
        r.forEach((s, c) => {
          if (!s) return;
          const tall = b.tall(s, as, wide[c] - px * 2);
          b.say(b.words(`cell${i + 1}-${c + 1}`, row.id.slice(b.top.id.length + 1), s, left[c] + px, y + (i ? py : (h - tall) / 2), wide[c] - px * 2, as, i ? ink : headInk, numeric[c] ? "right" : "left"), { role: "none" });
        });
        y += h;
        if (i < grid.length - 1 && (i || b.clean)) b.say(b.box(`line${i + 1}`, "body", inset + (i ? px : 0), y - 0.5, W - (i ? px * 2 : 0), i ? 1 : b.clean ? 1.5 : 1, { fill: i ? "edge" : "edge-strong" }), { role: "none" });
      });
      if (!grid.length) y += 44;
      y += inset;
      body.look.height = y - top; body.look.y = top + (y - top) / 2;
      b.finish(y);
    },
  },
  {
    id: "accordion", kin: "Content", group: "Elements", name: "Accordion", about: "Questions that open one at a time to show their answers.", icon: "fold", width: 342,
    props: [
      pick("count", "How many", upTo(2, 5)), pick("at", "Starts open", [["0", "None"], ...upTo(1, 5)]),
      ...each(5, (i, when) => [words(`t${i}`, "Question", { under: `Item ${i}`, when }), { id: `a${i}`, name: "Answer", type: "long", when } as Prop]),
    ],
    start: {
      count: "3", at: "1",
      t1: "How often should I water?", a1: "Most plants like a drink once a week. Feel the soil first, and water only when the top is dry.",
      t2: "Can I pay on delivery?", a2: "Yes. Pay with a card, a bank transfer or cash when your plants arrive.",
      t3: "Where do you deliver?", a3: "Lagos, Abuja and Port Harcourt, in two to four days.",
      t4: "What if a plant dies?", a4: "Tell us in the first month and we send a new one.", t5: "Can I change my order?", a5: "Until it is packed, yes.",
    },
    sets: [["open", "The one open, from 1. 0 closes them all"]],
    states: [{ name: "First open", set: { open: 1 }, props: { at: "1" } }, { name: "All closed", set: { open: 0 }, props: { at: "0" } }, { name: "Second open", set: { open: 2 }, props: { at: "2" } }],
    build(b, p) {
      const n = clamp(Number(p.count) || 3, 2, 5), at = clamp(Number(p.at) || 0, 0, n), qs = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`)), ans = Array.from({ length: n }, (_, k) => t(p, `a${k + 1}`));
      b.reads(...qs, ...ans);
      b.input("open", at);
      const pad = b.clean ? 4 : 16, size = 20, room = Math.max(40, b.w - pad * 2 - size - 12), gap = b.clean ? 0 : 8, cards = !b.clean;
      const hh = qs.map((q) => Math.max(56, (q ? b.tall(q, "words-button", room) : 0) + 28)), ah = ans.map((a) => (a ? b.tall(a, "words-body-small", b.w - pad * 2) + 16 : 0));
      const top = (v: number, i: number) => Array.from({ length: i }, (_, k) => hh[k] + gap + (v === k + 1 ? ah[k] : 0)).reduce((a, x) => a + x, 0);
      const backs = cards ? ["card-fill", "paper"] : ["paper", "soft"], ink = onAll(b, backs, 4.5, "ink", "text"), quiet = onAll(b, backs, 4.5, "quiet", "text", "ink"), sign = onAll(b, backs, 3, "quiet", "text", "ink");
      const edge: Paint = b.fun ? { stroke: "ink", line: 2 } : {}, shadow = b.soft ? b.shadow("low") : b.fun ? { x: 0, y: 3, blur: 0, color: b.color("ink").slice(0, 7) } : undefined;
      for (let k = 0; k < n; k++) {
        const i = k + 1, y = top(at, k), q = qs[k], a = ans[k];
        const item = b.say(b.box(`item${i}`, "", 0, y, b.w, hh[k], { fill: NONE }), { role: "none" });
        shifts(b, item, "open", n, at, (v) => top(v, k));
        if (cards) {
          b.say(b.box(`card${i}`, `item${i}`, 0, y, b.w, hh[k], { fill: "card-fill", corners: "corner-2", shadow, ...edge }), { role: "none" });
          const full = b.say(b.box(`full${i}`, `item${i}`, 0, y, b.w, hh[k] + ah[k], { fill: "card-fill", corners: "corner-2", shadow, ...edge }), { role: "none" });
          b.rest(full, { opacity: 0, duration: 0.2 });
          b.when(full, "open", i, "open", { duration: 0.2 });
        }
        const head = b.box(`head${i}`, `item${i}`, 0, y, b.w, hh[k], { fill: NONE, corners: cards ? "corner-2" : "corner-1" });
        b.say(head, { role: "button", label: q || `Question ${i}`, checked: b.id("open"), is: i });
        opener(b, head, "open", i, n);
        if (q) b.say(b.words(`q${i}`, `head${i}`, q, pad, y + (hh[k] - b.tall(q, "words-button", room)) / 2, room, "words-button", ink), { role: "none" });
        const chev = b.say(b.icon(`chevron${i}`, `head${i}`, "chevron-down", b.w - pad - size / 2, y + hh[k] / 2, size, sign), { role: "none" });
        b.rest(chev, { duration: 0.25 });
        b.when(chev, "open", i, "open", { rotation: 180, duration: 0.25, ease: ease(b) });
        if (a) {
          const said = b.say(b.words(`a${i}`, `item${i}`, a, pad, y + hh[k] - 8, b.w - pad * 2, "words-body-small", quiet), { role: "none" });
          b.rest(said, { opacity: 0, y: -6, duration: 0.15 });
          b.when(said, "open", i, "open", { duration: 0.25 });
        }
        if (!cards && k < n - 1) {
          const ln = b.say(b.box(`line${i}`, `item${i}`, 0, y + hh[k] + (at === i ? ah[k] : 0) - 0.5, b.w, 1, { fill: "edge" }), { role: "none" });
          shifts(b, ln, "open", n, at, (v) => (v === i ? ah[k] : 0));
        }
      }
      // Room for the longest answer, so opening any of them never spills onto what is below.
      b.finish(Math.max(...Array.from({ length: n + 1 }, (_, v) => top(v, n))) - gap);
    },
  },
  {
    id: "carousel", kin: "Content", group: "Elements", name: "Carousel", about: "Cards that slide one after another: swipe them, or use the arrows.", icon: "spreadX", width: 342,
    props: [
      pick("count", "How many", upTo(2, 5)), pick("at", "Starts on", upTo(1, 5)), turn("arrows", "Shows arrows"),
      ...each(5, (i, when) => [words(`t${i}`, "Title", { under: `Card ${i}`, when }), words(`w${i}`, "Words", { when }), icon({ id: `i${i}`, when }), { id: `p${i}`, name: "Picture", type: "picture", when } as Prop]),
    ],
    start: {
      count: "3", at: "1", arrows: true,
      t1: "Bright corners", w1: "Ferns and calatheas for rooms with soft light.", i1: "sun", t2: "Easy to keep", w2: "Snake plants and aloe forgive a missed week.", i2: "leaf",
      t3: "Fresh herbs", w3: "Basil, mint and scent leaf for the kitchen.", i3: "heart", t4: "Gifts", w4: "A plant in a pot, at their door tomorrow.", i4: "gift", t5: "Delivery", w5: "Free in Lagos on orders over ₦20,000.", i5: "truck",
    },
    sets: [["value", "The card it shows, from 1"]],
    states: [{ name: "First", set: { value: 1 } }, { name: "Second", set: { value: 2 } }, { name: "Last", set: { value: 3 } }],
    build(b, p) {
      const n = clamp(Number(p.count) || 3, 2, 5), arrows = on(p, "arrows"), pad = 16, w = b.w - pad * 2, art = Math.round(Math.min(150, b.w * 0.42));
      const titles = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`)), says = Array.from({ length: n }, (_, k) => t(p, `w${k + 1}`));
      b.reads(...titles, ...says);
      const value = b.input("value", clamp(Number(p.at) || 1, 1, n)), inner = Math.max(0, b.num("card-corners") - (b.fun ? 6 : pad / 2));
      const tall = (k: number) => pad + art + pad + (titles[k] ? b.tall(titles[k], "words-h5", w) + (says[k] ? 4 : 0) : 0) + (says[k] ? b.tall(says[k], "words-body-small", w) : 0) + pad;
      const ch = Math.max(...titles.map((_, k) => tall(k)));
      for (let k = 0; k < n; k++) {
        const i = k + 1, card = b.sheet(`card${i}`, "", 0, 0, b.w, ch, "low"), pic = t(p, `p${i}`), sign = t(p, `i${i}`) || "leaf";
        b.say(card, { role: "group", label: `${titles[k] || `Card ${i}`}, ${i} of ${n}` });
        if (pic && b.doc.assets?.[pic]) b.say(b.part("image", `picture${i}`, `card${i}`, pad, pad, w, art, { corners: inner }, { look: { image: pic, fit: "cover" } as never }), { role: "none" });
        else { b.say(b.box(`art${i}`, `card${i}`, pad, pad, w, art, { fill: "soft", corners: inner }), { role: "none" }); b.say(b.icon(`sign${i}`, `art${i}`, sign, b.w / 2, pad + art / 2, Math.min(56, art * 0.4), b.on("soft", 3, "main", "link", "ink"), "accent"), { role: "none" }); }
        let y = pad + art + pad;
        if (titles[k]) y += b.say(b.words(`title${i}`, `card${i}`, titles[k], pad, y, w, "words-h5", "ink"), { role: "none" }).look.height + 4;
        if (says[k]) b.say(b.words(`text${i}`, `card${i}`, says[k], pad, y, w, "words-body-small", "quiet"), { role: "none" });
        // Waiting on the right, showing, then gone to the left.
        b.rest(card, { opacity: 0, x: 40, duration: 0.3, ease: "out" });
        b.when(card, "value", i, "here", { duration: 0.35, ease: "out" });
        for (let v = i + 1; v <= n; v++) b.when(card, "value", v, "gone", { opacity: 0, x: -40, duration: 0.3, ease: "out" });
        // Only the card showing can be swiped: the next one comes in from the side it is swiped towards.
        const [on, back] = b.flip ? ["right", "left"] as const : ["left", "right"] as const;
        if (i < n) b.rule(card, { when: { swipe: on }, then: [b.set("value", i + 1), { emit: "changed" }, { feel: "tick" }] });
        if (i > 1) b.rule(card, { when: { swipe: back }, then: [b.set("value", i - 1), { emit: "changed" }, { feel: "tick" }] });
      }
      const cy = ch + 16 + 22, aw = 44;
      if (arrows) for (const [name, forward] of [["previous", false], ["next", true]] as const) {
        const x = forward ? b.w - aw : 0, c = b.button("second"), hit = b.box(name, "", x, cy - 22, aw, aw, { ...c.body, corners: "corner-round" });
        b.say(hit, { role: "button", label: forward ? "Next card" : "Previous card" });
        b.hover(hit, { fill: c.over });
        for (let k = forward ? 1 : 2; k <= (forward ? n - 1 : n); k++) b.rule(hit, { when: { press: true }, if: [{ input: value, is: k }], then: [b.set("value", forward ? k + 1 : k - 1), { emit: "changed" }, { feel: "tick" }] });
        b.when(hit, "value", forward ? n : 1, "end", { opacity: 0.4, duration: 0.15 });
        b.say(b.icon(`${name}-icon`, name, arrow(b, forward), x + aw / 2, cy, 20, c.text), { role: "none" });
      }
      const ds = 8, dg = 10, from = (b.w - (n * ds + (n - 1) * dg)) / 2;
      for (let i = 1; i <= n; i++) {
        const dot = b.say(b.box(`dot${i}`, "", from + (i - 1) * (ds + dg), cy - ds / 2, ds, ds, { fill: "edge-strong", corners: "corner-round" }), { role: "none" });
        b.rest(dot, { duration: 0.2 });
        b.when(dot, "value", i, "here", { fill: b.fun ? "ink" : "main", scale: 1.35, duration: 0.2, ease: ease(b) });
      }
      b.finish(cy + 22);
    },
  },
  {
    id: "gallery", kin: "Content", group: "Elements", name: "Gallery", about: "A grid of pictures, with how many there are. Press one to open it.", icon: "image", width: 342,
    props: [
      words("title", "Title", { hint: "None" }), words("note", "How many", { hint: "24 photos" }), pick("count", "Places", [["4", "4"], ["6", "6"], ["9", "9"]]), words("more", "More not shown", { hint: "0" }),
      ...Array.from({ length: 9 }, (_, k): Prop => ({ id: `p${k + 1}`, name: "Picture", type: "picture", under: k ? undefined : "Pictures", when: (p) => Number(p.count) > k })),
    ],
    start: { title: "Garden photos", note: "24 photos", count: "6", more: "18" },
    sets: [["value", "The picture pressed last, from 1"]],
    states: [{ name: "Six" }, { name: "Four", props: { count: "4", more: "0" } }, { name: "Nine", props: { count: "9", more: "15" } }],
    build(b, p) {
      const n = [4, 6, 9].includes(Number(p.count)) ? Number(p.count) : 6, cols = n === 4 ? 2 : 3, gap = 8, tile = (b.w - gap * (cols - 1)) / cols, title = t(p, "title"), note = t(p, "note"), more = clamp(Number(t(p, "more")) || 0, 0, 9999);
      b.reads(title, note);
      b.input("value", 0);
      let y = 0;
      if (title || note) {
        const nw = note ? Math.min(b.w * 0.45, b.wide(note, "words-label")) : 0, side = title && note && b.wide(title, "words-h6") + 12 + nw <= b.w, tw = side ? b.w - nw - 12 : b.w;
        const a = title ? b.tall(title, "words-h6", tw) : 0, c = note ? b.tall(note, "words-label", side ? nw : b.w) : 0;
        if (title) b.say(b.words("title", "", title, 0, side ? Math.max(0, (c - a) / 2) : 0, tw, "words-h6", "ink"), { role: "none" });
        if (note) b.say(b.words("note", "", note, side ? b.w - nw : 0, side ? Math.max(0, (a - c) / 2) : a + (a ? 2 : 0), side ? nw : b.w, "words-label", "quiet", side ? "right" : "left"), { role: "none" });
        y = (side ? Math.max(a, c) : a + c + (a && c ? 2 : 0)) + 12;
      }
      const corners = b.clean ? "corner-1" : "corner-2", edge: Paint = b.fun ? { stroke: "ink", line: 2 } : {}, total = n + more;
      for (let k = 0; k < n; k++) {
        const i = k + 1, x = (k % cols) * (tile + gap), ty = y + Math.floor(k / cols) * (tile + gap), pic = t(p, `p${i}`), [fill, ink] = TINTS[k % 5], last = more && i === n;
        const hit = b.box(`tile${i}`, "", x, ty, tile, tile, { fill, corners, ...edge });
        b.say(hit, { role: "button", label: last ? `${more} more pictures` : `Picture ${i} of ${total}` });
        b.press(hit, b.set("value", i), { emit: "pressed" });
        b.hover(hit, { opacity: 0.85 });
        if (pic && b.doc.assets?.[pic]) b.say(b.part("image", `picture${i}`, `tile${i}`, x, ty, tile, tile, { corners }, { look: { image: pic, fit: "cover" } as never }), { role: "none" });
        else b.say(b.icon(`sign${i}`, `tile${i}`, "photo", x + tile / 2, ty + tile / 2, Math.round(tile * 0.3), ink), { role: "none" });
        if (last) {
          const cover = b.say(b.box("more", `tile${i}`, x, ty, tile, tile, { fill: "main", corners, opacity: 0.94, ...edge }), { role: "none" }), plus = `+${more}`;
          const as = ["words-h3", "words-h5", "words-label"].find((s) => b.wide(plus, s) <= tile - 12) ?? "words-label", th = b.tall(plus, as, tile - 8);
          b.say(b.words("more-text", "more", plus, x + 4, ty + (tile - th) / 2, tile - 8, as, b.on("main", 4.5, "onMain", "button-text", "paper", "ink"), "center"), { role: "none" });
          void cover;
        }
      }
      b.finish(y + Math.ceil(n / cols) * (tile + gap) - gap);
    },
  },
  {
    id: "quote", kin: "Content", group: "Elements", name: "Quote", about: "Something someone said, set large, with who said it.", icon: "post", width: 342,
    props: [{ id: "text", name: "Words", type: "long" }, words("label", "Who said it"), words("note", "Who they are", { hint: "None" }), turn("face", "Shows their first letters")],
    start: { text: "My fern came back to life in two weeks. Now I know what it needs.", label: "Ngozi Eze", note: "Plant lover, Lagos", face: true },
    states: [{ name: "Normal" }, { name: "No face", props: { face: false } }],
    build(b, p) {
      const text = t(p, "text"), who = t(p, "label"), note = t(p, "note"), showFace = on(p, "face") && !!who, pad = b.clean ? 0 : 20, bar = b.clean ? 20 : 0, x = pad + bar, w = b.w - x - pad;
      b.reads(text, who, note);
      const back = b.soft ? "soft" : b.fun ? "card-fill" : "paper", ink = b.on(back, 4.5, "ink", "text"), quiet = b.on(back, 4.5, "quiet", "text", "ink");
      const body = b.soft ? b.box("body", "", 0, 0, b.w, 100, { fill: "soft", corners: "card-corners" }) : b.fun ? b.sheet("body", "", 0, 0, b.w, 100, "middle") : b.box("body", "", 0, 0, b.w, 100, { fill: NONE });
      b.say(body, { role: "none" });
      let y = pad;
      if (!b.clean) {
        const s = 40, mark = b.fun ? b.say(b.oval("mark", "body", x + s / 2, y + s / 2, s, s, { fill: "accent", stroke: "ink", line: 2 }), { role: "none" }) : null;
        b.say(b.icon("sign", mark ? "mark" : "body", "quote-open", x + s / 2, y + s / 2, mark ? 22 : 32, mark ? b.on("accent", 3, "onAccent", "ink", "black") : b.on(back, 3, "main", "link", "ink")), { role: "none" });
        y += s + 10;
      }
      if (text) y += b.say(b.words("text", "body", text, x, y, w, "words-h5", ink), { role: "none" }).look.height;
      if (who || note) {
        y += text ? 16 : 0;
        const d = 40, left = showFace ? d + 12 : 0, room = Math.max(40, w - left), a = who ? b.tall(who, "words-label", room) : 0, c = note ? b.tall(note, "words-body-small", room) + (a ? 2 : 0) : 0, h = Math.max(showFace ? d : 0, a + c);
        if (showFace) face(b, "face", "body", x + d / 2, y + h / 2, d, { who });
        if (who) b.say(b.words("who", "body", who, x + left, y + (h - a - c) / 2, room, "words-label", ink), { role: "none" });
        if (note) b.say(b.words("note", "body", note, x + left, y + (h - a - c) / 2 + a + (a ? 2 : 0), room, "words-body-small", quiet), { role: "none" });
        y += h;
      }
      const h = Math.max(b.clean ? 24 : 64, y + pad);
      body.look.height = h; body.look.y = h / 2;
      if (b.clean) b.say(b.box("bar", "body", 0, 0, 4, h, { fill: "main", corners: "corner-round" }), { role: "none" });
      b.finish(h);
    },
  },
  {
    id: "tag", kin: "Content", group: "Elements", name: "Tag", about: "A small coloured label for a kind of thing or how it is. Not for pressing.", icon: "named", width: 120,
    props: [words("text", "Says"), pick("kind", "Colour", [["blue", "Blue"], ["green", "Green"], ["orange", "Orange"], ["red", "Red"], ["teal", "Teal"], ["grey", "Grey"]]), icon(), turn("dot", "Shows a dot"), turn("strong", "Solid colour")],
    start: { text: "Indoor", kind: "green", icon: "", dot: false, strong: false },
    states: [{ name: "Green" }, { name: "Blue with a dot", props: { kind: "blue", dot: true, text: "In stock" } }, { name: "With an icon", props: { kind: "orange", icon: "sun", text: "Full sun" } }, { name: "Solid", props: { kind: "red", strong: true, text: "Sold out" } }, { name: "Grey", props: { kind: "grey", text: "Draft" } }],
    build(b, p) {
      const text = t(p, "text"), [soft, softInk, pal] = COLOURS[t(p, "kind")] ?? COLOURS.green, strong = on(p, "strong"), sign = t(p, "icon"), dot = on(p, "dot") && !sign, as = "words-label";
      b.reads(text);
      const fill = strong ? b.on("#FFFFFF", 4.5, `${pal}-600`, `${pal}-700`, `${pal}-800`) : soft, ink = strong ? b.on(fill, 4.5, "white", "black") : b.on(fill, 4.5, softInk, "ink", "text");
      const px = 10, size = sign ? 16 : dot ? 8 : 0, gap = size && text ? 6 : 0, aside = size + gap;
      hug(b, p, Math.max(24, px * 2 + aside + b.wide(text, as)));
      b.w = Math.max(b.w, size ? px * 2 + size : 24);
      const room = Math.max(8, b.w - px * 2 - aside), tall = text ? b.tall(text, as, room) : line(b, as), h = Math.max(24, tall + 6);
      const pill = b.box("pill", "", 0, 0, b.w, h, { fill, corners: b.soft ? (h > 40 ? "corner-2" : "corner-round") : "corner-1", ...(b.fun && { stroke: "ink", line: 1.5 }) });
      b.say(pill, { role: "status", label: text || "Tag" });
      const mid = text ? 3 + line(b, as) / 2 : h / 2, wide = text ? Math.min(room, b.wide(text, as)) : 0, from = text ? px : (b.w - size) / 2;
      if (sign) b.say(b.icon("icon", "pill", sign, from + size / 2, mid, size, ink), { role: "none" });
      if (dot) b.say(b.oval("dot", "pill", from + size / 2, mid, size, size, { fill: strong ? ink : b.on(fill, 3, `${pal}-500`, `${pal}-600`, `${pal}-700`, softInk) }), { role: "none" });
      if (text) b.say(b.words("text", "pill", text, from + aside, (h - tall) / 2, wide, as, ink), { role: "none" });
      b.finish(h);
    },
  },
  {
    id: "timeline", kin: "Content", group: "Elements", name: "Timeline", about: "Events down a line, with when each one happened. The ones done are ticked.", icon: "timeline", width: 342,
    props: [
      pick("count", "How many", upTo(2, 5)), pick("at", "Happening now", [["0", "None"], ...upTo(1, 5)]),
      ...each(5, (i, when) => [words(`t${i}`, "Says", { under: `Event ${i}`, when }), words(`w${i}`, "Words", { hint: "None", when }), words(`n${i}`, "When", { hint: "09:30", when })]),
    ],
    start: {
      count: "4", at: "3", t1: "Order placed", w1: "We have your order", n1: "09:12", t2: "Packed", w2: "Two plants and a pot", n2: "11:40",
      t3: "On the way", w3: "Tunde is bringing it", n3: "14:05", t4: "Delivered", w4: "", n4: "16:30", t5: "Rated", w5: "", n5: "",
    },
    sets: [["value", "The one happening now, from 1. Those before it are done"]],
    states: [{ name: "Third now", set: { value: 3 } }, { name: "First now", set: { value: 1 } }, { name: "All done", set: { value: 6 } }],
    build(b, p) {
      const n = clamp(Number(p.count) || 4, 2, 5), titles = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`)), says = Array.from({ length: n }, (_, k) => t(p, `w${k + 1}`)), whens = Array.from({ length: n }, (_, k) => t(p, `n${k + 1}`));
      b.reads(...titles, ...says);
      const value = b.input("value", clamp(Number(p.at) || 0, 0, 6)), tc = "words-label";
      const tw = whens.some(Boolean) ? Math.min(Math.round(b.w * 0.24), Math.max(...whens.map((s) => b.wide(s, tc)))) : 0, ds = 20, dx = tw + (tw ? 12 : 0) + ds / 2, left = dx + ds / 2 + 14, room = Math.max(40, b.w - left);
      const first = line(b, "words-button"), gapY = 20, future = "paper", now = b.fun ? "ink" : "main";
      const quiet = b.on("paper", 4.5, "quiet", "text", "ink"), onNow = b.on(now, 4.5, "onMain", "paper", "white", "black");
      let y = 0;
      const tops: number[] = [];
      for (let k = 0; k < n; k++) {
        const a = titles[k] ? b.tall(titles[k], "words-button", room) : first, c = says[k] ? b.tall(says[k], "words-body-small", room) + 2 : 0, wh = whens[k] ? b.tall(whens[k], tc, tw) : 0;
        tops.push(y);
        y += Math.max(a + c, wh, ds) + (k < n - 1 ? gapY : 0);
      }
      tops.push(y + gapY);
      for (let k = 0; k < n; k++) {
        const i = k + 1, y0 = tops[k], cy = y0 + first / 2;
        if (k < n - 1) {
          const ln = b.say(b.box(`line${i}`, "", dx - 1, cy + ds / 2 + 4, 2, tops[k + 1] - y0 - ds - 8, { fill: "edge-strong", corners: "corner-round" }), { role: "none" });
          for (let v = i + 1; v <= 6; v++) b.when(ln, "value", v, "done", { fill: now, duration: 0.2 });
        }
        const said = [titles[k], says[k], whens[k]].filter(Boolean).join(", ");
        const dot = b.oval(`dot${i}`, "", dx, cy, ds, ds, { fill: future, stroke: b.fun ? "ink" : "edge-strong", line: 2 });
        b.say(dot, { role: "img", label: said || `Event ${i}`, checked: value, is: i });
        const ring = b.say(b.oval(`ring${i}`, `dot${i}`, dx, cy, ds + 10, ds + 10, { fill: "main", opacity: 0.18 }), { role: "none" });
        b.rest(ring, { opacity: 0, scale: 0.6, duration: 0.2 });
        b.when(ring, "value", i, "now", { duration: 0.3, ease: ease(b) });
        const core = b.say(b.oval(`core${i}`, `dot${i}`, dx, cy, 8, 8, { fill: now }), { role: "none" });
        b.rest(core, { opacity: 0, scale: 0.3, duration: 0.15 });
        b.when(core, "value", i, "now", { duration: 0.25, ease: ease(b) });
        b.when(dot, "value", i, "now", { stroke: now, duration: 0.2 });
        const tick = b.say(b.icon(`tick${i}`, `dot${i}`, "check", dx, cy, 14, onNow, onNow, "line"), { role: "none" });
        b.rest(tick, { opacity: 0, scale: 0.4, duration: 0.12 });
        for (let v = i + 1; v <= 6; v++) {
          b.when(dot, "value", v, "done", { fill: now, stroke: now, duration: 0.2 });
          b.when(tick, "value", v, "done", { duration: 0.3, ease: "back" });
        }
        if (whens[k]) b.say(b.words(`when${i}`, "", whens[k], 0, y0 + (first - line(b, tc)) / 2, tw, tc, quiet, "right"), { role: "none" });
        const a = titles[k] ? b.tall(titles[k], "words-button", room) : 0;
        if (titles[k]) b.say(b.words(`title${i}`, "", titles[k], left, y0, room, "words-button", "ink"), { role: "none" });
        if (says[k]) b.say(b.words(`text${i}`, "", says[k], left, y0 + (a || first) + 2, room, "words-body-small", quiet), { role: "none" });
      }
      b.finish(y);
    },
  },
  {
    id: "big-number", kin: "Content", group: "Elements", name: "Big number", about: "One figure that matters, what it is, and how much it changed.", icon: "ruler", width: 300,
    props: [
      words("label", "What it is"), words("title", "Figure"), words("change", "Change", { hint: "12%" }), pick("way", "It went", [["up", "Up"], ["down", "Down"], ["same", "Nowhere"]]),
      turn("upIsBad", "Up is bad news", { hint: "For costs or waiting times" }), words("note", "Compared with", { hint: "None" }), turn("card", "On a card"),
    ],
    start: { label: "Saved this month", title: "₦245,800", change: "12%", way: "up", upIsBad: false, note: "more than last month", card: true },
    states: [{ name: "Going up" }, { name: "Going down", props: { way: "down", change: "4%", note: "less than last month" } }, { name: "Up is bad", props: { label: "Money spent", title: "₦82,300", upIsBad: true } }, { name: "Plain", props: { card: false } }],
    build(b, p) {
      const label = t(p, "label"), fig = t(p, "title"), change = t(p, "change"), way = t(p, "way") || "up", note = t(p, "note"), card = on(p, "card"), pad = card ? 20 : 0, w = b.w - pad * 2;
      b.reads(label, fig, note);
      const good = way === "same" ? null : (way === "up") !== on(p, "upIsBad"), chip = good === null ? "edge" : good ? "good" : "bad", chipInk = b.on(chip, 4.5, good === null ? "text" : good ? "good-text" : "bad-text", "ink");
      const back = card ? "card-fill" : "paper", body = card ? b.sheet("body", "", 0, 0, b.w, 100, "low") : b.box("body", "", 0, 0, b.w, 100, { fill: NONE });
      b.say(body, { role: "none" });
      let y = pad;
      if (label) y += b.say(b.words("label", "body", label, pad, y, w, "words-label", b.on(back, 4.5, "quiet", "text", "ink")), { role: "none" }).look.height + 4;
      // A figure stays whole: smaller letters before it breaks in two.
      const big = ["words-h1", "words-h2", "words-h3"].find((as) => Math.max(...fig.split(/\s+/).map((x) => b.wide(x, as))) <= w) ?? "words-h3";
      if (fig) y += b.say(b.words("figure", "body", fig, pad, y, w, big, "ink"), { role: "none" }).look.height;
      if (change || note) {
        y += 10;
        const as = "words-label", size = 16, px = 8, cw = change ? Math.min(w, px * 2 + size + 10 + b.wide(change, as)) : 0, ct = change ? b.tall(change, as, cw - px * 2 - size - 6) : 0, chh = change ? Math.max(28, ct + 8) : 0;
        const side = !!change && !!note && cw + 8 + Math.min(b.wide(note, "words-body-small"), 80) <= w, room = side ? w - cw - 8 : w, nt = note ? b.tall(note, "words-body-small", room) : 0;
        if (change) {
          const pill = b.box("change", "body", pad, y, cw, chh, { fill: chip, corners: "corner-round", ...(b.fun && { stroke: "ink", line: 1.5 }) });
          b.say(pill, { role: "img", label: `${way === "up" ? "Up" : way === "down" ? "Down" : "No change"} ${change}${good === null ? "" : good ? ", good" : ", not good"}` });
          b.say(b.icon("way", "change", way === "up" ? "arrow-up" : way === "down" ? "arrow-down" : "minus", pad + px + size / 2, y + chh / 2, size, chipInk), { role: "none" });
          b.say(b.words("change-text", "change", change, pad + px + size + 4, y + (chh - ct) / 2, cw - px * 2 - size - 4, as, chipInk), { role: "none" });
        }
        if (note) b.say(b.words("note", "body", note, side ? pad + cw + 8 : pad, side ? y + Math.max(0, (chh - nt) / 2) : y + chh + (change ? 6 : 0), room, "words-body-small", b.on(back, 4.5, "quiet", "text", "ink")), { role: "none" });
        y += side ? Math.max(chh, nt) : chh + (note ? (change ? 6 : 0) + nt : 0);
      }
      const h = Math.max(card ? 64 : 24, y + pad);
      body.look.height = h; body.look.y = h / 2;
      b.finish(h);
    },
  },
  {
    id: "price-card", kin: "Content", group: "Elements", name: "Price card", about: "A plan, what it costs, what comes with it, and a button to choose it.", icon: "card", width: 320,
    props: [
      words("title", "Plan"), words("badge", "Badge", { hint: "None" }), words("text", "Words", { hint: "None" }), words("price", "Price"), words("per", "For each", { hint: "a month" }),
      pick("count", "How many things", upTo(1, 5)), ...each(5, (i, when) => [words(`t${i}`, "Comes with", { under: `Thing ${i}`, when })]),
      words("button", "Button"), turn("best", "Stands out"),
    ],
    start: { title: "Grow", badge: "Most liked", text: "For a home full of plants", price: "₦4,500", per: "a month", count: "4", t1: "Up to 30 plants", t2: "Reminders to water", t3: "Ask a plant doctor", t4: "Free delivery in Lagos", t5: "First look at sales", button: "Choose Grow", best: false },
    states: [{ name: "Normal" }, { name: "Stands out", props: { best: true } }, { name: "Pointed at", set: { "~hover": true } }],
    build(b, p) {
      const pad = 20, w = b.w - pad * 2, title = t(p, "title"), badge = t(p, "badge"), text = t(p, "text"), price = t(p, "price"), per = t(p, "per"), say = t(p, "button"), best = on(p, "best"), n = clamp(Number(p.count) || 4, 1, 5);
      const things = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`));
      b.reads(title, text, ...things);
      const body = b.sheet("body", "", 0, 0, b.w, 100, best ? "high" : "middle", best ? { stroke: b.fun ? "ink" : "main", line: 2 } : {});
      b.say(body, { role: "none" });
      let y = pad;
      // The badge sits beside the name when there is room, else above it.
      const bas = "words-caption", bw = badge ? Math.min(w, b.wide(badge, bas) + 20) : 0, bt = badge ? b.tall(badge, bas, bw - 20) : 0, bh = badge ? Math.max(24, bt + 6) : 0;
      const beside = !!badge && !!title && b.wide(title, "words-h6") + 10 + bw <= w, tw = beside ? w - bw - 10 : w, th = title ? b.tall(title, "words-h6", tw) : 0;
      if (badge) {
        const bx = beside ? b.w - pad - bw : pad, by = beside ? y + Math.max(0, (th - bh) / 2) : y, fill = best ? "main" : "soft", ink = best ? b.on("main", 4.5, "onMain", "button-text", "paper", "ink") : b.on("soft", 4.5, "link", "ink");
        b.say(b.box("badge", "body", bx, by, bw, bh, { fill, corners: "corner-round" }), { role: "none" });
        b.say(b.words("badge-text", "badge", badge, bx + 10, by + (bh - bt) / 2, bw - 20, bas, ink, "center"), { role: "none" });
        if (!beside) y += bh + 10;
      }
      if (title) b.say(b.words("title", "body", title, pad, beside ? y + Math.max(0, (bh - th) / 2) : y, tw, "words-h6", "ink"), { role: "none" });
      y += Math.max(th, beside ? bh : 0);
      const quiet = b.on("card-fill", 4.5, "quiet", "text", "ink");
      if (text) y += 4 + b.say(b.words("text", "body", text, pad, y + 4, w, "words-body-small", quiet), { role: "none" }).look.height;
      if (price || per) {
        y += 14;
        const pw = price ? Math.min(w, b.wide(price, "words-h2") + 2) : 0, side = !!price && !!per && pw + 8 + b.wide(per, "words-body-small") <= w;
        const ph = price ? b.say(b.words("price", "body", price, pad, y, side ? pw : w, "words-h2", "ink"), { role: "none" }).look.height : 0;
        if (per) {
          const room = side ? w - pw - 8 : w, pt = b.tall(per, "words-body-small", room), py = side ? y + ph - pt - Math.round(b.letters("words-h2").fontSize * 0.12) : y + ph + 2;
          b.say(b.words("per", "body", per, side ? pad + pw + 8 : pad, py, room, "words-body-small", quiet), { role: "none" });
          y = side ? y + ph : py + pt;
        } else y += ph;
      }
      if (things.some(Boolean)) {
        y += 16;
        b.say(b.box("line", "body", pad, y, w, 1, { fill: "edge" }), { role: "none" });
        y += 16;
        const s = 20, ink = b.on("card-fill", 4.5, "text", "ink"), mark = b.on("good", 3, "good-text", "ink"), room = w - s - 10, first = line(b, "words-body-small");
        things.forEach((thing, k) => {
          if (!thing) return;
          const i = k + 1, tt = b.tall(thing, "words-body-small", room), cy = y + Math.max(first, s) / 2;
          b.say(b.oval(`tick${i}`, "body", pad + s / 2, cy, s, s, { fill: "good" }), { role: "none" });
          b.say(b.icon(`tick${i}-icon`, `tick${i}`, "check", pad + s / 2, cy, 14, mark, mark, "line"), { role: "none" });
          b.say(b.words(`thing${i}`, "body", thing, pad + s + 10, y + Math.max(0, (s - first) / 2), room, "words-body-small", ink), { role: "none" });
          y += Math.max(tt + Math.max(0, (s - first) / 2), s) + 10;
        });
        y -= 10;
      }
      if (say) {
        y += 20;
        const c = button(b, "button", "body", pad, y, w, { text: say, kind: best ? "main" : b.soft ? "main" : "second", small: false });
        b.press(c.body, { emit: "pressed" });
        y += c.h;
      }
      const h = y + pad;
      body.look.height = h; body.look.y = h / 2;
      b.finish(h);
    },
  },
  {
    id: "calendar", kin: "Content", group: "Elements", name: "Calendar", about: "A year of months, with today marked. Go from month to month, and press a day to choose it.", icon: "layout", width: 342,
    props: [
      pick("month", "Starts on", MONTHS.map((m, k) => [String(k + 1), m])), words("year", "Year", { hint: "2026" }), pick("months", "Months to go through", [["1", "1"], ["3", "3"], ["6", "6"], ["12", "12"]]),
      words("today", "Today is day", { hint: "None" }), words("at", "Chosen at the start", { hint: "None" }), turn("monday", "Weeks start on Monday"),
    ],
    start: { month: "12", year: "2026", months: "12", today: "20", at: "24", monday: true },
    sets: [["month", "The month showing: 0 is the first, 1 the one after"], ["value", "The day chosen, from 1. 0 is none"], ["in", "The month the chosen day is in, counted like month"]],
    states: [{ name: "A day chosen" }, { name: "None chosen", set: { value: 0, pick: 0 } }, { name: "Today chosen", set: { value: 20, pick: 21 } }, { name: "February", props: { month: "2", at: "14" } }],
    build(b, p) {
      const first = clamp(Number(p.month) || 12, 1, 12), year = clamp(Number(t(p, "year")) || 2026, 1, 9999), monday = on(p, "monday"), many = clamp(Number(p.months) || 12, 1, 12);
      const months = Array.from({ length: many }, (_, k) => {
        const m0 = first - 1 + k, y = year + Math.floor(m0 / 12), m = (m0 % 12) + 1;
        return { m, days: new Date(Date.UTC(y, m, 0)).getUTCDate(), lead: (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + (monday ? 6 : 0)) % 7, name: `${MONTHS[m - 1]} ${y}` };
      });
      const rows = Math.max(...months.map((o) => Math.ceil((o.lead + o.days) / 7))), cells = rows * 7;
      // One grid of days. Each cell shows the number its input holds, set for the month showing; 0 leaves it empty.
      const dayIn = (o: (typeof months)[0], i: number) => { const d = i - o.lead; return d >= 1 && d <= o.days ? d : 0; };
      const first0 = months[0], today = clamp(Number(t(p, "today")) || 0, 0, first0.days), at = clamp(Number(t(p, "at")) || 0, 0, first0.days), atCell = at ? at + first0.lead : 0;
      const month = b.input("month", 0), value = b.input("value", at), chosenIn = b.input("in", 0), cell = b.input("cell", atCell), picked = b.input("pick", atCell);
      const shows = Array.from({ length: cells }, (_, i) => b.input(`d${i + 1}`, dayIn(first0, i + 1)));
      const pad = 10;
      b.w = Math.max(b.w, 7 * 44 + pad * 2);
      const cw = (b.w - pad * 2) / 7, body = b.sheet("body", "", 0, 0, b.w, 100, "middle");
      b.say(body, { role: "group", label: "Calendar" });
      const ink = b.on("card-fill", 4.5, "ink", "text"), quiet = b.on("card-fill", 4.5, "quiet", "text", "ink"), onPick = b.on("main", 4.5, "onMain", "button-text", "paper", "ink");
      // A new month: its numbers, and nothing chosen unless the chosen day is in it. Sets at one moment happen in order.
      months.forEach((o, k) => b.rule(body, { when: { input: month, is: k }, then: [b.set("pick", 0), ...shows.map((_, i) => b.set(`d${i + 1}`, dayIn(o, i + 1)))] }));
      b.rule(body, { when: { input: chosenIn, is: { input: month } }, then: [{ set: picked, to: { input: cell } }] });
      // The month, between a way back and a way on.
      const room = b.w - pad * 2 - 96, th = Math.max(...months.map((o) => b.tall(o.name, "words-h6", room))), hh = Math.max(44, th + 8), y0 = pad;
      months.forEach((o, k) => {
        const tall = b.tall(o.name, "words-h6", room), name = b.say(b.words(`month${k}`, "body", o.name, pad + 48, y0 + (hh - tall) / 2, room, "words-h6", ink, "center"), { role: "heading" });
        if (many > 1) { b.rest(name, { opacity: 0, duration: 0.2 }); b.when(name, "month", k, "here", { duration: 0.25 }); }
      });
      for (const [key, forward] of [["previous", false], ["next", true]] as const) {
        const x = forward ? b.w - pad - 44 : pad, hit = b.box(key, "body", x, y0 + (hh - 44) / 2, 44, 44, { fill: NONE, corners: "corner-round" });
        b.say(hit, { role: "button", label: forward ? "Next month" : "Previous month" });
        b.hover(hit, { fill: "soft" });
        // It goes as far as its months and says where it went. The app can go further by changing what it starts on.
        b.press(hit, { emit: key });
        for (let k = forward ? 0 : 1; k < (forward ? many - 1 : many); k++) b.rule(hit, { when: { press: true }, if: [{ input: month, is: k }], then: [b.set("month", forward ? k + 1 : k - 1), { emit: "changed" }, { feel: "tick" }] });
        const sign = b.say(b.icon(`${key}-icon`, key, arrow(b, forward), x + 22, y0 + hh / 2, 20, b.on("card-fill", 3, "ink", "text")), { role: "none" });
        b.rest(sign, { duration: 0.15 });
        b.when(sign, "month", forward ? many - 1 : 0, "end", { opacity: 0.35, duration: 0.15 });
      }
      let y = y0 + hh + 6;
      const names = monday ? ["M", "T", "W", "T", "F", "S", "S"] : ["S", "M", "T", "W", "T", "F", "S"];
      const wt = b.tall("W", "words-caption", cw);
      names.forEach((d, c) => b.say(b.words(`day-name${c + 1}`, "body", d, pad + c * cw, y, cw, "words-caption", quiet, "center"), { role: "none" }));
      y += wt + 8;
      const as = "words-body", nt = b.tall("30", as, 40), ch = 44, gap = 2, s = 44, count = { times: 1, places: 0, before: "", after: "" };
      for (let i = 1; i <= cells; i++) {
        const c = (i - 1) % 7, r = Math.floor((i - 1) / 7), cx = pad + c * cw + cw / 2, cy = y + r * (ch + gap) + ch / 2, d = dayIn(first0, i), shown = shows[i - 1];
        // The day is its own name for a screen reader: the box counts it too, without drawing it.
        const hit = b.box(`cell${i}`, "body", cx - s / 2, cy - s / 2, s, s, { fill: NONE, corners: b.clean ? "corner-2" : "corner-round" }, { counts: { input: shown, ...count } });
        hit.look.text = String(d); hit.look.textColor = "#00000000";
        b.say(hit, { role: "button", checked: picked, is: i });
        hit.bind = [{ input: shown, property: "opacity", from: [0, 1], to: [0, 1], time: 0 }];
        b.hover(hit, { fill: "soft" });
        b.press(hit, { set: value, to: { input: shown } }, { set: chosenIn, to: { input: month } }, b.set("cell", i), b.set("pick", i), { emit: "changed" }, { feel: "tick" });
        b.when(hit, "pick", i, "chosen", { fill: b.fun ? "ink" : "main", duration: 0.15 });
        const num = b.say(b.words(`num${i}`, `cell${i}`, String(d || ""), cx - 20, cy - nt / 2, 40, as, ink, "center"), { role: "none" });
        num.counts = { input: shown, ...count };
        b.when(num, "pick", i, "chosen", { textColor: b.fun ? b.on("ink", 4.5, "paper", "card-fill", "white") : onPick, duration: 0.15 });
      }
      if (today) {
        // Today has a ring, in its own month only.
        const i = today + first0.lead, c = (i - 1) % 7, r = Math.floor((i - 1) / 7), cx = pad + c * cw + cw / 2, cy = y + r * (ch + gap) + ch / 2;
        const ring = b.say(b.box("today", "body", cx - s / 2 + 3, cy - s / 2 + 3, s - 6, s - 6, { stroke: b.fun ? "ink" : "main", line: 1.5, corners: b.clean ? "corner-1" : "corner-round" }), { role: "none" });
        b.rest(ring, { duration: 0.15 });
        b.when(ring, "pick", i, "chosen", { opacity: 0, duration: 0.15 });
        for (let k = 1; k < many; k++) b.when(ring, "month", k, "elsewhere", { opacity: 0, duration: 0.15 });
      }
      y += rows * (ch + gap) - gap + pad;
      body.look.height = y; body.look.y = y / 2;
      b.finish(y);
    },
  },
];
void ({} as Action);
