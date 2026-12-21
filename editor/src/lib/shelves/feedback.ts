// Elements on one shelf of the library. See element-parts.ts for the pieces they share, and elements.ts for how one is made.
import type { Kind, Kit, Props } from "../element-kit";
import { widest, ALOUD, button, hug, icon, on, pick, snug, t, turn, words } from "../element-parts";
import type { TeqNode } from "../model";

/** The four kinds of news: what they are drawn on, what their words are in, and their sign. */
const NEWS: Record<string, { back: string; ink: string; sign: string }> = {
  info: { back: "info", ink: "info-text", sign: "info" },
  good: { back: "good", ink: "good-text", sign: "check-circle" },
  warning: { back: "warn", ink: "warn-text", sign: "warn" },
  problem: { back: "bad", ink: "bad-text", sign: "error" },
};
const KINDS_OF_NEWS: [string, string][] = [["info", "Info"], ["good", "Good"], ["warning", "Warning"], ["problem", "Problem"]];
const bouncy = (b: Kit) => (b.style.moves.way === "bouncy" ? "back" : "out");

/** A round 44 by 44 place to press that closes what it is on. */
function closer(b: Kit, name: string, parent: string, x: number, y: number, back: string, then: ReturnType<Kit["set"]>) {
  const hit = b.box(name, parent, x, y, 44, 44, { fill: "#FFFFFF00", corners: "corner-round" }), colour = b.on(back, 3, "quiet", "text", "ink");
  b.say(hit, { role: "button", label: "Close" });
  b.press(hit, then, { emit: "closed" });
  b.say(b.icon(`${name}-icon`, name, "close", x + 22, y + 22, 20, colour), { role: "none" });
  return hit;
}
/** A shape as wide as it is tall, in the middle, for a picture made from an icon. */
const BLOB = "M0 -44C26 -46 45 -28 44 0C43 28 24 45 -2 44C-28 43 -45 26 -44 -1C-43 -27 -25 -42 0 -44Z";
const grow = (d: string, k: number) => d.replace(/-?\d+(\.\d+)?/g, (v) => String(+(Number(v) * k).toFixed(2)));
/** Half a circle of radius r around the middle: the left half, or the right. */
function half(r: number, side: "left" | "right") {
  const k = +(r * 0.5523).toFixed(2), s = side === "left" ? -1 : 1, R = +r.toFixed(2);
  return `M0 ${-R}C${s * k} ${-R} ${s * R} ${-k} ${s * R} 0C${s * R} ${k} ${s * k} ${R} 0 ${R}`;
}

export const SHELF: Kind[] = [
  {
    id: "banner", kin: "Feedback", name: "Banner", about: "News for the whole screen, at the top. It stays until it is dealt with.", icon: "warn", group: "Elements", width: 358,
    props: [pick("kind", "Kind", KINDS_OF_NEWS), words("title", "Title"), words("text", "Words"), words("button", "Button", { hint: "None" }), turn("close", "Can be closed")],
    start: { kind: "info", title: "New hours", text: "We open at nine from Monday.", button: "See hours", close: true },
    sets: [["open", "It shows"]],
    states: [{ name: "Info", set: { open: true } }, { name: "Good", set: { open: true }, props: { kind: "good" } }, { name: "Warning", set: { open: true }, props: { kind: "warning" } }, { name: "Problem", set: { open: true }, props: { kind: "problem" } }],
    build(b, p) {
      const news = NEWS[t(p, "kind")] ?? NEWS.info, title = t(p, "title"), text = t(p, "text"), say = t(p, "button"), close = on(p, "close"), pad = b.num("space-4"), size = 24;
      b.reads(title, text);
      const open = b.input("open", true), left = pad + size + 12, room = Math.max(60, b.w - left - (close ? 48 : pad));
      const ink = b.on(news.back, 4.5, news.ink, "ink", "text"), soft = b.on(news.back, 4.5, "ink", "text", news.ink);
      const a = title ? b.tall(title, "words-label", room) : 0, c = text ? b.tall(text, "words-body-small", room) + (title ? 2 : 0) : 0;
      const first = title ? Math.ceil(b.letters("words-label").fontSize * b.letters("words-label").lineHeight) : text ? Math.ceil(b.letters("words-body-small").fontSize * b.letters("words-body-small").lineHeight) : 0;
      const bw = say ? Math.min(room, snug(b, say, "", true)) : 0;
      // Laid out once to know how tall the button is, then for real.
      const edge = b.fun ? { stroke: "ink", line: 2 } : b.clean ? { stroke: news.ink, line: 1 } : {};
      const body = b.box("body", "", 0, 0, b.w, 100, { fill: news.back, corners: b.clean ? "corner-1" : "corner-2", shadow: b.fun ? { x: 0, y: 3, blur: 0, color: b.color("ink").slice(0, 7) } : undefined, ...edge });
      b.say(body, { role: t(p, "kind") === "problem" ? "alert" : "status", label: [title, text].filter(Boolean).join(". ") || "News" });
      let y = pad;
      if (title) b.say(b.words("title", "body", title, left, y, room, "words-label", soft), { role: "none" });
      if (text) b.say(b.words("text", "body", text, left, y + a + (title ? 2 : 0), room, "words-body-small", soft), { role: "none" });
      y += a + c;
      if (say) {
        y += a + c ? 10 : 0;
        const btn = button(b, "button", "body", left, y, bw, { text: say, kind: "second", small: true });
        b.press(btn.body, { emit: "pressed" });
        y += btn.h;
      }
      const h = Math.max(56, y + pad), mid = first ? pad + first / 2 : h / 2;
      body.look.height = h; body.look.y = h / 2;
      b.say(b.icon("sign", "body", news.sign, pad + size / 2, mid, size, ink), { role: "none" });
      if (close) closer(b, "close", "body", b.w - 46, Math.max(2, mid - 22), news.back, b.set("open", false));
      b.rest(body, { opacity: 0, y: -12, duration: 0.18 });
      b.rule(body, { when: { input: open, is: true }, then: [{ state: "open" }] });
      (body.states ??= {}).open = { duration: 0.3, ease: bouncy(b) };
      b.finish(h);
    },
  },
  {
    id: "bottom-sheet", kin: "Feedback", name: "Bottom sheet", about: "Comes up from the bottom with a few choices. A press outside closes it.", icon: "bottom", group: "Elements", width: 358, keeps: "bottom", over: "bottom",
    props: [words("title", "Title"), { id: "text", name: "Words", type: "long" }, words("yes", "Button"), words("no", "Second button", { hint: "None" }), turn("handle", "Shows a handle"), turn("close", "Has a close button")],
    start: { title: "Share your garden", text: "Friends can see your plants and how they grow.", yes: "Share", no: "Not now", handle: true, close: true },
    sets: [["open", "It shows"]], states: [{ name: "Open", set: { open: true } }],
    build(b, p) {
      const pad = b.num("space-5"), w = b.w - pad * 2, title = t(p, "title"), text = t(p, "text"), yes = t(p, "yes"), no = t(p, "no"), close = on(p, "close"), { width, height } = b.doc.board, { x, y: cy, height: was } = b.top.look;
      b.reads(title, text);
      // Over the whole screen; a press on the dark part closes it.
      const dim = b.box("dim", "", 0, 0, width, height, { fill: "overlay" }, { stops: true });
      b.say(dim, { role: "dialog", label: [title, text].filter(Boolean).join(" ") || "Choices" });
      b.press(dim, b.set("open", false), { emit: "closed" });
      b.rest(dim, { opacity: 0, duration: 0.2 });
      b.when(dim, "open", true, "open", { duration: 0.2 });
      const body = b.sheet("body", "dim", 0, 0, b.w, 100, "high", { corners: b.clean ? "corner-3" : "card-corners" });
      body.stops = true;
      let y = pad;
      if (on(p, "handle")) { b.say(b.box("handle", "body", (b.w - 36) / 2, 10, 36, 5, { fill: "edge-strong", corners: "corner-round" }), { role: "none" }); y = Math.max(y, 28); }
      const room = w - (close ? 40 : 0);
      if (close) closer(b, "close", "body", b.w - pad - 36, y - 10, "card-fill", b.set("open", false));
      let top = close ? 34 : 0;
      if (title) top = Math.max(top, b.say(b.words("title", "body", title, pad, y, room, "words-h5", "ink"), { role: "none" }).look.height + 6);
      y += top;
      if (text) y += b.say(b.words("text", "body", text, pad, y, title || !close ? w : room, "words-body", "text"), { role: "none" }).look.height;
      y += pad;
      for (const [name, say, kind] of [["yes", yes, "main"], ["no", no, "second"]] as const) {
        if (!say) continue;
        const c = button(b, name, "body", pad, y, w, { text: say, kind, small: true });
        b.press(c.body, { emit: name === "yes" ? "pressed" : "other" }, b.set("open", false));
        y += c.h + 8;
      }
      const h = y - 8 + pad + 8;
      body.look.height = h; body.look.y = h / 2;
      b.rest(body, { y: h + 24, duration: 0.2 });
      b.when(body, "open", true, "open", { duration: 0.35, ease: "out" });
      // The sheet keeps its bottom edge, so the dark part behind is placed from there.
      dim.look.x = (b.flip ? -1 : 1) * (width / 2 - x) + b.w / 2; dim.look.y = h - (cy + was / 2) + height / 2;
      b.finish(h);
    },
  },
  {
    id: "tooltip", kin: "Feedback", name: "Tooltip", about: "A few words about what it points at.", icon: "aside", group: "Elements", width: 240,
    props: [words("text", "Says"), pick("side", "Sits", [["below", "Below what it points at"], ["above", "Above what it points at"]])],
    start: { text: "Water once a week", side: "below" },
    sets: [["open", "It shows"]], states: [{ name: "Showing", set: { open: true } }, { name: "Above", set: { open: true }, props: { side: "above" } }],
    build(b, p) {
      const text = t(p, "text"), below = t(p, "side") !== "above", px = 12, py = 8, tip = 7, as = "words-body-small";
      b.reads(text);
      b.w = Math.max(44, Math.min(b.wide(text, as) + px * 2, 260, widest(b)));
      const room = b.w - px * 2, tall = Math.max(b.tall(text, as, room), 16), bh = tall + py * 2, at = below ? tip : 0;
      const fill = "ink", colour = b.on(fill, 4.5, "paper", "card-fill", "raised");
      const bubble = b.box("bubble", "", 0, at, b.w, bh, { fill, corners: b.clean ? "corner-1" : "corner-2" });
      b.say(bubble, { role: "status", label: text || "Tip" });
      const arrow = b.path("arrow", "", b.w / 2, below ? tip / 2 + 0.5 : bh + tip / 2 - 0.5, 12, tip + 1, below ? "M-6 4L0 -4L6 4Z" : "M-6 -4L6 -4L0 4Z", { fill });
      b.say(arrow, { role: "none" });
      if (text) b.say(b.words("text", "bubble", text, px, at + (bh - b.tall(text, as, room)) / 2, room, as, colour, "center"), { role: "none" });
      for (const n of [bubble, arrow]) { b.rest(n, { opacity: 0, y: below ? -4 : 4, duration: 0.12 }); b.when(n, "open", true, "open", { duration: 0.18 }); }
      b.finish(bh + tip);
    },
  },
  {
    id: "popover", kin: "Feedback", name: "Popover", about: "A small card that opens from something, with a little more to say or do.", icon: "over", group: "Elements", width: 280,
    props: [words("title", "Title"), words("text", "Words"), words("button", "Button", { hint: "None" }), pick("side", "Sits", [["below", "Below what it points at"], ["above", "Above what it points at"]]), turn("close", "Has a close button")],
    start: { title: "Sunny spot", text: "Basil likes six hours of sun a day.", button: "Got it", side: "below", close: false },
    sets: [["open", "It shows"]], states: [{ name: "Showing", set: { open: true } }, { name: "Above", set: { open: true }, props: { side: "above" } }],
    build(b, p) {
      const pad = b.num("space-4"), w = b.w - pad * 2, title = t(p, "title"), text = t(p, "text"), say = t(p, "button"), close = on(p, "close"), below = t(p, "side") !== "above", tip = 10;
      b.reads(title, text);
      const at = below ? tip : 0, edge: Record<string, string | number> = b.fun ? { stroke: "ink", line: 2 } : b.clean ? { stroke: "card-edge", line: 1 } : {};
      // The point is a turned square half under the card.
      const point = b.box("point", "", b.w / 2 - 7, 0, 14, 14, { fill: "card-fill", ...edge });
      point.look.rotation = 45;
      b.say(point, { role: "none" });
      const body = b.sheet("body", "", 0, at, b.w, 100, "high");
      const room = w - (close ? 40 : 0);
      let y = at + pad;
      if (close) closer(b, "close", "body", b.w - pad - 36, y - 10, "card-fill", b.set("open", false));
      let top = close ? 34 : 0;
      if (title) top = Math.max(top, b.say(b.words("title", "body", title, pad, y, room, "words-h6", "ink"), { role: "none" }).look.height + 4);
      y += top;
      if (text) y += b.say(b.words("text", "body", text, pad, y, title || !close ? w : room, "words-body-small", "quiet"), { role: "none" }).look.height;
      if (say) {
        if (title || text || close) y += pad;
        const c = button(b, "button", "body", pad, y, w, { text: say, kind: "main", small: true });
        b.press(c.body, { emit: "pressed" }, b.set("open", false));
        y += c.h;
      }
      const bh = Math.max(56, y - at + pad);
      body.look.height = bh; body.look.y = at + bh / 2;
      point.look.y = below ? tip : bh;
      b.say(body, { role: "dialog", label: [title, text].filter(Boolean).join(". ") || "More" });
      for (const n of [point, body]) { b.rest(n, { opacity: 0, scale: 0.96, y: below ? -6 : 6, duration: 0.15 }); b.when(n, "open", true, "open", { duration: 0.25, ease: bouncy(b) }); }
      b.finish(bh + tip);
    },
  },
  {
    id: "badge", kin: "Feedback", name: "Badge", about: "A small word or number on something: new, 3, sold out.", icon: "named", group: "Elements", width: 120,
    props: [pick("shows", "Shows", [["words", "Words"], ["number", "A number"], ["dot", "Just a dot"]]), words("text", "Says", { when: (p) => p.shows === "words" }), pick("kind", "Kind", [["main", "Main"], ["quiet", "Quiet"], ...KINDS_OF_NEWS]), words("count", "Number", { hint: "3", when: (p) => p.shows === "number" }), ALOUD],
    start: { shows: "words", text: "New", kind: "main", count: "3", aloud: "" },
    sets: [["value", "The number it shows. 0 hides it"]],
    states: [{ name: "Words" }, { name: "Number", set: { value: 3 }, props: { shows: "number" } }, { name: "Dot", props: { shows: "dot" } }, { name: "Good", props: { kind: "good" } }, { name: "Problem", props: { kind: "problem" } }],
    build(b, p) {
      const shows = t(p, "shows") || "words", kind = t(p, "kind"), news = NEWS[kind];
      const fill = kind === "main" || !kind ? "button-fill" : kind === "quiet" ? "soft" : news.back, ink = kind === "main" || !kind ? b.on(fill, 4.5, "button-text", "onMain", "paper") : b.on(fill, 4.5, news?.ink ?? "ink", "ink", "text");
      const edge = b.fun ? { stroke: "ink", line: 1.5 } : {}, as = "words-label";
      if (shows === "dot") {
        const s = 12;
        b.w = s;
        b.say(b.oval("dot", "", s / 2, s / 2, s, s, { fill: kind === "main" || !kind ? "main" : news?.ink ?? "quiet", ...edge }), { role: "status", label: t(p, "aloud") || "New" });
        b.finish(s);
        return;
      }
      const text = shows === "number" ? "" : t(p, "text"), px = 8;
      b.reads(text);
      const value = shows === "number" ? b.input("value", Math.max(0, Math.round(Number(t(p, "count"))) || 0)) : "";
      const shown = shows === "number" ? "999" : text, need = Math.max(24, b.wide(shown, as) + px * 2);
      hug(b, p, need);
      const room = b.w - px * 2, tall = Math.max(b.tall(shown || "0", as, room), 14), h = tall + 6;
      const pill = b.box("pill", "", 0, 0, b.w, h, { fill, corners: "corner-round", ...edge });
      b.say(pill, { role: "status", label: t(p, "aloud") || text || (shows === "number" ? "New" : "Badge"), ...(value && { value }) });
      if (shows === "number") {
        const n = b.words("text", "pill", "0", px, 3, room, as, ink, "center");
        n.counts = { input: value, times: 1, after: "", places: 0 };
        b.say(n, { role: "none" });
        b.when(pill, "value", 0, "none", { opacity: 0, scale: 0.6, duration: 0.15 });
        b.rule(pill, { when: { input: value, is: 0 }, then: [{ state: "none" }] });
      } else if (text) b.say(b.words("text", "pill", text, px, 3, room, as, ink, "center"), { role: "none" });
      b.finish(h);
    },
  },
  {
    id: "progress-ring", kin: "Feedback", name: "Progress ring", about: "How far along something is, as a ring that fills. Your app gives it a number.", icon: "loader", group: "Elements", width: 160,
    props: [words("label", "Says"), turn("count", "Shows the number"), { id: "value", name: "Starts at", type: "range" }], start: { label: "Uploading", count: true, value: 0.68 },
    sets: [["value", "How far, 0 to 1"]], states: [{ name: "Start", set: { value: 0 } }, { name: "Part way", set: { value: 0.42 } }, { name: "More than half", set: { value: 0.8 } }, { name: "Done", set: { value: 1 } }],
    build(b, p) {
      const label = t(p, "label"), count = on(p, "count"), as = "words-h5", line = b.fun ? 12 : b.clean ? 8 : 10;
      b.reads(label);
      const value = b.input("value", Math.min(1, Math.max(0, Number(p.value) || 0)));
      const s = Math.round(Math.max(88, count ? b.wide("100%", as) + line * 2 + 16 : 0));
      b.w = Math.max(b.w, s);
      const cx = b.w / 2, r = (s - line) / 2;
      const track = b.oval("track", "", cx, s / 2, s - line, s - line, { stroke: "bar-track", line });
      b.say(track, { role: "progress", label: label || "Progress", value });
      // Two halves, each turning into its own side: the right side fills first, then the left.
      for (const [side, from, shape] of [["right", [0, 0.5], "left"], ["left", [0.5, 1], "right"]] as const) {
        const there = (side === "right") !== b.flip ? cx : cx - s / 2, clip = b.part("frame", `${side}-half`, "", there, 0, s / 2, s, {}, { clip: true });
        b.say(clip, { role: "none" });
        const arc = b.path(`${side}-arc`, `${side}-half`, cx, s / 2, s - line, s - line, half(r, shape), { stroke: "bar-fill", line });
        b.say(arc, { role: "none" });
        arc.bind = [{ input: value, property: "rotation", from: [from[0], from[1]], to: [0, 180], time: 0.4 }];
      }
      if (b.fun) b.say(b.oval("edge", "", cx, s / 2, s, s, { stroke: "ink", line: 2 }), { role: "none" });
      if (count) {
        const k = b.letters(as), tall = Math.ceil(k.fontSize * k.lineHeight), nw = s - line * 2 - 8;
        const n = b.words("count", "", "0%", cx - nw / 2, (s - tall) / 2, nw, as, "ink", "center");
        n.counts = { input: value };
        b.say(n, { role: "none" });
      }
      let h = s;
      if (label) h += 10 + b.say(b.words("label", "", label, 0, s + 10, b.w, "words-label", "ink", "center"), { role: "none" }).look.height;
      b.finish(h);
    },
  },
  {
    id: "spinner", kin: "Feedback", name: "Spinner", about: "Turns while something loads, when you can't say how long.", icon: "loader", group: "Elements", width: 160, keeps: "middle",
    props: [words("label", "Says", { hint: "Nothing" }), pick("size", "Size", [["small", "Small"], ["middle", "Middle"], ["large", "Large"]]), pick("where", "Words go", [["below", "Below"], ["beside", "Beside"]], { when: (p) => !!t(p, "label") }), ALOUD],
    start: { label: "Loading your plants", size: "middle", where: "below", aloud: "" },
    sets: [["open", "It shows"]], states: [{ name: "Turning", set: { open: true } }, { name: "Beside", set: { open: true }, props: { where: "beside" } }, { name: "Small", set: { open: true }, props: { size: "small", label: "" } }],
    build(b, p) {
      const label = t(p, "label"), s = { small: 24, middle: 40, large: 56 }[t(p, "size")] ?? 40, line = s < 32 ? 3 : s < 48 ? 4 : 6, beside = label && t(p, "where") === "beside", as = "words-body-small", gap = 12;
      b.reads(label);
      const open = b.input("open", true);
      if (!label) b.w = Math.max(s, 44);
      else if (beside) { hug(b, p, s + gap + b.wide(label, as)); b.w = Math.max(b.w, s + gap + 40); }
      else b.w = Math.max(b.w, s);
      const room = beside ? b.w - s - gap : b.w, tall = label ? b.tall(label, as, room) : 0, h = beside ? Math.max(s, tall) : label ? s + 10 + tall : Math.max(s, 44);
      const root = b.box("root", "", 0, 0, b.w, h, { fill: "#FFFFFF00" });
      b.say(root, { role: "status", label: t(p, "aloud") || label || "Loading" });
      const cx = beside ? s / 2 : b.w / 2, cy = beside ? h / 2 : label ? s / 2 : h / 2, r = (s - line) / 2;
      b.say(b.oval("track", "root", cx, cy, s - line, s - line, { stroke: "bar-track", line }), { role: "none" });
      const arc = b.path("arc", "root", cx, cy, s - line, s - line, half(r, "right"), { stroke: "bar-fill", line }, { cap: "round" });
      b.say(arc, { role: "none" });
      // It turns while it shows. When someone asks for less motion, the player keeps it still and it still says Loading.
      const spin = b.moves(arc, "spin", 0.9, { rotation: [[0, 0, "linear"], [0.9, 360]] }, true);
      b.rest(root, { opacity: 0, duration: 0.15 });
      b.when(root, "open", true, "open", { duration: 0.2 }, [spin]);
      b.rule(root, { when: { input: open, is: false }, then: [{ stop: b.id("spin") }] });
      if (label) b.say(b.words("label", "root", label, beside ? s + gap : 0, beside ? (h - tall) / 2 : s + 10, room, as, "quiet", beside ? "left" : "center"), { role: "none" });
      b.finish(h);
    },
  },
  {
    id: "skeleton", kin: "Feedback", name: "Skeleton", about: "Grey shapes where things will be, shimmering gently while they load.", icon: "card", group: "Elements", width: 320,
    props: [pick("shape", "Stands for", [["row", "A row"], ["card", "A card"], ["lines", "Lines of words"]]), ALOUD],
    start: { shape: "row", aloud: "Loading" },
    sets: [["open", "It shows"]], states: [{ name: "Row", set: { open: true } }, { name: "Card", set: { open: true }, props: { shape: "card" } }, { name: "Lines", set: { open: true }, props: { shape: "lines" } }],
    build(b, p) {
      const shape = t(p, "shape") || "row", grey = "edge", line = 12, gap = 10, pad = b.num("space-4"), open = b.input("open", true), shapes: TeqNode[] = [];
      const card = shape === "card", inset = card ? pad : 0, w = b.w - inset * 2;
      const root = card ? b.sheet("root", "", 0, 0, b.w, 100, "low") : b.box("root", "", 0, 0, b.w, 100, { fill: "#FFFFFF00" });
      b.say(root, { role: "status", label: t(p, "aloud") || "Loading" });
      const bar = (i: number, x: number, y: number, wide: number) => shapes.push(b.box(`line${i}`, "root", x, y, wide, line, { fill: grey, corners: "corner-round" }));
      let h: number;
      if (shape === "row") {
        const s = 44;
        shapes.push(b.oval("round", "root", s / 2, s / 2 + 4, s, s, { fill: grey }));
        bar(1, s + 14, 10, (w - s - 14) * 0.7); bar(2, s + 14, 10 + line + gap, (w - s - 14) * 0.45);
        h = s + 8;
      } else {
        let y = inset;
        if (card) { const ph = Math.round(w * 0.45); shapes.push(b.box("picture", "root", inset, y, w, ph, { fill: grey, corners: "corner-2" })); y += ph + pad; }
        [1, 0.9, 0.6].forEach((k, i) => bar(i + 1, inset, y + i * (line + gap), w * k));
        h = y + 3 * line + 2 * gap + inset;
      }
      root.look.height = h; root.look.y = h / 2;
      let go = null;
      for (const [i, n] of shapes.entries()) {
        b.say(n, { role: "none" });
        const d = i * 0.12, play = b.moves(n, "shine", 1.8, { opacity: [[0, 1], [0.1 + d, 1], [0.8 + d, 0.5], [1.4 + d, 1], [1.8, 1]] }, true);
        go ??= play;
      }
      b.rest(root, { opacity: 0, duration: 0.2 });
      b.when(root, "open", true, "open", { duration: 0.15 }, go ? [go] : []);
      b.rule(root, { when: { input: open, is: false }, then: [{ stop: b.id("shine") }] });
      b.finish(h);
    },
  },
  {
    id: "empty", kin: "Feedback", name: "Empty state", about: "What a screen says when there is nothing in it yet, and what to do about it.", icon: "open", group: "Elements", width: 300, says: false,
    props: [icon(), words("title", "Title"), { id: "text", name: "Words", type: "long" }, words("button", "Button", { hint: "None" })],
    start: { icon: "inbox-empty", title: "No plants yet", text: "Add your first plant and we will remind you to water it.", button: "Add a plant" },
    states: [{ name: "Whole" }, { name: "No button", props: { button: "" } }],
    build(b, p) {
      const title = t(p, "title"), text = t(p, "text"), say = t(p, "button"), sign = t(p, "icon") || "inbox-empty", s = 96, cx = b.w / 2;
      b.reads(title, text);
      const art = b.fun ? b.path("art", "", cx, s / 2, s, s, grow(BLOB, s / 88), { fill: "soft", stroke: "ink", line: 2 })
        : b.soft ? b.oval("art", "", cx, s / 2, s, s, { fill: "soft" }) : b.box("art", "", cx - s / 2, 0, s, s, { fill: "soft", corners: "corner-3" });
      b.say(art, { role: "image", label: title || "Nothing here yet" });
      b.say(b.icon("sign", "art", sign, cx, s / 2, 44, b.on("soft", 3, "main", "link", "ink"), "accent"), { role: "none" });
      let y = s;
      if (title) y += 16 + b.say(b.words("title", "", title, 0, y + 16, b.w, "words-h5", "ink", "center"), { role: "none" }).look.height;
      if (text) y += 6 + b.say(b.words("text", "", text, 0, y + 6, b.w, "words-body", "quiet", "center"), { role: "none" }).look.height;
      if (say) {
        y += 20;
        const bw = Math.min(b.w, snug(b, say, "", false)), c = button(b, "button", "", (b.w - bw) / 2, y, bw, { text: say, kind: "main" });
        b.press(c.body, { emit: "pressed" });
        y += c.h;
      }
      b.finish(y);
    },
  },
];
void ({} as Props);
