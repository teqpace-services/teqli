// What the library's elements are made of: words for their settings, and the pieces several of them share.
import type { Kit, Prop, Props } from "./element-kit";

export const t = (p: Props, k: string) => String(p[k] ?? "").trim();
export const on = (p: Props, k: string) => p[k] === true;
export const words = (id: string, name: string, more: Partial<Prop> = {}): Prop => ({ id, name, type: "words", ...more });
export const icon = (more: Partial<Prop> = {}): Prop => ({ id: "icon", name: "Icon", type: "icon", ...more });
export const turn = (id: string, name: string, more: Partial<Prop> = {}): Prop => ({ id, name, type: "on", ...more });
export const pick = (id: string, name: string, options: [string, string][], more: Partial<Prop> = {}): Prop => ({ id, name, type: "pick", options, ...more });
export const ALOUD = words("aloud", "Read as", { hint: "What a screen reader says", under: "For everyone" });
export const OFF: [string, string] = ["off", "It is off"];

/** A button, wherever one is needed. Returns how tall it is. */
export function button(b: Kit, name: string, parent: string, x: number, y: number, w: number, o: { text: string; kind: string; icon?: string; small?: boolean; aloud?: string }) {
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
export const snug = (b: Kit, text: string, icon: string, small: boolean) => Math.max(icon && !text ? 44 : 72, b.wide(text, small ? "words-label" : "words-button") + (icon ? (small ? 18 : 20) + (text ? 8 : 0) : 0) + 2 * b.num(small ? "space-5" : "space-6"));
/** How wide an element may grow: inside a screen, with a margin. A part on its own board can be as wide as it needs. */
export const widest = (b: Kit) => (b.doc.board.type === "component" ? Infinity : Math.max(120, b.doc.board.width - 32));
/** As wide as what's in it, unless it was given a width. */
export function hug(b: Kit, p: Props, need: number) { b.w = p.hug === false ? Math.max(44, b.w) : Math.min(need, widest(b)); }

/** The box someone types in. Returns how far down it goes. */
export function field(b: Kit, p: Props, y: number, icon: string, round = false) {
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
export function choice(b: Kit, p: Props, size: [number, number], draw: (x: number, y: number) => void, side: "left" | "right") {
  const text = t(p, "text"), [w, h] = size, gap = 12;
  if (!text) b.w = Math.max(44, w); else if (p.hug !== false && side === "left") hug(b, p, w + gap + b.wide(text, "words-body"));
  b.reads(text);
  const room = b.w - w - gap, tall = text ? b.tall(text, "words-body", room) : 0, help = t(p, "help"), ht = help && text ? b.tall(help, "words-body-small", room) + 2 : 0, full = Math.max(44, tall + ht + 16), y = (full - tall - ht) / 2, x = side === "left" ? w + gap : 0;
  const row = b.box("row", "", 0, 0, b.w, full, { fill: "#FFFFFF00", corners: "corner-1" });
  b.say(row, { role: side === "left" ? "checkbox" : "switch", label: t(p, "aloud") || [text, help].filter(Boolean).join(". ") || "On or off", checked: b.input("on", on(p, "on")), off: b.id("off") });
  b.press(row, b.set("on", "flip"), { emit: "changed" }, { feel: "tick" });
  const said = [];
  if (text) said.push(b.words("text", "row", text, x, y, room, "words-body", "ink"));
  if (ht) said.push(b.words("help", "row", help, x, y + tall + 2, room, "words-body-small", "quiet"));
  draw(side === "left" ? (text ? 0 : (b.w - w) / 2) : b.w - w, text && tall + ht > 34 ? y + (Math.ceil(b.letters("words-body").fontSize * b.letters("words-body").lineHeight) - h) / 2 : (full - h) / 2);
  for (const n of said) b.say(n, { role: "none" });
  b.when(row, "off", true, "off", { opacity: 0.45 });
  b.shut("", b.w, full);
  b.finish(full);
}

