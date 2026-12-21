// Elements on one shelf of the library. See element-parts.ts for the pieces they share, and elements.ts for how one is made.
import type { Kind, Kit, Prop, Props } from "../element-kit";
import { ALOUD, field, icon, on, pick, t, turn, words } from "../element-parts";
import type { Action, TeqNode } from "../model";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));
const upTo = (from: number, to: number): [string, string][] => Array.from({ length: to - from + 1 }, (_, k) => [String(from + k), String(from + k)]);
const NONE = "#FFFFFF00";
/** The first of these that can be read on every one of these backs. */
function readable(b: Kit, backs: string[], need: number, ...ids: string[]) {
  const worst = (id: string) => Math.min(...backs.map((back) => b.apart(id, back)));
  return ids.find((id) => worst(id) >= need) ?? ids.reduce((a, x) => (worst(x) > worst(a) ? x : a));
}
/** An arrow that points on, or back, whichever way the words run. */
const arrow = (b: Kit, forward: boolean) => (forward !== b.flip ? "chevron-right" : "chevron-left");
/** Settings for each of several things in a row: what it says, and more. */
const each = (most: number, make: (i: number, when: (p: Props) => boolean) => Prop[]) =>
  Array.from({ length: most }, (_, k) => make(k + 1, (p: Props) => Number(p.count) >= k + 1)).flat();
const screen = (id: string, when?: (p: Props) => boolean): Prop => ({ id, name: "Opens", type: "screen", ...(when && { when }) });
const linkTo = (to: string): Partial<TeqNode> => (to ? { link: { to, how: "none" } } : {});

/** The dark layer over the whole screen, behind what comes over it. Placed once its height is known. */
function dimmed(b: Kit, keeps: "bottom" | "middle", label: string) {
  const { width, height } = b.doc.board, dim = b.box("dim", "", 0, 0, width, height, { fill: "overlay" }, { stops: true });
  b.say(dim, { role: "dialog", label });
  b.rest(dim, { opacity: 0, duration: 0.18 });
  b.when(dim, "open", true, "open", { duration: 0.2 });
  b.press(dim, b.set("open", false));
  return (h: number) => {
    const top = b.top.look, middle = Math.abs(top.x - width / 2) < 2, x = middle ? top.x : top.x + (b.w - top.width) / 2, cy = keeps === "middle" ? top.y : top.y + top.height / 2 - h / 2;
    dim.look.x = (b.flip ? -1 : 1) * (width / 2 - x) + b.w / 2; dim.look.y = height / 2 - cy + h / 2;
  };
}
/** A sheet that comes and goes with `open`. */
function comes(b: Kit, body: TeqNode, from: number) {
  body.stops = true;
  b.rest(body, { y: from, opacity: 0, ...(from ? {} : { scale: 0.94 }), duration: 0.18 });
  b.when(body, "open", true, "open", { duration: 0.35, ease: b.style.moves.way === "bouncy" ? "back" : "out" });
}

/** A list of places or things to do: an icon and words on each row. Returns how far down it goes. */
function rows(b: Kit, p: Props, n: number, parent: string, x: number, y: number, w: number, back: string, o: { pick?: boolean; careful?: boolean; then?: Action[]; label?: string } = {}) {
  const pad = 12, size = 24, normal = readable(b, [back, "soft"], 4.5, "text", "ink"), here = readable(b, ["soft"], 4.5, "link", "ink"), bad = readable(b, [back], 4.5, "bad-text", "ink"), red = b.on(back, 3, "bad-text", "error-500", "error-600");
  const sign = b.on(back, 3, "quiet", "text", "ink");
  for (let i = 1; i <= n; i++) {
    const say = t(p, `t${i}`), art = t(p, `i${i}`), to = t(p, `to${i}`), careful = o.careful && i === n, left = pad + (art ? size + 12 : 0), room = Math.max(40, w - left - pad);
    const tall = say ? b.tall(say, "words-button", room) : 0, h = Math.max(48, tall + 20);
    const hit = b.box(`row${i}`, parent, x, y, w, h, { fill: NONE, corners: "corner-2" }, linkTo(to));
    b.say(hit, { role: o.pick ? "tab" : "button", label: say || art.replace(/-/g, " ") || `${o.label ?? "Item"} ${i}`, ...(o.pick && { checked: b.id("value"), is: i }) });
    b.press(hit, b.set("value", i), { emit: "pressed" }, ...(o.pick ? [{ feel: "tick" } as Action] : []), ...(o.then ?? []));
    if (o.pick) b.when(hit, "value", i, "here", { fill: "soft", duration: 0.15 });
    b.hover(hit, { fill: "soft" });
    const color = careful ? bad : normal;
    if (art) { const ic = b.icon(`icon${i}`, `row${i}`, art, x + pad + size / 2, y + h / 2, size, careful ? red : sign); if (o.pick) b.when(ic, "value", i, "here", { fill: here, stroke: here, duration: 0.15 }); }
    if (say) { const n = b.say(b.words(`text${i}`, `row${i}`, say, x + left, y + (h - tall) / 2, room, "words-button", color), { role: "none" }); if (o.pick) b.when(n, "value", i, "here", { textColor: here, duration: 0.15 }); }
    y += h + 2;
  }
  return y - 2;
}
/** A round button with only an icon on it. */
function iconButton(b: Kit, name: string, parent: string, x: number, y: number, art: string, label: string, color: string, then: Action[], more: Partial<TeqNode> = {}) {
  const hit = b.box(name, parent, x, y, 44, 44, { fill: NONE, corners: "corner-round" }, more);
  b.say(hit, { role: "button", label });
  b.hover(hit, { fill: "soft" });
  b.press(hit, ...then);
  b.icon(`${name}-icon`, name, art, x + 22, y + 22, 24, color);
  return hit;
}

export const SHELF: Kind[] = [
  {
    id: "top-bar", kin: "Navigation", name: "Top bar", about: "The top of a screen: a way back, where you are, and one or two things to do.", icon: "top", group: "Elements", width: 358,
    props: [
      words("title", "Title"), turn("back", "Has a back button"), turn("large", "Large title"), turn("center", "Title in the middle", { when: (p) => !on(p, "large") }),
      ...[1, 2].flatMap((i): Prop[] => { const when = (p: Props) => !!t(p, `i${i}`); return [icon({ id: `i${i}`, name: "Icon", under: `Button ${i}` }), words(`r${i}`, "Read as", { hint: "What it does", when }), screen(`to${i}`, when)]; }),
    ],
    start: { title: "Plants", back: true, large: false, center: false, i1: "search", r1: "Search", i2: "bell", r2: "Alerts" },
    sets: [["dot", "The last button has something new"]], states: [{ name: "Normal" }, { name: "Something new", set: { dot: true } }],
    build(b, p) {
      const title = t(p, "title"), back = on(p, "back"), large = on(p, "large"), center = on(p, "center") && !large, pad = b.clean ? 4 : 8, s = 44;
      const btns = [1, 2].map((i) => ({ i, art: t(p, `i${i}`), say: t(p, `r${i}`), to: t(p, `to${i}`) })).filter((x) => x.art);
      b.reads(title); b.input("dot", false);
      const leftW = back ? s : 0, rightW = btns.length ? btns.length * s + (btns.length - 1) * 4 : 0, side = Math.max(leftW, rightW), fill = b.clean ? "card-fill" : "paper", ink = readable(b, [fill], 4.5, "ink", "text"), sign = b.on(fill, 3, "ink", "text");
      const tx = center ? pad + side + 8 : pad + (back ? s + 4 : 8), tw = Math.max(40, center ? b.w - 2 * (pad + side + 8) : b.w - tx - pad - (rightW ? rightW + 8 : 8));
      const row = large && !back && !btns.length ? 8 : 56, lx = pad + 8, lw = b.w - 2 * lx;
      const tall = !title ? 0 : large ? b.tall(title, "words-h3", lw) : b.tall(title, "words-h5", tw), h = large ? row + tall + (title ? 12 : 0) : Math.max(56, tall + 20), mid = large ? row / 2 : h / 2;
      b.box("body", "", 0, 0, b.w, h, { fill });
      if (!b.soft) b.box("line", "body", 0, h - (b.fun ? 2 : 1), b.w, b.fun ? 2 : 1, { fill: b.fun ? "ink" : "edge" });
      if (back) iconButton(b, "back", "body", pad, mid - s / 2, arrow(b, false), "Back", sign, [{ emit: "back" }], { link: { back: true } });
      btns.forEach((x, k) => {
        const at = b.w - pad - (btns.length - k) * s - (btns.length - k - 1) * 4, name = `button${x.i}`;
        iconButton(b, name, "body", at, mid - s / 2, x.art, x.say || x.art.replace(/-/g, " "), sign, [{ emit: `pressed${x.i}` }], linkTo(x.to));
        if (k === btns.length - 1) {
          const dot = b.oval("dot", name, at + s - 12, mid - s / 2 + 12, 9, 9, { fill: b.on(fill, 3, "bad-text", "error-600", "main"), stroke: fill, line: 2 });
          b.say(dot, { role: "none" });
          b.rest(dot, { opacity: 0, scale: 0.3, duration: 0.15 });
          b.when(dot, "dot", true, "new", { duration: 0.3, ease: "back" });
        }
      });
      if (title) {
        const n = large ? b.words("title", "body", title, lx, row, lw, "words-h3", ink) : b.words("title", "body", title, tx, (h - tall) / 2, tw, "words-h5", ink, center ? "center" : "left");
        b.say(n, { role: "none" });
      }
      b.finish(h);
    },
  },
  {
    id: "top-tabs", kin: "Navigation", name: "Tabs", about: "Two to five views of the same place, side by side.", icon: "layout", group: "Elements", width: 358,
    props: [
      pick("count", "How many", upTo(2, 5)), pick("at", "Starts on", upTo(1, 5)),
      ...each(5, (i, when) => [words(`t${i}`, "Says", { under: `Tab ${i}`, when }), screen(`to${i}`, when)]),
    ],
    start: { count: "3", at: "1", t1: "Plants", t2: "Visits", t3: "Notes", t4: "Shop", t5: "More" },
    sets: [["value", "The tab it is on, from 1"]], states: [{ name: "First", set: { value: 1 } }, { name: "Second", set: { value: 2 } }],
    build(b, p) {
      const n = clamp(Number(p.count) || 3, 2, 5), wide = b.w / n, says = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`));
      b.reads(...says); b.input("value", clamp(Number(p.at) || 1, 1, n));
      const tall = Math.max(0, ...says.map((s) => b.tall(s, "words-label", wide - 16))), h = Math.max(48, tall + 24), fill = b.clean ? "card-fill" : "paper";
      const quiet = readable(b, [fill, "soft"], 4.5, "quiet", "text", "ink"), here = readable(b, [fill, "soft"], 4.5, "link", "ink");
      b.box("body", "", 0, 0, b.w, h, { fill });
      if (!b.soft) b.box("line", "body", 0, h - (b.fun ? 2 : 1), b.w, b.fun ? 2 : 1, { fill: b.fun ? "ink" : "edge" });
      says.forEach((say, k) => {
        const i = k + 1, x = wide * k, hit = b.box(`tab${i}`, "body", x, 0, wide, h, { fill: NONE, corners: b.soft ? "corner-2" : 0 }, linkTo(t(p, `to${i}`)));
        b.say(hit, { role: "tab", label: say || `Tab ${i}`, checked: b.id("value"), is: i });
        b.press(hit, b.set("value", i), { emit: "pressed" }, { feel: "tick" });
        const mark = b.soft ? b.box(`mark${i}`, `tab${i}`, x + 4, 6, wide - 8, h - 12, { fill: "soft", corners: "corner-round" }) : b.box(`mark${i}`, `tab${i}`, x + 8, h - 3, wide - 16, 3, { fill: b.fun ? "ink" : "main", corners: "corner-round" });
        b.rest(mark, { opacity: 0, ...(b.soft ? { scale: 0.8 } : {}), duration: 0.12 });
        b.when(mark, "value", i, "here", { duration: 0.25, ease: b.clean ? "out" : "back" });
        if (say) { const w = b.say(b.words(`text${i}`, `tab${i}`, say, x + 8, (h - b.tall(say, "words-label", wide - 16)) / 2, wide - 16, "words-label", quiet, "center"), { role: "none" }); b.when(w, "value", i, "here", { textColor: here, duration: 0.15 }); }
      });
      b.finish(h);
    },
  },
  {
    id: "segmented", kin: "Navigation", name: "Segmented control", about: "Two to four ways to see the same thing. One is always picked.", icon: "spreadX", group: "Elements", width: 320,
    props: [
      pick("count", "How many", upTo(2, 4)), pick("at", "Starts on", upTo(1, 4)),
      ...each(4, (i, when) => [words(`t${i}`, "Says", { under: `Choice ${i}`, when }), screen(`to${i}`, when)]),
    ],
    start: { count: "3", at: "1", t1: "Day", t2: "Week", t3: "Month", t4: "Year" },
    sets: [["value", "The one picked, from 1"]], states: [{ name: "First", set: { value: 1 } }, { name: "Second", set: { value: 2 } }],
    build(b, p) {
      const n = clamp(Number(p.count) || 3, 2, 4), inset = 4, wide = (b.w - inset * 2) / n, says = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`));
      b.reads(...says); b.input("value", clamp(Number(p.at) || 1, 1, n));
      const tall = Math.max(0, ...says.map((s) => b.tall(s, "words-label", wide - 16))), h = Math.max(44, tall + 16) + inset * 2;
      const track = b.clean ? "edge" : "soft", thumb = "raised", quiet = readable(b, [track], 4.5, "quiet", "text", "ink"), here = readable(b, [track, thumb], 4.5, "ink", "text");
      b.box("track", "", 0, 0, b.w, h, { fill: track, corners: b.clean ? "corner-2" : "corner-round", ...(b.fun && { stroke: "ink", line: 2 }) });
      const knob = b.box("thumb", "track", inset, inset, wide, h - inset * 2, { fill: thumb, corners: b.clean ? "corner-1" : "corner-round", shadow: b.fun ? { x: 0, y: 2, blur: 0, color: b.color("ink").slice(0, 7) } : b.shadow("low") ?? { x: 0, y: 1, blur: 3, color: "#0000001F" }, ...(b.fun && { stroke: "ink", line: 1.5 }) });
      b.say(knob, { role: "none" });
      says.forEach((say, k) => {
        const i = k + 1, x = inset + wide * k, hit = b.box(`choice${i}`, "track", x, 0, wide, h, { fill: NONE }, linkTo(t(p, `to${i}`)));
        b.when(knob, "value", i, `at${i}`, { x: wide * k, duration: 0.25, ease: b.style.moves.way === "bouncy" ? "back" : "out" });
        b.say(hit, { role: "tab", label: say || `Choice ${i}`, checked: b.id("value"), is: i });
        b.press(hit, b.set("value", i), { emit: "changed" }, { feel: "tick" });
        if (say) { const w = b.say(b.words(`text${i}`, `choice${i}`, say, x + 8, (h - b.tall(say, "words-label", wide - 16)) / 2, wide - 16, "words-label", quiet, "center"), { role: "none" }); b.when(w, "value", i, "here", { textColor: here, duration: 0.15 }); }
      });
      b.finish(h);
    },
  },
  {
    id: "side-menu", kin: "Navigation", name: "Side menu", about: "The main places of an app, down the side of a wide screen.", icon: "aside", group: "Elements", width: 280,
    props: [
      words("title", "Title", { hint: "None" }), pick("count", "How many", upTo(2, 5)), pick("at", "Starts on", upTo(1, 5)),
      ...each(5, (i, when) => [words(`t${i}`, "Says", { under: `Place ${i}`, when }), icon({ id: `i${i}`, when }), screen(`to${i}`, when)]),
    ],
    start: { title: "Garden", count: "4", at: "1", t1: "Home", i1: "home", t2: "Plants", i2: "leaf", t3: "Visits", i3: "calendar", t4: "Settings", i4: "settings", t5: "Help", i5: "help" },
    sets: [["value", "The place it is on, from 1"]], states: [{ name: "First", set: { value: 1 } }, { name: "Third", set: { value: 3 } }],
    build(b, p) {
      const n = clamp(Number(p.count) || 4, 2, 5), title = t(p, "title"), pad = b.num("space-4"), fill = "card-fill";
      b.reads(title, ...Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`))); b.input("value", clamp(Number(p.at) || 1, 1, n));
      const body = b.clean ? b.box("body", "", 0, 0, b.w, 100, { fill }) : b.sheet("body", "", 0, 0, b.w, 100, "low");
      let y = pad;
      if (title) y += b.say(b.words("title", "body", title, pad + 4, y + 4, b.w - pad * 2 - 8, "words-h5", readable(b, [fill], 4.5, "ink", "text")), { role: "none" }).look.height + 16;
      y = rows(b, p, n, "body", pad / 2, y, b.w - pad, fill, { pick: true, label: "Place" }) + pad;
      body.look.height = y; body.look.y = y / 2;
      if (b.clean) b.box("line", "body", b.w - 1, 0, 1, y, { fill: "edge" });
      b.finish(y);
    },
  },
  {
    id: "drawer", kin: "Navigation", name: "Drawer", about: "Places to go, in a sheet that comes up over the screen.", icon: "over", group: "Elements", width: 358, keeps: "bottom", over: "bottom",
    props: [
      words("title", "Title", { hint: "None" }), pick("count", "How many", upTo(2, 5)), pick("at", "Starts on", upTo(1, 5)),
      ...each(5, (i, when) => [words(`t${i}`, "Says", { under: `Place ${i}`, when }), icon({ id: `i${i}`, when }), screen(`to${i}`, when)]),
    ],
    start: { title: "Go to", count: "4", at: "1", t1: "Home", i1: "home", t2: "Plants", i2: "leaf", t3: "Visits", i3: "calendar", t4: "Settings", i4: "settings", t5: "Help", i5: "help" },
    sets: [["open", "It shows"], ["value", "The place it is on, from 1"]], states: [{ name: "Open", set: { open: true } }, { name: "Open on the third", set: { open: true, value: 3 } }],
    build(b, p) {
      const n = clamp(Number(p.count) || 4, 2, 5), title = t(p, "title"), pad = b.num("space-5"), fill = "card-fill";
      b.reads(title, ...Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`)));
      const place = dimmed(b, "bottom", title || "Places");
      b.input("value", clamp(Number(p.at) || 1, 1, n));
      const body = b.sheet("body", "dim", 0, 0, b.w, 100, "high");
      comes(b, body, 48);
      b.say(b.box("handle", "body", b.w / 2 - 18, 8, 36, 4, { fill: "edge-strong", corners: "corner-round" }), { role: "none" });
      const room = b.w - pad - 56, tall = title ? b.tall(title, "words-h5", room) : 0, head = Math.max(44, tall), y0 = 20;
      if (title) b.say(b.words("title", "body", title, pad, y0 + (head - tall) / 2, room, "words-h5", readable(b, [fill], 4.5, "ink", "text")), { role: "none" });
      iconButton(b, "close", "body", b.w - 52, y0 + (head - 44) / 2, "close", "Close", b.on(fill, 3, "quiet", "text", "ink"), [b.set("open", false)]);
      const y = rows(b, p, n, "body", 8, y0 + head + 8, b.w - 16, fill, { pick: true, label: "Place", then: [b.set("open", false, 0.15)] }) + pad;
      body.look.height = y; body.look.y = y / 2;
      place(y);
      b.finish(y);
    },
  },
  {
    id: "breadcrumbs", kin: "Navigation", name: "Breadcrumbs", about: "Where you are, and the way back up, one place at a time.", icon: "next", group: "Elements", width: 342,
    props: [pick("count", "How many", upTo(2, 4)), ...each(4, (i, when) => [words(`t${i}`, "Says", { under: `Place ${i}`, when }), ...(i < 4 ? [screen(`to${i}`, (p: Props) => when(p) && Number(p.count) > i)] : [])])],
    start: { count: "3", t1: "Home", t2: "Plants", t3: "Fern", t4: "Care" },
    sets: [["value", "The place pressed last, from 1"]], states: [{ name: "Normal" }],
    build(b, p) {
      const n = clamp(Number(p.count) || 3, 2, 4), as = "words-label", gap = 20, says = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`));
      b.reads(...says); b.input("value", 0);
      const back = "paper", link = readable(b, [back, "soft"], 4.5, "link", "ink"), ink = readable(b, [back], 4.5, "ink", "text"), sep = b.on(back, 3, "quiet", "text", "ink");
      // Laid out like words: a place that doesn't fit goes on the next line.
      const lines: { i: number; x: number; w: number; tall: number; h: number }[][] = [[]];
      let x = 0;
      says.forEach((say, k) => {
        if (!say) return;
        const w = Math.min(b.w, Math.max(44, b.wide(say, as) + 16)), tall = b.tall(say, as, w - 16), line = lines.at(-1)!, need = (line.length ? gap : 0) + w;
        if (line.length && x + need > b.w) { lines.push([]); x = 0; }
        const at = lines.at(-1)!.length ? x + gap : 0;
        lines.at(-1)!.push({ i: k + 1, x: at, w, tall, h: Math.max(44, tall + 12) });
        x = at + w;
      });
      let y = 0;
      for (const line of lines) {
        const h = Math.max(44, ...line.map((c) => c.h));
        line.forEach((c, k) => {
          const last = c.i === Math.max(...says.flatMap((s, j) => (s ? [j + 1] : []))), say = says[c.i - 1];
          if (k) b.icon(`sep${c.i}`, "", arrow(b, true), c.x - gap / 2, y + h / 2, 16, sep);
          if (last) { b.say(b.words(`text${c.i}`, "", say, c.x + 8, y + (h - c.tall) / 2, c.w - 16, as, ink, "center"), { role: "none" }); return; }
          const hit = b.box(`place${c.i}`, "", c.x, y, c.w, h, { fill: NONE, corners: "corner-1" }, linkTo(t(p, `to${c.i}`)));
          b.say(hit, { role: "link", label: say });
          b.hover(hit, { fill: "soft" });
          b.press(hit, b.set("value", c.i), { emit: "pressed" });
          b.say(b.words(`text${c.i}`, `place${c.i}`, say, c.x + 8, y + (h - c.tall) / 2, c.w - 16, as, link, "center"), { role: "none" });
        });
        y += h;
      }
      b.finish(Math.max(44, y));
    },
  },
  {
    id: "pages", kin: "Navigation", name: "Page numbers", about: "Moves through a long list a page at a time.", icon: "more", group: "Elements", width: 342,
    props: [words("count", "How many pages", { hint: "5" }), words("at", "Starts on", { hint: "1" }), words("page", "Page", { hint: "Page", under: "Words" }), words("of", "Between the numbers", { hint: "of" })],
    start: { count: "5", at: "1", page: "Page", of: "of" },
    sets: [["value", "The page it is on, from 1"]], states: [{ name: "First page", set: { value: 1 } }, { name: "Third page", set: { value: 3 } }],
    build(b, p) {
      const n = clamp(Number(t(p, "count")) || 5, 2, 99), page = t(p, "page") || "Page", of = t(p, "of") || "of", as = "words-label", gap = 4, aw = 44;
      b.reads(page);
      const value = b.input("value", clamp(Number(t(p, "at")) || 1, 1, n));
      const cell = Math.max(44, b.wide(String(n), as) + 16), room = b.w - 2 * (aw + gap), numbers = n * cell + (n - 1) * gap <= room;
      const said = `${page} ${n} ${of} ${n}`, tall = numbers ? b.tall("8", as, cell - 8) : b.tall(said, as, room), h = Math.max(44, tall + 16);
      const back = "paper", ink = readable(b, [back, "soft"], 4.5, "ink", "text"), sel = b.clean || b.fun ? "main" : "soft", on2 = readable(b, [sel], 4.5, "onMain", "button-text", "link", "ink", "paper");
      const side = (name: string, x: number, forward: boolean) => {
        const hit = b.box(name, "", x, 0, aw, h, { fill: b.soft ? "soft" : NONE, corners: b.clean ? "corner-1" : "corner-round", ...(!b.soft && { stroke: b.fun ? "ink" : "edge", line: b.fun ? 2 : 1 }) });
        b.say(hit, { role: "button", label: forward ? "Next page" : "Previous page" });
        b.hover(hit, { fill: b.soft ? "edge" : "soft" });
        b.icon(`${name}-icon`, name, arrow(b, forward), x + aw / 2, h / 2, 20, b.on(b.soft ? "soft" : back, 3, "ink", "text"));
        for (let k = forward ? 1 : 2; k <= (forward ? n - 1 : n); k++) b.rule(hit, { when: { press: true }, if: [{ input: value, is: k }], then: [b.set("value", forward ? k + 1 : k - 1), { emit: "changed" }, { feel: "tick" }] });
        b.when(hit, "value", forward ? n : 1, "end", { opacity: 0.4, duration: 0.15 });
      };
      side("previous", 0, false);
      side("next", b.w - aw, true);
      if (numbers) {
        const from = (b.w - (n * cell + (n - 1) * gap)) / 2;
        for (let i = 1; i <= n; i++) {
          const x = from + (i - 1) * (cell + gap), hit = b.box(`page${i}`, "", x, 0, cell, h, { fill: NONE, corners: b.clean ? "corner-1" : "corner-round" });
          b.say(hit, { role: "tab", label: `${page} ${i}`, checked: value, is: i });
          b.press(hit, b.set("value", i), { emit: "changed" }, { feel: "tick" });
          b.hover(hit, { fill: "soft" });
          b.when(hit, "value", i, "here", { fill: sel, duration: 0.15 });
          const w = b.say(b.words(`text${i}`, `page${i}`, String(i), x + 4, (h - tall) / 2, cell - 8, as, ink, "center"), { role: "none" });
          b.when(w, "value", i, "here", { textColor: on2, duration: 0.15 });
        }
      } else {
        const at = Number(b.inputs.get("value")) || 1, w = b.words("count", "", `${page} ${at} ${of} ${n}`, aw + gap, (h - tall) / 2, room, as, ink, "center");
        w.counts = { input: value, times: 1, before: `${page} `, after: ` ${of} ${n}` };
        b.say(w, { role: "none" });
      }
      b.finish(h);
    },
  },
  {
    id: "steps", kin: "Navigation", name: "Step tracker", about: "How far along a few steps someone is, and what is next.", icon: "timeline", group: "Elements", width: 342,
    props: [
      pick("count", "How many", upTo(2, 5)), pick("at", "Starts on", upTo(1, 5)), turn("free", "Any step can be pressed", { hint: "Otherwise only the steps done" }),
      ...each(5, (i, when) => [words(`t${i}`, "Says", { under: `Step ${i}`, when })]),
    ],
    start: { count: "4", at: "2", free: false, t1: "Cart", t2: "Address", t3: "Pay", t4: "Done", t5: "Thanks" },
    sets: [["value", "The step it is on, from 1. One more than the last is all done"]],
    states: [{ name: "First step", set: { value: 1 } }, { name: "Third step", set: { value: 3 } }, { name: "All done", set: { value: 5 } }],
    build(b, p) {
      const n = clamp(Number(p.count) || 4, 2, 5), wide = b.w / n, says = Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`)), free = on(p, "free");
      b.reads(...says);
      const value = b.input("value", clamp(Number(p.at) || 1, 1, n + 1));
      const nt = b.tall("8", "words-label", 60), ds = Math.max(32, nt + 8), tall = Math.max(0, ...says.map((s) => b.tall(s, "words-caption", wide - 8))), h = Math.max(44, ds + (tall ? 8 + tall : 0)), cy = tall ? ds / 2 : h / 2;
      const future = "field-fill", now = "main", quiet = readable(b, [future], 4.5, "quiet", "text", "ink"), onNow = readable(b, [now], 4.5, "onMain", "button-text", "paper", "ink"), low = readable(b, ["paper"], 4.5, "quiet", "text", "ink"), ink = readable(b, ["paper"], 4.5, "ink", "text");
      for (let i = 1; i < n; i++) {
        const line = b.box(`line${i}`, "", wide * (i - 0.5) + ds / 2 + 4, cy - (b.fun ? 1.5 : 1), wide - ds - 8, b.fun ? 3 : 2, { fill: "edge-strong", corners: "corner-round" });
        b.say(line, { role: "none" });
        for (let v = i + 1; v <= n + 1; v++) b.when(line, "value", v, "done", { fill: b.fun ? "ink" : "main", duration: 0.2 });
      }
      says.forEach((say, k) => {
        const i = k + 1, x = wide * k, cx = x + wide / 2, hit = b.box(`step${i}`, "", x, 0, wide, h, { fill: NONE, corners: "corner-2" });
        b.say(hit, { role: "tab", label: say ? `${i}. ${say}` : `Step ${i}`, checked: value, is: i });
        b.press(hit, { emit: "pressed" });
        if (free) b.press(hit, b.set("value", i), { feel: "tick" });
        else for (let v = i + 1; v <= n + 1; v++) b.rule(hit, { when: { press: true }, if: [{ input: value, is: v }], then: [b.set("value", i), { feel: "tick" }] });
        const dot = b.oval(`dot${i}`, `step${i}`, cx, cy, ds, ds, { fill: future, stroke: b.fun ? "ink" : "edge-strong", line: 2 });
        const num = b.say(b.words(`num${i}`, `dot${i}`, String(i), cx - ds / 2, cy - nt / 2, ds, "words-label", quiet, "center"), { role: "none" });
        const tick = b.icon(`tick${i}`, `dot${i}`, "check", cx, cy, 18, onNow, onNow, "line");
        b.rest(tick, { opacity: 0, scale: 0.4, duration: 0.12 });
        b.when(dot, "value", i, "here", { fill: now, stroke: b.fun ? "ink" : now, duration: 0.2 });
        b.when(num, "value", i, "here", { textColor: onNow, duration: 0.15 });
        for (let v = i + 1; v <= n + 1; v++) {
          b.when(dot, "value", v, "done", { fill: now, stroke: b.fun ? "ink" : now, duration: 0.2 });
          b.when(num, "value", v, "done", { opacity: 0, duration: 0.1 });
          b.when(tick, "value", v, "done", { duration: 0.3, ease: "back" });
        }
        if (say) { const w = b.say(b.words(`text${i}`, `step${i}`, say, x + 4, ds + 8, wide - 8, "words-caption", low, "center"), { role: "none" }); b.when(w, "value", i, "here", { textColor: ink, duration: 0.15 }); }
      });
      b.finish(h);
    },
  },
  {
    id: "menu", kin: "Navigation", name: "Menu", about: "A short list of things to do, over the screen.", icon: "menu", group: "Elements", width: 260, keeps: "middle", over: "middle",
    props: [
      words("title", "Title", { hint: "None" }), pick("count", "How many", upTo(2, 5)), turn("careful", "The last one can't be undone"),
      ...each(5, (i, when) => [words(`t${i}`, "Says", { under: `Item ${i}`, when }), icon({ id: `i${i}`, when }), screen(`to${i}`, when)]),
    ],
    start: { title: "", count: "4", careful: true, t1: "Edit", i1: "edit", t2: "Share", i2: "share", t3: "Move", i3: "folder", t4: "Remove", i4: "trash", t5: "Help", i5: "help" },
    sets: [["open", "It shows"], ["value", "The one picked last, from 1"]], states: [{ name: "Open", set: { open: true } }],
    build(b, p) {
      const n = clamp(Number(p.count) || 4, 2, 5), title = t(p, "title"), fill = "card-fill";
      b.reads(title, ...Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`)));
      const place = dimmed(b, "middle", title || "Menu");
      b.input("value", 0);
      const body = b.sheet("body", "dim", 0, 0, b.w, 100, "high", { corners: "corner-2" });
      comes(b, body, 0);
      let y = 6;
      if (title) y += b.say(b.words("title", "body", title, 18, y + 8, b.w - 36, "words-label", readable(b, [fill], 4.5, "quiet", "text", "ink")), { role: "none" }).look.height + 12;
      y = rows(b, p, n, "body", 6, y, b.w - 12, fill, { careful: on(p, "careful"), then: [b.set("open", false)] }) + 6;
      body.look.height = y; body.look.y = y / 2;
      place(y);
      b.finish(y);
    },
  },
  {
    id: "finder", kin: "Navigation", name: "Command finder", about: "Type to find a place or a thing to do, and go straight there.", icon: "search", group: "Elements", width: 342,
    props: [
      words("hint", "Hint", { hint: "Find a page or plant" }), ALOUD, words("title", "Heading", { hint: "None" }), pick("count", "Results shown", upTo(0, 5)),
      ...each(5, (i, when) => [words(`t${i}`, "Says", { under: `Result ${i}`, when }), icon({ id: `i${i}`, when }), screen(`to${i}`, when)]),
    ],
    start: { hint: "Find a page or plant", aloud: "Search", title: "Jump to", count: "3", t1: "Fern", i1: "leaf", t2: "Watering times", i2: "clock", t3: "Settings", i3: "settings", t4: "Help", i4: "help", t5: "Shop", i5: "cart" },
    sets: [["value", "The result picked last, from 1"], ["text.off", "It is off"]],
    states: [{ name: "Normal" }, { name: "Typing", set: { "text.focused": true }, typed: "Fer" }, { name: "Off", set: { "text.off": true } }],
    build(b, p) {
      const n = clamp(Number(p.count ?? 3), 0, 5), title = t(p, "title"), fill = "card-fill";
      b.reads(t(p, "hint"), title, ...Array.from({ length: n }, (_, k) => t(p, `t${k + 1}`)));
      b.input("value", 0);
      let y = field(b, { ...p, kind: "search", label: t(p, "aloud") || t(p, "hint") || "Search" }, 0, "search", true).bottom;
      if (n || title) {
        const top = y + 8, list = b.sheet("list", "", 0, top, b.w, 100, "middle", { corners: "corner-2" });
        y = top + 6;
        if (title) y += b.say(b.words("title", "list", title, 18, y + 6, b.w - 36, "words-caption", readable(b, [fill], 4.5, "quiet", "text", "ink")), { role: "none" }).look.height + 10;
        y = (n ? rows(b, p, n, "list", 6, y, b.w - 12, fill, { label: "Result" }) : y) + 6;
        list.look.height = y - top; list.look.y = top + (y - top) / 2;
      }
      b.finish(y);
    },
  },
];
