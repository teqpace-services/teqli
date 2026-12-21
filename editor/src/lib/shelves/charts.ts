// Elements on one shelf of the library. See element-parts.ts for the pieces they share, and elements.ts for how one is made.
// Charts: numbers drawn so they can be seen at a glance, and read out in words.
import type { Kind, Kit, Prop, Props } from "../element-kit";
import { ALOUD, on, pick, t, turn, words } from "../element-parts";
import type { TeqNode } from "../model";

const CLEAR = "#FFFFFF00";
const f = (v: number) => String(+v.toFixed(2));
/** A number from what someone typed: "₦42,000" is 42000. */
const num = (p: Props, k: string) => { const v = Number(String(p[k] ?? "").replace(/[^0-9.-]/g, "")); return Number.isFinite(v) ? v : 0; };
/** 42000 as "42,000"; 4.5 stays "4.5". */
function grouped(n: number) {
  const [whole, part] = String(+Math.abs(n).toFixed(2)).split(".");
  return `${n < 0 ? "-" : ""}${whole.replace(/\B(?=(\d{3})+$)/g, ",")}${part ? `.${part}` : ""}`;
}
/** Short, for an axis: 12000 is "12k". */
const short = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}m` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}k` : grouped(n));
/** A round number at or above the largest one, so the lines between are round too. */
function roof(most: number) {
  if (most <= 0) return 10;
  const ten = 10 ** Math.floor(Math.log10(most));
  return ([1, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => k * ten >= most) ?? 10) * ten;
}
const tallOf = (b: Kit, as: string) => { const k = b.letters(as); return Math.ceil(k.fontSize * k.lineHeight); };
/** Words cut short to fit, ending in "…". Nothing if not even one letter fits. */
function cut(b: Kit, s: string, as: string, w: number) {
  if (!s || b.wide(s, as) <= w) return s;
  const all = Array.from(s);
  for (let k = all.length - 1; k > 0; k--) { const out = `${all.slice(0, k).join("").trimEnd()}…`; if (b.wide(out, as) <= w) return out; }
  return "";
}
const ease = (b: Kit) => (b.style.moves.way === "bouncy" ? "back" : "out");
/** Comes in when the chart shows; with less motion the player puts it straight where it ends. */
function arrives(b: Kit, n: TeqNode, from: { opacity?: number; y?: number; scale?: number; rotation?: number }, seconds = 0.5, to: { opacity?: number } = {}) {
  b.rest(n, { opacity: 0, ...from, duration: 0.15 });
  b.when(n, "open", true, "in", { duration: seconds, ease: "out", ...to });
}

/** What a chart is drawn on: a card, or nothing. */
function panel(b: Kit, p: Props) {
  const card = p.card !== false;
  const root = card ? b.sheet("root", "", 0, 0, b.w, 100, "low") : b.box("root", "", 0, 0, b.w, 100, { fill: CLEAR });
  const back = card ? "card-fill" : "paper";
  return { root, pad: card ? b.num("space-5") : 0, back, ink: b.on(back, 4.5, "ink", "text"), quiet: b.on(back, 4.5, "quiet", "text", "ink"), done(h: number) { root.look.height = h; root.look.y = h / 2; } };
}
/** A title at the left and a short note at the right. Returns where what follows starts. */
function header(b: Kit, title: string, note: string, x: number, y: number, w: number, ink: string, quiet: string) {
  if (!title && !note) return y;
  const nAs = "words-label", tAs = "words-h6", nw = note ? Math.min(b.wide(note, nAs), Math.round(w * 0.45)) : 0, said = cut(b, note, nAs, nw);
  const room = said ? w - nw - 12 : w;
  let low = 0;
  if (title) low = b.say(b.words("title", "root", title, x, y, room, tAs, ink), { role: "none" }).look.height;
  if (said) {
    const top = y + Math.max(0, (tallOf(b, tAs) - tallOf(b, nAs)) / 2);
    low = Math.max(low, top - y + b.say(b.words("note", "root", said, x + w - nw, top, nw, nAs, quiet, "right"), { role: "none" }).look.height);
  }
  return y + low + 16;
}
/** Colours from the style that can be told apart from each other, the main one first. */
function series(b: Kit, back: string, count: number) {
  const pool = ["bar-fill", "accent-500", "accent", "error-400", "info-500", "secondary-700", "primary-300", "success-500", "warning-600"];
  const seen = pool.filter((c) => b.apart(c, back) >= 1.5), list = seen.length >= count ? seen : pool;
  const rgb = (c: string) => { const h = b.color(c).slice(1, 7); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const far = (a: string, c: string) => { const [x, y] = [rgb(a), rgb(c)], r = (x[0] + y[0]) / 2; return Math.sqrt((2 + r / 256) * (x[0] - y[0]) ** 2 + 4 * (x[1] - y[1]) ** 2 + (2 + (255 - r) / 256) * (x[2] - y[2]) ** 2); };
  const out = [list[0]];
  while (out.length < count) {
    const next = list.filter((c) => !out.includes(c)).reduce((a, c) => (Math.min(...out.map((o) => far(o, c))) > Math.min(...out.map((o) => far(o, a))) ? c : a));
    out.push(next);
  }
  return out;
}
/** Points on a circle of radius r, from the top, going clockwise. Turned round, it goes the other way. */
const around = (r: number, deg: number, flip = false): [number, number] => { const a = (deg * Math.PI) / 180; return [(flip ? -1 : 1) * r * Math.sin(a), -r * Math.cos(a)]; };
/** Part of a circle around the middle, from one angle to another, in curves of at most a quarter. */
function arc(r: number, from: number, to: number, flip = false) {
  const steps = Math.max(1, Math.ceil((to - from) / 90)), each = (to - from) / steps, k = (4 / 3) * Math.tan((each * Math.PI) / 720);
  let [x, y] = around(r, from, flip), d = `M${f(x)} ${f(y)}`;
  for (let i = 0; i < steps; i++) {
    const a = from + i * each, [ex, ey] = around(r, a + each, flip), [tx, ty] = around(1, a + 90, flip), [ux, uy] = around(1, a + each + 90, flip);
    d += `C${f(x + tx * k * r)} ${f(y + ty * k * r)} ${f(ex - ux * k * r)} ${f(ey - uy * k * r)} ${f(ex)} ${f(ey)}`;
    [x, y] = [ex, ey];
  }
  return d;
}
/** Half a circle of radius r around the middle: the left half, or the right. */
function half(r: number, side: "left" | "right") {
  const k = +(r * 0.5523).toFixed(2), s = side === "left" ? -1 : 1, R = +r.toFixed(2);
  return `M0 ${-R}C${s * k} ${-R} ${s * R} ${-k} ${s * R} 0C${s * R} ${k} ${s * k} ${R} 0 ${R}`;
}
/** A smooth line through points that never swings past them: a curve that keeps going up or down between each two. */
function smooth(pts: [number, number][]) {
  const n = pts.length, d = pts.slice(0, -1).map(([x, y], i) => (pts[i + 1][1] - y) / (pts[i + 1][0] - x || 1));
  const m = pts.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  let out = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = (x1 - x0) / 3;
    out += `C${f(x0 + h)} ${f(y0 + m[i] * h)} ${f(x1 - h)} ${f(y1 - m[i + 1] * h)} ${f(x1)} ${f(y1)}`;
  }
  return out;
}
/** A small shape for a key, so a part can be told by more than its colour. */
function mark(i: number, s: number) {
  const h = s / 2, q = f(h), m = f(-h);
  return [
    `M0 ${m}C${f(h * 0.55)} ${m} ${q} ${f(-h * 0.55)} ${q} 0C${q} ${f(h * 0.55)} ${f(h * 0.55)} ${q} 0 ${q}C${f(-h * 0.55)} ${q} ${m} ${f(h * 0.55)} ${m} 0C${m} ${f(-h * 0.55)} ${f(-h * 0.55)} ${m} 0 ${m}Z`,
    `M${f(-h * 0.85)} ${f(-h * 0.85)}L${f(h * 0.85)} ${f(-h * 0.85)}L${f(h * 0.85)} ${f(h * 0.85)}L${f(-h * 0.85)} ${f(h * 0.85)}Z`,
    `M0 ${m}L${q} 0L0 ${q}L${m} 0Z`,
    `M0 ${m}L${q} ${f(h * 0.8)}L${m} ${f(h * 0.8)}Z`,
  ][i % 4];
}
/** Words under evenly spaced places: every one if they fit, else every second or third, always the last. */
function under(b: Kit, names: string[], at: (i: number) => number, slot: number, y: number, left: number, right: number, colour: string) {
  const as = "words-caption", most = Math.max(0, ...names.map((s) => b.wide(s, as)));
  let k = 1;
  while (most > slot * k - 4 && k < names.length) k++;
  names.forEach((s, i) => {
    if (!s || (names.length - 1 - i) % k) return;
    // Near an edge the words lean away from it rather than past it.
    const half = Math.max(4, (slot * k) / 2 - 2), x = Math.max(left, at(i) - half), w = Math.min(right, at(i) + half) - x, said = cut(b, s, as, w);
    if (!said) return;
    const align = x > at(i) - half ? "left" : x + w < at(i) + half ? "right" : "center";
    b.say(b.words(`under${i + 1}`, "root", said, x, y, w, as, colour, b.wide(said, as) >= w - 2 ? "center" : align), { role: "none" });
  });
  return y + tallOf(b, as);
}
const values = (p: Props, count: number) => Array.from({ length: count }, (_, i) => Math.max(0, num(p, `v${i + 1}`)));
const nums = (count: number, under: string, hint: string): Prop[] => Array.from({ length: count }, (_, i) => words(`v${i + 1}`, `Number ${i + 1}`, { hint, ...(i ? {} : { under }) }));
const CARD = turn("card", "On a card");
const SHOWS: [string, string] = ["open", "It shows. Off, then on again, and it grows in again"];

export const SHELF: Kind[] = [
  {
    id: "line-chart", kin: "Charts", name: "Line chart", about: "How a number changed over a week or a year, as a line with a soft fill under it.", icon: "line", group: "Elements", width: 358,
    props: [words("title", "Title"), words("note", "Note", { hint: "None" }), ...nums(7, "Numbers", "0"), words("names", "Words under", { hint: "Mon, Tue, Wed" }), turn("grid", "Shows lines across"), CARD],
    start: { title: "Steps this week", note: "44,300 steps", v1: "4200", v2: "5100", v3: "3800", v4: "6900", v5: "6100", v6: "9800", v7: "8400", names: "Mon, Tue, Wed, Thu, Fri, Sat, Sun", grid: true, card: true },
    sets: [SHOWS],
    states: [{ name: "Shown", set: { open: true } }, { name: "No lines across", set: { open: true }, props: { grid: false } }, { name: "Without a card", set: { open: true }, props: { card: false } }],
    build(b, p) {
      const title = t(p, "title"), note = t(p, "note"), vs = values(p, 7), names = t(p, "names").split(",").map((s) => s.trim()), n = vs.length;
      b.reads(title, note, ...names);
      b.input("open", true);
      const { root, pad, back, ink, quiet, done } = panel(b, p), [colour] = series(b, back, 1), as = "words-caption", cap = tallOf(b, as);
      let y = header(b, title, note, pad, pad, b.w - pad * 2, ink, quiet);
      const top = roof(Math.max(...vs)), ticks = [top, top / 2, 0], aw = Math.max(...ticks.map((v) => b.wide(short(v), as))) + 8;
      const x0 = pad + aw, pw = b.w - pad - x0, ph = 132, y0 = y + cap / 2, base = y0 + ph, slot = pw / n;
      const at = (i: number) => x0 + slot * (i + 0.5), high = (v: number) => base - (v / top) * ph;
      ticks.forEach((v, i) => {
        const ly = y0 + (ph / 2) * i;
        if (on(p, "grid") || i === 2) b.say(b.path(`grid${i + 1}`, "root", x0 + pw / 2, ly, pw, 1, `M${f(-pw / 2)} 0L${f(pw / 2)} 0`, { stroke: i === 2 ? "edge-strong" : "edge", line: 1 }, i === 2 ? {} : { dash: [3, 4] }), { role: "none" });
        b.say(b.words(`axis${i + 1}`, "root", short(v), pad, ly - cap / 2, aw - 8, as, quiet, "right"), { role: "none" });
      });
      // The line and its fill are drawn around the middle of the plot, turned round for right to left.
      const cx = x0 + pw / 2, cy = y0 + ph / 2, sx = (x: number) => (b.flip ? -1 : 1) * (x - cx), pts: [number, number][] = vs.map((v, i) => [sx(at(i)), high(v) - cy]);
      const curve = smooth(b.flip ? [...pts].reverse() : pts), ends = b.flip ? [pts[n - 1], pts[0]] : [pts[0], pts[n - 1]];
      const line = b.fun ? 3 : b.clean ? 2 : 2.5;
      const fill = b.path("fill", "root", cx, cy, pw, ph, `${curve}L${f(ends[1][0])} ${f(ph / 2)}L${f(ends[0][0])} ${f(ph / 2)}Z`, { fill: colour, opacity: b.fun ? 0.22 : 0.14 });
      const stroke = b.path("line", "root", cx, cy, pw, ph, curve, { stroke: colour, line }, { cap: "round", join: "round" });
      const dot = b.oval("dot", "root", at(n - 1), high(vs[n - 1]), 12, 12, { fill: colour, stroke: back, line: 2.5 });
      for (const x of [fill, stroke, dot]) b.say(x, { role: "none" });
      arrives(b, fill, { y: 16 }, 0.6, { opacity: fill.look.opacity });
      arrives(b, stroke, { y: 16 }, 0.6);
      arrives(b, dot, { scale: 0.2 }, 0.5);
      const low = under(b, names, at, slot, base + Math.max(8, cap / 2 + 4), x0, b.w - pad, quiet);
      const said = vs.map((v, i) => `${names[i] || `Point ${i + 1}`} ${grouped(v)}`).join(", "), most = vs.indexOf(Math.max(...vs));
      b.say(root, { role: "image", label: `${title || "Line chart"}. ${said}. Highest ${names[most] || `point ${most + 1}`}, ${grouped(vs[most])}.` });
      done(low + pad);
      b.finish(low + pad);
    },
  },
  {
    id: "bar-chart", kin: "Charts", name: "Bar chart", about: "A few numbers side by side as bars that grow in, each with its words under it.", icon: "row", group: "Elements", width: 358,
    props: [words("title", "Title"), words("note", "Note", { hint: "None" }), ...["Mon", "Tue", "Wed", "Thu", "Fri"].map((d, i) => words(`t${i + 1}`, `Bar ${i + 1}`, { hint: d, ...(i ? {} : { under: "Bars" }) })), ...nums(5, "Numbers", "0"), turn("numbers", "Shows the numbers"), CARD],
    start: { title: "Orders this week", note: "195 orders", t1: "Mon", t2: "Tue", t3: "Wed", t4: "Thu", t5: "Fri", v1: "32", v2: "45", v3: "28", v4: "51", v5: "39", numbers: true, card: true },
    sets: [SHOWS],
    states: [{ name: "Shown", set: { open: true } }, { name: "No numbers", set: { open: true }, props: { numbers: false } }, { name: "Without a card", set: { open: true }, props: { card: false } }],
    build(b, p) {
      const title = t(p, "title"), note = t(p, "note"), vs = values(p, 5), names = vs.map((_, i) => t(p, `t${i + 1}`)), n = vs.length, shows = on(p, "numbers");
      b.reads(title, note, ...names);
      b.input("open", true);
      const { root, pad, back, ink, quiet, done } = panel(b, p), [colour] = series(b, back, 1), vAs = "words-label", vt = tallOf(b, vAs);
      let y = header(b, title, note, pad, pad, b.w - pad * 2, ink, quiet);
      const most = Math.max(...vs), top = most > 0 ? most : 1, best = vs.indexOf(most), pw = b.w - pad * 2, slot = pw / n, bw = Math.min(44, Math.round(slot * 0.56));
      const ph = 128, plot = y + (shows ? vt + 6 : 0), base = plot + ph, at = (i: number) => pad + slot * (i + 0.5), corner = b.clean ? "corner-1" : "corner-2", round = b.num(corner);
      const frame = b.part("frame", "bars", "root", pad, y, pw, base - y, {}, { clip: true });
      b.say(frame, { role: "none" });
      vs.forEach((v, i) => {
        const bh = v > 0 ? Math.max(4, (v / top) * ph) : 0, x = at(i) - bw / 2;
        if (bh) {
          const bar = b.box(`bar${i + 1}`, "bars", x, base - bh, bw, bh + round + 2, { fill: colour, corners: corner, ...(b.fun ? { stroke: "ink", line: 2 } : {}) });
          if (i !== best && !b.fun) bar.look.opacity = 0.5;
          b.say(bar, { role: "none" });
          // It rises from under the line, each a little after the one before.
          b.rest(bar, { y: bh + round + 4, duration: 0.15 });
          b.when(bar, "open", true, "in", { duration: 0.45 + i * 0.08, ease: ease(b) });
        }
        if (shows) {
          const said = cut(b, grouped(v), vAs, slot - 4);
          if (said) arrives(b, b.say(b.words(`value${i + 1}`, "root", said, at(i) - (slot - 4) / 2, base - bh - vt - 6, slot - 4, vAs, i === best ? ink : quiet, "center"), { role: "none" }), { y: 8 }, 0.45 + i * 0.08);
        }
      });
      b.say(b.box("base", "root", pad, base, pw, 1, { fill: "edge-strong" }), { role: "none" });
      const low = under(b, names, at, slot, base + 8, pad, b.w - pad, quiet);
      const said = vs.map((v, i) => `${names[i] || `Bar ${i + 1}`} ${grouped(v)}`).join(", ");
      b.say(root, { role: "image", label: `${title || "Bar chart"}. ${said}. Highest ${names[best] || `bar ${best + 1}`}, ${grouped(most)}.` });
      done(low + pad);
      b.finish(low + pad);
    },
  },
  {
    id: "ring-chart", kin: "Charts", name: "Ring chart", about: "How a whole is shared out, in two to four parts, with the total in the middle and a key.", icon: "loader", group: "Elements", width: 358,
    props: [words("title", "Title"), ...["Food", "Rent", "Travel", "Other"].map((d, i) => words(`t${i + 1}`, `Part ${i + 1}`, { hint: i > 1 ? "None" : d, ...(i ? {} : { under: "Parts" }) })), ...nums(4, "Numbers", "0"), words("before", "Before numbers", { hint: "₦" }), words("middle", "Under the total", { hint: "Total" }), CARD],
    start: { title: "Where the money went", t1: "Rent", t2: "Food", t3: "Travel", t4: "Other", v1: "120000", v2: "42000", v3: "18000", v4: "20000", before: "₦", middle: "Total", card: true },
    sets: [SHOWS],
    states: [{ name: "Shown", set: { open: true } }, { name: "Two parts", set: { open: true }, props: { t3: "", t4: "", v3: "", v4: "" } }, { name: "Without a card", set: { open: true }, props: { card: false } }],
    build(b, p) {
      const title = t(p, "title"), before = String(p.before ?? "").trim(), middle = t(p, "middle"), all = [0, 1, 2, 3].map((i) => ({ i, name: t(p, `t${i + 1}`), v: Math.max(0, num(p, `v${i + 1}`)) }));
      const parts = all.filter((x) => x.v > 0 || x.name).slice(0, 4), sum = parts.reduce((a, x) => a + x.v, 0);
      b.reads(title, ...parts.map((x) => x.name));
      b.input("open", true);
      const { root, pad, back, ink, quiet, done } = panel(b, p), colours = series(b, back, Math.max(1, parts.length)), w = b.w - pad * 2;
      let y = header(b, title, "", pad, pad, w, ink, quiet);
      const s = Math.round(Math.min(160, Math.max(120, w * 0.46))), beside = w - s - 24 >= 132, line = Math.round(s * (b.clean ? 0.11 : b.fun ? 0.15 : 0.13)), r = (s - line) / 2;
      const pAs = "words-label", nAs = "words-body-small", vAs = "words-caption";
      const rows = parts.map((x) => ({ ...x, share: sum ? `${Math.round((x.v / sum) * 100)}%` : "0%" })), sw = Math.max(...rows.map((x) => b.wide(x.share, pAs)), 0);
      const rh = rows.map((x) => Math.max(tallOf(b, nAs) + (x.v ? tallOf(b, vAs) : 0), 20)), gapY = 12, keyH = rh.reduce((a, h) => a + h, 0) + gapY * Math.max(0, rows.length - 1);
      // Beside a taller key, the ring sits in the middle of it.
      const cx = pad + s / 2 + (beside ? 0 : (w - s) / 2), cy = y + (beside ? Math.max(s, keyH) : s) / 2;
      if (!sum) b.say(b.oval("track", "root", cx, cy, s - line, s - line, { stroke: "bar-track", line }), { role: "none" });
      // Each part is an arc of the ring, from the top and round, with a small gap between.
      let from = 0;
      const gap = parts.filter((x) => x.v > 0).length > 1 ? (b.fun ? 4 : 2.5) : 0;
      parts.forEach((x, k) => {
        if (!sum || !x.v) return;
        const span = (x.v / sum) * 360, a = from + gap / 2, z = Math.min(from + span - gap / 2, a + 359.9);
        from += span;
        if (z - a < 0.5) return;
        const part = b.path(`part${k + 1}`, "root", cx, cy, s, s, arc(r, a, z, b.flip), { stroke: colours[k], line });
        b.say(part, { role: "none" });
        arrives(b, part, { rotation: -30, scale: 0.9 }, 0.55 + k * 0.08);
        if (z - a >= 28) {
          const [mx, my] = around(r, (a + z) / 2), sz = Math.max(6, Math.round(line * 0.42));
          const m = b.path(`mark${k + 1}`, "root", cx + mx, cy + my, sz, sz, mark(k, sz), { fill: back });
          b.say(m, { role: "none" });
          arrives(b, m, {}, 0.7);
        }
      });
      if (b.fun) b.say(b.oval("edge", "root", cx, cy, s, s, { stroke: "ink", line: 2 }), { role: "none" });
      // The total in the middle, as wide as the hole lets it be.
      const inner = s - line * 2 - 16, whole = `${before}${grouped(sum)}`, tAs = ["words-h4", "words-h5", "words-h6", "words-label"].find((as) => b.wide(whole, as) <= inner) ?? "words-label";
      const total = cut(b, whole, tAs, inner), under = cut(b, middle, "words-caption", inner);
      const th = total ? tallOf(b, tAs) : 0, uh = under ? tallOf(b, "words-caption") : 0, ty = cy - (th + uh) / 2;
      if (total) b.say(b.words("total", "root", total, cx - inner / 2, ty, inner, tAs, ink, "center"), { role: "none" });
      if (under) b.say(b.words("middle", "root", under, cx - inner / 2, ty + th, inner, "words-caption", quiet, "center"), { role: "none" });
      // The key: each part's shape and colour, its name, how much, and its share.
      const kx = beside ? pad + s + 24 : pad, kw = beside ? w - s - 24 : w;
      let ky = beside ? Math.max(y, cy - keyH / 2) : y + s + 20;
      rows.forEach((x, k) => {
        const ms = 12, room = kw - ms - 10 - sw - 10, name = cut(b, x.name || `Part ${k + 1}`, nAs, room), nt = tallOf(b, nAs);
        b.say(b.path(`key${k + 1}`, "root", kx + ms / 2, ky + nt / 2, ms, ms, mark(k, ms), { fill: colours[k] }), { role: "none" });
        if (name) b.say(b.words(`name${k + 1}`, "root", name, kx + ms + 10, ky, room, nAs, ink), { role: "none" });
        const much = cut(b, `${before}${grouped(x.v)}`, vAs, room);
        if (x.v && much) b.say(b.words(`much${k + 1}`, "root", much, kx + ms + 10, ky + nt, room, vAs, quiet), { role: "none" });
        b.say(b.words(`share${k + 1}`, "root", x.share, kx + kw - sw, ky + (nt - tallOf(b, pAs)) / 2, sw, pAs, ink, "right"), { role: "none" });
        ky += rh[k] + gapY;
      });
      const low = Math.max(cy + s / 2, ky - gapY);
      const said = rows.map((x, k) => `${x.name || `Part ${k + 1}`} ${before}${grouped(x.v)}, ${x.share}`).join(". ");
      b.say(root, { role: "image", label: `${title || "Ring chart"}. ${middle || "Total"} ${before}${grouped(sum)}. ${said}.` });
      done(low + pad);
      b.finish(low + pad);
    },
  },
  {
    id: "gauge", kin: "Charts", name: "Gauge", about: "Half a circle with a needle that points at how much, from low to high. Your app gives it a number.", icon: "sliders", group: "Elements", width: 240,
    props: [words("label", "Says"), words("low", "Low end", { hint: "Low" }), words("high", "High end", { hint: "High" }), turn("count", "Shows the number"), { id: "value", name: "Starts at", type: "range" }],
    start: { label: "Budget used this month", low: "0%", high: "100%", count: true, value: 0.64 },
    sets: [["value", "How much, 0 to 1"]],
    states: [{ name: "Low", set: { value: 0.12 } }, { name: "Middle", set: { value: 0.5 } }, { name: "High", set: { value: 0.9 } }, { name: "Full", set: { value: 1 } }],
    build(b, p) {
      const label = t(p, "label"), lo = t(p, "low"), hi = t(p, "high"), count = on(p, "count"), cAs = "words-h3", eAs = "words-caption";
      b.reads(label, lo, hi);
      const value = b.input("value", Math.min(1, Math.max(0, Number(p.value) || 0)));
      b.w = Math.max(b.w, 160);
      const s = Math.min(b.w, 280), line = b.fun ? 18 : b.clean ? 12 : 16, r = (s - line) / 2, cx = b.w / 2, cy = s / 2;
      const root = b.box("root", "", 0, 0, b.w, 100, { fill: CLEAR });
      b.say(root, { role: "progress", label: [label, lo && hi ? `from ${lo} to ${hi}` : ""].filter(Boolean).join(", ") || "Gauge", value });
      const top = `M${f(-r)} 0C${f(-r)} ${f(-r * 0.5523)} ${f(-r * 0.5523)} ${f(-r)} 0 ${f(-r)}C${f(r * 0.5523)} ${f(-r)} ${f(r)} ${f(-r * 0.5523)} ${f(r)} 0`;
      b.say(b.path("track", "root", cx, cy, s, s, top, { stroke: "bar-track", line }), { role: "none" });
      // The filled part is the same half circle turned down out of sight, and turned up as the number grows.
      const clip = b.part("frame", "half", "root", cx - s / 2, 0, s, cy, {}, { clip: true });
      b.say(clip, { role: "none" });
      const fill = b.path("fill", "half", cx, cy, s, s, top, { stroke: "bar-fill", line });
      fill.bind = [{ input: value, property: "rotation", from: [0, 1], to: b.flip ? [180, 0] : [-180, 0], time: 0.6 }];
      b.say(fill, { role: "none" });
      if (b.fun) b.say(b.path("edge", "root", cx, cy, s, s, `M${f(-s / 2)} 0C${f(-s / 2)} ${f(-s * 0.276)} ${f(-s * 0.276)} ${f(-s / 2)} 0 ${f(-s / 2)}C${f(s * 0.276)} ${f(-s / 2)} ${f(s / 2)} ${f(-s * 0.276)} ${f(s / 2)} 0`, { stroke: "ink", line: 2 }), { role: "none" });
      // The needle turns around the middle, from pointing left to pointing right.
      const L = r - line / 2 - 6, needle = b.path("needle", "root", cx, cy, L * 2, L * 2, `M-3.5 0L0 ${f(-L)}L3.5 0Z`, { fill: "ink" }, { join: "round" });
      needle.bind = [{ input: value, property: "rotation", from: [0, 1], to: b.flip ? [90, -90] : [-90, 90], time: 0.6 }];
      b.say(needle, { role: "none" });
      b.say(b.oval("hub", "root", cx, cy, 16, 16, { fill: "ink", stroke: "paper", line: 3 }), { role: "none" });
      const ink = b.on("paper", 4.5, "ink", "text"), quiet = b.on("paper", 4.5, "quiet", "text", "ink"), ct = tallOf(b, cAs), et = tallOf(b, eAs);
      const ew = Math.round(s * 0.3), left = cut(b, lo, eAs, ew), right = cut(b, hi, eAs, ew), cw = b.wide("100%", cAs);
      // The ends sit under the ends of the arc; the number goes between them, or under them when it is too big.
      const side = s - 2 * ew - 16 >= cw, ey = cy + 14;
      if (left) b.say(b.words("low", "root", left, cx - s / 2, ey, ew, eAs, quiet, "left"), { role: "none" });
      if (right) b.say(b.words("high", "root", right, cx + s / 2 - ew, ey, ew, eAs, quiet, "right"), { role: "none" });
      let y = cy + 12;
      if (!side && (left || right)) y = ey + et + 6;
      if (count) {
        const nw = side ? s - 2 * ew - 16 : s, n = b.words("count", "root", "0%", cx - nw / 2, y, nw, cAs, ink, "center");
        n.counts = { input: value };
        b.say(n, { role: "none" });
        y += ct;
      } else if (left || right) y = Math.max(y, ey + et);
      if (label) y += 6 + b.say(b.words("label", "root", label, 0, y + 6, b.w, "words-label", ink, "center"), { role: "none" }).look.height;
      y = Math.max(y, ey + (left || right ? et : 0));
      root.look.height = y; root.look.y = y / 2;
      b.finish(y);
    },
  },
  {
    id: "sparkline", kin: "Charts", name: "Sparkline", about: "A tiny line for inside a card or a row, with the last point marked.", icon: "points", group: "Elements", width: 120,
    props: [...nums(7, "Numbers", "0"), pick("colour", "Colour", [["trend", "Green going up, red going down"], ["main", "Main"], ["quiet", "Quiet"]]), turn("fill", "Soft fill under it"), ALOUD],
    start: { v1: "12", v2: "15", v3: "13", v4: "18", v5: "17", v6: "24", v7: "30", colour: "trend", fill: true, aloud: "" },
    sets: [SHOWS],
    states: [{ name: "Going up", set: { open: true } }, { name: "Going down", set: { open: true }, props: { v1: "30", v2: "26", v3: "27", v4: "20", v5: "21", v6: "15", v7: "12" } }, { name: "Main colour", set: { open: true }, props: { colour: "main", fill: false } }],
    build(b, p) {
      const vs = values(p, 7), n = vs.length, first = vs[0], last = vs[n - 1], kind = t(p, "colour") || "trend";
      b.input("open", true);
      b.w = Math.max(48, b.w);
      const h = 36, pad = 6, lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1, pw = b.w - pad * 2, ph = h - pad * 2;
      const colour = kind === "main" ? b.on("paper", 3, "main", "link", "ink") : kind === "quiet" ? b.on("paper", 3, "quiet", "text") : last >= first ? b.on("paper", 3, "good-text", "success-600", "ink") : b.on("paper", 3, "bad-text", "error-600", "ink");
      const root = b.box("root", "", 0, 0, b.w, h, { fill: CLEAR });
      const way = last > first ? `Going up, from ${grouped(first)} to ${grouped(last)}` : last < first ? `Going down, from ${grouped(first)} to ${grouped(last)}` : `Staying at ${grouped(last)}`;
      b.say(root, { role: "image", label: t(p, "aloud") || way });
      const x = (i: number) => pad + (pw * i) / (n - 1), y = (v: number) => pad + ph - ((v - lo) / span) * ph, cx = b.w / 2, cy = h / 2;
      const curve = smooth(vs.map((v, i) => [x(i) - cx, y(v) - cy]));
      if (on(p, "fill")) arrives(b, b.say(b.path("fill", "root", cx, cy, b.w, h, `${curve}L${f(x(n - 1) - cx)} ${f(h / 2)}L${f(x(0) - cx)} ${f(h / 2)}Z`, { fill: colour, opacity: 0.14 }), { role: "none" }), {}, 0.5, { opacity: 0.14 });
      arrives(b, b.say(b.path("line", "root", cx, cy, b.w, h, curve, { stroke: colour, line: b.fun ? 2.5 : 2 }, { cap: "round", join: "round" }), { role: "none" }), {}, 0.5);
      arrives(b, b.say(b.oval("dot", "root", x(n - 1), y(last), 8, 8, { fill: colour, stroke: "paper", line: 2 }), { role: "none" }), { scale: 0.2 }, 0.5);
      b.finish(h);
    },
  },
  {
    id: "activity-rings", kin: "Charts", name: "Activity rings", about: "Two or three rings inside each other, each filling on its own towards a goal.", icon: "focus", group: "Elements", width: 320,
    props: [...["Move", "Exercise", "Stand"].map((d, i) => words(`t${i + 1}`, `Ring ${i + 1}`, { hint: i === 2 ? "None" : d, ...(i ? {} : { under: "Rings, from the outside in" }) })), ...[0.75, 0.5, 0.9].map((_, i): Prop => ({ id: `r${i + 1}`, name: `Ring ${i + 1} starts at`, type: "range" })), turn("key", "Shows a key")],
    start: { t1: "Move", t2: "Exercise", t3: "Stand", r1: 0.75, r2: 0.5, r3: 0.9, key: true },
    sets: [["ring1", "The outer ring, 0 to 1"], ["ring2", "The middle ring, 0 to 1"], ["ring3", "The inner ring, 0 to 1"], SHOWS],
    states: [{ name: "Part way", set: { open: true } }, { name: "Just started", set: { open: true, ring1: 0.1, ring2: 0, ring3: 0.2 } }, { name: "All done", set: { open: true, ring1: 1, ring2: 1, ring3: 1 } }, { name: "Two rings", set: { open: true }, props: { t3: "" } }],
    build(b, p) {
      const names = [1, 2, 3].map((i) => t(p, `t${i}`)), count = names[2] ? 3 : 2, key = on(p, "key");
      b.reads(...names);
      b.input("open", true);
      const s = 132, line = b.fun ? 16 : b.clean ? 12 : 14, gap = 4, colours = series(b, "paper", count), beside = key && b.w - s - 20 >= 120;
      const cx = beside ? s / 2 : b.w / 2, cy = s / 2;
      const root = b.box("root", "", 0, 0, b.w, 100, { fill: CLEAR });
      b.say(root, { role: "none" });
      // Two halves for every ring, each turning into its own side: the right side fills first, then the left.
      const clips = (["right", "left"] as const).map((side) => {
        const there = (side === "right") !== b.flip ? cx : cx - s / 2, c = b.part("frame", `${side}-half`, "root", there, 0, s / 2, s, {}, { clip: true });
        return b.say(c, { role: "none" });
      });
      const inputs: string[] = [];
      for (let k = 0; k < count; k++) {
        const r = (s - line) / 2 - k * (line + gap), value = b.input(`ring${k + 1}`, Math.min(1, Math.max(0, Number(p[`r${k + 1}`]) || 0)));
        inputs.push(value);
        const track = b.oval(`track${k + 1}`, "root", cx, cy, r * 2, r * 2, { stroke: colours[k], line, opacity: 0.2 });
        b.say(track, { role: "progress", label: names[k] || `Ring ${k + 1}`, value });
        arrives(b, track, {}, 0.5, { opacity: 0.2 });
        (["right", "left"] as const).forEach((side, j) => {
          const a = b.path(`${side}${k + 1}`, `${side}-half`, cx, cy, r * 2 + line, r * 2 + line, half(r, side === "right" ? "left" : "right"), { stroke: colours[k], line });
          a.bind = [{ input: value, property: "rotation", from: j ? [0.5, 1] : [0, 0.5], to: [0, 180], time: 0.6 }];
          b.say(a, { role: "none" });
        });
      }
      for (const c of clips) arrives(b, c, {}, 0.6);
      if (b.fun) b.say(b.oval("edge", "root", cx, cy, s + 2, s + 2, { stroke: "ink", line: 2 }), { role: "none" });
      let h = s;
      if (key) {
        // The key, from the outside in, with each ring's share as it fills.
        const nAs = "words-label", pAs = "words-h6", rowH = tallOf(b, nAs) + tallOf(b, pAs), gapY = 10, total = count * rowH + (count - 1) * gapY;
        const kx = beside ? s + 20 : 0, kw = beside ? b.w - s - 20 : b.w, ink = b.on("paper", 4.5, "ink", "text"), quiet = b.on("paper", 4.5, "quiet", "text", "ink");
        let ky = beside ? Math.max(0, (s - total) / 2) : s + 20;
        for (let k = 0; k < count; k++) {
          const room = kw - 22, name = cut(b, names[k] || `Ring ${k + 1}`, nAs, room);
          b.say(b.path(`key${k + 1}`, "root", kx + 6, ky + tallOf(b, nAs) / 2, 12, 12, mark(k, 12), { fill: colours[k] }), { role: "none" });
          if (name) b.say(b.words(`name${k + 1}`, "root", name, kx + 22, ky, room, nAs, quiet), { role: "none" });
          const n = b.words(`share${k + 1}`, "root", "0%", kx + 22, ky + tallOf(b, nAs), Math.max(room, b.wide("100%", pAs)), pAs, ink);
          n.counts = { input: inputs[k] };
          b.say(n, { role: "none" });
          ky += rowH + gapY;
        }
        h = beside ? Math.max(s, ky - gapY) : ky - gapY;
      }
      root.look.height = h; root.look.y = h / 2;
      b.finish(h);
    },
  },
  {
    id: "countdown", kin: "Charts", name: "Countdown", about: "Days, hours, minutes and seconds to go, each in a box with its word under it. Your app sets the numbers.", icon: "history", group: "Elements", width: 358,
    props: [words("title", "Title", { hint: "None" }), ...["Days", "Hours", "Minutes", "Seconds"].map((d, i) => words(`t${i + 1}`, `Under box ${i + 1}`, { hint: d, ...(i ? {} : { under: "Words under" }) })), ...["days", "hours", "minutes", "seconds"].map((id, i): Prop => words(id, `${["Days", "Hours", "Minutes", "Seconds"][i]} at the start`, { hint: "0", ...(i ? {} : { under: "Starts at" }) }))],
    start: { title: "The sale ends in", t1: "Days", t2: "Hours", t3: "Minutes", t4: "Seconds", days: "2", hours: "14", minutes: "37", seconds: "5" },
    sets: [["days", "Days to go"], ["hours", "Hours to go"], ["minutes", "Minutes to go"], ["seconds", "Seconds to go"]],
    states: [{ name: "Counting" }, { name: "Last seconds", set: { days: 0, hours: 0, minutes: 0, seconds: 9 } }],
    build(b, p) {
      const title = t(p, "title"), names = [1, 2, 3, 4].map((i) => t(p, `t${i}`)), ids = ["days", "hours", "minutes", "seconds"], nAs = "words-h3", lAs = "words-caption";
      b.reads(title, ...names);
      const root = b.box("root", "", 0, 0, b.w, 100, { fill: CLEAR }), ink = b.on("paper", 4.5, "ink", "text"), quiet = b.on("paper", 4.5, "quiet", "text", "ink");
      let y = 0;
      if (title) y += 12 + b.say(b.words("title", "root", title, 0, 0, b.w, "words-h6", ink, "center"), { role: "none" }).look.height;
      const gap = b.w < 300 ? 6 : 10, bw = (b.w - gap * 3) / 4, bh = Math.max(64, tallOf(b, nAs) + 24);
      const fill = b.soft ? "soft" : "card-fill", edge = b.fun ? { stroke: "ink", line: 2 } : b.clean ? { stroke: "card-edge", line: 1 } : {}, digits = b.on(fill, 4.5, "ink", "text");
      const said: string[] = [];
      ids.forEach((id, i) => {
        const x = i * (bw + gap), start = Math.max(0, Math.round(num(p, id))), value = b.input(id, start);
        const box = b.box(`box${i + 1}`, "root", x, y, bw, bh, { fill, corners: b.clean ? "corner-1" : "corner-2", ...edge, ...(b.fun ? { shadow: { x: 0, y: 3, blur: 0, color: b.color("ink").slice(0, 7) } } : {}) });
        b.say(box, { role: "none" });
        const n = b.words(`count${i + 1}`, `box${i + 1}`, String(start), x + 4, y + (bh - tallOf(b, nAs)) / 2, bw - 8, nAs, digits, "center");
        // The numbers and their words are read out in turn: 2 Days, 14 Hours.
        n.counts = { input: value, times: 1, places: 0, before: "", after: "" };
        const word = cut(b, names[i], lAs, bw);
        if (word) b.words(`word${i + 1}`, "root", word, x, y + bh + 8, bw, lAs, quiet, "center");
        said.push(names[i] || ["Days", "Hours", "Minutes", "Seconds"][i]);
      });
      const h = y + bh + (names.some((s) => cut(b, s, lAs, bw)) ? 8 + tallOf(b, lAs) : 0);
      b.say(root, { role: "status", label: `${title || "Time to go"}: ${said.join(", ")}` });
      root.look.height = h; root.look.y = h / 2;
      b.finish(h);
    },
  },
];
