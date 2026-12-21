// Elements on one shelf of the library. See element-parts.ts for the pieces they share, and elements.ts for how one is made.
import type { Kind, Kit, Paint, Prop, Props } from "../element-kit";
import { ALOUD, button, icon, on, pick, t, turn, words } from "../element-parts";
import type { Action, TeqNode } from "../model";

const CLEAR = "#FFFFFF00";
const say = (b: Kit, n: TeqNode) => b.say(n, { role: "none" });
const num = (p: Props, k: string, or: number) => { const v = Number(String(p[k] ?? "").replace(/,/g, "")); return String(p[k] ?? "").trim() !== "" && Number.isFinite(v) ? v : or; };
const between = (v: number, a: number, z: number) => Math.min(z, Math.max(a, v));
/** One line of these letters, how tall. */
const line = (b: Kit, as: string) => { const k = b.letters(as); return Math.ceil(k.fontSize * k.lineHeight); };
const counted = (most: number, least = 1): [string, string][] => Array.from({ length: most - least + 1 }, (_, k) => [String(k + least), String(k + least)]);
const ease = (b: Kit) => (b.style.moves.way === "bouncy" ? "back" : "out");
const f = (v: number) => String(+v.toFixed(2));
/** The first colour that can be read on every one of these. */
function onAll(b: Kit, backs: string[], need: number, ...ids: string[]) {
  const worst = (id: string) => Math.min(...backs.map((x) => b.apart(id, x)));
  return ids.find((id) => worst(id) >= need) ?? ids.reduce((a, x) => (worst(x) > worst(a) ? x : a));
}
/** Stops presses while an input says so. */
function stopper(b: Kit, name: string, input: string, w: number, h: number) {
  const n = b.box(name, "", 0, 0, w, h, { fill: "#FFFFFF01" }, { stops: true, access: { role: "none" } });
  b.rest(n, { opacity: 0, duration: 0 });
  b.when(n, input, true, input, { duration: 0 });
}
/** An amount with its sign in front, so colour is not the only way to tell money in from money out. */
const signed = (raw: string, coming: boolean) => { const s = raw.replace(/^[+\-−–\s]+/, ""); return s ? `${coming ? "+" : "−"}${s}` : ""; };
/** The edge a sheet has in this look. */
const edgeOf = (b: Kit): Paint => (b.fun ? { stroke: "ink", line: 2 } : b.clean ? { stroke: "card-edge", line: 1 } : {});
/** A picture, or a soft tile with an icon where a picture will go. */
function picture(b: Kit, name: string, parent: string, x: number, y: number, w: number, h: number, pic: string, sign: string, corners: number | string) {
  if (pic && b.doc.assets?.[pic]) return b.part("image", name, parent, x, y, w, h, { corners }, { look: { image: pic, fit: "cover" } as never, access: { role: "none" } });
  const tile = say(b, b.box(name, parent, x, y, w, h, { fill: "soft", corners }));
  say(b, b.icon(`${name}-icon`, name, sign || "images", x + w / 2, y + h / 2, Math.round(Math.min(48, Math.min(w, h) * 0.42)), b.on("soft", 3, "main", "link", "ink"), "accent"));
  return tile;
}
/** A button whose words and icon change to a tick and other words while an input is on. Returns how tall it is. */
function swap(b: Kit, name: string, parent: string, x: number, y: number, w: number, o: { text: string; icon: string; done: string; input: string; kind: string; aloud: string }) {
  const c = b.button(o.kind), as = "words-label", size = 18, gap = 6, pad = Math.min(b.num("space-4"), Math.max(4, (w - size) / 2)), room = Math.max(8, w - pad * 2 - size - gap);
  const tall = Math.max(0, ...[o.text, o.done].map((x) => (x ? b.tall(x, as, room) : 0))), h = Math.max(44, tall + 16);
  const body = b.box(name, parent, x, y, w, h, { corners: "button-corners", ...c.body });
  b.say(body, { role: "button", label: o.aloud || o.text || "Button", checked: b.id(o.input) });
  b.hover(body, { fill: c.over });
  const good = b.on("good", 4.5, "good-text", "success-700", "success-800", "ink");
  b.when(body, o.input, true, "done", { fill: "good", ...(c.body.stroke && !b.fun && { stroke: "good-text" }), duration: 0.15 });
  [[o.text, o.icon, c.text], [o.done, "check", good]].forEach(([say_, sign, color], i) => {
    const wide = say_ ? Math.min(room, b.wide(say_, as)) : 0, from = x + (w - size - (wide ? gap + wide : 0)) / 2, parts: TeqNode[] = [];
    parts.push(b.icon(`${name}-icon${i + 1}`, name, sign, from + size / 2, y + h / 2, size + (i ? 2 : 0), color, color, i ? "line" : undefined));
    if (say_) parts.push(b.words(`${name}-text${i + 1}`, name, say_, from + size + gap, y + (h - b.tall(say_, as, wide)) / 2, wide, as, color));
    for (const n of parts) {
      say(b, n);
      if (i) { b.rest(n, { opacity: 0, ...(n.type !== "text" && { scale: 0.4 }), duration: 0.12 }); b.when(n, o.input, true, "done", { duration: 0.3, ease: "back" }); }
      else b.when(n, o.input, true, "done", { opacity: 0, duration: 0.1 });
    }
  });
  return { h, body };
}
/** A rounded rectangle with round bites out of both sides at `c`: a ticket. In a box from the middle. */
function ticket(w: number, h: number, r: number, c: number, n: number) {
  const k = r * 0.5523, m = n * 0.5523, X = (v: number) => f(v - w / 2), Y = (v: number) => f(v - h / 2), P = (x: number, y: number) => `${X(x)} ${Y(y)}`;
  return `M${P(r, 0)}L${P(w - r, 0)}C${P(w - r + k, 0)} ${P(w, r - k)} ${P(w, r)}L${P(w, c - n)}C${P(w - m, c - n)} ${P(w - n, c - m)} ${P(w - n, c)}C${P(w - n, c + m)} ${P(w - m, c + n)} ${P(w, c + n)}`
    + `L${P(w, h - r)}C${P(w, h - r + k)} ${P(w - r + k, h)} ${P(w - r, h)}L${P(r, h)}C${P(r - k, h)} ${P(0, h - r + k)} ${P(0, h - r)}L${P(0, c + n)}C${P(m, c + n)} ${P(n, c + m)} ${P(n, c)}C${P(n, c - m)} ${P(m, c - n)} ${P(0, c - n)}`
    + `L${P(0, r)}C${P(0, r - k)} ${P(r - k, 0)} ${P(r, 0)}Z`;
}
/** Rounded at the top, torn in a zigzag at the bottom: a receipt. In a box from the middle. */
function torn(w: number, h: number, r: number, tooth: number) {
  const k = r * 0.5523, X = (v: number) => f(v - w / 2), Y = (v: number) => f(v - h / 2), P = (x: number, y: number) => `${X(x)} ${Y(y)}`, n = Math.max(4, Math.round(w / 18)), step = w / n;
  let d = `M${P(0, r)}C${P(0, r - k)} ${P(r - k, 0)} ${P(r, 0)}L${P(w - r, 0)}C${P(w - r + k, 0)} ${P(w, r - k)} ${P(w, r)}L${P(w, h - tooth)}`;
  for (let i = 0; i < n; i++) d += `L${P(w - step * (i + 0.5), h)}L${P(w - step * (i + 1), h - tooth)}`;
  return `${d}Z`;
}
/** A line of short dashes. */
function dashes(b: Kit, name: string, parent: string, x: number, y: number, w: number, color: string) {
  const d = b.path(name, parent, x + w / 2, y, w, 2, `M${f(-w / 2)} 0L${f(w / 2)} 0`, { stroke: color, line: 1.5 }, { dash: [6, 5] });
  return say(b, d);
}
const METHODS: Record<string, string> = { card: "card", bank: "bank", wallet: "wallet", cash: "cash", phone: "phone" };

export const SHELF: Kind[] = [
  {
    id: "bank-card", kin: "Money and shopping", group: "Elements", name: "Bank card", about: "A payment card in your main colour. It only ever shows the last four digits.", icon: "card", width: 320,
    props: [words("title", "Bank", { hint: "Kora Bank" }), words("label", "Name on card"), words("digits", "Last four digits", { hint: "4821" }), words("until", "Ends", { hint: "09/29" }), pick("kind", "Kind", [["Debit", "Debit"], ["Credit", "Credit"], ["Virtual", "Virtual"], ["", "Not shown"]]), turn("frozen", "Starts frozen"), ALOUD],
    start: { title: "Kora Bank", label: "Ada Okafor", digits: "4821", until: "09/29", kind: "Debit", frozen: false },
    sets: [["frozen", "It is frozen"]],
    states: [{ name: "Normal" }, { name: "Frozen", set: { frozen: true } }],
    build(b, p) {
      const bank = t(p, "title"), name = t(p, "label"), digits = t(p, "digits").replace(/\D/g, "").slice(-4), until = t(p, "until"), kind = t(p, "kind");
      b.reads(bank, name);
      const pad = b.num("space-5") + 4, w = b.w, fill = "button-fill", ink = onAll(b, [fill], 4.5, "button-text", "onMain", "white", "black", "paper", "ink");
      const kw = kind ? Math.min(w * 0.3, b.wide(kind, "words-label")) : 0, top = bank ? b.tall(bank, "words-h6", w - pad * 2 - (kw ? kw + 12 : 0)) : 0, kt = kind ? b.tall(kind, "words-label", kw) : 0;
      const body = b.box("body", "", 0, 0, w, 100, { fill, corners: b.clean ? "corner-2" : "corner-3", shadow: b.fun ? { x: 0, y: 4, blur: 0, color: b.color("ink").slice(0, 7) } : b.soft ? { x: 0, y: 12, blur: 28, color: `${b.color(fill).slice(0, 7)}55` } : b.shadow("middle"), ...(b.fun && { stroke: "ink", line: 2 }) });
      const glow = say(b, b.part("frame", "glow", "body", 0, 0, w, 100, { corners: b.clean ? "corner-2" : "corner-3" }, { clip: true }));
      say(b, b.oval("glow1", "glow", w * 0.92, 10, w * 0.9, w * 0.9, { fill: ink, opacity: 0.08 }));
      say(b, b.oval("glow2", "glow", w * 1.02, 40, w * 0.6, w * 0.6, { fill: ink, opacity: 0.07 }));
      if (bank) say(b, b.words("bank", "body", bank, pad, pad, w - pad * 2 - (kw ? kw + 12 : 0), "words-h6", ink));
      if (kind) say(b, b.words("kind", "body", kind, w - pad - kw, pad + (Math.min(top || kt, line(b, "words-h6")) - Math.min(kt, line(b, "words-label"))) / 2, kw, "words-label", ink, "right"));
      let y = pad + Math.max(top, kt, 22) + 16;
      // The chip, and the sign for paying by touch.
      const chip = say(b, b.box("chip", "body", pad, y, 42, 32, { fill: "accent", corners: 6 }));
      const lines = "M-21 -5L-7 -5M-21 5L-7 5M7 -5L21 -5M7 5L21 5M-7 -16L-7 16M7 -16L7 16";
      say(b, b.path("chip-lines", "chip", pad + 21, y + 16, 42, 32, lines, { stroke: "onAccent", line: 1, opacity: 0.35 }));
      say(b, b.icon("touch", "body", "contactless", pad + 42 + 22, y + 16, 24, ink));
      void chip;
      y += 32 + 18;
      const long = `•••• •••• •••• ${digits || "0000"}`, short = `•••• ${digits || "0000"}`, number = b.wide(long, "words-h5") <= w - pad * 2 ? long : short;
      y += say(b, b.words("number", "body", number, pad, y, w - pad * 2, "words-h5", ink)).look.height + 16;
      const ew = until ? Math.min(w * 0.4, Math.max(b.wide("Ends", "words-caption"), b.wide(until, "words-label"))) : 0, nr = Math.max(40, w - pad * 2 - (ew ? ew + 16 : 0));
      const capH = line(b, "words-caption");
      let low = 0;
      if (name) { say(b, b.words("name-cap", "body", "Name", pad, y, nr, "words-caption", ink)); low = Math.max(low, capH + 2 + say(b, b.words("name", "body", name, pad, y + capH + 2, nr, "words-label", ink)).look.height); }
      if (until) { say(b, b.words("until-cap", "body", "Ends", w - pad - ew, y, ew, "words-caption", ink, "right")); low = Math.max(low, capH + 2 + say(b, b.words("until", "body", until, w - pad - ew, y + capH + 2, ew, "words-label", ink, "right")).look.height); }
      const h = Math.max(Math.round(w / 1.586), y + low + pad);
      body.look.height = h; body.look.y = h / 2; glow.look.height = h; glow.look.y = h / 2;
      b.say(body, { role: "image", label: t(p, "aloud") || [bank, kind && `${kind} card`, digits && `ending ${digits.split("").join(" ")}`, name, until && `ends ${until}`].filter(Boolean).join(", ") || "Bank card" });
      // Frozen: the card fades, and says so.
      const frozen = b.input("frozen", on(p, "frozen"));
      b.when(body, "frozen", true, "frozen", { opacity: 0.4, duration: 0.2 });
      const fw = Math.min(w - 32, 24 + 8 + b.wide("Frozen", "words-label") + 28), fh = 40, pill = say(b, b.box("pill", "", (w - fw) / 2, (h - fh) / 2, fw, fh, { fill: "card-fill", corners: "corner-round", shadow: b.shadow("low"), ...(b.fun && { stroke: "ink", line: 2 }) }));
      const fi = b.on("card-fill", 4.5, "ink", "text");
      say(b, b.icon("pill-icon", "pill", "lock", (w - fw) / 2 + 14 + 10, h / 2, 20, fi));
      say(b, b.words("pill-text", "pill", "Frozen", (w - fw) / 2 + 14 + 28, (h - line(b, "words-label")) / 2, fw - 14 - 28 - 10, "words-label", fi));
      b.rest(pill, { opacity: 0, scale: 0.8, duration: 0.15 });
      b.when(pill, "frozen", true, "frozen", { duration: 0.3, ease: ease(b) });
      void frozen;
      b.finish(h);
    },
  },
  {
    id: "balance", kin: "Money and shopping", group: "Elements", name: "Balance", about: "How much money there is, with an eye to hide it, and buttons to add or send.", icon: "eye", width: 342,
    props: [words("label", "Says", { hint: "Total balance" }), words("title", "Amount", { hint: "₦245,800.50" }), turn("hidden", "Starts hidden"), words("yes", "First button", { hint: "None" }), words("no", "Second button", { hint: "None" })],
    start: { label: "Total balance", title: "₦245,800.50", hidden: false, yes: "Add money", no: "Send" },
    sets: [["hidden", "The amount is hidden"]],
    states: [{ name: "Shown" }, { name: "Hidden", set: { hidden: true } }],
    build(b, p) {
      const label = t(p, "label"), amount = t(p, "title"), yes = t(p, "yes"), no = t(p, "no"), pad = b.num("space-5") + (b.clean ? 0 : 4), w = b.w - pad * 2;
      b.reads(label);
      const body = b.sheet("body", "", 0, 0, b.w, 100, "middle"), quiet = b.on("card-fill", 4.5, "quiet", "text", "ink");
      const hidden = b.input("hidden", on(p, "hidden"));
      // The label, and the eye beside it.
      const room = w - 44 - 8, lt = label ? b.tall(label, "words-label", room) : 0, top = Math.max(44, lt);
      if (label) say(b, b.words("label", "body", label, pad, pad + (top - lt) / 2, room, "words-label", quiet));
      const eye = b.box("eye", "body", b.w - pad - 44 + 10, pad, 44, 44, { fill: CLEAR, corners: "corner-round" });
      b.say(eye, { role: "button", label: "Hide the amount", checked: hidden });
      b.hover(eye, { fill: "soft" });
      b.press(eye, b.set("hidden", "flip"), { emit: "changed" }, { feel: "tick" });
      const open = say(b, b.icon("eye-open", "eye", "eye", b.w - pad + 10 - 22, pad + 22, 22, quiet)), shut = say(b, b.icon("eye-shut", "eye", "eye-off", b.w - pad + 10 - 22, pad + 22, 22, quiet));
      b.rest(shut, { opacity: 0, duration: 0.12 });
      b.when(shut, "hidden", true, "hidden", { duration: 0.12 });
      b.when(open, "hidden", true, "hidden", { opacity: 0, duration: 0.12 });
      let y = pad + top + 2;
      // A big amount gets smaller letters before it breaks onto a second line.
      const as = ["words-h2", "words-h3", "words-h4"].find((k) => !amount || b.wide(amount, k) <= w) ?? "words-h4", dots = "••••••", at = Math.max(b.tall(dots, as, w), amount ? b.tall(amount, as, w) : 0);
      if (amount) {
        const n = b.words("amount", "body", amount, pad, y, w, as, "ink");
        b.rest(n, { duration: 0.15 });
        b.when(n, "hidden", true, "hidden", { opacity: 0, y: -6, duration: 0.15 });
      }
      const hid = say(b, b.words("dots", "body", dots, pad, y, w, as, "ink"));
      b.rest(hid, { opacity: 0, y: 6, duration: 0.15 });
      b.when(hid, "hidden", true, "hidden", { duration: 0.15 });
      y += at;
      const both = [[yes, "main", "plus", "add"], [no, "second", "send", "send"]].filter(([s]) => s) as [string, string, string, string][];
      if (both.length) {
        y += pad;
        const half = (w - 10) / 2, side = both.length === 2 && both.every(([s]) => b.wide(s, "words-label") + 18 + 8 + b.num("space-5") * 2 <= half);
        both.forEach(([text, kind, sign, emit], i) => {
          const bw = side ? half : w, x = side ? pad + i * (half + 10) : pad;
          const c = button(b, emit, "body", x, y, bw, { text, kind, icon: sign, small: true });
          b.press(c.body, { emit }, { feel: "tap" });
          if (!side || i === both.length - 1) y += c.h + (side ? 0 : 8);
        });
        if (!side) y -= 8;
      }
      const h = y + pad;
      body.look.height = h; body.look.y = h / 2;
      b.finish(h);
    },
  },
  {
    id: "transaction", kin: "Money and shopping", group: "Elements", name: "Transaction", about: "One payment in a list: who, when, and how much came in or went out.", icon: "list", width: 342, says: true,
    props: [words("title", "Who"), words("text", "When"), words("note", "Amount", { hint: "₦25,000" }), pick("way", "Money", [["in", "Came in"], ["out", "Went out"]]), icon({ hint: "An arrow" }), ALOUD],
    start: { title: "Chidi Eze", text: "Today, 09:41", note: "₦25,000", way: "in", icon: "" },
    states: [{ name: "Money in" }, { name: "Money out", props: { way: "out", title: "Mama Put Kitchen", text: "Yesterday, 13:20", note: "₦4,500", icon: "cup" } }, { name: "Pointed at", set: { "~hover": true } }],
    build(b, p) {
      const title = t(p, "title"), text = t(p, "text"), coming = t(p, "way") !== "out", amount = signed(t(p, "note"), coming), sign = t(p, "icon") || (coming ? "arrow-sw" : "arrow-ne");
      b.reads(title, text);
      const pad = b.clean ? b.num("space-3") : b.num("space-4"), tile = 44, left = pad + tile + 12, aw = amount ? Math.min(b.w * 0.42, b.wide(amount, "words-button")) : 0, room = Math.max(40, b.w - left - pad - (aw ? aw + 12 : 0));
      const back = "card-fill", over = Math.min(b.apart("quiet", "soft"), b.apart("ink", "soft")) >= 4.5 ? "soft" : "paper";
      const at = title ? b.tall(title, "words-button", room) : 0, ct = text ? b.tall(text, "words-body-small", room) + (title ? 2 : 0) : 0, mt = amount ? b.tall(amount, "words-button", aw) : 0, h = Math.max(tile + 24, at + ct + 24, mt + 24);
      const body = b.clean ? b.box("body", "", 0, 0, b.w, h, { fill: back }) : b.sheet("body", "", 0, 0, b.w, h, "low", { corners: "corner-2" });
      if (b.clean) say(b, b.box("line", "body", 0, h - 1, b.w, 1, { fill: "edge" }));
      b.say(body, { role: "button", label: t(p, "aloud") || [title, text, amount && `${coming ? "money in" : "money out"} ${amount.slice(1)}`].filter(Boolean).join(", ") || "Payment" });
      b.hover(body, { fill: over });
      b.press(body, { emit: "pressed" });
      const tf = coming ? "good" : "soft", ti = coming ? b.on("good", 3, "good-text", "success-700", "ink") : b.on("soft", 3, "main", "link", "ink");
      say(b, b.oval("tile", "body", pad + tile / 2, h / 2, tile, tile, { fill: tf, ...(b.fun && { stroke: "ink", line: 1.5 }) }));
      say(b, b.icon("sign", "tile", sign, pad + tile / 2, h / 2, 22, ti));
      if (title) say(b, b.words("title", "body", title, left, (h - at - ct) / 2, room, "words-button", "ink"));
      if (text) say(b, b.words("text", "body", text, left, (h + at - ct) / 2 + (title ? 2 : 0), room, "words-body-small", onAll(b, [back, over], 4.5, "quiet", "text", "ink")));
      if (amount) say(b, b.words("amount", "body", amount, b.w - pad - aw, (h - mt) / 2, aw, "words-button", coming ? onAll(b, [back, over], 4.5, "good-text", "success-700", "success-800", "ink") : "ink", "right"));
      b.finish(h);
    },
  },
  {
    id: "payment-method", kin: "Money and shopping", group: "Elements", name: "Payment method", about: "A few ways to pay, and one of them is chosen.", icon: "check", width: 342,
    props: [
      words("label", "Asks", { hint: "Pay with" }), pick("count", "How many", counted(4, 2)), pick("at", "Starts on", [["0", "Nothing"], ...counted(4)]),
      ...[1, 2, 3, 4].flatMap((i): Prop[] => { const when = (p: Props) => Number(p.count) >= i; return [words(`t${i}`, "Name", { under: `Way ${i}`, when }), words(`d${i}`, "More", { hint: "•••• 4821", when }), pick(`k${i}`, "Kind", [["card", "Card"], ["bank", "Bank"], ["wallet", "Wallet"], ["cash", "Cash"], ["phone", "Phone"]], { when })]; }),
    ],
    start: { label: "Pay with", count: "3", at: "1", t1: "Debit card", d1: "•••• 4821", k1: "card", t2: "Bank transfer", d2: "Kora Bank", k2: "bank", t3: "Wallet", d3: "₦12,400 left", k3: "wallet", t4: "Pay on delivery", d4: "Cash or card", k4: "cash" },
    sets: [["value", "The one chosen, from 1. Nothing is 0"]],
    states: [{ name: "First chosen", set: { value: 1 } }, { name: "Second chosen", set: { value: 2 } }, { name: "Nothing chosen", set: { value: 0 } }],
    build(b, p) {
      const n = between(Math.round(num(p, "count", 3)), 2, 4), label = t(p, "label"), pad = b.num("space-4"), tile = 40, tick = 24, gap = 8;
      const names = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`) || `Way ${k + 1}`), more = Array.from({ length: n }, (_, k) => t(p, `d${k + 1}`));
      b.reads(label, ...names);
      const value = b.input("value", between(Math.round(num(p, "at", 1)), 0, n)), back = "card-fill", picked = b.soft ? "soft" : back;
      const quiet = onAll(b, [back, picked], 4.5, "quiet", "text", "ink"), ink = onAll(b, [back, picked], 4.5, "ink", "text");
      let y = 0;
      if (label) y = say(b, b.words("label", "", label, 0, 0, b.w, "words-label", b.on("paper", 4.5, "ink", "text"))).look.height + 8;
      const left = pad + tile + 12, room = Math.max(40, b.w - left - pad - tick - 12);
      names.forEach((name, k) => {
        const i = k + 1, d = more[k], a = b.tall(name, "words-button", room), c = d ? b.tall(d, "words-body-small", room) + 2 : 0, rh = Math.max(tile + pad * 2, a + c + pad * 2);
        const row = b.box(`row${i}`, "", 0, y, b.w, rh, { fill: back, corners: "corner-2", ...(b.fun ? { stroke: "ink", line: 2 } : { stroke: b.clean ? "card-edge" : "edge", line: 1 }), ...(b.soft && { shadow: b.shadow("low") }) });
        b.say(row, { role: "radio", label: [name, d].filter(Boolean).join(", "), checked: value, is: i });
        b.press(row, b.set("value", i), { emit: "changed" }, { feel: "tick" });
        b.when(row, "value", i, "on", { stroke: b.fun ? "ink" : "main", fill: picked, duration: 0.15 });
        const kind = METHODS[t(p, `k${i}`)] ?? "card";
        say(b, b.box(`tile${i}`, `row${i}`, pad, y + (rh - tile) / 2, tile, tile, { fill: b.soft ? "paper" : "soft", corners: "corner-1" }));
        say(b, b.icon(`sign${i}`, `tile${i}`, kind, pad + tile / 2, y + rh / 2, 22, b.on(b.soft ? "paper" : "soft", 3, "main", "link", "ink")));
        say(b, b.words(`name${i}`, `row${i}`, name, left, y + (rh - a - c) / 2, room, "words-button", ink));
        if (d) say(b, b.words(`more${i}`, `row${i}`, d, left, y + (rh + a - c) / 2 + 2, room, "words-body-small", quiet));
        const cx = b.w - pad - tick / 2, cy = y + rh / 2;
        const ring = say(b, b.oval(`ring${i}`, `row${i}`, cx, cy, tick, tick, { fill: "field-fill", stroke: b.fun ? "ink" : "edge-strong", line: 2 }));
        const dot = say(b, b.oval(`dot${i}`, `ring${i}`, cx, cy, tick, tick, { fill: b.fun ? "ink" : "main" }));
        const mark = say(b, b.icon(`tick${i}`, `dot${i}`, "check", cx, cy, 16, b.fun ? "paper" : "onMain", b.fun ? "paper" : "onMain", "line"));
        for (const m of [dot, mark]) { b.rest(m, { opacity: 0, scale: 0.4, duration: 0.1 }); b.when(m, "value", i, "on", { duration: 0.25, ease: b.clean ? "out" : "back" }); }
        void ring;
        y += rh + gap;
      });
      b.finish(y - gap);
    },
  },
  {
    id: "keypad", kin: "Money and shopping", group: "Elements", name: "Amount keypad", about: "Big keys for typing an amount. Each key tells your app which one was pressed.", icon: "all", width: 320,
    props: [pick("left", "Bottom left key", [["dot", "A dot"], ["00", "00"], ["none", "Nothing"]]), turn("boxed", "Keys have a shape")],
    start: { left: "dot", boxed: true },
    states: [{ name: "Normal" }, { name: "Pointed at", set: { "~hover": true } }, { name: "Plain keys", props: { boxed: false } }],
    build(b, p) {
      const gap = 8, boxed = on(p, "boxed"), left = t(p, "left") || "dot", as = "words-h4";
      b.w = Math.max(b.w, 44 * 3 + gap * 2);
      const kw = (b.w - gap * 2) / 3, kh = Math.max(56, line(b, as) + 16);
      const fill = boxed ? (b.soft ? "soft" : "card-fill") : CLEAR, back = boxed ? fill : "paper", over = boxed ? (b.soft ? "card-fill" : "soft") : "soft";
      const ink = onAll(b, [back, over], 4.5, "ink", "text"), keyEdge: Paint = boxed ? (b.fun ? { stroke: "ink", line: 2 } : b.clean ? { stroke: "edge", line: 1 } : {}) : {};
      const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", left === "none" ? "" : left === "00" ? "00" : ".", "0", "back"];
      keys.forEach((k, i) => {
        if (!k) return;
        const x = (i % 3) * (kw + gap), y = Math.floor(i / 3) * (kh + gap), name = k === "back" ? "delete" : k === "." ? "dot" : `key${k}`;
        const key = b.box(name, "", x, y, kw, kh, { fill, corners: b.clean ? "corner-2" : "corner-3", ...keyEdge, ...(boxed && b.fun && { shadow: { x: 0, y: 3, blur: 0, color: b.color("ink").slice(0, 7) } }) });
        b.say(key, { role: "button", label: k === "back" ? "Delete" : k === "." ? "Point" : k });
        b.hover(key, { fill: over });
        b.press(key, { emit: k === "back" ? "delete" : k === "." ? "keydot" : `key${k}` }, { feel: "tap" });
        if (k === "back") say(b, b.icon("delete-icon", name, "backspace", x + kw / 2, y + kh / 2, 26, ink));
        else say(b, b.words(`${name}-text`, name, k, x, y + (kh - line(b, as)) / 2, kw, as, ink, "center"));
      });
      b.finish(kh * 4 + gap * 3);
    },
  },
  {
    id: "receipt", kin: "Money and shopping", group: "Elements", name: "Receipt", about: "What was bought, what each cost, and the total, on a torn paper slip.", icon: "file", width: 320,
    props: [
      words("title", "From", { hint: "Kora Market" }), words("text", "When"), pick("count", "How many things", counted(5)),
      ...[1, 2, 3, 4, 5].flatMap((i): Prop[] => { const when = (p: Props) => Number(p.count) >= i; return [words(`t${i}`, "Thing", { under: `Line ${i}`, when }), words(`a${i}`, "Costs", { when })]; }),
      words("label", "Total says", { hint: "Total" }), words("total", "Total"),
    ],
    start: { title: "Kora Market", text: "20 Dec 2026, 14:05", count: "3", t1: "Rice, 5 kg", a1: "₦9,500", t2: "Palm oil, 1 litre", a2: "₦3,200", t3: "Delivery", a3: "₦1,500", t4: "Tomatoes", a4: "₦2,000", t5: "Bread", a5: "₦1,200", label: "Total", total: "₦14,200" },
    states: [{ name: "Whole" }, { name: "Five things", props: { count: "5", total: "₦17,400" } }],
    build(b, p) {
      const n = between(Math.round(num(p, "count", 3)), 1, 5), title = t(p, "title"), text = t(p, "text"), label = t(p, "label"), total = t(p, "total"), pad = b.num("space-5") + 4, w = b.w - pad * 2, tooth = 8;
      const items = Array.from({ length: n }, (_, k) => [t(p, `t${k + 1}`), t(p, `a${k + 1}`)] as const).filter(([a, c]) => a || c);
      b.reads(title, text, ...items.map(([a]) => a));
      const back = "card-fill", quiet = b.on(back, 4.5, "quiet", "text", "ink"), r = Math.min(16, b.num("card-corners"));
      const body = b.path("body", "", b.w / 2, 50, b.w, 100, "M0 0Z", { fill: back, shadow: b.shadow("low"), ...edgeOf(b) });
      b.say(body, { role: "none" });
      let y = pad;
      // Who it is from, in the middle.
      const s = 44;
      say(b, b.oval("tile", "body", b.w / 2, y + s / 2, s, s, { fill: "soft", ...(b.fun && { stroke: "ink", line: 1.5 }) }));
      say(b, b.icon("sign", "tile", "receipt", b.w / 2, y + s / 2, 22, b.on("soft", 3, "main", "link", "ink")));
      y += s + 10;
      if (title) y += b.words("title", "body", title, pad, y, w, "words-h5", "ink", "center").look.height + 2;
      if (text) y += b.words("text", "body", text, pad, y, w, "words-body-small", quiet, "center").look.height;
      y += 16;
      dashes(b, "line1", "body", pad, y, w, "edge-strong");
      y += 16;
      const most = Math.min(w * 0.45, Math.max(0, ...items.map(([, c]) => (c ? b.wide(c, "words-label") : 0)), total ? b.wide(total, "words-h5") : 0)), room = Math.max(40, w - most - 12);
      items.forEach(([thing, cost], k) => {
        const a = thing ? b.tall(thing, "words-body-small", room) : 0, c = cost ? b.tall(cost, "words-label", most) : 0, rh = Math.max(a, c);
        if (thing) b.words(`thing${k + 1}`, "body", thing, pad, y + (rh - a) / 2, room, "words-body-small", "text");
        if (cost) b.words(`cost${k + 1}`, "body", cost, b.w - pad - most, y + (rh - c) / 2, most, "words-label", "ink", "right");
        y += rh + 10;
      });
      y += 4;
      say(b, b.box("line2", "body", pad, y, w, b.fun ? 2 : 1, { fill: b.fun ? "ink" : "edge" }));
      y += 14;
      const lt = label ? b.tall(label, "words-h6", room) : 0, tt = total ? b.tall(total, "words-h5", most) : 0, th = Math.max(lt, tt);
      if (label) b.words("label", "body", label, pad, y + (th - lt) / 2, room, "words-h6", "ink");
      if (total) b.words("total", "body", total, b.w - pad - most, y + (th - tt) / 2, most, "words-h5", "ink", "right");
      y += th + pad + tooth;
      body.look.path = torn(b.w, y, r, tooth); body.look.height = y; body.look.y = y / 2;
      b.finish(y);
    },
  },
  {
    id: "product", kin: "Money and shopping", group: "Elements", name: "Product card", about: "Something to buy: its picture, name, price and stars, and a button that puts it in the cart.", icon: "image", width: 200,
    props: [{ id: "picture", name: "Picture", type: "picture" }, icon({ when: (p) => !p.picture }), words("title", "Name"), words("note", "Price", { hint: "₦18,500" }), words("stars", "Stars", { hint: "4.8" }), words("reviews", "Reviews", { hint: "126" }), words("button", "Button", { hint: "Add to cart" }), words("done", "When added", { hint: "Added" }), turn("save", "Can be saved")],
    start: { picture: "", icon: "bag", title: "Ankara tote bag", note: "₦18,500", stars: "4.8", reviews: "126", button: "Add to cart", done: "Added", save: true },
    sets: [["added", "It is in the cart"], ["saved", "It is saved"]],
    states: [{ name: "Normal" }, { name: "Added", set: { added: true } }, { name: "Saved", set: { saved: true } }],
    build(b, p) {
      const title = t(p, "title"), price = t(p, "note"), stars = t(p, "stars"), reviews = t(p, "reviews").replace(/[()]/g, ""), act = t(p, "button") || "Add to cart", done = t(p, "done") || "Added", pad = b.num("space-4"), w = b.w - pad * 2;
      b.reads(title);
      const body = b.sheet("body", "", 0, 0, b.w, 100, "low"), inner = Math.max(0, b.num("card-corners") - (b.fun ? 6 : pad / 2)), ph = Math.round(w * 0.85), quiet = b.on("card-fill", 4.5, "quiet", "text", "ink");
      picture(b, "picture", "body", pad, pad, w, ph, t(p, "picture"), t(p, "icon") || "bag", inner);
      if (on(p, "save")) {
        const hx = b.w - pad - 44, saved = b.input("saved", false), hit = b.box("save", "body", hx, pad, 44, 44, { fill: CLEAR, corners: "corner-round" });
        b.say(hit, { role: "button", label: title ? `Save ${title}` : "Save", checked: saved });
        b.press(hit, b.set("saved", "flip"), { emit: "changed" }, { feel: "tick" });
        say(b, b.oval("save-back", "save", hx + 22, pad + 22, 32, 32, { fill: "card-fill", ...(b.fun && { stroke: "ink", line: 1.5 }), shadow: b.clean ? undefined : b.shadow("low") }));
        const heart = say(b, b.icon("heart", "save", "heart", hx + 22, pad + 22, 18, b.on("card-fill", 3, "quiet", "ink"))), red = onAll(b, ["card-fill"], 3, "error-500", "error-600", "bad-text");
        const full = say(b, b.icon("heart-full", "save", "heart", hx + 22, pad + 22, 18, red, red, "solid"));
        b.rest(full, { opacity: 0, scale: 0.3, duration: 0.12 });
        b.when(full, "saved", true, "saved", { duration: 0.35, ease: "back" });
        b.when(heart, "saved", true, "saved", { opacity: 0, duration: 0.1 });
      }
      let y = pad + ph + 12;
      if (title) y += b.words("title", "body", title, pad, y, w, "words-label", "ink").look.height + 4;
      if (price) y += b.words("price", "body", price, pad, y, w, "words-h5", "ink").look.height + 4;
      if (stars || reviews) {
        const gold = onAll(b, ["card-fill"], 3, "secondary-600", "warning-600", "warning-700", "ink"), rest = [stars, reviews && `(${reviews})`].filter(Boolean).join(" "), rt = b.tall(rest, "words-caption", w - 20), rh = Math.max(16, rt);
        say(b, b.icon("star", "body", "star", pad + 8, y + Math.min(rh, line(b, "words-caption")) / 2, 16, "accent", gold, "solid"));
        say(b, b.words("rating", "body", rest, pad + 20, y + (rh - rt) / 2, w - 20, "words-caption", quiet));
        y += rh;
      }
      y += 12;
      const added = b.input("added", false);
      const c = swap(b, "add", "body", pad, y, w, { text: act, icon: "cart-add", done, input: "added", kind: "main", aloud: [act, title].filter(Boolean).join(", ") });
      b.rule(c.body, { when: { press: true }, if: [{ input: added, is: false }], then: [b.set("added", true), { emit: "added" }, { feel: "done" }] });
      b.rule(c.body, { when: { press: true }, if: [{ input: added, is: true }], then: [b.set("added", false), { emit: "removed" }, { feel: "tick" }] });
      y += c.h + pad;
      body.look.height = y; body.look.y = y / 2;
      b.say(body, { role: "none" });
      b.finish(y);
    },
  },
  {
    id: "cart-row", kin: "Money and shopping", group: "Elements", name: "Cart row", about: "One thing in a cart: how many, what it costs, and a way to take it out.", icon: "row", width: 342,
    props: [{ id: "picture", name: "Picture", type: "picture" }, icon({ when: (p) => !p.picture }), words("title", "Name"), words("text", "Details"), words("note", "Price", { hint: "₦18,500" }), words("at", "How many", { hint: "1" }), words("most", "At most", { hint: "10" })],
    start: { picture: "", icon: "bag", title: "Ankara tote bag", text: "Blue, large", note: "₦18,500", at: "1", most: "10" },
    sets: [["value", "How many"], ["gone", "It was taken out"]],
    states: [{ name: "One" }, { name: "Three", set: { value: 3 } }, { name: "Pointed at", set: { "~hover": true } }],
    build(b, p) {
      const title = t(p, "title"), text = t(p, "text"), price = t(p, "note"), most = Math.max(2, Math.round(num(p, "most", 10))), start = between(Math.round(num(p, "at", 1)), 1, most);
      b.reads(title, text);
      const pad = b.num("space-4"), pic = 72, left = pad + pic + 12, room = Math.max(40, b.w - left - pad - 44), quiet = b.on("card-fill", 4.5, "quiet", "text", "ink");
      const s = 44, nw = Math.max(32, b.wide(String(most), "words-button") + 8), sw = s * 2 + nw, full = b.w - left - pad;
      const a = title ? b.tall(title, "words-label", room) : 0, c = text ? b.tall(text, "words-caption", room) + 2 : 0, pt = price ? b.tall(price, "words-h6", full) : 0;
      const beside = price ? b.wide(price, "words-h6") + 12 + sw <= full : true, top = Math.max(44, a + c);
      const h = Math.max(pic + pad * 2, pad + top + 8 + (beside ? Math.max(s, pt) : pt + 8 + s) + pad);
      const body = b.sheet("body", "", 0, 0, b.w, h, "low", { corners: "corner-2" });
      say(b, body);
      picture(b, "picture", "body", pad, pad, pic, pic, t(p, "picture"), t(p, "icon") || "bag", "corner-1");
      if (title) say(b, b.words("title", "body", title, left, pad + (top - a - c) / 2, room, "words-label", "ink"));
      if (text) say(b, b.words("text", "body", text, left, pad + (top + a - c) / 2 + 2, room, "words-caption", quiet));
      // Take it out.
      const x = b.box("remove", "body", b.w - pad - 44 + 8, pad - 6, 44, 44, { fill: CLEAR, corners: "corner-round" });
      b.say(x, { role: "button", label: title ? `Take ${title} out` : "Take it out" });
      b.hover(x, { fill: "soft" });
      b.press(x, b.set("gone", true), { emit: "removed" }, { feel: "tick" });
      say(b, b.icon("remove-icon", "remove", "trash", b.w - pad + 8 - 22, pad - 6 + 22, 20, quiet));
      let y = pad + top + 8;
      if (price) say(b, b.words("price", "body", price, left, y + (beside ? (Math.max(s, pt) - pt) / 2 : 0), beside ? full - sw - 12 : full, "words-h6", "ink"));
      const sy = beside ? y + (Math.max(s, pt) - s) / 2 : y + pt + 8, sx = beside ? b.w - pad - sw : left;
      // How many: less, the number, more.
      const value = b.input("value", start), pillFill = b.soft ? "soft" : "card-fill";
      say(b, b.box("count-back", "body", sx, sy, sw, s, { fill: pillFill, corners: b.clean ? "corner-1" : "corner-round", ...(b.fun ? { stroke: "ink", line: 2 } : b.clean ? { stroke: "edge-strong", line: 1 } : {}) }));
      const ink = b.on(pillFill, 4.5, "ink", "text");
      for (const [name, sign, by, end, said] of [["less", "minus", -1, 1, "One less"], ["more", "plus", 1, most, "One more"]] as const) {
        const hx = name === "less" ? sx : sx + sw - s, hit = b.box(name, "count-back", hx, sy, s, s, { fill: CLEAR, corners: "corner-round" });
        b.say(hit, { role: "button", label: said });
        b.hover(hit, { fill: b.soft ? "card-fill" : "soft" });
        b.press(hit, { set: value, by }, { emit: "changed" }, { feel: "tick" });
        say(b, b.icon(`${name}-icon`, name, sign, hx + s / 2, sy + s / 2, 18, ink));
        b.when(hit, "value", end, "end", { opacity: 0.4, duration: 0.12 });
      }
      const k = line(b, "words-button"), shown = say(b, b.words("count", "count-back", String(start), sx + s, sy + (s - k) / 2, nw, "words-button", ink, "center"));
      shown.counts = { input: value, times: 1, places: 0, before: "", after: "" };
      // It goes no lower than one, and no higher than the most.
      b.rule(shown, { when: { input: value, is: 0 }, then: [b.set("value", 1)] });
      b.rule(shown, { when: { input: value, is: most + 1 }, then: [b.set("value", most)] });
      b.rest(body, { duration: 0.2 });
      b.when(body, "gone", true, "gone", { opacity: 0, scale: 0.96, duration: 0.2, ease: "in" });
      stopper(b, "taken", "gone", b.w, h);
      void y;
      b.finish(h);
    },
  },
  {
    id: "coupon", kin: "Money and shopping", group: "Elements", name: "Coupon", about: "A ticket with a code to copy, for money off.", icon: "cut", width: 342,
    props: [icon(), words("title", "Offer"), words("text", "Words"), words("note", "Ends", { hint: "None" }), words("code", "Code", { hint: "WELCOME20" }), words("button", "Button", { hint: "Copy" }), words("done", "When copied", { hint: "Copied" })],
    start: { icon: "discount-badge", title: "20% off", text: "Your first order over ₦10,000", note: "Ends 31 Dec", code: "WELCOME20", button: "Copy", done: "Copied" },
    sets: [["copied", "It shows it copied"]],
    states: [{ name: "Normal" }, { name: "Copied", set: { copied: true } }],
    build(b, p) {
      const title = t(p, "title"), text = t(p, "text"), note = t(p, "note"), code = t(p, "code"), act = t(p, "button") || "Copy", done = t(p, "done") || "Copied", sign = t(p, "icon") || "discount-badge";
      b.reads(title, text);
      const pad = b.num("space-5") + 4, bite = 10, w = b.w - pad * 2, back = b.soft ? "soft" : "card-fill", r = Math.min(20, b.num("card-corners"));
      const ink = b.on(back, 4.5, "ink", "text"), quiet = b.on(back, 4.5, "quiet", "text", "ink");
      const body = b.path("body", "", b.w / 2, 50, b.w, 100, "M0 0Z", { fill: back, shadow: b.clean ? undefined : b.shadow("low"), ...(b.fun ? { stroke: "ink", line: 2 } : b.clean ? { stroke: "edge", line: 1 } : {}) });
      say(b, body);
      const s = 48, room = Math.max(40, w - s - 14);
      const a = title ? b.tall(title, "words-h4", room) : 0, c = text ? b.tall(text, "words-body-small", room) + 2 : 0, e = note ? b.tall(note, "words-caption", room) + 4 : 0, top = Math.max(s, a + c + e);
      const tf = b.soft ? "card-fill" : "soft";
      say(b, b.box("tile", "body", pad, pad + (top - s) / 2, s, s, { fill: tf, corners: "corner-2", ...(b.fun && { stroke: "ink", line: 1.5 }) }));
      say(b, b.icon("sign", "tile", sign, pad + s / 2, pad + top / 2, 26, b.on(tf, 3, "main", "link", "ink"), "accent"));
      let y = pad + (top - a - c - e) / 2;
      if (title) { b.words("title", "body", title, pad + s + 14, y, room, "words-h4", onAll(b, [back], 4.5, "main", "link", "ink")); y += a; }
      if (text) { b.words("text", "body", text, pad + s + 14, y + 2, room, "words-body-small", ink); y += c; }
      if (note) b.words("note", "body", note, pad + s + 14, y + 4, room, "words-caption", quiet);
      const cut = pad + top + pad;
      dashes(b, "cut", "body", bite + 8, cut, b.w - (bite + 8) * 2, b.fun ? "ink" : "edge-strong");
      // The code, and the button that copies it.
      y = cut + pad;
      const bw = Math.min(w, Math.max(96, 16 * 2 + 18 + 6 + Math.max(b.wide(act, "words-label"), b.wide(done, "words-label")))), side = code ? b.wide(code, "words-h6") + 24 + 12 + bw <= w : true;
      const cw = side ? w - (code ? bw + 12 : 0) : w, ct = code ? b.tall(code, "words-h6", cw - 24) : 0, ch = Math.max(44, ct + 16);
      if (code) {
        say(b, b.box("code-box", "body", pad, y, cw, ch, { fill: b.soft ? "card-fill" : "paper", stroke: b.fun ? "ink" : "edge-strong", line: 1.5, corners: "corner-1" }, { look: { dash: [5, 4] } as never }));
        b.words("code", "code-box", code, pad + 12, y + (ch - ct) / 2, cw - 24, "words-h6", b.on(b.soft ? "card-fill" : "paper", 4.5, "ink", "text"), side ? "left" : "center");
      }
      const by = side ? y : y + (code ? ch + 10 : 0), copied = b.input("copied", false);
      const btn = swap(b, "copy", "body", side && code ? b.w - pad - bw : pad, by, side && code ? bw : w, { text: act, icon: "copy", done, input: "copied", kind: "main", aloud: [act, code].filter(Boolean).join(" ") });
      b.press(btn.body, b.set("copied", true), b.set("copied", false, 2), { emit: "copied" }, { feel: "done" });
      void copied;
      const h = Math.max(side ? y + Math.max(ch, btn.h) : by + btn.h, y) + pad;
      body.look.path = ticket(b.w, h, r, cut, bite); body.look.height = h; body.look.y = h / 2;
      b.say(body, { role: "none" });
      b.finish(h);
    },
  },
];
void ({} as Action);
