// Elements on one shelf of the library. See element-parts.ts for the pieces they share, and elements.ts for how one is made.
import type { Kind, Kit, Paint, Props } from "../element-kit";
import { ALOUD, icon, on, pick, t, turn, words } from "../element-parts";
import type { Rect, TeqNode } from "../model";

const CLEAR = "#FFFFFF00";
const kin = "Chat and media" as const;
const f = (v: number) => String(+v.toFixed(2));
const quiet = (b: Kit, n: TeqNode) => b.say(n, { role: "none" });
const bouncy = (b: Kit) => (b.style.moves.way === "bouncy" ? "back" : "out");
/** One line of these letters, how tall. */
const line = (b: Kit, as: string) => { const k = b.letters(as); return Math.ceil(k.fontSize * k.lineHeight); };
/** The first colour that can be read on every one of these. */
function onAll(b: Kit, backs: string[], need: number, ...ids: string[]) {
  const worst = (id: string) => Math.min(...backs.map((x) => b.apart(id, x)));
  return ids.find((id) => worst(id) >= need) ?? ids.reduce((a, x) => (worst(x) > worst(a) ? x : a));
}
/** A box in board pixels, worked out once the element knows where it is. */
function area(b: Kit, x: number, y: number, w: number, h: number): Rect {
  return { get x() { return b.top.look.x - b.w / 2 + x; }, get y() { return b.top.look.y - b.h / 2 + y; }, width: w, height: h } as Rect;
}

/** A box with its own corner on each side: top left, top right, bottom right, bottom left. Drawn around its middle. */
function rounded(w: number, h: number, r: [number, number, number, number]) {
  const [a, c, d, e] = r.map((x) => Math.max(0, Math.min(x, w / 2, h / 2))), x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2, q = 0.4477;
  return [
    `M${f(x0 + a)} ${f(y0)}L${f(x1 - c)} ${f(y0)}C${f(x1 - c * q)} ${f(y0)} ${f(x1)} ${f(y0 + c * q)} ${f(x1)} ${f(y0 + c)}`,
    `L${f(x1)} ${f(y1 - d)}C${f(x1)} ${f(y1 - d * q)} ${f(x1 - d * q)} ${f(y1)} ${f(x1 - d)} ${f(y1)}`,
    `L${f(x0 + e)} ${f(y1)}C${f(x0 + e * q)} ${f(y1)} ${f(x0)} ${f(y1 - e * q)} ${f(x0)} ${f(y1 - e)}`,
    `L${f(x0)} ${f(y0 + a)}C${f(x0)} ${f(y0 + a * q)} ${f(x0 + a * q)} ${f(y0)} ${f(x0 + a)} ${f(y0)}Z`,
  ].join("");
}
/** Part of a circle of radius r around the middle, from one angle to another, clockwise. */
function arc(r: number, a0: number, a1: number) {
  const k = (4 / 3) * Math.tan((a1 - a0) / 4) * r, c = Math.cos, s = Math.sin;
  return `M${f(r * c(a0))} ${f(r * s(a0))}C${f(r * c(a0) - k * s(a0))} ${f(r * s(a0) + k * c(a0))} ${f(r * c(a1) + k * s(a1))} ${f(r * s(a1) - k * c(a1))} ${f(r * c(a1))} ${f(r * s(a1))}`;
}

/** How a bubble looks: mine in the main colour, theirs on a card. */
function tone(b: Kit, mine: boolean) {
  const hard = (fill: string) => ({ x: 0, y: 3, blur: 0, color: b.fun ? b.mix(fill, "#000000", 0.38) : "" });
  if (mine) {
    const fill = "main", ink = b.on(fill, 4.5, "onMain", "button-text", "white", "paper", "ink");
    return { fill, ink, note: ink, strong: ink, weak: ink, paint: { fill, ...(b.fun && { stroke: "ink", line: 2, shadow: hard(fill) }), ...(b.soft && { shadow: { x: 0, y: 4, blur: 12, color: `${b.color(fill).slice(0, 7)}40` } }) } as Paint };
  }
  const fill = b.soft ? "soft" : "card-fill", ink = b.on(fill, 4.5, "ink", "text");
  const paint: Paint = { fill, ...(b.fun ? { stroke: "ink", line: 2, shadow: { x: 0, y: 3, blur: 0, color: b.color("ink").slice(0, 7) } } : b.clean ? { stroke: "card-edge", line: 1 } : {}) };
  return { fill, ink, note: b.on(fill, 4.5, "quiet", "text", "ink"), strong: b.on(fill, 3, "main", "link", "ink"), weak: "edge-strong", paint };
}
/** The corners of a bubble. Its tail is the small one at the bottom, on its own side. */
function corners(b: Kit, h: number, mine: boolean, tail: boolean): [number, number, number, number] {
  const r = Math.min(h / 2, b.fun ? 18 : b.clean ? 14 : 20), c: [number, number, number, number] = [r, r, r, r];
  if (tail) c[mine !== b.flip ? 2 : 3] = 4;
  return c;
}
/** A picture of someone: their photo, their first letters, or a person. */
function face(b: Kit, name: string, parent: string, cx: number, cy: number, d: number, who: string, pic: string) {
  if (pic && b.doc.assets?.[pic]) return quiet(b, b.part("image", name, parent, cx - d / 2, cy - d / 2, d, d, { corners: "corner-round" }, { look: { image: pic, fit: "cover" } as never }));
  const back = "soft", o = quiet(b, b.oval(name, parent, cx, cy, d, d, { fill: back, ...(b.fun && { stroke: "ink", line: 2 }) })), ink = b.on(back, 4.5, "link", "main", "ink");
  const as = d >= 56 ? "words-h5" : "words-label", first = (w: string) => w.match(/^\P{M}\p{M}*/u)?.[0] ?? "";
  let letters = who.split(/\s+/).filter(Boolean).slice(0, 2).map(first).join("").toUpperCase();
  if (letters && b.wide(letters, as) > d - 6) letters = first(letters);
  if (letters && b.wide(letters, as) <= d - 4) { const th = b.tall(letters, as, d); quiet(b, b.words(`${name}-text`, name, letters, cx - d / 2, cy - th / 2, d, as, ink, "center")); }
  else quiet(b, b.icon(`${name}-icon`, name, "user", cx, cy, Math.round(d * 0.5), ink));
  return o;
}
/** A round button that plays and pauses. */
function player(b: Kit, name: string, parent: string, cx: number, cy: number, s: number, playing: string, fill: string, ink: string, label: string) {
  const n = b.oval(name, parent, cx, cy, s, s, { fill, ...(b.fun && { stroke: "ink", line: 2 }) });
  b.say(n, { role: "button", label, checked: playing, off: b.id("off") });
  b.hover(n, { scale: 1.05 });
  b.press(n, b.set("playing", "flip"), { emit: "changed" }, { feel: "tick" });
  const size = Math.round(s * 0.46), go = quiet(b, b.icon(`${name}-play`, name, "play", cx + (b.flip ? -1 : 1), cy, size, ink, ink, "solid")), stop = quiet(b, b.icon(`${name}-pause`, name, "pause", cx, cy, size, ink, ink, "solid"));
  b.rest(stop, { opacity: 0, scale: 0.5, duration: 0.12 });
  b.when(stop, "playing", true, "playing", { duration: 0.2, ease: bouncy(b) });
  b.when(go, "playing", true, "playing", { opacity: 0, scale: 0.5, duration: 0.12 });
  return n;
}
/** A line that shows how far along it is, with a knob to drag. It always fills from the left, as players do. */
function seek(b: Kit, value: string, v: number, x: number, cy: number, w: number, label: string) {
  const th = b.fun ? 8 : b.clean ? 4 : 6;
  const track = quiet(b, b.part("frame", "track", "", x, cy - th / 2, w, th, { fill: "bar-track", corners: "corner-round" }, { clip: true }));
  const fill = quiet(b, b.box("fill", "track", x, cy - th / 2, w, th, { fill: "bar-fill", corners: "corner-round" }));
  fill.bind = [{ input: value, property: "x", from: [0, 1], to: b.flip ? [w, 0] : [-w, 0], time: 0.2 }];
  if (b.fun) quiet(b, b.box("edge", "", x, cy - th / 2, w, th, { stroke: "ink", line: 2, corners: "corner-round" }));
  const at = b.flip ? x + w - w * v : x + w * v, from = b.flip ? b.w - x - w - 22 : x - 22;
  const knob = b.box("knob", "", at - 22, cy - 22, 44, 44, { fill: "#FFFFFF01", corners: "corner-round" }, { drag: { axis: "x", within: area(b, from, cy - 22, w + 44, 44), input: value } });
  b.say(knob, { role: "slider", label, value, off: b.id("off") });
  const ks = b.fun ? 16 : 14;
  quiet(b, b.oval("dot", "knob", at, cy, ks, ks, b.fun ? { fill: "field-fill", stroke: "ink", line: 2 } : { fill: "bar-fill", stroke: "raised", line: 2, shadow: b.clean ? undefined : b.shadow("low") }));
  b.hover(knob, { scale: 1.15 });
  return track;
}
const SIDE = pick("side", "Whose", [["mine", "Mine"], ["theirs", "Theirs"]]);
const PICTURE = { id: "picture", name: "Picture", type: "picture" } as const;

/** Seconds in a length written like 3:40 or 1:02:05, or 0 if it isn't one. */
export function secondsOf(note: string): number {
  if (!/^\d{1,3}(:[0-5]\d){1,2}$/.test(note.trim())) return 0;
  return note.trim().split(":").reduce((all, part) => all * 60 + Number(part), 0);
}
/** A length as the players show it: 3:05, or 1:02:05 from an hour on. */
export function clock(seconds: number): string {
  const all = Math.floor(seconds + 1e-9), h = Math.floor(all / 3600), m = Math.floor(all / 60) % 60, sec = String(all % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
/** Words that count the time played as the input goes from 0 to 1, then what is after them. */
function played(n: TeqNode, value: string, long: number, after: string) {
  n.counts = { input: value, times: long, as: "time", before: "", after };
  return n;
}
/** Room for a time played, at its widest. */
const roomFor = (b: Kit, note: string, after: string, cap: string) => b.wide(`${note.replace(/\d/g, "8")}${after}`, cap) + 2;

export const SHELF: Kind[] = [
  {
    id: "chat-bubble", kin, group: "Elements", name: "Chat bubble", about: "One message in a chat: mine or theirs, with its time, and a tick when it is read.", icon: "post", width: 320,
    props: [{ id: "text", name: "Words", type: "long" }, SIDE, words("note", "Time", { hint: "09:41" }), turn("tail", "Has a tail")],
    start: { text: "On my way! Save me a seat by the window.", side: "mine", note: "19:24", tail: true },
    sets: [["read", "It has been read"]],
    states: [{ name: "Sent" }, { name: "Read", set: { read: true } }, { name: "Theirs", props: { side: "theirs", text: "Lovely. We ordered the jollof already." } }],
    build(b, p) {
      const text = t(p, "text"), note = t(p, "note"), mine = t(p, "side") !== "theirs", as = "words-body", cap = "words-caption", px = 14, py = 10;
      b.reads(text);
      const c = tone(b, mine), most = Math.max(120, Math.round(b.w * 0.8)) - px * 2, tick = mine ? 22 : 0, read = mine ? b.input("read", false) : "";
      const nw = note ? Math.min(b.wide(note, cap), most - tick - (tick ? 4 : 0)) : 0, foot = nw + (nw && tick ? 4 : 0) + tick;
      const inner = Math.min(most, Math.max(foot, text ? b.wide(text, as) : 0, 20)), tt = text ? b.tall(text, as, inner) : 0, fh = foot ? Math.max(line(b, cap), 16) : 0;
      const bw = inner + px * 2, h = Math.max(40, py * 2 + tt + (tt && fh ? 2 : 0) + fh), bx = mine ? b.w - bw : 0;
      const body = b.path("bubble", "", bx + bw / 2, h / 2, bw, h, rounded(bw, h, corners(b, h, mine, on(p, "tail"))), c.paint);
      b.say(body, { role: "none" });
      if (text) b.words("text", "bubble", text, bx + px, py, inner, as, c.ink);
      const fy = h - py - fh, right = bx + px + inner;
      if (note) b.words("note", "bubble", note, right - foot, fy + (fh - b.tall(note, cap, nw)) / 2, nw, cap, c.note, "right");
      if (mine) {
        const tx = right - tick / 2, cy = fy + fh / 2, cold = c.ink, warm = b.on("main", 3, "accent", "accent-300", "onMain");
        const sent = b.say(b.icon("sent", "bubble", "check", tx, cy, 16, cold, cold, "line"), { role: "image", label: "Sent" });
        const one = b.say(b.icon("read1", "bubble", "check", tx - 3, cy, 16, warm, warm, "line"), { role: "image", label: "Read" }), two = quiet(b, b.icon("read2", "bubble", "check", tx + 3, cy, 16, warm, warm, "line"));
        for (const n of [one, two]) { b.rest(n, { opacity: 0, scale: 0.6, duration: 0.12 }); b.when(n, "read", true, "read", { duration: 0.25, ease: bouncy(b) }); }
        b.when(sent, "read", true, "read", { opacity: 0, duration: 0.1 });
        void read;
      }
      b.finish(h);
    },
  },
  {
    id: "typing", kin, group: "Elements", name: "Typing dots", about: "Three dots that bounce in turn while someone writes.", icon: "more", width: 72,
    props: [turn("tail", "Has a tail"), ALOUD],
    start: { tail: true, aloud: "Typing" },
    sets: [["open", "It shows"]],
    states: [{ name: "Typing", set: { open: true } }],
    build(b, p) {
      const c = tone(b, false), w = 72, h = 44, dot = 8, open = b.input("open", true);
      b.w = w;
      const body = b.path("bubble", "", w / 2, h / 2, w, h, rounded(w, h, corners(b, h, false, on(p, "tail"))), c.paint);
      b.say(body, { role: "status", label: t(p, "aloud") || "Typing" });
      b.rest(body, { opacity: 0, scale: 0.8, duration: 0.15 });
      const ink = b.on(c.fill, 3, "quiet", "text", "ink");
      const dots = [-1, 0, 1].map((i) => quiet(b, b.oval(`dot${i + 2}`, "bubble", w / 2 + i * 14, h / 2, dot, dot, { fill: ink })));
      // One movement for all three, each a little after the one before. With less motion the player keeps them still.
      let go = null;
      for (const [i, n] of dots.entries()) {
        const d = i * 0.15, k = b.moves(n, "bounce", 1.2, { y: [[0, 0], [d, 0, "out"], [d + 0.18, -5, "in"], [d + 0.36, 0], [1.2, 0]], opacity: [[0, 0.55], [d, 0.55], [d + 0.18, 1], [d + 0.36, 0.55], [1.2, 0.55]] }, true);
        go ??= k;
      }
      b.when(body, "open", true, "open", { duration: 0.25, ease: bouncy(b) }, go ? [go] : []);
      b.rule(body, { when: { input: open, is: false }, then: [{ stop: b.id("bounce") }] });
      b.finish(h);
    },
  },
  {
    id: "comment", kin, group: "Elements", name: "Comment", about: "What someone said, with who and when, and buttons to like it or reply.", icon: "post", width: 342,
    props: [words("label", "Name"), words("note", "When", { hint: "2h" }), { id: "text", name: "Words", type: "long" }, PICTURE, words("count", "Likes", { hint: "None" }), words("button", "Reply button", { hint: "None" }), turn("on", "Starts liked")],
    start: { label: "Chiamaka Obi", note: "2h", text: "Made this on Sunday and the whole family asked for seconds. Less pepper next time!", picture: "", count: "18", button: "Reply", on: false },
    sets: [["on", "It is liked"], ["count", "How many likes, one more when liked"]],
    states: [{ name: "Normal" }, { name: "Liked", set: { on: true } }, { name: "Pointed at", set: { "~hover": true } }],
    build(b, p) {
      const who = t(p, "label"), note = t(p, "note"), text = t(p, "text"), reply = t(p, "button"), raw = t(p, "count").replace(/[,\s]/g, ""), has = /^\d{1,9}$/.test(raw), n = has ? Number(raw) : 0;
      b.reads(who, text);
      const s = 40, left = s + 12, room = Math.max(60, b.w - left), cap = "words-caption", nameAs = "words-label", backs = ["paper", "card-fill", "soft"];
      const ink = onAll(b, backs, 4.5, "ink", "text"), soft = onAll(b, backs, 4.5, "quiet", "text", "ink"), strong = onAll(b, backs, 4.5, "link", "main", "ink");
      const root = quiet(b, b.box("root", "", 0, 0, b.w, 100, { fill: CLEAR }));
      face(b, "face", "root", s / 2, s / 2, s, who, t(p, "picture"));
      const nw = note ? Math.min(b.wide(note, cap), room * 0.4) : 0, nameRoom = Math.max(20, room - (nw ? nw + 8 : 0)), wide = who ? Math.min(nameRoom, b.wide(who, nameAs)) : 0;
      let y = 0, top = 0;
      if (who) top = quiet(b, b.words("name", "root", who, left, 0, wide, nameAs, ink)).look.height;
      if (note) top = Math.max(top, quiet(b, b.words("note", "root", note, left + (wide ? wide + 8 : 0), (line(b, nameAs) - line(b, cap)) / 2, nw, cap, soft)).look.height);
      y = top ? top + 4 : 0;
      if (text) y += quiet(b, b.words("text", "root", text, left, y, room, "words-body", ink)).look.height + 2;
      // Like and reply, under the words. Their places to press reach out past the words so the icons line up with them.
      const ax = left - 12, liked = b.input("on", on(p, "on")), cw = has ? b.wide(String((n + 1) * 10), cap) : 0, lw = 44 + (has ? cw - 6 : 0);
      const like = b.box("like", "root", ax, y, lw, 44, { fill: CLEAR, corners: "corner-round" });
      b.say(like, { role: "button", label: "Like", checked: liked });
      b.hover(like, { fill: "soft" });
      const count = has ? b.input("count", n) : "";
      b.rule(like, { when: { press: true }, if: [{ input: liked, is: false }], then: [b.set("on", true), ...(has ? [{ set: count, by: 1 }] : []), { emit: "changed" }, { feel: "tick" }] });
      b.rule(like, { when: { press: true }, if: [{ input: liked, is: true }], then: [b.set("on", false), ...(has ? [{ set: count, by: -1 }] : []), { emit: "changed" }, { feel: "tick" }] });
      const full = onAll(b, backs, 3, "error-500", "error-600", "bad-text", "main"), hx = ax + 22;
      const heart = quiet(b, b.icon("heart", "like", "heart", hx, y + 22, 20, soft)), red = quiet(b, b.icon("heart-full", "like", "heart", hx, y + 22, 20, full, full, "solid"));
      b.rest(red, { opacity: 0, scale: 0.3, duration: 0.12 });
      b.when(red, "on", true, "on", { duration: 0.35, ease: "back" });
      b.when(heart, "on", true, "on", { opacity: 0, duration: 0.1 });
      if (has) { const w = quiet(b, b.words("likes", "like", String(n), ax + 36, y + (44 - line(b, cap)) / 2, cw, cap, soft)); w.counts = { input: count, times: 1, after: "", places: 0 }; }
      let low = y + 44;
      if (reply) {
        const rx = ax + lw + 4, most = Math.max(44, b.w - rx), rw = Math.min(most, Math.max(44, b.wide(reply, "words-label") + 24)), tall = b.tall(reply, "words-label", rw - 24), rh = Math.max(44, tall + 12);
        const r = b.box("reply", "root", rx, y, rw, rh, { fill: CLEAR, corners: "corner-1" });
        b.say(r, { role: "button", label: reply });
        b.hover(r, { fill: "soft" });
        b.press(r, { emit: "pressed" });
        quiet(b, b.words("reply-text", "reply", reply, rx + 12, y + (rh - tall) / 2, rw - 24, "words-label", strong, "center"));
        low = Math.max(low, y + rh);
      }
      root.look.height = low; root.look.y = low / 2;
      b.finish(low);
    },
  },
  {
    id: "notification", kin, group: "Elements", name: "Notification", about: "A notice from an app, with its icon, what happened and when. It can be closed.", icon: "aside", width: 358, keeps: "middle",
    props: [icon(), words("title", "Title"), words("text", "Words"), words("note", "When", { hint: "now" }), turn("close", "Can be closed")],
    start: { icon: "wallet", title: "Payment received", text: "Tunde sent you ₦12,500 for Saturday's dinner.", note: "now", close: true },
    sets: [["open", "It shows"]],
    states: [{ name: "Showing", set: { open: true } }, { name: "Pointed at", set: { open: true, "~hover": true } }],
    build(b, p) {
      const title = t(p, "title"), text = t(p, "text"), note = t(p, "note"), sign = t(p, "icon") || "bell", close = on(p, "close"), pad = b.num("space-4") + 2, tile = 40, cap = "words-caption";
      b.reads(title, text);
      const open = b.input("open", true), left = pad + tile + 12, room = Math.max(60, b.w - left - (close ? 46 : pad));
      const back = "card-fill", over = b.apart("quiet", "soft") >= 4.5 && b.apart("ink", "soft") >= 4.5 ? "soft" : back;
      const ink = b.on(back, 4.5, "ink", "text"), soft = onAll(b, [back, over], 4.5, "quiet", "text", "ink");
      const body = b.sheet("body", "", 0, 0, b.w, 100, b.clean ? "high" : "middle", { corners: b.clean ? "corner-3" : "card-corners" });
      b.say(body, { role: "button", label: [title, text, note].filter(Boolean).join(". ") || "Notification" });
      b.hover(body, { fill: over });
      b.press(body, { emit: "pressed" });
      const nw = note ? Math.min(b.wide(note, cap), room * 0.35) : 0, tr = Math.max(20, room - (nw ? nw + 8 : 0));
      let y = pad, top = 0;
      if (title) top = quiet(b, b.words("title", "body", title, left, y, tr, "words-label", ink)).look.height;
      if (note) top = Math.max(top, quiet(b, b.words("note", "body", note, left + room - nw, y + Math.max(0, (line(b, "words-label") - line(b, cap)) / 2), nw, cap, soft, "right")).look.height);
      y += top;
      if (text) y += (top ? 2 : 0) + quiet(b, b.words("text", "body", text, left, y + (top ? 2 : 0), room, "words-body-small", soft)).look.height;
      const h = Math.max(tile + pad * 2, y + pad, close ? 52 : 0);
      body.look.height = h; body.look.y = h / 2;
      const app = quiet(b, b.box("app", "body", pad, pad, tile, tile, { fill: "main", corners: b.fun ? 12 : b.clean ? "corner-1" : "corner-2", ...(b.fun && { stroke: "ink", line: 2 }) }));
      quiet(b, b.icon("app-icon", "app", sign, pad + tile / 2, pad + tile / 2, 22, b.on("main", 3, "onMain", "white", "paper")));
      void app;
      if (close) {
        const hit = b.box("close", "body", b.w - 46, 2, 44, 44, { fill: CLEAR, corners: "corner-round" }, { stops: true });
        b.say(hit, { role: "button", label: "Close" });
        b.hover(hit, { fill: "soft" });
        b.press(hit, b.set("open", false), { emit: "closed" });
        quiet(b, b.icon("close-icon", "close", "close", b.w - 24, 24, 18, b.on(back, 3, "quiet", "text", "ink")));
      }
      b.rest(body, { opacity: 0, y: -16, duration: 0.18 });
      b.rule(body, { when: { input: open, is: true }, then: [{ state: "open" }] });
      (body.states ??= {}).open = { duration: 0.35, ease: bouncy(b) };
      b.finish(h);
    },
  },
  {
    id: "audio", kin, group: "Elements", name: "Audio player", about: "Plays a sound or a song, with a line and the time played. Your app plays it and moves the line.", icon: "play", width: 342,
    props: [words("title", "Title"), words("note", "How long", { hint: "3:40" }), { id: "value", name: "Starts at", type: "range" }, ALOUD],
    start: { title: "Morning birdsong", note: "3:40", value: 0.32 },
    sets: [["playing", "It is playing"], ["value", "How far along, 0 to 1"]],
    states: [{ name: "Paused" }, { name: "Playing", set: { playing: true, value: 0.55 } }, { name: "Pointed at", set: { "~hover": true } }],
    build(b, p) {
      const title = t(p, "title"), note = t(p, "note"), v = Math.min(1, Math.max(0, Number(p.value) || 0)), pad = b.num("space-5"), s = 48, cap = "words-caption";
      b.reads(title);
      const playing = b.input("playing", false), value = b.input("value", v), left = pad + s + 14, room = Math.max(60, b.w - left - pad);
      const body = quiet(b, b.sheet("body", "", 0, 0, b.w, 100, "low"));
      const ink = b.on("card-fill", 4.5, "ink", "text"), soft = b.on("card-fill", 4.5, "quiet", "text", "ink");
      // The time played, then how long: 1:10 / 3:40. A length that isn't a time is shown as it is.
      const long = secondsOf(note), after = ` / ${note.trim()}`, shown = long ? `${clock(long * v)}${after}` : note;
      const nw = note ? Math.min(long ? roomFor(b, note, after, cap) : b.wide(note, cap), room * 0.5) : 0, tr = Math.max(20, room - (nw ? nw + 8 : 0));
      let top = 0;
      if (title) top = quiet(b, b.words("title", "body", title, left, pad, tr, "words-label", ink)).look.height;
      if (note) {
        const n = quiet(b, b.words("note", "body", shown, left + room - nw, pad + (title ? Math.max(0, (line(b, "words-label") - line(b, cap)) / 2) : 0), nw, cap, soft, "right"));
        if (long) played(n, value, long, after);
        top = Math.max(top, n.look.height);
      }
      const ly = pad + top + (top ? 8 : 0) + 10, h = Math.max(s + pad * 2, ly + 10 + pad);
      body.look.height = h; body.look.y = h / 2;
      seek(b, value, v, left, ly, room, title ? `Where ${title} is` : "Where it is");
      player(b, "play", "body", pad + s / 2, h / 2, s, playing, "button-fill", b.on("button-fill", 3, "button-text", "onMain", "paper"), t(p, "aloud") || (title ? `Play ${title}` : "Play"));
      b.finish(h);
    },
  },
  {
    id: "video", kin, group: "Elements", name: "Video player", about: "A picture with a big play button, a line for how far along, and full screen. Your app plays the video.", icon: "video", width: 342,
    props: [PICTURE, words("note", "How long", { hint: "4:05" }), { id: "value", name: "Starts at", type: "range" }, ALOUD],
    start: { picture: "", note: "4:05", value: 0.2, aloud: "Play the video" },
    sets: [["playing", "It is playing"], ["value", "How far along, 0 to 1"], ["full", "It is full screen"]],
    states: [{ name: "Paused" }, { name: "Playing", set: { playing: true, value: 0.5 } }, { name: "Full screen", set: { full: true } }, { name: "Pointed at", set: { "~hover": true } }],
    build(b, p) {
      const note = t(p, "note"), pic = t(p, "picture"), v = Math.min(1, Math.max(0, Number(p.value) || 0)), at = b.fun ? 8 : 6, cap = "words-caption";
      b.reads(note);
      const playing = b.input("playing", false), value = b.input("value", v), full = b.input("full", false);
      const body = quiet(b, b.sheet("body", "", 0, 0, b.w, 100, "low")), pw = b.w - at * 2, ph = Math.round(pw * 9 / 16), inner = Math.max(0, b.num("card-corners") - at);
      // The picture is the place to press: it plays and pauses.
      const shown = !!(pic && b.doc.assets?.[pic]), place = shown
        ? b.part("image", "picture", "body", at, at, pw, ph, { corners: inner }, { look: { image: pic, fit: "cover" } as never })
        : b.box("picture", "body", at, at, pw, ph, { fill: "soft", corners: inner });
      b.say(place, { role: "button", label: t(p, "aloud") || "Play the video", checked: playing });
      b.press(place, b.set("playing", "flip"), { emit: "changed" }, { feel: "tick" });
      const s = 64, cx = b.w / 2, cy = at + ph / 2, ring = b.oval("big", "picture", cx, cy, s, s, { fill: "raised", shadow: b.clean ? b.shadow("high") : b.shadow("middle"), ...(b.fun && { stroke: "ink", line: 2 }) });
      quiet(b, ring);
      const pink = b.on("raised", 3, "main", "link", "ink");
      quiet(b, b.icon("big-icon", "big", "play", cx + (b.flip ? -2 : 2), cy, 28, pink, pink, "solid"));
      b.hover(ring, { scale: 1.08 });
      b.rest(ring, { duration: 0.2 });
      b.when(ring, "playing", true, "playing", { opacity: 0, scale: 0.7, duration: 0.2, ease: "in" });
      // Under the picture: how far along, how long, and full screen.
      const long = secondsOf(note), after = ` / ${note.trim()}`, shownNote = long ? `${clock(long * v)}${after}` : note;
      const ink = b.on("card-fill", 4.5, "quiet", "text", "ink"), nw = note ? Math.min(long ? roomFor(b, note, after, cap) : b.wide(note, cap), pw * 0.4) : 0;
      // With big letters the time can take two lines: the row grows for it.
      const rh = Math.max(48, (note ? b.tall(shownNote, cap, nw) : 0) + 12), ry = at + ph + 2;
      const lx = at + 14, lw = Math.max(40, b.w - lx - 44 - at - (nw ? nw + 18 : 4));
      seek(b, value, v, lx, ry + rh / 2, lw, "Where the video is");
      if (note) {
        const n = quiet(b, b.words("note", "body", shownNote, lx + lw + 12, ry + (rh - b.tall(shownNote, cap, nw)) / 2, nw, cap, ink, "right"));
        if (long) played(n, value, long, after);
      }
      const fs = b.box("full", "body", b.w - at - 44, ry + (rh - 44) / 2, 44, 44, { fill: CLEAR, corners: "corner-round" });
      b.say(fs, { role: "button", label: "Full screen", checked: full });
      b.hover(fs, { fill: "soft" });
      b.press(fs, b.set("full", "flip"), { emit: "changed" }, { feel: "tick" });
      const grow = quiet(b, b.icon("full-icon", "full", "fullscreen", fs.look.x, fs.look.y, 20, ink)), back = quiet(b, b.icon("full-exit", "full", "fullscreen-exit", fs.look.x, fs.look.y, 20, ink));
      b.rest(back, { opacity: 0, duration: 0.12 });
      b.when(back, "full", true, "full", { duration: 0.15 });
      b.when(grow, "full", true, "full", { opacity: 0, duration: 0.12 });
      const h = ry + rh + at - 2;
      body.look.height = h; body.look.y = h / 2;
      b.finish(h);
    },
  },
  {
    id: "voice-note", kin, group: "Elements", name: "Voice note", about: "A recorded message in a chat. Its bars fill as it plays.", icon: "pause", width: 280,
    props: [SIDE, words("note", "How long", { hint: "0:42" }), { id: "value", name: "Starts at", type: "range" }, turn("tail", "Has a tail"), ALOUD],
    start: { side: "theirs", note: "0:42", value: 0, tail: true, aloud: "Play voice note" },
    sets: [["playing", "It is playing"], ["value", "How far along, 0 to 1"]],
    states: [{ name: "Ready" }, { name: "Playing", set: { playing: true, value: 0.45 } }, { name: "Mine", props: { side: "mine" }, set: { value: 0.7 } }, { name: "Pointed at", set: { "~hover": true } }],
    build(b, p) {
      const mine = t(p, "side") === "mine", note = t(p, "note"), v = Math.min(1, Math.max(0, Number(p.value) || 0)), cap = "words-caption", pad = 8, s = 44;
      b.reads(note);
      const c = tone(b, mine), playing = b.input("playing", false), value = b.input("value", v);
      const nw = note ? Math.min(b.wide(note, cap), b.w * 0.3) : 0, nt = note ? b.tall(note, cap, nw) : 0, h = Math.max(60, nt + 24);
      const body = quiet(b, b.path("bubble", "", b.w / 2, h / 2, b.w, h, rounded(b.w, h, corners(b, h, mine, on(p, "tail"))), c.paint));
      void body;
      const knob = mine ? c.ink : "main", sign = mine ? b.on(c.ink, 3, "main", "link", "ink") : b.on("main", 3, "onMain", "white", "paper");
      player(b, "play", "bubble", pad + s / 2 + 2, h / 2, s, playing, knob, sign, t(p, "aloud") || "Play voice note");
      if (note) {
        // How long it is, and while it plays, the time played so far.
        const long = secondsOf(note), total = quiet(b, b.words("note", "bubble", note, b.w - 14 - nw, (h - nt) / 2, nw, cap, c.note, "right"));
        if (long) {
          const so = played(quiet(b, b.words("played", "bubble", clock(long * v), b.w - 14 - nw, (h - nt) / 2, nw, cap, c.note, "right")), value, long, "");
          b.rest(so, { opacity: 0, duration: 0.12 });
          b.when(so, "playing", true, "playing", { duration: 0.12 });
          b.when(total, "playing", true, "playing", { opacity: 0, duration: 0.12 });
        }
      }
      // The bars: always the same shape, so the same note looks the same everywhere.
      const x0 = pad + s + 14, x1 = b.w - 14 - (nw ? nw + 12 : 0), room = Math.max(20, x1 - x0), n = Math.max(8, Math.min(36, Math.floor(room / 6))), each = room / n, bw = Math.min(3, each - 2);
      for (let i = 0; i < n; i++) {
        const r = Math.abs(Math.sin(i * 12.9898 + 1) * 43758.5453) % 1, k = (0.25 + 0.75 * r) * (0.45 + 0.55 * Math.sin((Math.PI * (i + 0.5)) / n)), bh = Math.round(6 + 20 * k), x = x0 + each * i + (each - bw) / 2;
        const low = quiet(b, b.box(`bar${i + 1}`, "bubble", x, (h - bh) / 2, bw, bh, { fill: c.weak, corners: "corner-round", opacity: mine ? 0.45 : 1 }));
        const lit = quiet(b, b.box(`lit${i + 1}`, "bubble", x, (h - bh) / 2, bw, bh, { fill: c.strong, corners: "corner-round" }));
        lit.bind = [{ input: value, property: "opacity", from: [i / n, (i + 1) / n], to: [0, 1], time: 0.15 }];
        void low;
      }
      b.finish(h);
    },
  },
  {
    id: "story-ring", kin, group: "Elements", name: "Story ring", about: "Someone's picture in a bright ring while they have a story you have not seen.", icon: "ellipse", width: 88,
    props: [words("label", "Name"), PICTURE, ALOUD],
    start: { label: "Adaeze", picture: "" },
    sets: [["seen", "It has been seen"]],
    states: [{ name: "New" }, { name: "Seen", set: { seen: true } }, { name: "Pointed at", set: { "~hover": true } }],
    build(b, p) {
      const who = t(p, "label"), s = 72, lw = b.fun ? 4 : 3, gap = 3, cap = "words-caption";
      b.reads(who);
      b.w = Math.max(b.w, s);
      const cx = b.w / 2, cy = s / 2, r = (s - lw) / 2, seen = b.input("seen", false);
      const tall = who ? b.tall(who, cap, b.w) : 0, h = s + (who ? 6 + tall : 0);
      const hit = b.box("body", "", 0, 0, b.w, h, { fill: CLEAR, corners: "corner-2" });
      b.say(hit, { role: "button", label: t(p, "aloud") || (who ? `${who}, story` : "Story") });
      b.press(hit, b.set("seen", true), { emit: "pressed" }, { feel: "tap" });
      // The ring: the main colour, with the second colour coming in from the bottom left, piece by piece.
      const ring = quiet(b, b.box("ring", "body", cx - s / 2, 0, s, s, { fill: CLEAR }));
      quiet(b, b.oval("ring-main", "ring", cx, cy, s - lw, s - lw, { stroke: "main", line: lw }));
      const n = 16, step = (Math.PI * 2) / n;
      for (let i = 0; i < n; i++) {
        const a0 = i * step, a1 = a0 + step + 0.02, mid = a0 + step / 2, k = (1 + Math.cos(mid - (Math.PI * 3) / 4)) / 2;
        if (k < 0.04) continue;
        quiet(b, b.path(`ring${i + 1}`, "ring", cx, cy, s - lw, s - lw, arc(r, a0, a1), { stroke: "accent", line: lw, opacity: +k.toFixed(2) }));
      }
      const grey = quiet(b, b.oval("ring-seen", "body", cx, cy, s - lw, s - lw, { stroke: "edge-strong", line: 1.5 }));
      b.rest(grey, { opacity: 0, duration: 0.2 });
      b.when(grey, "seen", true, "seen", { duration: 0.3 });
      b.rest(ring, { duration: 0.2 });
      b.when(ring, "seen", true, "seen", { opacity: 0, duration: 0.3 });
      b.hover(ring, { scale: 1.05 });
      face(b, "face", "body", cx, cy, s - lw * 2 - gap * 2, who, t(p, "picture"));
      if (who) quiet(b, b.words("name", "body", who, 0, s + 6, b.w, cap, onAll(b, ["paper", "card-fill"], 4.5, "ink", "text"), "center"));
      void seen;
      b.finish(h);
    },
  },
  {
    id: "call-controls", kin, group: "Elements", name: "Call controls", about: "Round buttons for a call: mute, camera, speaker, and a red one to end it.", icon: "phone", width: 342,
    props: [words("t1", "Mute says"), words("t2", "Camera says"), words("t3", "Speaker says"), words("t4", "End says")],
    start: { t1: "Mute", t2: "Camera", t3: "Speaker", t4: "End" },
    sets: [["muted", "Sound is off"], ["camera", "The camera is on"], ["speaker", "The speaker is on"]],
    states: [{ name: "Normal" }, { name: "Muted, camera off", set: { muted: true, camera: false } }, { name: "Speaker on", set: { speaker: true } }, { name: "Pointed at", set: { "~hover": true } }],
    build(b, p) {
      const says = [1, 2, 3, 4].map((i) => t(p, `t${i}`)), each = b.w / 4, s = Math.min(60, each - 12), cap = "words-caption", backs = ["paper", "card-fill"];
      b.reads(...says);
      b.input("muted", false); b.input("camera", true); b.input("speaker", false);
      const low = Math.max(0, ...says.map((x) => (x ? b.tall(x, cap, each - 4) : 0))), h = s + (low ? 8 + low : 0), cy = s / 2;
      const ink = onAll(b, backs, 4.5, "text", "ink"), c = b.button("second"), lit = "ink", litInk = b.on(lit, 3, "paper", "card-fill", "white");
      const end = b.button("danger").body.fill!, endInk = b.on(end, 3, "white", "paper", "onMain");
      const all: [string, string, string, string, string, boolean][] = [["mute", "muted", "mic", "mic-off", "Mute", true], ["camera", "camera", "video", "video-off", "Camera", false], ["speaker", "speaker", "volume-high", "volume-high", "Speaker", true], ["end", "", "call-end", "", "End call", true]];
      all.forEach(([name, input, sign, other, label, litWhen], k) => {
        const x = each * k, mid = x + each / 2, say = says[k];
        const hit = b.box(name, "", x, 0, each, h, { fill: CLEAR, corners: "corner-2" });
        b.say(hit, { role: "button", label: say || label, ...(input && { checked: b.id(input) }) });
        const ball = quiet(b, b.oval(`${name}-ball`, name, mid, cy, s, s, input ? { ...c.body, ...(b.fun && { shadow: undefined }) } : { fill: end, ...(b.fun && { stroke: "ink", line: 2 }), ...(b.soft && { shadow: { x: 0, y: 4, blur: 12, color: `${b.color(end).slice(0, 7)}47` } }) }));
        b.hover(ball, input ? { fill: c.over } : { scale: 1.06 });
        const size = Math.round(s * 0.42);
        if (!input) {
          b.press(hit, { emit: "pressed" }, { feel: "tap" });
          quiet(b, b.icon(`${name}-icon`, name, sign, mid, cy, size, endInk));
        } else {
          b.press(hit, b.set(input, "flip"), { emit: "changed" }, { feel: "tick" });
          const a = quiet(b, b.icon(`${name}-icon`, name, sign, mid, cy, size, c.text)), z = quiet(b, b.icon(`${name}-other`, name, other, mid, cy, size, litInk));
          b.rest(z, { opacity: 0, duration: 0.12 });
          b.when(ball, input, litWhen, "lit", { fill: lit, ...(c.body.stroke && { stroke: lit }), duration: 0.15 });
          b.when(z, input, litWhen, "lit", { duration: 0.15 });
          b.when(a, input, litWhen, "lit", { opacity: 0, duration: 0.12 });
        }
        if (say) quiet(b, b.words(`${name}-text`, name, say, x + 2, s + 8, each - 4, cap, ink, "center"));
      });
      b.finish(h);
    },
  },
];
void ({} as Props);
