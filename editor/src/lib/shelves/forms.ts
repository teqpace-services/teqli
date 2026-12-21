// Elements on one shelf of the library. See element-parts.ts for the pieces they share, and elements.ts for how one is made.
import type { Kind, Kit, Prop, Props } from "../element-kit";
import { ALOUD, field, OFF, on, pick, t, turn, words } from "../element-parts";
import type { Action, Rect, TeqNode } from "../model";

const clear = "#FFFFFF00";
const num = (p: Props, k: string, or: number) => { const v = Number(String(p[k] ?? "").replace(/,/g, "")); return String(p[k] ?? "").trim() !== "" && Number.isFinite(v) ? v : or; };
const between = (v: number, a: number, z: number) => Math.min(z, Math.max(a, v));
const many = (p: Props, a: number, z: number, or: number) => between(Math.round(num(p, "count", or)), a, z);
/** One line of these letters, how tall. */
const line = (b: Kit, as: string) => { const k = b.letters(as); return Math.ceil(k.fontSize * k.lineHeight); };
/** Something to choose from, one to `most`. */
const choices = (most: number, name: string, extra: (i: number, when: (p: Props) => boolean) => Prop[] = () => []) =>
  Array.from({ length: most }, (_, k): Prop[] => { const i = k + 1, when = (p: Props) => Number(p.count) >= i; return [words(`t${i}`, "Says", { under: `${name} ${i}`, when }), ...extra(i, when)]; }).flat();
const counted = (most: number, least = 2): [string, string][] => Array.from({ length: most - least + 1 }, (_, k) => [String(k + least), String(k + least)]);
const say = (b: Kit, n: TeqNode) => b.say(n, { role: "none" });

/** A box in board pixels, worked out once the element knows where it is. */
function area(b: Kit, x: number, y: number, w: number, h: number): Rect {
  return { get x() { return b.top.look.x - b.w / 2 + x; }, get y() { return b.top.look.y - b.h / 2 + y; }, width: w, height: h } as Rect;
}
/** The words above something, if there are any. Returns how far down they go. */
function above(b: Kit, p: Props) {
  const label = t(p, "label");
  return label ? say(b, b.words("label", "", label, 0, 0, b.w, "words-label", "ink")).look.height + 6 : 0;
}
/** Help below, and what is wrong in its place when it is. */
function below(b: Kit, p: Props, y: number, wrongWhen = "text.wrong") {
  const help = t(p, "help"), wrong = t(p, "wrong");
  const low = help ? say(b, b.words("help", "", help, 0, y + 6, b.w, "words-body-small", "quiet")) : null, bad = wrong ? say(b, b.words("wrong", "", wrong, 0, y + 6, b.w, "words-body-small", b.on("paper", 4.5, "bad-text", "error-700", "error-300"))) : null;
  if (low && bad) b.when(low, wrongWhen, true, "wrong", { opacity: 0, duration: 0.12 });
  if (bad) { b.rest(bad, { opacity: 0, y: -4, duration: 0.12 }); b.when(bad, wrongWhen, true, "wrong", { duration: 0.18 }); }
  return y + Math.max(0, ...[low, bad].map((n) => (n ? n.look.height + 6 : 0)));
}
/** A field of one kind with its label, help and what to say when it's wrong, like the text field. */
function asks(b: Kit, p: Props, kind: string, sign: string, more: Props = {}, inside?: (y: number, h: number, text: TeqNode) => void) {
  b.reads(t(p, "label"), t(p, "hint"));
  const y = above(b, p), { bottom, text } = field(b, { ...p, ...more, kind }, y, sign);
  inside?.(y, bottom - y, text);
  b.finish(below(b, p, bottom));
}
const FIELD = (hint: string): Prop[] => [words("label", "Label", { under: "What it says" }), words("hint", "Hint", { hint }), words("help", "Help"), words("wrong", "If wrong"), turn("required", "Must be filled")];
const typing = (typing: string, filled: string, wrong: string): Kind["states"] => [{ name: "Normal" }, { name: "Typing", set: { "text.focused": true }, typed: typing }, { name: "Filled", typed: filled }, { name: "Wrong", set: { "text.wrong": true }, typed: wrong }, { name: "Off", set: { "text.off": true } }];
const TEXT_OFF: [string, string] = ["text.off", "It is off"];
/** A choice that is made: tells the app, and is felt. */
const chosen = (b: Kit, i: number, ...more: Action[]): Action[] => [b.set("value", i), ...more, { emit: "changed" }, { feel: "tick" }];

const COLOURS: [string, string][] = [["main", "Main colour"], ["accent", "Second colour"], ["accent-500", "Third colour"], ["success-500", "Green"], ["error-500", "Red"], ["info-500", "Blue"], ["warning-500", "Orange"], ["neutral-900", "Dark"]];

export const SHELF: Kind[] = [
  {
    id: "password", kin: "Forms", name: "Password", about: "A password field with an eye to show what was typed.", icon: "lock", group: "Elements", width: 320,
    props: [...FIELD("8 letters or more"), turn("autofill", "Offer saved passwords"), words("max", "Most letters", { hint: "Any" })],
    start: { label: "Password", hint: "8 letters or more", help: "Use 8 letters or more", wrong: "That is too short", required: true, autofill: true, pattern: ".{8,}" },
    sets: [TEXT_OFF, ["see", "The password can be seen"]],
    states: [...typing("sunfl", "sunflower22", "sun"), { name: "Shown", set: { see: true, "text.shown": true }, typed: "sunflower22" }],
    build(b, p) {
      asks(b, p, "password", "lock", {}, (y, h, text) => {
        const s = 44, fill = b.soft ? "paper" : "field-fill", c = b.on(fill, 3, "quiet", "text", "ink"), bang = b.parts.find((n) => n.id === b.id("bang"));
        // Room for the eye: what is typed, and the sign that it's wrong, move over.
        const was = text.look.width; text.look.width = Math.max(20, was - 40); text.look.x -= (was - text.look.width) / 2;
        if (bang) bang.look.x -= 40;
        const eye = b.box("eye", "body", b.w - s - 3, y + (h - s) / 2, s, s, { fill: clear, corners: "corner-1" });
        b.say(eye, { role: "button", label: "Show password", checked: b.input("see", false), off: b.id("text.off") });
        b.press(eye, b.set("see", "flip"), { emit: "changed" }, { feel: "tick" });
        // The field shows what is typed while its own `.shown` input is on: it follows `see`, set by the eye or the app.
        b.input("text.shown", false);
        for (const on of [true, false]) b.rule(eye, { when: { input: b.id("see"), is: on }, then: [b.set("text.shown", on)] });
        const open = say(b, b.icon("eye-open", "eye", "eye", b.w - s / 2 - 3, y + h / 2, 22, c)), shut = say(b, b.icon("eye-shut", "eye", "eye-off", b.w - s / 2 - 3, y + h / 2, 22, c));
        b.rest(shut, { opacity: 0, duration: 0.12 });
        b.when(shut, "see", true, "seen", { duration: 0.12 });
        b.when(open, "see", true, "seen", { opacity: 0, duration: 0.12 });
        b.when(eye, "text.off", true, "off", { opacity: 0.45 });
      });
    },
  },
  {
    id: "text-area", kin: "Forms", name: "Text area", about: "Room for a longer answer, over several lines.", icon: "pen", group: "Elements", width: 320,
    props: [...FIELD("Tell us more"), words("max", "Most letters", { hint: "Any" })],
    start: { label: "Notes", hint: "Anything we should know", help: "Up to 300 letters", wrong: "Please write a little", required: false, max: "300" },
    sets: [TEXT_OFF],
    states: typing("Water it on Fri", "Water it on Fridays. It likes the window by the door.", "W"),
    build(b, p) { asks(b, p, "long", ""); },
  },
  {
    id: "dropdown", kin: "Forms", name: "Dropdown", about: "Opens a short list to choose one from.", icon: "down", group: "Elements", width: 320,
    props: [
      words("label", "Label"), words("hint", "Says before a choice", { hint: "Choose one" }), pick("count", "How many", counted(6)),
      pick("at", "Starts on", [["0", "Nothing"], ...counted(6, 1)]), ...choices(6, "Choice"), ALOUD,
    ],
    start: { label: "Plant type", hint: "Choose one", count: "4", at: "0", t1: "Fern", t2: "Cactus", t3: "Basil", t4: "Orchid", t5: "Ivy", t6: "Palm" },
    sets: [["value", "The one chosen, from 1. Nothing is 0"], ["open", "The list shows"], OFF],
    states: [{ name: "Nothing chosen", set: { value: 0 } }, { name: "Chosen", set: { value: 2 } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const n = many(p, 2, 6, 4), opts = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`) || `Choice ${k + 1}`), label = t(p, "label"), hint = t(p, "hint");
      b.reads(label, hint, ...opts);
      b.input("value", between(Math.round(num(p, "at", 0)), 0, n)); b.input("open", false); b.input("closed", true);
      const y = above(b, p), pad = b.num("space-4") + 2, fill = b.soft ? "paper" : "field-fill", room = Math.max(20, b.w - pad * 2 - 30), one = line(b, "words-body");
      const h = Math.max(50, ...[hint, ...opts].map((o) => (o ? b.tall(o, "words-body", room) : one) + 26));
      const body = b.box("body", "", 0, y, b.w, h, { fill, stroke: b.fun ? "ink" : "field-edge", line: b.fun ? 2 : 1.25, corners: "field-corners" });
      b.say(body, { role: "button", label: t(p, "aloud") || label || hint || "Choose", checked: b.id("open"), off: b.id("off") });
      b.press(body, b.set("open", "flip"), b.set("closed", "flip"), { feel: "tick" });
      b.when(body, "open", true, "open", { stroke: "focus", duration: 0.12 });
      const soft = b.on(fill, 4.5, "quiet", "text", "ink");
      if (hint) { const w = say(b, b.words("hint", "body", hint, pad, y + (h - b.tall(hint, "words-body", room)) / 2, room, "words-body", soft)); for (let i = 1; i <= n; i++) b.when(w, "value", i, "chosen", { opacity: 0, duration: 0.1 }); }
      opts.forEach((o, k) => { const w = say(b, b.words(`shown${k + 1}`, "body", o, pad, y + (h - b.tall(o, "words-body", room)) / 2, room, "words-body", "ink")); b.rest(w, { opacity: 0, duration: 0.1 }); b.when(w, "value", k + 1, "chosen", { duration: 0.1 }); });
      const arrow = say(b, b.icon("arrow", "body", "chevron-down", b.w - pad - 10, y + h / 2, 20, soft));
      b.when(arrow, "open", true, "open", { rotation: 180, duration: 0.18 });
      b.when(body, "off", true, "off", { fill: "edge", stroke: "edge" });
      // The list comes over what is below.
      const each = opts.map((o) => Math.max(44, b.tall(o, "words-body", b.w - 56) + 16)), top = y + h + 4;
      const list = b.sheet("list", "", 0, top, b.w, each.reduce((a, x) => a + x, 0) + 8, "middle", { corners: "field-corners" });
      list.stops = true; say(b, list);
      b.rest(list, { opacity: 0, y: -6, duration: 0.12 });
      b.when(list, "open", true, "open", { duration: 0.18 });
      let at = top + 4;
      opts.forEach((o, k) => {
        const i = k + 1, row = b.box(`choice${i}`, "list", 4, at, b.w - 8, each[k], { fill: clear, corners: "corner-1" });
        b.say(row, { role: "button", label: o, checked: b.id("value"), is: i, off: b.id("closed") });
        b.rule(row, { when: { press: true }, if: [{ input: b.id("open"), is: true }], then: chosen(b, i, b.set("open", false), b.set("closed", true)) });
        b.hover(row, { fill: "soft" });
        say(b, b.words(`text${i}`, `choice${i}`, o, 12, at + (each[k] - b.tall(o, "words-body", b.w - 56)) / 2, b.w - 56, "words-body", "ink"));
        const tick = say(b, b.icon(`tick${i}`, `choice${i}`, "check", b.w - 26, at + each[k] / 2, 20, b.on("card-fill", 3, "link", "main", "ink")));
        b.rest(tick, { opacity: 0, duration: 0.1 });
        b.when(tick, "value", i, "chosen", { duration: 0.1 });
        at += each[k];
      });
      b.shut("", b.w, y + h);
      b.finish(y + h);
    },
  },
  {
    id: "radio", kin: "Forms", name: "Radio buttons", about: "A few answers, and one of them is chosen.", icon: "ellipse", group: "Elements", width: 320,
    props: [words("label", "Asks"), pick("count", "How many", counted(5)), pick("at", "Starts on", [["0", "Nothing"], ...counted(5, 1)]), ...choices(5, "Answer")],
    start: { label: "How much light?", count: "3", at: "1", t1: "Full sun", t2: "Some shade", t3: "Deep shade", t4: "Indoors", t5: "Any" },
    sets: [["value", "The one chosen, from 1. Nothing is 0"], OFF],
    states: [{ name: "First chosen", set: { value: 1 } }, { name: "Second chosen", set: { value: 2 } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const n = many(p, 2, 5, 3), opts = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`) || `Answer ${k + 1}`), size = 24, gap = 12, room = Math.max(20, b.w - size - gap), one = line(b, "words-body");
      b.reads(t(p, "label"), ...opts);
      b.input("value", between(Math.round(num(p, "at", 1)), 0, n));
      let y = above(b, p);
      opts.forEach((o, k) => {
        const i = k + 1, tall = b.tall(o, "words-body", room), rh = Math.max(44, tall + 16), cy = y + (tall > one * 1.5 ? (rh - tall) / 2 + one / 2 : rh / 2);
        const row = b.box(`row${i}`, "", 0, y, b.w, rh, { fill: clear, corners: "corner-1" });
        b.say(row, { role: "radio", label: o, checked: b.id("value"), is: i, off: b.id("off") });
        b.press(row, ...chosen(b, i));
        const ring = say(b, b.oval(`ring${i}`, `row${i}`, size / 2, cy, size, size, { fill: "field-fill", stroke: b.fun ? "ink" : "edge-strong", line: 2 }));
        const dot = say(b, b.oval(`dot${i}`, `ring${i}`, size / 2, cy, 12, 12, { fill: b.fun ? "ink" : "main" }));
        b.rest(dot, { opacity: 0, scale: 0.3, duration: 0.1 });
        b.when(dot, "value", i, "on", { duration: 0.25, ease: b.clean ? "out" : "back" });
        b.when(ring, "value", i, "on", { stroke: b.fun ? "ink" : "main", duration: 0.12 });
        say(b, b.words(`text${i}`, `row${i}`, o, size + gap, y + (rh - tall) / 2, room, "words-body", "ink"));
        b.when(row, "off", true, "off", { opacity: 0.45 });
        y += rh;
      });
      b.shut("", b.w, y);
      b.finish(y);
    },
  },
  {
    id: "slider", kin: "Forms", name: "Slider", about: "Drag to choose an amount.", icon: "sliders", group: "Elements", width: 320,
    props: [
      words("label", "Says"), words("most", "Goes up to", { hint: "100" }), words("before", "Before the number", { hint: "₦" }), words("unit", "After the number", { hint: "%" }),
      turn("count", "Shows the number"), turn("whole", "Stops on whole numbers"), { id: "value", name: "Starts at", type: "range" }, ALOUD,
    ],
    start: { label: "Water", most: "100", before: "", unit: "%", count: true, whole: false, value: 0.4 },
    sets: [["value", "Where it is, 0 to 1"], OFF],
    states: [{ name: "Low", set: { value: 0 } }, { name: "Part way", set: { value: 0.4 } }, { name: "Full", set: { value: 1 } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const label = t(p, "label"), most = Math.max(1, num(p, "most", 100)), before = t(p, "before"), unit = String(p.unit ?? ""), v = between(Number(p.value) || 0, 0, 1);
      const count = on(p, "count"), nw = count ? b.wide(`${before}${Math.round(most).toLocaleString("en")}${unit}`, "words-label") + 4 : 0;
      b.w = Math.max(b.w, 88 + nw);
      b.reads(label);
      const value = b.input("value", v);
      let y = 0;
      if (label) y = say(b, b.words("label", "", label, 0, 0, Math.max(20, b.w - nw - 8), "words-label", "ink")).look.height + 4;
      if (count) { const c = say(b, b.words("count", "", `${before}${Math.round(v * most).toLocaleString("en")}${unit}`, b.w - nw, 0, nw, "words-label", "quiet", "right")); c.counts = { input: value, times: most, places: 0, before, after: unit }; y = Math.max(y, c.look.height + 4); }
      const half = 22, tw = b.w - half * 2, th = b.fun ? 12 : b.clean ? 6 : 8, ty = y + half - th / 2;
      const track = say(b, b.part("frame", "track", "", half, ty, tw, th, { fill: "bar-track", corners: "corner-round" }, { clip: true }));
      // Turned round for right to left, then turned back, so it always fills from the start of the drag.
      const fill = say(b, b.box("fill", "track", half, ty, tw, th, { fill: "bar-fill", corners: "corner-round" }));
      fill.bind = [{ input: value, property: "x", from: [0, 1], to: b.flip ? [tw, 0] : [-tw, 0], time: 0 }];
      if (b.fun) say(b, b.box("edge", "", half, ty, tw, th, { stroke: "ink", line: 2, corners: "corner-round" }));
      const steps = on(p, "whole") && most <= 100 ? Math.round(most) + 1 : 0, kx = half + tw * v, at = b.flip ? b.w - kx : kx;
      const knob = b.box("knob", "", at - half, y, 44, 44, { fill: "#FFFFFF01", corners: "corner-round" }, { drag: { axis: "x", within: area(b, 0, y, b.w, 44), input: value, ...(steps >= 2 && { steps }) } });
      b.say(knob, { role: "slider", label: t(p, "aloud") || label || "Amount", value, off: b.id("off") });
      const ks = b.fun ? 28 : 24, look = b.fun ? { fill: "field-fill", stroke: "ink", line: 2 } : b.soft ? { fill: "main", stroke: "raised", line: 3, shadow: b.shadow("low") } : { fill: "raised", stroke: "edge-strong", line: 1.5 };
      say(b, b.oval("dot", "knob", at, y + half, ks, ks, look));
      b.when(knob, "off", true, "off", { opacity: 0.45 });
      b.when(track, "off", true, "off", { opacity: 0.45 });
      b.shut("", b.w, y + 44);
      b.finish(y + 44);
    },
  },
  {
    id: "stepper", kin: "Forms", name: "Stepper", about: "A number that goes up and down with two buttons.", icon: "plus", group: "Elements", width: 320,
    props: [words("label", "Says"), words("help", "Help"), words("least", "Lowest", { hint: "0" }), words("most", "Highest", { hint: "10" }), words("step", "Goes up by", { hint: "1" }), words("at", "Starts at", { hint: "1" })],
    start: { label: "Guests", help: "", least: "1", most: "12", step: "1", at: "2" },
    sets: [["value", "The number it shows"], OFF],
    states: [{ name: "Normal", set: { value: 2 } }, { name: "Lowest", set: { value: 1 } }, { name: "Highest", set: { value: 12 } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const least = num(p, "least", 0), most = Math.max(least + 1, num(p, "most", 10)), step = Math.abs(num(p, "step", 1)) || 1, places = Math.min(6, (String(step).split(".")[1] ?? "").length);
      const label = t(p, "label"), help = t(p, "help"), start = between(num(p, "at", least), least, most), show = (v: number) => v.toLocaleString("en", { minimumFractionDigits: places, maximumFractionDigits: places });
      const s = 44, nw = Math.max(44, ...[least, most].map((v) => b.wide(show(v), "words-h5") + 12)), cw = s * 2 + nw;
      if (!label && !help) b.w = Math.max(44, Math.min(b.w, cw)); else b.w = Math.max(b.w, cw + 72);
      b.reads(label, help);
      const value = b.input("value", start), room = Math.max(0, b.w - cw - 12);
      const lt = label ? b.tall(label, "words-body", room) : 0, ht = help ? b.tall(help, "words-body-small", room) + (label ? 2 : 0) : 0, h = Math.max(48, lt + ht + 16), mid = h / 2;
      if (label) say(b, b.words("label", "", label, 0, (h - lt - ht) / 2, room, "words-body", "ink"));
      if (help) say(b, b.words("help", "", help, 0, (h + lt - ht) / 2 + (label ? 2 : 0), room, "words-body-small", "quiet"));
      const c = b.button("second"), x0 = b.w - cw;
      const put = (name: string, sign: string, by: number, end: number, said: string) => {
        const n = b.box(name, "", name === "less" ? x0 : b.w - s, mid - s / 2, s, s, { corners: b.clean ? "button-corners" : "corner-round", ...c.body });
        b.say(n, { role: "button", label: said, off: b.id("off") });
        b.hover(n, { fill: c.over });
        b.press(n, { set: value, by }, { emit: "changed" }, { feel: "tick" });
        say(b, b.icon(`${name}-icon`, name, sign, n.look.x, mid, 20, c.text));
        b.when(n, "value", end, "end", { opacity: 0.4, duration: 0.12 });
        b.when(n, "off", true, "off", { opacity: 0.45 });
      };
      put("less", "minus", -step, least, "Less"); put("more", "plus", step, most, "More");
      const k = line(b, "words-h5"), shown = say(b, b.words("count", "", show(start), x0 + s, mid - k / 2, nw, "words-h5", "ink", "center"));
      shown.counts = { input: value, times: 1, places, before: "", after: "" };
      // It goes no further than its ends.
      b.rule(shown, { when: { input: value, is: +(least - step).toFixed(places) }, then: [b.set("value", least)] });
      b.rule(shown, { when: { input: value, is: +(most + step).toFixed(places) }, then: [b.set("value", most)] });
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
  {
    id: "date", kin: "Forms", name: "Date", about: "A day, chosen with the phone's own calendar.", icon: "timeline", group: "Elements", width: 320,
    props: FIELD("Choose a day"),
    start: { label: "Visit day", hint: "Choose a day", help: "", wrong: "Choose a day", required: true },
    sets: [TEXT_OFF],
    states: typing("2026-12", "2026-12-24", "2026"),
    build(b, p) { asks(b, p, "date", "calendar"); },
  },
  {
    id: "time", kin: "Forms", name: "Time", about: "A time of day, like 19:30.", icon: "history", group: "Elements", width: 320,
    props: FIELD("19:30"),
    start: { label: "Time", hint: "19:30", help: "", wrong: "Use a time like 19:30", required: true },
    sets: [TEXT_OFF],
    states: typing("19:", "19:30", "7.30pm"),
    build(b, p) { asks(b, p, "text", "clock", { pattern: "([01]?[0-9]|2[0-3]):[0-5][0-9]", max: 5 }); },
  },
  {
    id: "code-boxes", kin: "Forms", name: "Code boxes", about: "A box for each number of a one-time code.", icon: "code", group: "Elements", width: 320,
    props: [words("label", "Label"), pick("count", "How many numbers", [["4", "4"], ["5", "5"], ["6", "6"], ["8", "8"]]), words("help", "Help"), words("wrong", "If wrong"), ALOUD],
    start: { label: "Enter the code", count: "6", help: "We sent it to your phone", wrong: "That code is not right" },
    sets: [TEXT_OFF],
    states: [{ name: "Normal" }, { name: "Typing", set: { "text.focused": true }, typed: "48" }, { name: "Filled", typed: "482913" }, { name: "Wrong", set: { "text.wrong": true }, typed: "482910" }, { name: "Off", set: { "text.off": true } }],
    build(b, p) {
      const n = many(p, 4, 8, 6), gap = n > 6 ? 6 : 8, wrong = t(p, "wrong");
      b.w = Math.max(b.w, n * 44 + (n - 1) * gap);
      b.reads(t(p, "label"));
      const y = above(b, p), s = Math.min(56, Math.floor((b.w - gap * (n - 1)) / n)), h = Math.max(52, Math.min(60, Math.round(s * 1.15))), rw = n * s + (n - 1) * gap, x0 = (b.w - rw) / 2;
      const row = say(b, b.box("row", "", x0, y, rw, h, { fill: clear }));
      const edge = b.fun ? "ink" : "field-edge", fill = b.soft ? "paper" : "field-fill";
      for (let i = 0; i < n; i++) {
        const box = say(b, b.box(`box${i + 1}`, "row", x0 + i * (s + gap), y, s, h, { fill, stroke: edge, line: b.fun ? 2 : 1.25, corners: "field-corners" }));
        b.when(box, "text.focused", true, "typing", { stroke: "focus", duration: 0.12 });
        b.when(box, "text.wrong", true, "wrong", { stroke: "bad-text", duration: 0.12 });
        b.when(box, "text.off", true, "off", { fill: "edge", stroke: "edge" });
      }
      // One field over all the boxes, its numbers spaced a box apart.
      const as = "words-h4", k = b.letters(as), dw = b.wide("0", as) - 1 - (k.letterSpacing ?? 0), from = x0 + s / 2 - dw / 2;
      const text = b.box("text", "row", from, y, x0 + rw - from, h, { text: "ink" }, {
        field: { kind: "code", label: t(p, "aloud") || t(p, "label") || "One-time code", hint: "", max: n, required: true, ...(wrong && { wrong }) },
        look: { text: "", align: "left", ...k, letterSpacing: s + gap - dw } as never,
      });
      text.field!.hintColor = b.color("quiet"); (text.tokens ??= {}).hintColor = "quiet";
      if (b.shown) { text.look.text = b.shown; text.field!.value = b.shown; }
      b.when(text, "text.off", true, "off", { textColor: b.on("edge", 4.5, "quiet", "text", "ink") });
      const no = b.moves(row, "no", 0.45, { x: [[0, 0], [0.07, -9], [0.17, 8], [0.27, -6], [0.36, 4], [0.45, 0]] });
      b.rule(row, { when: { input: b.id("text.wrong"), is: true }, then: [no, { feel: "oops" }] });
      b.finish(below(b, p, y + h));
    },
  },
  {
    id: "file-upload", kin: "Forms", name: "File upload", about: "Press to add a file. It shows how far it has sent.", icon: "folder", group: "Elements", width: 320, says: true,
    props: [words("title", "Says"), words("help", "Help"), words("note", "When added"), words("wrong", "If it fails"), ALOUD],
    start: { title: "Add a photo", help: "PNG or JPG, up to 5 MB", note: "Photo added", wrong: "It did not send. Try again" },
    sets: [["stage", "Sending is 1, added is 2, failed is 3"], ["value", "How far it has sent, 0 to 1"], OFF],
    states: [{ name: "Empty", set: { stage: 0 } }, { name: "Sending", set: { stage: 1, value: 0.45 } }, { name: "Added", set: { stage: 2 } }, { name: "Failed", set: { stage: 3 } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const pad = b.num("space-5"), w = Math.max(40, b.w - pad * 2), title = t(p, "title"), help = t(p, "help"), note = t(p, "note"), wrong = t(p, "wrong"), fill = "field-fill", tile = 48;
      b.reads(title, help);
      b.input("stage", 0);
      const value = b.input("value", 0);
      const th = title ? b.tall(title, "words-button", w) : 0, small = (s: string, room = w) => (s ? b.tall(s, "words-body-small", room) : 0);
      const low = Math.max(8, small(help), small(note, w - 26), small(wrong, w - 26));
      const ty = pad + tile + 10, ly = ty + (th ? th + 4 : 0), h = ly + low + pad;
      const body = b.box("body", "", 0, 0, b.w, h, { fill, stroke: b.fun ? "ink" : "edge-strong", line: b.fun ? 2 : 1.5, corners: "card-corners" });
      b.say(body, { role: "button", label: t(p, "aloud") || title || "Add a file", off: b.id("off") });
      b.press(body, { emit: "pressed" });
      b.hover(body, { stroke: "focus" });
      b.when(body, "stage", 3, "failed", { stroke: "bad-text", duration: 0.12 });
      say(b, b.oval("tile", "body", b.w / 2, pad + tile / 2, tile, tile, { fill: "soft" }));
      say(b, b.icon("sign", "tile", "upload", b.w / 2, pad + tile / 2, 24, b.on("soft", 3, "main", "link", "ink")));
      if (title) say(b, b.words("title", "body", title, pad, ty, w, "words-button", "ink", "center"));
      const gone = (n: TeqNode) => { for (const s of [1, 2, 3]) b.when(n, "stage", s, "gone", { opacity: 0, duration: 0.12 }); };
      const only = (n: TeqNode, s: number) => { b.rest(n, { opacity: 0, duration: 0.12 }); b.when(n, "stage", s, "here", { duration: 0.18 }); };
      if (help) gone(say(b, b.words("help", "body", help, pad, ly + (low - small(help)) / 2, w, "words-body-small", b.on(fill, 4.5, "quiet", "text", "ink"), "center")));
      const bw = Math.min(w, 200), bar = say(b, b.part("frame", "bar", "body", (b.w - bw) / 2, ly + (low - 8) / 2, bw, 8, { fill: "bar-track", corners: "corner-round" }, { clip: true }));
      b.say(bar, { role: "progress", label: title || "Sending", value });
      const sent = say(b, b.box("sent", "bar", (b.w - bw) / 2, ly + (low - 8) / 2, bw, 8, { fill: "bar-fill", corners: "corner-round" }));
      sent.bind = [{ input: value, property: "x", from: [0, 1], to: [-bw, 0], time: 0.4 }];
      only(bar, 1);
      // Added or failed: a sign in its colour, and words that can always be read.
      const signed = (name: string, text: string, sign: string, colors: string[], stage: number) => {
        const one = line(b, "words-body-small"), tw = Math.min(w - 26, b.wide(text, "words-body-small")), nx = (b.w - tw - 26) / 2, tt = small(text, w - 26), c = b.on(fill, 4.5, ...colors, "ink");
        only(say(b, b.icon(`${name}-sign`, "body", sign, nx + 10, (tt > one * 1.5 ? ly + (low - tt) / 2 + one / 2 : ly + low / 2), 20, b.on(fill, 3, ...colors, "ink"))), stage);
        only(say(b, b.words(name, "body", text, nx + 26, ly + (low - tt) / 2, tw, "words-body-small", c, tw < w - 26 ? "center" : "left")), stage);
      };
      if (note) signed("note", note, "check", ["good-text", "success-700"], 2);
      if (wrong) signed("wrong", wrong, "error", ["bad-text", "error-700"], 3);
      b.when(body, "off", true, "off", { opacity: 0.45 });
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
  {
    id: "star-rating", kin: "Forms", name: "Star rating", about: "One to five stars.", icon: "star", group: "Elements", width: 280,
    props: [words("label", "Asks"), pick("at", "Starts on", [["0", "No stars"], ...counted(5, 1)]), turn("count", "Shows the number"), ALOUD],
    start: { label: "How was it?", at: "0", count: true },
    sets: [["value", "Stars given, 0 to 5"], OFF],
    states: [{ name: "No stars", set: { value: 0 } }, { name: "Four stars", set: { value: 4 } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const s = 44, gap = 4, stars = 5 * s + 4 * gap, count = on(p, "count"), cw = count ? b.wide("5 of 5", "words-label") + 4 : 0;
      b.w = Math.max(b.w, stars + (cw ? cw + 12 : 0));
      b.reads(t(p, "label"));
      const value = b.input("value", between(Math.round(num(p, "at", 0)), 0, 5)), y = above(b, p);
      const dim = b.on("paper", 3, "edge-strong", "quiet", "ink"), lit = b.on("paper", 3, "secondary-600", "warning-600", "main"), gold = b.apart("accent", "paper") >= 1.4 ? "accent" : lit;
      for (let i = 1; i <= 5; i++) {
        const x = (i - 1) * (s + gap), hit = b.box(`star${i}`, "", x, y, s, s, { fill: clear, corners: "corner-round" });
        b.say(hit, { role: "button", label: i === 1 ? "1 star" : `${i} stars`, checked: value, is: i, off: b.id("off") });
        b.press(hit, ...chosen(b, i));
        const empty = say(b, b.icon(`line${i}`, `star${i}`, "star", x + s / 2, y + s / 2, 32, dim, dim, "line")), full = say(b, b.icon(`full${i}`, `star${i}`, "star", x + s / 2, y + s / 2, 32, gold, lit, "solid"));
        b.rest(full, { opacity: 0, scale: 0.5, duration: 0.12 });
        for (let v = i; v <= 5; v++) { b.when(full, "value", v, "lit", { duration: 0.25, ease: b.clean ? "out" : "back" }); b.when(empty, "value", v, "lit", { opacity: 0, duration: 0.1 }); }
      }
      if (count) { const k = line(b, "words-label"), c = say(b, b.words("count", "", `${num(p, "at", 0)} of 5`, b.w - cw, y + (s - k) / 2, cw, "words-label", "quiet", "right")); c.counts = { input: value, times: 1, places: 0, before: "", after: " of 5" }; }
      b.shut("", b.w, y + s);
      for (let i = 1; i <= 5; i++) b.when(b.parts.find((n) => n.id === b.id(`star${i}`))!, "off", true, "off", { opacity: 0.45 });
      b.finish(y + s);
    },
  },
  {
    id: "colour-picker", kin: "Forms", name: "Colour picker", about: "A few colours to choose one from.", icon: "pick", group: "Elements", width: 320,
    props: [
      words("label", "Asks"), pick("count", "How many", counted(8, 3)), pick("at", "Starts on", [["0", "Nothing"], ...counted(8, 1)]),
      ...Array.from({ length: 8 }, (_, k): Prop => pick(`c${k + 1}`, "Colour", COLOURS, { under: `Colour ${k + 1}`, when: (p) => Number(p.count) >= k + 1 })),
    ],
    start: { label: "Pot colour", count: "6", at: "1", ...Object.fromEntries(COLOURS.map(([id], k) => [`c${k + 1}`, id])) },
    sets: [["value", "The one chosen, from 1. Nothing is 0"], OFF],
    states: [{ name: "First chosen", set: { value: 1 } }, { name: "Third chosen", set: { value: 3 } }, { name: "Off", set: { off: true } }],
    build(b, p) {
      const n = many(p, 3, 8, 6), s = 44, gap = 6;
      b.w = Math.max(b.w, s);
      b.reads(t(p, "label"));
      b.input("value", between(Math.round(num(p, "at", 1)), 0, n));
      const y = above(b, p), across = Math.max(1, Math.floor((b.w + gap) / (s + gap))), rows = Math.ceil(n / across);
      for (let k = 0; k < n; k++) {
        const i = k + 1, [id, name] = COLOURS.find(([c]) => c === t(p, `c${i}`)) ?? COLOURS[k % COLOURS.length], x = (k % across) * (s + gap), top = y + Math.floor(k / across) * (s + gap), cx = x + s / 2, cy = top + s / 2;
        const hit = b.box(`swatch${i}`, "", x, top, s, s, { fill: clear, corners: "corner-round" });
        b.say(hit, { role: "radio", label: name, checked: b.id("value"), is: i, off: b.id("off") });
        b.press(hit, ...chosen(b, i));
        const ring = say(b, b.oval(`ring${i}`, `swatch${i}`, cx, cy, 42, 42, { stroke: "ink", line: 2 }));
        b.rest(ring, { opacity: 0, scale: 0.8, duration: 0.12 });
        b.when(ring, "value", i, "on", { duration: 0.2, ease: b.clean ? "out" : "back" });
        say(b, b.oval(`colour${i}`, `swatch${i}`, cx, cy, 32, 32, { fill: id, ...(b.fun ? { stroke: "ink", line: 2 } : { stroke: "edge", line: 1 }) }));
        const tick = say(b, b.icon(`tick${i}`, `swatch${i}`, "check", cx, cy, 18, b.on(id, 3, "onMain", "ink", "paper"), undefined, "line"));
        b.rest(tick, { opacity: 0, scale: 0.4, duration: 0.1 });
        b.when(tick, "value", i, "on", { duration: 0.25, ease: "back" });
        b.when(hit, "off", true, "off", { opacity: 0.45 });
      }
      const h = y + rows * s + (rows - 1) * gap;
      b.shut("", b.w, h);
      b.finish(h);
    },
  },
];
