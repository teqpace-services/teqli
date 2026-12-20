// The library: twelve elements, each in three looks with all its states. What differs between
// the looks is here and in element-kit.ts; colours, letters and corners come from the style.
import type { Kind, Kit, Prop, Props } from "./element-kit";
import { LOADERS } from "./loaders";
import { KINDS as FIELDS } from "./uses";

const t = (p: Props, k: string) => String(p[k] ?? "").trim();
const on = (p: Props, k: string) => p[k] === true;
const words = (id: string, name: string, more: Partial<Prop> = {}): Prop => ({ id, name, type: "words", ...more });
const icon = (more: Partial<Prop> = {}): Prop => ({ id: "icon", name: "Icon", type: "icon", ...more });
const turn = (id: string, name: string, more: Partial<Prop> = {}): Prop => ({ id, name, type: "on", ...more });
const pick = (id: string, name: string, options: [string, string][], more: Partial<Prop> = {}): Prop => ({ id, name, type: "pick", options, ...more });
const ALOUD = words("aloud", "Read as", { hint: "What a screen reader says", under: "For everyone" });
const OFF: [string, string] = ["off", "It is off"];

/** A button, wherever one is needed. Returns how tall it is. */
function button(b: Kit, name: string, parent: string, x: number, y: number, w: number, o: { text: string; kind: string; icon?: string; small?: boolean; aloud?: string }) {
  const as = o.small ? "words-label" : "words-button", size = o.small ? 18 : 20, pad = b.num(o.small ? "space-5" : "space-6"), c = b.button(o.kind);
  const gap = o.icon && o.text ? 8 : 0, aside = o.icon ? size + gap : 0, room = Math.max(8, w - pad * 2 - aside), wide = Math.min(room, b.wide(o.text, as)), tall = b.tall(o.text, as, room);
  const h = Math.max(o.small ? 44 : 52, tall + 24), from = x + (w - wide - aside) / 2;
  // The shadow is a part of its own, so it can go when the button is off.
  const { shadow, ...plain } = c.body, under = shadow ? b.say(b.box(`${name}-under`, parent, x, y, w, h, { corners: "button-corners", fill: plain.fill, shadow }), { role: "none" }) : null;
  const body = b.box(name, parent, x, y, w, h, { corners: "button-corners", ...plain });
  b.say(body, { role: "button", label: o.aloud || o.text || "Button" });
  b.hover(body, { fill: c.over });
  const parts = [body];
  if (o.icon) parts.push(b.icon(`${name}-icon`, name, o.icon, o.text ? from + size / 2 : x + w / 2, y + h / 2, size, c.text));
  if (o.text) parts.push(b.words(`${name}-text`, name, o.text, from + aside, y + (h - tall) / 2, wide, as, c.text, "center"));
  for (const n of parts.slice(1)) b.say(n, { role: "none" });
  return { h, body, under, inner: parts.slice(1), color: c.text };
}
/** What a button is wide. */
const snug = (b: Kit, text: string, icon: string, small: boolean) => Math.max(icon && !text ? 44 : 72, b.wide(text, small ? "words-label" : "words-button") + (icon ? (small ? 18 : 20) + (text ? 8 : 0) : 0) + 2 * b.num(small ? "space-5" : "space-6"));
/** As wide as what's in it, unless it was given a width. */
function hug(b: Kit, p: Props, need: number) { b.w = p.hug === false ? Math.max(44, b.w) : Math.min(need, Math.max(120, b.doc.board.width - 32)); }

/** The box someone types in. Returns how far down it goes. */
function field(b: Kit, p: Props, y: number, icon: string, round = false) {
  const kind = t(p, "kind") || "text", long = kind === "long", as = kind === "code" ? "words-h4" : "words-body", k = b.letters(as), line = Math.ceil(k.fontSize * k.lineHeight), pad = b.num("space-4") + (round ? 4 : 2);
  const h = long ? line * 4 + 24 : Math.max(50, line + 26), left = pad + (icon ? 30 : 0), edge = b.fun ? "ink" : "field-edge", corners = round && !b.clean ? "corner-round" : "field-corners";
  const ring = b.box("ring", "", -3, y - 3, b.w + 6, h + 6, { stroke: "focus", line: 3, corners: round && !b.clean ? "corner-round" : b.num("field-corners") + 3 });
  ring.look.opacity = 0.4;
  b.rest(ring, { opacity: 0, duration: 0.12 });
  const body = b.box("body", "", 0, y, b.w, h, { fill: b.soft && !round ? "paper" : "field-fill", stroke: edge, line: b.fun ? 2 : b.soft && round ? 1 : 1.25, corners });
  const sign = icon ? b.icon("sign", "body", icon, pad + 10, y + (long ? 25 : h / 2), 20, "quiet") : null;
  const hint = t(p, "hint"), label = t(p, "label") || t(p, "aloud") || hint || "Field", wrong = t(p, "wrong"), bang = 34;
  const text = b.box("text", "body", left, y + (long ? 12 : 0), Math.max(20, b.w - left - pad - bang), long ? line * 4 : h, { text: "ink" }, {
    field: { kind: kind as "text", label, hint, ...(on(p, "required") && { required: true }), ...(wrong && { wrong }), ...(p.autofill === false && { autofill: false }), ...(kind === "amount" && { currency: t(p, "currency") || "₦" }), ...(Number(p.max) > 0 && { max: Number(p.max) }), ...(t(p, "pattern") && { pattern: t(p, "pattern") }) },
    look: { text: hint, align: "left", ...k, ...(kind === "code" && { letterSpacing: 8 }) } as never,
  });
  (text.tokens ??= {}).words = as;
  if (kind === "code") delete text.tokens.words;
  text.field!.hintColor = b.color("quiet"); text.tokens.hintColor = "quiet";
  if (b.shown) { text.look.text = b.shown; text.field!.value = b.shown; }
  const oops = b.icon("bang", "body", "error", b.w - pad - 10, y + (long ? 25 : h / 2), 20, b.on(b.soft && !round ? "paper" : "field-fill", 3, "bad-text"));
  b.rest(oops, { opacity: 0, duration: 0.12 });
  b.when(ring, "text.focused", true, "typing", {});
  b.when(body, "text.focused", true, "typing", { stroke: "focus", duration: 0.12 });
  b.when(body, "text.wrong", true, "wrong", { stroke: "bad-text", duration: 0.12 });
  b.when(oops, "text.wrong", true, "wrong", {});
  // A code that isn't right shakes its head.
  if (kind === "code") { const no = b.moves(body, "no", 0.45, { x: [[0, 0], [0.07, -9], [0.17, 8], [0.27, -6], [0.36, 4], [0.45, 0]] }); b.rule(body, { when: { input: b.id("text.wrong"), is: true }, then: [no] }); }
  b.when(body, "text.off", true, "off", { fill: "edge", stroke: "edge" });
  b.when(text, "text.off", true, "off", { textColor: b.on("edge", 4.5, "quiet", "text", "ink") });
  if (sign) b.when(sign, "text.focused", true, "typing", { fill: "focus", stroke: "focus" });
  return { bottom: y + h, text };
}

/** A tick box's or a switch's row: the words, and the thing itself. */
function choice(b: Kit, p: Props, size: [number, number], draw: (x: number, y: number) => void, side: "left" | "right") {
  const text = t(p, "text"), [w, h] = size, gap = 12;
  if (!text) b.w = Math.max(44, w); else if (p.hug !== false && side === "left") hug(b, p, w + gap + b.wide(text, "words-body"));
  b.reads(text);
  const room = b.w - w - gap, tall = text ? b.tall(text, "words-body", room) : 0, help = t(p, "help"), ht = help && text ? b.tall(help, "words-body-small", room) + 2 : 0, full = Math.max(44, tall + ht + 16), y = (full - tall - ht) / 2, x = side === "left" ? w + gap : 0;
  const row = b.box("row", "", 0, 0, b.w, full, { fill: "#FFFFFF00", corners: "corner-1" });
  b.say(row, { role: side === "left" ? "checkbox" : "switch", label: t(p, "aloud") || [text, help].filter(Boolean).join(". ") || "On or off", checked: b.input("on", on(p, "on")), off: b.id("off") });
  b.press(row, b.set("on", "flip"), { emit: "changed" });
  const said = [];
  if (text) said.push(b.words("text", "row", text, x, y, room, "words-body", "ink"));
  if (ht) said.push(b.words("help", "row", help, x, y + tall + 2, room, "words-body-small", "quiet"));
  draw(side === "left" ? (text ? 0 : (b.w - w) / 2) : b.w - w, text && tall + ht > 34 ? y + (Math.ceil(b.letters("words-body").fontSize * b.letters("words-body").lineHeight) - h) / 2 : (full - h) / 2);
  for (const n of said) b.say(n, { role: "none" });
  b.when(row, "off", true, "off", { opacity: 0.45 });
  b.shut("", b.w, full);
  b.finish(full);
}

const ELEMENTS: Kind[] = [
  {
    id: "button", name: "Button", about: "Something to press. It can also wait and say when it's done.", icon: "button", group: "Elements", width: 160, says: true,
    props: [words("text", "Says", { hint: "Continue" }), icon(), pick("kind", "Kind", [["main", "Main"], ["second", "Second"], ["plain", "Plain"], ["danger", "Careful"]]), turn("small", "Smaller"), turn("hug", "As wide as its words"), turn("waits", "Shows when it is busy"), ALOUD],
    start: { text: "Continue", icon: "", kind: "main", small: false, hug: true, waits: false },
    sets: [OFF, ["stage", "Busy is 1, done is 2, failed is 3"]],
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "Busy", set: { stage: 1 }, props: { waits: true } }, { name: "Done", set: { stage: 2 }, props: { waits: true } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const text = t(p, "text"), small = on(p, "small"), kind = t(p, "kind");
      hug(b, p, snug(b, text, t(p, "icon"), small)); b.reads(text);
      const { h, body, under, inner, color } = button(b, "body", "", 0, 0, b.w, { text, kind, icon: t(p, "icon"), small, aloud: t(p, "aloud") });
      body.access!.off = b.id("off");
      if (on(p, "waits")) {
        const dots = [-1, 0, 1].map((i) => b.oval(`dot${i + 2}`, "body", b.w / 2 + i * 13, h / 2, 8, 8, { fill: color }));
        const tick = b.icon("tick", "body", "check", b.w / 2, h / 2, 24, color, color, "line");
        for (const n of inner) { b.when(n, "stage", 1, "wait", { opacity: 0, duration: 0.15 }); b.when(n, "stage", 2, "done", { opacity: 0, duration: 0.15 }); }
        dots.forEach((n, i) => {
          b.rest(n, { opacity: 0, duration: 0.15 });
          const go = b.moves(n, "wait", 0.9, { y: [[0, 0], [0.1 + i * 0.12, 0, "out"], [0.25 + i * 0.12, -7, "in"], [0.4 + i * 0.12, 0], [0.9, 0]] }, true);
          b.when(n, "stage", 1, "wait", {}, i ? [] : [go]);
          if (!i) for (const is of [0, 2, 3]) b.rule(n, { when: { input: b.id("stage"), is }, then: [{ stop: b.id("wait") }] });
        });
        b.rest(tick, { opacity: 0, scale: 0.4, duration: 0.15 });
        b.when(tick, "stage", 2, "done", { duration: 0.35, ease: "back" });
        b.rule(body, { when: { input: b.id("stage"), is: 3 }, then: [b.moves(body, "no", 0.45, { x: [[0, 0], [0.07, -9], [0.17, 8], [0.27, -6], [0.36, 4], [0.45, 0]] })] });
        body.access = { ...body.access, value: b.id("stage"), says: { 1: "Working on it", 2: "Done", 3: "It didn't work" } };
      }
      const off = b.on("main-off", 4.5, "text-off", "quiet", "text");
      if (under) b.when(under, "off", true, "off", { opacity: 0, duration: 0.15 });
      b.when(body, "off", true, "off", { fill: kind === "plain" ? "#FFFFFF00" : "main-off" });
      for (const n of inner) b.when(n, "off", true, "off", n.type === "text" ? { textColor: off } : { fill: off, stroke: off });
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
  {
    id: "icon-button", name: "Icon button", about: "A small round button for one clear thing.", icon: "plus", group: "Elements", width: 48, says: true,
    props: [icon(), pick("kind", "Kind", [["main", "Main"], ["second", "Second"], ["plain", "Plain"]]), turn("keeps", "Stays on when pressed"), turn("on", "Starts on", { when: (p) => on(p, "keeps") }), ALOUD],
    start: { icon: "heart", kind: "second", keeps: true, on: false, aloud: "Like" },
    sets: [["on", "It is on"], OFF], states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "On", set: { on: true } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const s = (b.w = Math.max(44, b.w)), c = b.button(t(p, "kind")), at = Math.round(s * 0.46), keeps = on(p, "keeps"), name = t(p, "icon") || "plus";
      const body = b.box("body", "", 0, 0, s, s, { corners: b.clean ? "button-corners" : "corner-round", ...c.body }), sign = b.icon("icon", "body", name, s / 2, s / 2, at, c.text);
      b.say(body, { role: "button", label: t(p, "aloud") || name.replace(/-/g, " "), off: b.id("off"), ...(keeps && { checked: b.input("on", on(p, "on")) }) });
      b.hover(body, { fill: c.over });
      if (keeps) {
        const full = b.icon("full", "body", name, s / 2, s / 2, at, t(p, "kind") === "main" ? c.text : b.on(c.body.fill!.startsWith("#FFFFFF0") ? "paper" : c.body.fill!, 3, "main", "link", "ink"), undefined, "solid");
        b.rest(full, { opacity: 0, scale: 0.3, duration: 0.12 });
        b.press(body, b.set("on", "flip"), { emit: "changed" });
        b.when(full, "on", true, "on", { duration: 0.35, ease: "back" });
        b.when(sign, "on", true, "on", { opacity: 0, duration: 0.1 });
      }
      b.when(body, "off", true, "off", { opacity: 0.45 });
      b.shut("", s, s);
      b.finish(s);
    },
  },
  {
    id: "field", name: "Text field", about: "Real typing, with the right keyboard, and what to say when it's wrong.", icon: "text", group: "Elements", width: 320,
    props: [
      pick("kind", "What it asks for", FIELDS.filter(([id]) => id !== "search").map(([id, name]) => [id, name])), words("currency", "Sign", { hint: "₦", when: (p) => p.kind === "amount" }),
      turn("autofill", "Offer what the phone knows"), turn("required", "Must be filled"),
      words("label", "Label", { under: "What it says" }), words("hint", "Hint", { hint: "ada@me.com" }), words("help", "Help"), words("wrong", "If wrong"),
      words("max", "How many letters", { hint: "Any", when: (p) => p.kind === "code" || p.kind === "text" || p.kind === "long" }),
    ],
    start: { kind: "email", label: "Email", hint: "ada@me.com", help: "We send your code here", wrong: "Use a whole email, like ada@me.com", required: true, autofill: true, currency: "₦" },
    sets: [["text.off", "It is off"]],
    states: [{ name: "Normal" }, { name: "Typing", set: { "text.focused": true }, typed: "ada@ma" }, { name: "Filled", typed: "ada@me.com" }, { name: "Wrong", set: { "text.wrong": true }, typed: "ada@me" }, { name: "Off", set: { "text.off": true } }],
    build(b, p) {
      const label = t(p, "label"), help = t(p, "help"), wrong = t(p, "wrong");
      b.reads(label, t(p, "hint"));
      let y = 0;
      if (label) { const n = b.say(b.words("label", "", label, 0, 0, b.w, "words-label", "ink"), { role: "none" }); y = n.look.height + 6; }
      const { bottom } = field(b, p, y, ({ password: "lock", phone: "mobile", date: "calendar" } as Record<string, string>)[t(p, "kind")] ?? "");
      y = bottom;
      const low = help ? b.words("help", "", help, 0, y + 6, b.w, "words-body-small", "quiet") : null, bad = wrong ? b.words("wrong", "", wrong, 0, y + 6, b.w, "words-body-small", b.on("paper", 4.5, "bad-text", "error-700", "error-300")) : null;
      if (low) { b.say(low, { role: "none" }); if (bad) b.when(low, "text.wrong", true, "wrong", { opacity: 0, duration: 0.12 }); }
      if (bad) { b.say(bad, { role: "none" }); b.rest(bad, { opacity: 0, y: -4, duration: 0.12 }); b.when(bad, "text.wrong", true, "wrong", { duration: 0.18 }); }
      b.finish(y + Math.max(0, ...[low, bad].map((n) => (n ? n.look.height + 6 : 0))));
    },
  },
  {
    id: "search", name: "Search", about: "A field for finding things.", icon: "search", group: "Elements", width: 320,
    props: [words("hint", "Hint", { hint: "Find a plant" }), ALOUD], start: { hint: "Find a plant", aloud: "Search" },
    sets: [["text.off", "It is off"]], states: [{ name: "Normal" }, { name: "Typing", set: { "text.focused": true }, typed: "Fer" }, { name: "Filled", typed: "Fern" }, { name: "Off", set: { "text.off": true } }],
    build(b, p) { b.reads(t(p, "hint")); b.finish(field(b, { ...p, kind: "search", label: t(p, "aloud") }, 0, "search", true).bottom); },
  },
  {
    id: "checkbox", name: "Checkbox", about: "Yes to one thing, or to several.", icon: "check", group: "Elements", width: 260,
    props: [words("text", "Says"), words("help", "Help"), turn("on", "Starts ticked"), ALOUD], start: { text: "Needs sun", help: "", on: true },
    sets: [["on", "It is ticked"], OFF], states: [{ name: "Empty", set: { on: false } }, { name: "Ticked", set: { on: true } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      choice(b, p, [24, 24], (x, y) => {
        const box = b.box("box", "row", x, y, 24, 24, { fill: "field-fill", stroke: b.fun ? "ink" : "edge-strong", line: 2, corners: b.fun ? 8 : Math.min(7, b.num("corner-1") || 0) }), tick = b.icon("tick", "box", "check", x + 12, y + 12, 20, "onMain", "onMain", "line");
        b.rest(tick, { opacity: 0, scale: 0.4, duration: 0.1 });
        b.when(box, "on", true, "on", { fill: "main", ...(!b.fun && { stroke: "main" }), duration: 0.12 });
        b.when(tick, "on", true, "on", { duration: 0.28, ease: "back" });
      }, "left");
    },
  },
  {
    id: "switch", name: "Switch", about: "Turns something on at once.", icon: "button", group: "Elements", width: 320,
    props: [words("text", "Says"), words("help", "Help"), turn("on", "Starts on"), ALOUD], start: { text: "Remind me", help: "", on: true },
    sets: [["on", "It is on"], OFF], states: [{ name: "Off", set: { on: false } }, { name: "On", set: { on: true } }, { name: "Not now", set: { off: true } }],
    build(b, p) {
      choice(b, p, [52, 32], (x, y) => {
        const track = b.box("track", "row", x, y, 52, 32, { fill: b.fun ? "field-fill" : "edge-strong", corners: "corner-round", ...(b.fun && { stroke: "ink", line: 2 }) }), knob = b.oval("knob", "track", x + 16, y + 16, b.fun ? 18 : 24, b.fun ? 18 : 24, { fill: b.fun ? "ink" : "#FFFFFF", shadow: b.fun ? undefined : { x: 0, y: 1, blur: 3, color: "#00000040" } });
        b.when(track, "on", true, "on", { fill: "on-fill", duration: 0.2 });
        b.when(knob, "on", true, "on", { x: 20, ...(b.fun && { fill: "onMain" }), duration: 0.28, ease: b.style.moves.way === "bouncy" ? "back" : "out" });
      }, "right");
    },
  },
  {
    id: "card", name: "Card", about: "A picture, a title and a few words that belong together.", icon: "card", group: "Elements", width: 320, says: true,
    props: [words("title", "Title"), { id: "text", name: "Words", type: "long" }, { id: "picture", name: "Picture", type: "picture" }, icon({ when: (p) => !p.picture }), words("button", "Button", { hint: "None" })],
    start: { title: "Fern", text: "Grew two leaves. Thirsty today", picture: "", icon: "leaf", button: "Water it" },
    states: [{ name: "Whole" }],
    build(b, p) {
      const pad = b.num("space-4"), w = b.w - pad * 2, title = t(p, "title"), text = t(p, "text"), say = t(p, "button"), pic = t(p, "picture"), sign = t(p, "icon");
      b.reads(title, text);
      const body = b.sheet("body", "", 0, 0, b.w, 100), inner = Math.max(0, b.num("card-corners") - (b.fun ? 6 : pad / 2));
      let y = pad;
      if (pic && b.doc.assets?.[pic]) { b.part("image", "picture", "body", pad, y, w, Math.round(w * 0.5), { corners: inner }, { look: { image: pic, fit: "cover" } as never, access: { role: "none" } }); y += Math.round(w * 0.5) + pad; }
      else if (sign) { const h = Math.round(Math.min(120, w * 0.34)); b.box("art", "body", pad, y, w, h, { fill: "soft", corners: inner }); b.icon("sign", "art", sign, b.w / 2, y + h / 2, Math.min(48, h * 0.5), b.on("soft", 3, "main", "link", "ink"), "accent"); y += h + pad; }
      if (title) y += b.words("title", "body", title, pad, y, w, "words-h5", "ink").look.height + 4;
      if (text) y += b.words("text", "body", text, pad, y, w, "words-body-small", "quiet").look.height;
      if (say) { if (title || text) y += pad; const c = button(b, "button", "body", pad, y, w, { text: say, kind: "main", small: true }); b.press(c.body, { emit: "pressed" }); y += c.h; }
      body.look.height = y === pad ? 64 : y + pad; body.look.y = body.look.height / 2;
      b.finish(body.look.height);
    },
  },
  {
    id: "row", name: "List row", about: "One of many: a thing, a little about it, and where it leads.", icon: "list", group: "Elements", width: 342, says: true,
    props: [words("title", "Title"), words("text", "Words"), icon(), words("note", "At the end"), turn("arrow", "Shows it leads somewhere")], start: { title: "Basil", text: "Kitchen", icon: "leaf", note: "Friday", arrow: false },
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }],
    build(b, p) {
      const pad = b.clean ? b.num("space-3") : b.num("space-4"), title = t(p, "title"), text = t(p, "text"), sign = t(p, "icon"), note = t(p, "note"), arrow = on(p, "arrow"), tile = 44;
      b.reads(title, text);
      const left = pad + (sign ? tile + 12 : 0), nw = note ? Math.min(b.w * 0.34, b.wide(note, "words-label")) : 0, right = pad + (arrow ? 24 : 0), room = Math.max(40, b.w - left - right - (nw ? nw + 12 : 0));
      const a = b.tall(title, "words-button", room), c = text ? b.tall(text, "words-body-small", room) + (title ? 2 : 0) : 0, h = Math.max(sign ? tile + 24 : 52, a + c + 24);
      const body = b.clean ? b.box("body", "", 0, 0, b.w, h, { fill: "card-fill" }) : b.sheet("body", "", 0, 0, b.w, h, "low", { corners: "corner-2" });
      if (b.clean) b.box("line", "body", 0, h - 1, b.w, 1, { fill: "edge" });
      b.say(body, { role: "button", label: [title, text, note].filter(Boolean).join(", ") || "Row" });
      // Pointed at, the small words on it can still be read.
      const reads = (c: string) => Math.min(b.apart(c, "quiet"), b.apart(c, "link")) >= 4.5;
      b.hover(body, { fill: reads("soft") ? "soft" : "paper" });
      if (sign) { b.box("tile", "body", pad, (h - tile) / 2, tile, tile, { fill: "soft", corners: "corner-2" }); b.icon("sign", "tile", sign, pad + tile / 2, h / 2, 24, b.on("soft", 3, "main", "link", "ink"), "accent"); }
      const said = [];
      if (title) said.push(b.words("title", "body", title, left, (h - a - c) / 2, room, "words-button", "ink"));
      if (text) said.push(b.words("text", "body", text, left, (h + a - c) / 2 + (title ? 2 : 0), room, "words-body-small", "quiet"));
      if (note) { const nh = b.tall(note, "words-label", nw); said.push(b.words("note", "body", note, b.w - right - nw, (h - nh) / 2, nw, "words-label", "link", "right")); }
      if (arrow) b.icon("arrow", "body", b.flip ? "chevron-left" : "chevron-right", b.w - pad - 8, h / 2, 20, "quiet");
      for (const n of said) b.say(n, { role: "none" });
      b.finish(h);
    },
  },
  {
    id: "tabs", name: "Bottom tabs", about: "The two to five main places of an app.", icon: "row", group: "Elements", width: 358, keeps: "bottom", over: "bottom",
    props: [
      pick("count", "How many", [["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]]), pick("at", "Starts on", [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"]]),
      ...[1, 2, 3, 4, 5].flatMap((i): Prop[] => { const when = (p: Props) => Number(p.count) >= i; return [words(`t${i}`, "Says", { under: `Tab ${i}`, when }), icon({ id: `i${i}`, when }), { id: `to${i}`, name: "Opens", type: "screen", when }]; }),
    ],
    start: { count: "4", at: "1", t1: "Home", i1: "home", t2: "Visits", i2: "calendar", t3: "Saved", i3: "heart", t4: "You", i4: "user", t5: "More", i5: "dots" },
    sets: [["value", "The tab it is on, from 1"]], states: [{ name: "First", set: { value: 1 } }, { name: "Third", set: { value: 3 } }],
    build(b, p) {
      const n = Math.min(5, Math.max(2, Number(p.count) || 4)), pad = b.clean ? 0 : 8, each = (b.w - pad * 2) / n, says = Array.from({ length: n }, (_, i) => t(p, `t${i + 1}`));
      b.reads(...says); b.input("value", Math.min(n, Number(p.at) || 1));
      const low = Math.max(...says.map((s) => b.tall(s, "words-caption", each - 4))), h = Math.max(60, 42 + low + (low ? 10 : 6));
      const body = b.clean ? b.box("body", "", 0, 0, b.w, h, { fill: "card-fill" }) : b.sheet("body", "", 0, 0, b.w, h);
      if (b.clean) b.box("line", "body", 0, 0, b.w, 1, { fill: "edge" });
      says.forEach((say, k) => {
        const i = k + 1, x = pad + each * k, mid = x + each / 2, to = t(p, `to${i}`), color = b.clean ? b.on("card-fill", 4.5, "link", "ink") : b.on("soft", 3, "link", "ink"), hit = b.box(`tab${i}`, "body", x, 0, each, h, { fill: "#FFFFFF00", corners: "corner-2" }, to ? { link: { to, how: "none" } } : {});
        b.say(hit, { role: "tab", label: say || t(p, `i${i}`).replace(/-/g, " ") || `Tab ${i}`, checked: b.id("value"), is: i });
        b.press(hit, b.set("value", i), { emit: "pressed" });
        const pill = b.clean ? b.box(`pill${i}`, `tab${i}`, x + each * 0.2, 0, each * 0.6, 3, { fill: "main" }) : b.box(`pill${i}`, `tab${i}`, mid - 27, 8, 54, 30, { fill: "soft", corners: "corner-round", ...(b.fun && { stroke: "ink", line: 1.5 }) });
        b.rest(pill, { opacity: 0, ...(b.clean ? {} : { scale: 0.6 }), duration: 0.12 });
        b.when(pill, "value", i, "here", { duration: 0.28, ease: b.clean ? "out" : "back" });
        b.when(b.icon(`icon${i}`, `tab${i}`, t(p, `i${i}`) || "circle", mid, 23, 24, "quiet"), "value", i, "here", { fill: color, stroke: color, duration: 0.15 });
        if (say) { const w = b.words(`text${i}`, `tab${i}`, say, x + 2, 42, each - 4, "words-caption", "quiet", "center"); b.say(w, { role: "none" }); b.when(w, "value", i, "here", { textColor: b.on("card-fill", 4.5, "link", "ink"), duration: 0.15 }); }
      });
      b.finish(h);
    },
  },
  {
    id: "toast", name: "Toast", about: "Says what just happened, then goes.", icon: "good", group: "Elements", width: 342, keeps: "bottom", over: "bottom",
    props: [words("text", "Says"), words("button", "Button", { hint: "None" }), icon(), pick("stays", "Stays for", [["4", "4 s"], ["8", "8 s"], ["0", "Until closed"]])], start: { text: "Fern is happy again", button: "Undo", icon: "check", stays: "4" },
    sets: [["open", "It shows"]], states: [{ name: "Showing", set: { open: true } }],
    build(b, p) {
      const text = t(p, "text"), act = t(p, "button") || (p.stays === "0" ? "Close" : ""), sign = t(p, "icon"), pad = b.num("space-4"), tile = 32, left = pad + (sign ? tile + 10 : 0), aw = act ? Math.min(b.w - 12, Math.max(44, b.wide(act, "words-label") + 24)) : 0, below = aw > b.w * 0.4, room = Math.max(60, b.w - left - (act && !below ? aw + 12 : pad));
      b.reads(text);
      const tall = b.tall(text, "words-label", room), above = Math.max(56, tall + 28), bh = act ? Math.max(44, b.tall(act, "words-label", aw - 16) + 20) : 0, h = below ? above + bh : Math.max(above, bh + 12), mid = below ? above / 2 : h / 2, body = b.sheet("body", "", 0, 0, b.w, h, b.clean ? "high" : "middle", { corners: "corner-2" }), stays = Number(p.stays);
      b.say(body, { role: "status", label: text || "Message" });
      b.rest(body, { y: 48, opacity: 0, duration: 0.2 });
      b.when(body, "open", true, "open", { duration: 0.4, ease: b.style.moves.way === "bouncy" ? "back" : "out" }, stays ? [b.set("open", false, stays)] : []);
      if (sign) { const c = sign === "check" ? ["good", "good-text"] : /^(error|warn)/.test(sign) ? ["bad", "bad-text"] : ["soft", b.on("soft", 3, "main", "link", "ink")]; b.oval("tile", "body", pad + tile / 2, mid, tile, tile, { fill: c[0] }); b.icon("sign", "tile", sign, pad + tile / 2, mid, 20, c[1]); }
      if (text) b.say(b.words("text", "body", text, left, mid - tall / 2, room, "words-label", "ink"), { role: "none" });
      if (act) {
        const ay = below ? h - bh - 6 : (h - bh) / 2, a = b.box("button", "body", b.w - aw - 6, ay, aw, bh, { fill: "#FFFFFF00", corners: "corner-1" }), w = b.words("button-text", "button", act, b.w - aw + 2, ay + (bh - b.tall(act, "words-label", aw - 16)) / 2, aw - 16, "words-label", "link", "center");
        b.say(a, { role: "button", label: act }); b.say(w, { role: "none" }); b.hover(a, { fill: "soft" }); b.press(a, { emit: "pressed" }, b.set("open", false));
      }
      b.finish(h);
    },
  },
  {
    id: "dialog", name: "Dialog", about: "Stops to ask one thing.", icon: "focus", group: "Elements", width: 320, keeps: "middle", over: "middle",
    props: [words("title", "Asks"), { id: "text", name: "Words", type: "long" }, words("yes", "Yes button"), words("no", "No button", { hint: "None" }), turn("careful", "It can't be undone")], start: { title: "Remove Basil?", text: "You can bring it back later.", yes: "Remove", no: "Keep it", careful: false },
    sets: [["open", "It shows"]], states: [{ name: "Open", set: { open: true } }],
    build(b, p) {
      const pad = b.num("space-5"), w = b.w - pad * 2, title = t(p, "title"), text = t(p, "text"), yes = t(p, "yes") || "OK", no = t(p, "no"), { width, height } = b.doc.board, { x, y: cy } = b.top.look;
      b.reads(title, text);
      // Over the whole screen, wherever the dialog is.
      const dim = b.box("dim", "", 0, 0, width, height, { fill: "overlay" }, { stops: true });
      b.say(dim, { role: "dialog", label: [title, text].filter(Boolean).join(" ") || "Question" });
      b.rest(dim, { opacity: 0, duration: 0.18 });
      b.when(dim, "open", true, "open", { duration: 0.2 });
      const body = b.sheet("body", "dim", 0, 0, b.w, 100, "high");
      b.rest(body, { y: 24, scale: 0.94, duration: 0.18 });
      b.when(body, "open", true, "open", { duration: 0.35, ease: b.style.moves.way === "bouncy" ? "back" : "out" });
      let y = pad;
      if (title) y += b.say(b.words("title", "body", title, pad, y, w, "words-h5", "ink"), { role: "none" }).look.height + 6;
      if (text) y += b.say(b.words("text", "body", text, pad, y, w, "words-body", "text"), { role: "none" }).look.height;
      if (title || text) y += pad;
      const half = (w - 10) / 2, fits = !no || Math.max(b.wide(yes, "words-label"), b.wide(no, "words-label")) + b.num("space-5") * 2 <= half, kind = on(p, "careful") ? "danger" : "main";
      const put = (name: string, say: string, k: string, at: number, wide: number) => { const c = button(b, name, "body", at, y, wide, { text: say, kind: k, small: true }); b.press(c.body, { emit: "pressed" }, b.set("open", false)); return c.h; };
      if (fits && no) y += Math.max(put("no", no, "second", pad, half), put("yes", yes, kind, pad + half + 10, half));
      else { y += put("yes", yes, kind, pad, w); if (no) { y += 8; y += put("no", no, "second", pad, w); } }
      body.look.height = y + pad; body.look.y = (y + pad) / 2;
      // The dialog keeps its middle, so the dark part behind is placed from there.
      dim.look.x = (b.flip ? -1 : 1) * (width / 2 - x) + b.w / 2; dim.look.y = height / 2 - cy + (y + pad) / 2;
      b.finish(y + pad);
    },
  },
  {
    id: "progress", name: "Progress bar", about: "How far along something is. Your app gives it a number.", icon: "ruler", group: "Elements", width: 320,
    props: [words("label", "Says"), turn("count", "Shows the number"), { id: "value", name: "Starts at", type: "range" }], start: { label: "Growing", count: true, value: 0.68 },
    sets: [["value", "How far, 0 to 1"]], states: [{ name: "Start", set: { value: 0 } }, { name: "Part way", set: { value: 0.42 } }, { name: "Done", set: { value: 1 } }],
    build(b, p) {
      const label = t(p, "label"), count = on(p, "count"), nw = count ? b.wide("100%", "words-label") + 4 : 0, value = b.input("value", Math.min(1, Math.max(0, Number(p.value) || 0))), tall = b.fun ? 16 : b.clean ? 8 : 10;
      b.reads(label);
      let y = 0;
      if (label) y = b.say(b.words("label", "", label, 0, 0, b.w - nw - 8, "words-label", "ink"), { role: "none" }).look.height + 8;
      if (count) { const n = b.words("count", "", "0%", b.w - nw, 0, nw, "words-label", "quiet", "right"); n.counts = { input: value }; b.say(n, { role: "none" }); y = Math.max(y, n.look.height + 8); }
      const track = b.part("frame", "track", "", 0, y, b.w, tall, { fill: "bar-track", corners: "corner-round" }, { clip: true });
      b.say(track, { role: "progress", label: label || "Progress", value });
      const fill = b.box("fill", "track", 0, y, b.w, tall, { fill: "bar-fill", corners: "corner-round" });
      fill.bind = [{ input: value, property: "x", from: [0, 1], to: [-b.w, 0], time: 0.4 }];
      if (b.fun) b.say(b.box("edge", "", 0, y, b.w, tall, { stroke: "ink", line: 2, corners: "corner-round" }), { role: "none" });
      b.finish(y + tall);
    },
  },
];

export const KINDS: Kind[] = [...ELEMENTS, ...LOADERS];
const by = new Map(KINDS.map((k) => [k.id, k]));
export const kindOf = (id?: string) => by.get(id ?? "");
