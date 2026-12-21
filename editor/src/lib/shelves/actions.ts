// Elements on one shelf of the library. See element-parts.ts for the pieces they share, and elements.ts for how one is made.
import { breakLines } from "../compose";
import type { Kind, Kit, Paint, Prop, Props } from "../element-kit";
import { ALOUD, button, hug, icon, OFF, on, pick, snug, t, turn, words } from "../element-parts";
import type { Look, Shadow } from "../model";

const CLEAR = "#FFFFFF00";
/** The first colour that can be read on every one of these. */
function onAll(b: Kit, backs: string[], need: number, ...ids: string[]) {
  const worst = (id: string) => Math.min(...backs.map((x) => b.apart(id, x)));
  return ids.find((id) => worst(id) >= need) ?? ids.reduce((a, x) => (worst(x) > worst(a) ? x : a));
}
/** Stops presses while an input says so, as `shut` does for "off". */
function stopper(b: Kit, name: string, input: string, w: number, h: number) {
  const n = b.box(name, "", 0, 0, w, h, { fill: "#FFFFFF01" }, { stops: true, access: { role: "none" } });
  b.rest(n, { opacity: 0, duration: 0 });
  b.when(n, input, true, input, { duration: 0 });
}
/** A shadow for something solid that floats, in this look. */
function lift(b: Kit, fill: string): Shadow | string | undefined {
  if (b.clean) return b.shadow("high");
  if (b.fun) return { x: 0, y: 4, blur: 0, color: b.mix(fill, "#000000", 0.38) };
  return { x: 0, y: 6, blur: 16, color: `${b.color(fill).slice(0, 7)}52` };
}
const ease = (b: Kit) => (b.style.moves.way === "bouncy" ? "back" : "out");
const grouped = (n: number) => String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+$)/g, ",");
const inner = (b: Kit, by: number) => Math.max(0, b.num("button-corners") - by);

export const SHELF: Kind[] = [
  {
    id: "button-group", kin: "Actions", group: "Elements", name: "Button group", about: "A few buttons joined in a row. It can keep one of them chosen.", icon: "row", width: 320,
    props: [
      pick("count", "How many", [["2", "2"], ["3", "3"], ["4", "4"]]),
      ...[1, 2, 3, 4].flatMap((i): Prop[] => { const when = (p: Props) => Number(p.count) >= i; return [words(`t${i}`, "Says", { under: `Button ${i}`, when }), icon({ id: `i${i}`, when })]; }),
      pick("kind", "Kind", [["second", "Second"], ["main", "Main"]]), turn("keeps", "Keeps one chosen"),
      pick("at", "Starts on", [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]], { when: (p) => on(p, "keeps") }),
    ],
    start: { count: "3", t1: "Day", i1: "", t2: "Week", i2: "", t3: "Month", i3: "", t4: "Year", i4: "", kind: "second", keeps: true, at: "1" },
    sets: [["value", "The one chosen, or pressed last, from 1"], OFF],
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "Second chosen", set: { value: 2 } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const n = Math.min(4, Math.max(2, Number(p.count) || 3)), keeps = on(p, "keeps"), kind = t(p, "kind") === "main" ? "main" : "second", c = b.button(kind);
      const says = Array.from({ length: n }, (_, i) => t(p, `t${i + 1}`)), signs = Array.from({ length: n }, (_, i) => t(p, `i${i + 1}`));
      b.reads(...says);
      b.w = Math.max(b.w, n * 54);
      const value = b.input("value", keeps ? Math.min(n, Number(p.at) || 1) : 0), at = 4, each = b.w / n, pad = 8, size = 20;
      const room = (i: number) => Math.max(8, each - at * 2 - pad * 2 - (signs[i] ? size + (says[i] ? 6 : 0) : 0));
      const tall = Math.max(0, ...says.map((s, i) => (s ? b.tall(s, "words-label", room(i)) : 0))), h = Math.max(52, tall + at * 2 + 20);
      const { shadow, ...plain } = c.body, under = shadow ? b.say(b.box("under", "", 0, 0, b.w, h, { corners: "button-corners", fill: plain.fill, shadow }), { role: "none" }) : null;
      const body = b.say(b.box("body", "", 0, 0, b.w, h, { corners: "button-corners", ...plain }), { role: "none" });
      const chosen = kind === "main" ? "card-fill" : "button-fill", chosenText = kind === "main" ? b.on("card-fill", 4.5, "link", "ink", "text") : b.on("button-fill", 4.5, "button-text", "onMain", "paper", "ink");
      says.forEach((say, k) => {
        const i = k + 1, x = each * k, sign = signs[k], label = say || sign.replace(/-/g, " ") || `Button ${i}`;
        if (k) b.say(b.box(`line${i}`, "body", x - 0.5, 14, 1, h - 28, { fill: kind === "main" ? c.text : b.fun ? "ink" : "edge", opacity: kind === "main" ? 0.35 : 1 }), { role: "none" });
        const hit = b.box(`button${i}`, "body", x + at, at, each - at * 2, h - at * 2, { fill: CLEAR, corners: inner(b, at) });
        b.say(hit, { role: "button", label, off: b.id("off"), ...(keeps && { checked: value, is: i }) });
        b.hover(hit, { fill: c.over });
        b.press(hit, b.set("value", i), ...(keeps ? [{ emit: "changed" }, { feel: "tick" as const }] : [{ emit: "pressed" }]));
        const r = room(k), wide = say ? Math.min(r, b.wide(say, "words-label")) : 0, aside = sign ? size + (say ? 6 : 0) : 0, from = x + (each - wide - aside) / 2, th = say ? b.tall(say, "words-label", r) : 0;
        const parts = [];
        if (sign) parts.push(b.icon(`icon${i}`, `button${i}`, sign, from + size / 2, h / 2, size, c.text));
        if (say) parts.push(b.words(`text${i}`, `button${i}`, say, from + aside, (h - th) / 2, wide, "words-label", c.text, "center"));
        for (const m of parts) b.say(m, { role: "none" });
        if (keeps) {
          b.when(hit, "value", i, "chosen", { fill: chosen, duration: 0.15 });
          for (const m of parts) b.when(m, "value", i, "chosen", m.type === "text" ? { textColor: chosenText, duration: 0.15 } : { fill: chosenText, stroke: chosenText, duration: 0.15 });
        }
      });
      if (under) b.when(under, "off", true, "off", { opacity: 0, duration: 0.15 });
      b.when(body, "off", true, "off", { opacity: 0.45 });
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
  {
    id: "split-button", kin: "Actions", group: "Elements", name: "Split button", about: "One main thing to do, and an arrow beside it for the others.", icon: "caret", width: 200,
    props: [words("text", "Says", { hint: "Save" }), icon(), pick("kind", "Kind", [["main", "Main"], ["second", "Second"]]), turn("hug", "As wide as its words"), words("more", "Arrow reads as", { hint: "More choices" }), ALOUD],
    start: { text: "Save", icon: "", kind: "main", hug: true, more: "More choices" },
    sets: [["open", "Its list is open"], OFF],
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "Open", set: { open: true } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const text = t(p, "text"), sign = t(p, "icon"), kind = t(p, "kind") === "second" ? "second" : "main", c = b.button(kind), aw = 52, at = 4, pad = b.num("space-6"), size = 20;
      hug(b, p, snug(b, text, sign, false) + aw);
      b.w = Math.max(b.w, aw + 56);
      b.reads(text);
      const mainW = b.w - aw, gap = sign && text ? 8 : 0, aside = sign ? size + gap : 0, room = Math.max(8, mainW - pad * 2 - aside), wide = text ? Math.min(room, b.wide(text, "words-button")) : 0, tall = text ? b.tall(text, "words-button", room) : 0;
      const h = Math.max(52, tall + 24), from = (mainW - wide - aside) / 2;
      const { shadow, ...plain } = c.body, under = shadow ? b.say(b.box("under", "", 0, 0, b.w, h, { corners: "button-corners", fill: plain.fill, shadow }), { role: "none" }) : null;
      const body = b.say(b.box("body", "", 0, 0, b.w, h, { corners: "button-corners", ...plain }), { role: "none" });
      const main = b.box("main", "body", at, at, mainW - at - 1, h - at * 2, { fill: CLEAR, corners: inner(b, at) });
      b.say(main, { role: "button", label: t(p, "aloud") || text || "Button", off: b.id("off") });
      b.hover(main, { fill: c.over });
      b.press(main, { emit: "pressed" });
      if (sign) b.say(b.icon("icon", "main", sign, text ? from + size / 2 : mainW / 2, h / 2, size, c.text), { role: "none" });
      if (text) b.say(b.words("text", "main", text, from + aside, (h - tall) / 2, wide, "words-button", c.text, "center"), { role: "none" });
      b.say(b.box("line", "body", mainW - 0.5, 12, 1, h - 24, { fill: kind === "main" ? c.text : b.fun ? "ink" : "edge", opacity: kind === "main" ? 0.4 : 1 }), { role: "none" });
      const more = b.box("more", "body", mainW + 1, at, aw - at - 1, h - at * 2, { fill: CLEAR, corners: inner(b, at) });
      b.say(more, { role: "button", label: t(p, "more") || "More choices", off: b.id("off") });
      b.hover(more, { fill: c.over });
      b.press(more, b.set("open", "flip"), { emit: "changed" }, { feel: "tick" });
      const arrow = b.say(b.icon("arrow", "more", "chevron-down", mainW + aw / 2, h / 2, 20, c.text), { role: "none" });
      b.rest(arrow, { duration: 0.2 });
      b.when(arrow, "open", true, "open", { rotation: 180, duration: 0.25, ease: ease(b) });
      b.when(more, "open", true, "open", { fill: c.over, duration: 0.15 });
      if (under) b.when(under, "off", true, "off", { opacity: 0, duration: 0.15 });
      b.when(body, "off", true, "off", { opacity: 0.45 });
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
  {
    id: "fab", kin: "Actions", group: "Elements", name: "Floating button", about: "The one thing people do most on a screen, floating over it.", icon: "plus", width: 200, says: true, keeps: "bottom",
    props: [icon(), words("text", "Says", { hint: "None" }), pick("kind", "Kind", [["main", "Main"], ["accent", "Second colour"], ["second", "Quiet"]]), turn("big", "Bigger"), ALOUD],
    start: { icon: "plus", text: "", kind: "main", big: false, aloud: "Add a plant" },
    sets: [["away", "It is tucked away"], OFF],
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "With words", props: { text: "New plant" } }, { name: "Tucked away", set: { away: true } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const text = t(p, "text"), sign = t(p, "icon") || "plus", kind = t(p, "kind"), s = on(p, "big") ? 72 : 56, size = on(p, "big") ? 30 : 24;
      const c = kind === "accent" ? { body: { fill: "accent" } as Paint, text: b.on("accent", 4.5, "onAccent", "ink", "black", "white"), over: "" } : b.button(kind === "second" ? "second" : "main");
      const pad = 20, gap = 10;
      if (text) hug(b, p, pad * 2 + size + gap + b.wide(text, "words-button")); else b.w = s;
      b.reads(text);
      const room = Math.max(8, b.w - pad * 2 - size - gap), tall = text ? b.tall(text, "words-button", room) : 0, h = Math.max(s, tall + 24);
      const { shadow: _, ...plain } = c.body;
      const body = b.box("body", "", 0, 0, b.w, h, { corners: b.clean || h > s ? "corner-3" : "corner-round", ...plain, shadow: kind === "second" ? (b.clean ? b.shadow("high") : b.shadow("middle")) : lift(b, plain.fill!) });
      b.say(body, { role: "button", label: t(p, "aloud") || text || sign.replace(/-/g, " "), off: b.id("off") });
      b.hover(body, c.over ? { fill: c.over, scale: 1.04 } : { scale: 1.04 });
      const x = text ? pad + size / 2 : b.w / 2;
      b.say(b.icon("icon", "body", sign, x, h / 2, size, c.text), { role: "none" });
      if (text) b.say(b.words("text", "body", text, pad + size + gap, (h - tall) / 2, room, "words-button", c.text), { role: "none" });
      b.rest(body, { duration: 0.2 });
      b.when(body, "away", true, "away", { opacity: 0, scale: 0.4, y: 24, duration: 0.25, ease: "in" });
      b.when(body, "off", true, "off", { opacity: 0.45 });
      stopper(b, "tucked", "away", b.w, h);
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
  {
    id: "link", kin: "Actions", group: "Elements", name: "Link", about: "Words that take you somewhere.", icon: "next", width: 200,
    props: [words("text", "Says", { hint: "See all plants" }), turn("arrow", "Shows an arrow"), turn("small", "Smaller"), { id: "to", name: "Opens", type: "screen" }, ALOUD],
    start: { text: "See all plants", arrow: true, small: false, to: "" },
    sets: [OFF],
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const text = t(p, "text"), as = on(p, "small") ? "words-label" : "words-body", arrow = on(p, "arrow"), size = 18, ia = arrow ? size + 6 : 0, pad = 6, to = t(p, "to");
      hug(b, p, Math.max(44, b.wide(text, as) + ia + pad * 2));
      b.reads(text);
      const room = Math.max(20, b.w - pad * 2 - ia), k = b.letters(as), lines = text ? breakLines(text, { ...k, width: room } as unknown as Look, true) : [], tall = text ? b.tall(text, as, room) : 0, h = Math.max(44, tall + 12), top = (h - tall) / 2;
      const color = onAll(b, ["paper", "soft"], 4.5, "link", "main", "ink");
      const body = b.box("body", "", 0, 0, b.w, h, { fill: CLEAR, corners: "corner-1" }, to ? { link: { to } } : {});
      b.say(body, { role: "link", label: t(p, "aloud") || text || "Link", off: b.id("off") });
      b.hover(body, { fill: "soft" });
      b.press(body, { emit: "pressed" });
      if (text) b.say(b.words("text", "body", text, pad, top, room, as, color), { role: "none" });
      const line = lines.length ? tall / lines.length : 0, thick = b.fun ? 2 : 1.5;
      lines.forEach((l, i) => { if (l.trim()) b.say(b.box(`under${i + 1}`, "body", pad, top + line * i + line / 2 + k.fontSize * 0.5, Math.min(room, b.wide(l, as)), thick, { fill: color }), { role: "none" }); });
      if (arrow) {
        const last = lines.length ? Math.min(room, b.wide(lines.at(-1)!, as)) : 0, cy = lines.length ? top + line * (lines.length - 1) + line / 2 : h / 2;
        b.say(b.icon("arrow", "body", b.flip ? "arrow-left" : "arrow-right", pad + last + (last ? 6 : 0) + size / 2, cy, size, color), { role: "none" });
      }
      b.when(body, "off", true, "off", { opacity: 0.45 });
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
  {
    id: "chip", kin: "Actions", group: "Elements", name: "Chip", about: "A small choice, a filter or a tag. It can be chosen or taken away.", icon: "named", width: 200,
    props: [words("text", "Says", { hint: "Sunny spots" }), icon(), pick("kind", "Kind", [["choose", "Can be chosen"], ["remove", "Can be taken away"], ["plain", "Just pressed"]]), turn("on", "Starts chosen", { when: (p) => p.kind === "choose" }), ALOUD],
    start: { text: "Sunny spots", icon: "", kind: "choose", on: false },
    sets: [["on", "It is chosen"], ["gone", "It was taken away"], OFF],
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "Chosen", set: { on: true } }, { name: "Can be taken away", props: { kind: "remove", icon: "leaf" } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const text = t(p, "text"), kind = t(p, "kind") || "choose", choose = kind === "choose", remove = kind === "remove", sign = t(p, "icon") || (choose ? "plus" : "");
      const as = "words-label", pad = 12, size = 18, gap = sign && text ? 6 : 0, aside = sign ? size + gap : 0, xw = remove ? 44 : 0;
      hug(b, p, Math.max(44, pad + aside + b.wide(text, as) + (remove ? xw : pad)));
      b.w = Math.max(b.w, 44 + xw);
      b.reads(text);
      const mainW = b.w - xw, room = Math.max(8, mainW - pad - aside - (remove ? 0 : pad)), wide = text ? Math.min(room, b.wide(text, as)) : 0, tall = text ? b.tall(text, as, room) : 0;
      const ph = Math.max(32, tall + 12), h = Math.max(44, ph), from = text ? pad : (mainW - size) / 2;
      const fill = b.soft ? "soft" : "card-fill", edge: Paint = b.fun ? { stroke: "ink", line: 2 } : b.clean ? { stroke: "edge-strong", line: 1 } : {};
      const ink = b.on(fill, 4.5, "ink", "text"), over = ["soft", "edge", "paper", "card-fill"].find((x) => x !== fill && b.apart(ink, x) >= 4.5) ?? fill;
      const onText = b.on("main", 4.5, "onMain", "button-text", "paper", "ink");
      const row = b.say(b.box("row", "", 0, 0, b.w, h, { fill: CLEAR }), { role: "none" });
      const pill = b.say(b.box("pill", "row", 0, (h - ph) / 2, b.w, ph, { fill, corners: ph > 40 ? "corner-3" : "corner-round", ...edge }), { role: "none" });
      b.hover(pill, { fill: over });
      const body = b.box("body", "pill", 0, 0, mainW, h, { fill: CLEAR, corners: "corner-round" });
      b.say(body, { role: choose ? "checkbox" : "button", label: t(p, "aloud") || text || sign.replace(/-/g, " ") || "Chip", off: b.id("off"), ...(choose && { checked: b.input("on", on(p, "on")) }) });
      b.press(body, ...(choose ? [b.set("on", "flip"), { emit: "changed" }, { feel: "tick" as const }] : [{ emit: "pressed" }]));
      const said = [];
      if (sign) said.push(b.icon("icon", "body", sign, from + size / 2, h / 2, size, ink));
      if (text) said.push(b.words("text", "body", text, from + aside, (h - tall) / 2, wide, as, ink));
      if (choose) {
        b.when(pill, "on", true, "on", { fill: "main", ...(!b.fun && { stroke: "main" }), duration: 0.15 });
        const tick = b.icon("tick", "body", "check", from + size / 2, h / 2, size, onText, onText, "line");
        b.rest(tick, { opacity: 0, scale: 0.4, duration: 0.1 });
        b.when(tick, "on", true, "on", { duration: 0.28, ease: "back" });
        for (const n of said) b.when(n, "on", true, "on", n.type === "text" ? { textColor: onText, duration: 0.15 } : { opacity: 0, duration: 0.1 });
        said.push(tick);
      }
      if (remove) {
        const x = b.box("remove", "pill", mainW, 0, xw, h, { fill: CLEAR, corners: "corner-round" });
        b.say(x, { role: "button", label: text ? `Remove ${text}` : "Remove", off: b.id("off") });
        b.press(x, b.set("gone", true), { emit: "changed" }, { feel: "tick" });
        said.push(b.icon("x", "remove", "close", mainW + xw / 2 - 4, h / 2, 16, ink));
        b.rest(row, { duration: 0.2 });
        b.when(row, "gone", true, "gone", { opacity: 0, scale: 0.6, duration: 0.2, ease: "in" });
        stopper(b, "taken", "gone", b.w, h);
      }
      for (const n of said) b.say(n, { role: "none" });
      b.when(row, "off", true, "off", { opacity: 0.45 });
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
  {
    id: "share", kin: "Actions", group: "Elements", name: "Share", about: "Sends something to a friend or another app. Your app opens the phone's own sharing.", icon: "share", width: 200,
    props: [words("text", "Says", { hint: "None" }), pick("kind", "Kind", [["second", "Second"], ["main", "Main"], ["plain", "Plain"]]), turn("small", "Smaller"), ALOUD],
    start: { text: "Share", kind: "second", small: false },
    sets: [OFF],
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "Just the icon", props: { text: "" } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const text = t(p, "text"), small = on(p, "small"), kind = t(p, "kind") || "second";
      if (text) hug(b, p, snug(b, text, "share", small)); else b.w = small ? 44 : 52;
      b.reads(text);
      const { h, body, under, inner: parts } = button(b, "body", "", 0, 0, b.w, { text, kind, icon: "share", small, aloud: t(p, "aloud") || text || "Share" });
      body.access!.off = b.id("off");
      const sign = parts[0], go = b.moves(sign, "send", 0.6, { y: [[0, 0], [0.18, -5, "out"], [0.6, 0, "back"]], x: [[0, 0], [0.18, 4, "out"], [0.6, 0, "back"]] });
      b.press(body, { emit: "pressed" }, go, { feel: "tap" });
      const off = b.on("main-off", 4.5, "text-off", "quiet", "text");
      if (under) b.when(under, "off", true, "off", { opacity: 0, duration: 0.15 });
      b.when(body, "off", true, "off", { fill: kind === "plain" ? CLEAR : "main-off" });
      for (const n of parts) b.when(n, "off", true, "off", n.type === "text" ? { textColor: off } : { fill: off, stroke: off });
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
  {
    id: "like", kin: "Actions", group: "Elements", name: "Like", about: "A heart, a star or a thumb that people press to say they like it. It can count.", icon: "star", width: 96,
    props: [pick("icon", "Shape", [["heart", "Heart"], ["star", "Star"], ["like", "Thumb"], ["bookmark", "Save"]]), words("count", "How many", { hint: "None" }), turn("on", "Starts liked"), ALOUD],
    start: { icon: "heart", count: "24", on: false, aloud: "Like" },
    sets: [["on", "It is liked"], ["count", "How many, one more when liked"], OFF],
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "Liked", set: { on: true } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const sign = t(p, "icon") || "heart", raw = t(p, "count").replace(/[,\s]/g, ""), has = /^\d{1,12}$/.test(raw), n = has ? Number(raw) : 0, as = "words-label", s = 44, size = 24;
      const cw = has ? b.wide(grouped((n + 1) * 10), as) : 0;
      b.w = has ? s + cw + 10 : s;
      b.reads(has ? grouped(n) : "");
      const tall = has ? b.tall(grouped(n), as, cw) : 0, h = Math.max(s, tall + 12), cx = s / 2;
      const ink = onAll(b, ["paper", "soft"], 4.5, "quiet", "text", "ink"), color = ({ heart: ["error-500", "error-600", "bad-text", "main"], star: ["accent", "warning-600", "warning-700", "main"], like: ["main", "link", "ink"], bookmark: ["main", "link", "ink"] } as Record<string, string[]>)[sign] ?? ["main", "link", "ink"];
      const full = onAll(b, ["paper", "soft"], 3, ...color), liked = b.input("on", on(p, "on"));
      const body = b.box("body", "", 0, 0, b.w, h, { fill: CLEAR, corners: "corner-round" });
      b.say(body, { role: "button", label: t(p, "aloud") || "Like", checked: liked, off: b.id("off") });
      b.hover(body, { fill: "soft" });
      const ring = b.oval("burst", "body", cx, h / 2, 40, 40, { stroke: full, line: 2 });
      ring.look.opacity = 0;
      const burst = b.moves(ring, "burst", 0.45, { scale: [[0, 0.4], [0.45, 1.5, "out"]], opacity: [[0, 0.9], [0.45, 0]] });
      const count = has ? b.input("count", n) : "";
      b.rule(body, { when: { press: true }, if: [{ input: liked, is: false }], then: [b.set("on", true), ...(has ? [{ set: count, by: 1 }] : []), burst, { emit: "changed" }, { feel: "tick" }] });
      b.rule(body, { when: { press: true }, if: [{ input: liked, is: true }], then: [b.set("on", false), ...(has ? [{ set: count, by: -1 }] : []), { emit: "changed" }, { feel: "tick" }] });
      const line = b.icon("icon", "body", sign, cx, h / 2, size, b.on("paper", 3, "quiet", "ink"));
      const solid = b.icon("full", "body", sign, cx, h / 2, size, full, full, "solid");
      b.rest(solid, { opacity: 0, scale: 0.3, duration: 0.12 });
      b.when(solid, "on", true, "on", { duration: 0.35, ease: "back" });
      b.when(line, "on", true, "on", { opacity: 0, duration: 0.1 });
      const said = [ring, line, solid];
      if (has) { const w = b.words("count", "body", grouped(n), s, (h - tall) / 2, cw, as, ink); w.counts = { input: count, times: 1, after: "", places: 0 }; said.push(w); }
      for (const m of said) b.say(m, { role: "none" });
      b.when(body, "off", true, "off", { opacity: 0.45 });
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
  {
    id: "copy", kin: "Actions", group: "Elements", name: "Copy", about: "Shows a code or a link with a button that copies it, and says when it has.", icon: "copy", width: 320,
    props: [words("text", "Copies", { hint: "TEQ-4821" }), words("button", "Button", { hint: "Copy" }), words("done", "When copied", { hint: "Copied" }), pick("shape", "Looks like", [["field", "The words and a button"], ["button", "Just a button"], ["round", "A round button"]]), ALOUD],
    start: { text: "TEQ-4821", button: "Copy", done: "Copied", shape: "field" },
    sets: [["copied", "It shows it copied"], OFF],
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "Copied", set: { copied: true } }, { name: "Just a button", props: { shape: "button" } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const value = t(p, "text"), shape = t(p, "shape") || "field", round = shape === "round", field = shape === "field", say = round ? "" : t(p, "button") || (field ? "" : "Copy"), done = round ? "" : t(p, "done") || "Copied";
      const as = "words-label", pad = b.num("space-4"), size = 18, c = b.button(round ? "second" : "main"), most = Math.max(say ? b.wide(say, as) : 0, done ? b.wide(done, as) : 0);
      b.reads(value, say);
      let bw = say ? pad * 2 + size + 6 + most : 44;
      if (field && bw > b.w * 0.45) bw = 44;
      if (!field) { if (bw === 44) b.w = 44; else hug(b, p, bw); bw = b.w; }
      const words = bw > 44 ? [say, done] : ["", ""], room = Math.max(8, bw - pad * 2 - size - 6), tb = Math.max(...words.map((x) => (x ? b.tall(x, as, room) : 0))), bh = Math.max(44, tb + 16);
      const back = b.soft ? "soft" : "field-fill", ink = b.on(back, 4.5, "ink", "text"), vroom = Math.max(20, b.w - pad * 2 - bw - 4), vt = field && value ? b.tall(value, "words-body", vroom) : 0;
      const h = field ? Math.max(52, bh + 8, vt + 24) : bh, by = (h - bh) / 2, bx = field ? b.w - bw - 4 : 0;
      let root = "";
      if (field) {
        const edge: Paint = b.fun ? { stroke: "ink", line: 2 } : b.clean ? { stroke: "field-edge", line: 1.25 } : {};
        b.say(b.box("body", "", 0, 0, b.w, h, { fill: back, corners: "field-corners", ...edge }), { role: "none" });
        root = "body";
        if (value) b.say(b.words("text", "body", value, pad, (h - vt) / 2, vroom, "words-body", ink), { role: "none" });
      }
      const { shadow, ...plain } = c.body;
      const btn = b.box("button", root, bx, by, bw, bh, { ...plain, ...(!field && { shadow }), corners: round ? "corner-round" : field ? Math.max(0, b.num("field-corners") - 4) : "button-corners" });
      b.say(btn, { role: "button", label: t(p, "aloud") || [say || "Copy", value].filter(Boolean).join(" ") || "Copy", off: b.id("off") });
      b.hover(btn, { fill: c.over });
      b.press(btn, { emit: "pressed" }, b.set("copied", true), b.set("copied", false, 2), { feel: "done" });
      const good = b.on("good", 4.5, "good-text", "ink");
      b.when(btn, "copied", true, "copied", { fill: "good", ...(plain.stroke && { stroke: "good-text" }), duration: 0.15 });
      const wide = words[0] || words[1] ? Math.min(room, most) : 0, from = bx + (bw - size - (wide ? 6 + wide : 0)) / 2, ix = from + size / 2;
      const sign = b.say(b.icon("icon", "button", "copy", ix, by + bh / 2, size, c.text), { role: "none" }), tick = b.say(b.icon("tick", "button", "check", ix, by + bh / 2, size + 2, good, good, "line"), { role: "none" });
      b.rest(tick, { opacity: 0, scale: 0.4, duration: 0.12 });
      b.when(tick, "copied", true, "copied", { duration: 0.3, ease: "back" });
      b.when(sign, "copied", true, "copied", { opacity: 0, duration: 0.1 });
      const [w1, w2] = words.map((x, i) => (x ? b.say(b.words(i ? "done" : "say", "button", x, from + size + 6, by + (bh - b.tall(x, as, wide)) / 2, wide, as, i ? good : c.text), { role: "none" }) : null));
      if (w1) b.when(w1, "copied", true, "copied", { opacity: 0, duration: 0.1 });
      if (w2) { b.rest(w2, { opacity: 0, duration: 0.1 }); b.when(w2, "copied", true, "copied", { duration: 0.15 }); }
      b.when(field ? find(b, "body") : btn, "off", true, "off", { opacity: 0.45 });
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
];
/** One of the parts already made. */
const find = (b: Kit, name: string) => b.parts.find((n) => n.id === b.id(name))!;
