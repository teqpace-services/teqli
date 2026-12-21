// Elements on one shelf of the library. See element-parts.ts for the pieces they share, and elements.ts for how one is made.
// Decorations: shapes, lines and pictures that make a screen feel finished. Nothing here is pressed, and what only
// decorates stays quiet for screen readers.
import type { Kind, Kit, Prop, Props } from "../element-kit";
import { ALOUD, on, pick, t, turn, words } from "../element-parts";
import type { Key, Property, TeqNode } from "../model";

// ---- drawing in path words, around a node's middle

const r2 = (v: number) => +v.toFixed(2);
const at = (x: number, y: number) => `${r2(x)} ${r2(y)}`;
/** A circle. */
function circle(cx: number, cy: number, r: number) {
  const k = r * 0.5523;
  return `M${at(cx, cy - r)}C${at(cx + k, cy - r)} ${at(cx + r, cy - k)} ${at(cx + r, cy)}C${at(cx + r, cy + k)} ${at(cx + k, cy + r)} ${at(cx, cy + r)}C${at(cx - k, cy + r)} ${at(cx - r, cy + k)} ${at(cx - r, cy)}C${at(cx - r, cy - k)} ${at(cx - k, cy - r)} ${at(cx, cy - r)}Z`;
}
/** A soft closed shape through these points. */
function smooth(pts: [number, number][]) {
  const n = pts.length, p = (i: number) => pts[(i + n) % n];
  let d = `M${at(...pts[0])}`;
  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    d += `C${at(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6)} ${at(c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6)} ${at(...c)}`;
  }
  return `${d}Z`;
}
/** A blob as wide as `rx` each way and as tall as `ry`: each number in `swell` pushes one side out or in. */
const blob = (rx: number, ry: number, swell: number[], turnBy = 0) => smooth(swell.map((s, i) => { const a = (i / swell.length) * Math.PI * 2 + turnBy; return [Math.cos(a) * rx * s, Math.sin(a) * ry * s]; }));
/** A wavy line from x0 to x1: `high` up and down, a whole wave every `long`. */
function wavy(x0: number, x1: number, y: number, high: number, long: number) {
  let d = `M${at(x0, y)}`, up = -1;
  for (let x = x0; x < x1 - 0.01; x += long / 2, up = -up) d += `C${at(x + long / 6, y + up * high * 1.33)} ${at(x + long / 3, y + up * high * 1.33)} ${at(x + long / 2, y)}`;
  return d;
}
/** A wave across the top of a band that is filled down to `floor`. */
const band = (x0: number, x1: number, y: number, high: number, long: number, floor: number) => `${wavy(x0, x1, y, high, long)}L${at(x1 + long, y)}L${at(x1 + long, floor)}L${at(x0, floor)}Z`;

/** Turn these parts together round a point, as one. Right to left, the turn is mirrored too. */
function tilt(b: Kit, parts: TeqNode[], cx: number, cy: number, deg: number) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  for (const n of parts) {
    const dx = n.look.x - cx, dy = n.look.y - cy;
    n.look.x = cx + dx * c - dy * s; n.look.y = cy + dx * s + dy * c;
    n.look.rotation = b.flip ? -deg : deg;
  }
}
/** How much room a box needs once it is turned. */
const turned = (w: number, h: number, deg: number) => { const a = Math.abs((deg * Math.PI) / 180); return [w * Math.cos(a) + h * Math.sin(a), w * Math.sin(a) + h * Math.cos(a)]; };
/** A slow movement that starts by itself and goes round for ever. Players keep it still for people who asked for less movement. */
function drift(b: Kit, n: TeqNode, name: string, seconds: number, keys: Partial<Record<Property, [number, number, Key["ease"]?][]>>) {
  b.moves(n, name, seconds, keys, true);
  const line = b.timelines.find((x) => x.id === b.id(name));
  if (line) line.autoplay = true;
}
/** Only there to look at. */
const quiet = (b: Kit, ...parts: TeqNode[]) => { for (const n of parts) b.say(n, { role: "none" }); return parts[0]; };
const PICTURE: Prop = { id: "picture", name: "Picture", type: "picture" };
const hasPicture = (b: Kit, p: Props) => { const pic = t(p, "picture"); return pic && b.doc.assets?.[pic] ? pic : ""; };
/** What it is drawn in: colours of the style that sit well together. */
const TONES: [string, string][] = [["main", "Main"], ["accent", "Second"], ["accent-500", "Third"]];

export const SHELF: Kind[] = [
  {
    id: "backdrop", kin: "Decoration", name: "Background", about: "Soft shapes in the style's colours, for behind a whole screen.", icon: "gradient", group: "Elements", width: 390,
    props: [
      pick("shapes", "Shapes", [["blobs", "Blobs"], ["waves", "Waves"], ["rings", "Rings"]]),
      pick("shape", "Size", [["screen", "A phone screen"], ["square", "Square"], ["band", "A band"]]),
      pick("ground", "Ground", [["paper", "Page"], ["soft", "Tint"]]),
      turn("drift", "Drifts gently"),
    ],
    start: { shapes: "blobs", shape: "screen", ground: "paper", drift: false },
    states: [{ name: "Blobs" }, { name: "Waves", props: { shapes: "waves" } }, { name: "Rings", props: { shapes: "rings" } }, { name: "Drifting", props: { drift: true } }],
    build(b, p) {
      const w = b.w, h = Math.round(w * ({ screen: 2.165, square: 1, band: 0.5 }[t(p, "shape")] ?? 2.165)), shapes = t(p, "shapes") || "blobs", moving = on(p, "drift");
      const root = quiet(b, b.part("frame", "root", "", 0, 0, w, h, { fill: t(p, "ground") === "soft" ? "soft" : "paper" }, { clip: true }));
      // Clean is crisp and faint, soft is blurred like light, playful is bolder.
      const strength = b.clean ? 0.1 : b.soft ? 0.32 : 0.2, blur = b.soft ? Math.round(Math.min(w, h) * 0.09) : 0, m = Math.min(w, h);
      if (shapes === "waves") {
        const long = w * 0.72;
        // One colour, deeper towards the bottom, so the layers never muddy each other.
        const layers: [string, number, number, number][] = [["main", h * 0.7, m * 0.05, 1], ["main", h * 0.79, m * 0.04, 1.2], [b.fun ? "accent-500" : "main", h * 0.88, m * 0.035, 0.9]];
        layers.forEach(([fill, y, high, k], i) => {
          const n = b.path(`wave${i + 1}`, "root", w / 2, h / 2, w, h, band(-w / 2 - long, w / 2 + long * 0.5, y - h / 2, high, long * k, h / 2 + 60), { fill, opacity: b.soft ? 0.2 + i * 0.06 : strength * (0.6 + i * 0.35) });
          if (blur) n.look.blur = blur * 0.35;
          if (moving) drift(b, n, "drift", 18, { x: [[0, 0, "inOut"], [9, (i % 2 ? -1 : 1) * long * 0.25, "inOut"], [18, 0]] });
        });
        const top = b.path("wave-top", "root", w / 2, h / 2, w, h, band(-w / 2 - long, w / 2 + long, h * 0.12 - h / 2, m * 0.04, long, -h / 2 - 60), { fill: "accent-500", opacity: b.soft ? 0.22 : strength * 0.9 });
        if (blur) top.look.blur = blur * 0.35;
        if (moving) drift(b, top, "drift", 18, { x: [[0, 0, "inOut"], [9, -long * 0.2, "inOut"], [18, 0]] });
      } else if (shapes === "rings") {
        const sets: [string, number, number][] = [["main", w * 0.92, h * 0.1], ["accent-500", w * 0.06, h * 0.88]];
        sets.forEach(([colour, cx, cy], k) => {
          for (let i = 0; i < 5; i++) {
            const r = m * (0.14 + i * 0.12) * (k ? 0.9 : 1);
            const n = b.soft
              ? b.oval(`ring${k + 1}-${i + 1}`, "root", cx, cy, r * 2, r * 2, { fill: colour, opacity: 0.07 })
              : b.oval(`ring${k + 1}-${i + 1}`, "root", cx, cy, r * 2, r * 2, { stroke: colour, line: b.fun ? 2 : 1.5, opacity: (b.fun ? 0.5 : 0.36) - i * 0.06 });
            if (moving) drift(b, n, "drift", 8, { scale: [[0, 1, "inOut"], [4, 1 + 0.035 * (5 - i) / 5, "inOut"], [8, 1]] });
          }
        });
      } else {
        const spots: [string, number, number, number, number[], number][] = [
          ["main", w * 0.88, h * 0.12, m * 0.62, [1.05, 0.92, 1.1, 0.95, 1.02, 0.9], 0.2],
          ["accent-500", w * 0.08, h * 0.62, m * 0.52, [0.95, 1.08, 0.9, 1.06, 0.94, 1.04], 1.1],
          ["accent", w * 0.72, h * 0.9, m * 0.44, [1, 0.9, 1.08, 0.96, 1.04, 0.92], 0.6],
        ];
        if (h > w * 1.5) spots.push(["main", w * 0.1, h * 0.22, m * 0.28, [1, 1.08, 0.94, 1.05, 0.92, 1], 0.3]);
        spots.forEach(([fill, cx, cy, r, swell, turnBy], i) => {
          // Blurred, a blob fades at its edge, so it is made bigger to still reach the sides.
          const R = blur ? r * 1.25 : r, n = b.path(`blob${i + 1}`, "root", cx, cy, R * 2.2, R * 2.2, blob(R, R * 0.92, swell, turnBy), { fill, opacity: strength * (i === 2 ? 1.1 : 1) });
          if (blur) n.look.blur = blur;
          const s = i % 2 ? -1 : 1;
          if (moving) drift(b, n, "drift", 16, { x: [[0, 0, "inOut"], [8, s * m * 0.06, "inOut"], [16, 0]], y: [[0, 0, "inOut"], [8, -s * m * 0.05, "inOut"], [16, 0]], rotation: [[0, 0, "inOut"], [8, s * 8, "inOut"], [16, 0]] });
        });
        // Playful adds a few small round things, like confetti that has landed.
        if (b.fun) [[0.3, 0.08, 16, "accent"], [0.84, 0.42, 11, "main"], [0.2, 0.36, 10, "accent"], [0.62, 0.64, 18, "accent-500"], [0.4, 0.95, 12, "main"]].forEach(([x, y, s, fill], i) => {
          const n = b.oval(`dot${i + 1}`, "root", w * (x as number), h * (y as number), s as number, s as number, { fill: fill as string, opacity: 0.7 });
          if (moving) drift(b, n, "drift", 16, { y: [[0, 0, "inOut"], [8, i % 2 ? 6 : -6, "inOut"], [16, 0]] });
        });
      }
      void root;
      b.finish(h);
    },
  },
  {
    id: "pattern", kin: "Decoration", name: "Pattern", about: "Dots, a grid, stripes or waves that repeat, to give a place some texture.", icon: "points", group: "Elements", width: 320,
    props: [
      pick("kind", "Pattern", [["dots", "Dots"], ["grid", "Grid"], ["stripes", "Stripes"], ["waves", "Waves"]]),
      pick("colour", "Colour", [...TONES, ["quiet", "Grey"]]),
      pick("density", "How close", [["loose", "Loose"], ["normal", "Normal"], ["tight", "Tight"]]),
      pick("strength", "How strong", [["faint", "Faint"], ["medium", "Medium"], ["strong", "Strong"]]),
      pick("shape", "Size", [["band", "A band"], ["card", "A card"], ["square", "Square"]]),
      turn("ground", "On a tint"),
    ],
    start: { kind: "dots", colour: "main", density: "normal", strength: "medium", shape: "card", ground: false },
    states: [{ name: "Dots" }, { name: "Grid", props: { kind: "grid" } }, { name: "Stripes", props: { kind: "stripes" } }, { name: "Waves", props: { kind: "waves" } }],
    build(b, p) {
      const w = b.w, h = Math.round(w * ({ band: 0.4, card: 0.62, square: 1 }[t(p, "shape")] ?? 0.62)), kind = t(p, "kind") || "dots", colour = t(p, "colour") || "main";
      const opacity = { faint: 0.22, medium: 0.45, strong: 0.85 }[t(p, "strength")] ?? 0.45;
      let gap = { loose: 28, normal: 20, tight: 14 }[t(p, "density")] ?? 20;
      // A few hundred marks at most: a big pattern spreads them out.
      while ((w / gap) * (h / gap) > 360) gap += 2;
      const root = quiet(b, b.part("frame", "root", "", 0, 0, w, h, { fill: on(p, "ground") ? "soft" : "#FFFFFF00", corners: b.clean ? "corner-2" : "card-corners", ...(b.fun && on(p, "ground") ? { stroke: "ink", line: 2 } : {}) }, { clip: true }));
      // A grid runs off the edges; dots and waves stay whole, with at least half a step around them.
      const bleed = kind === "grid" || kind === "stripes", cols = bleed ? Math.ceil(w / gap) + 1 : Math.max(1, Math.floor(w / gap)), rows = bleed ? Math.ceil(h / gap) + 1 : Math.max(1, Math.floor(h / gap)), x0 = -w / 2 + ((w - (cols - 1) * gap) / 2), y0 = -h / 2 + ((h - (rows - 1) * gap) / 2);
      let d = "";
      if (kind === "grid") {
        for (let i = 0; i < cols; i++) d += `M${at(x0 + i * gap, -h / 2)}L${at(x0 + i * gap, h / 2)}`;
        for (let j = 0; j < rows; j++) d += `M${at(-w / 2, y0 + j * gap)}L${at(w / 2, y0 + j * gap)}`;
        b.path("marks", "root", w / 2, h / 2, w, h, d, { stroke: colour, line: b.fun ? 1.5 : 1, opacity });
      } else if (kind === "stripes") {
        for (let x = -w / 2 - h; x < w / 2 + gap; x += gap) d += `M${at(x, h / 2)}L${at(x + h, -h / 2)}`;
        b.path("marks", "root", w / 2, h / 2, w, h, d, { stroke: colour, line: Math.max(1.5, gap * 0.3), opacity }, { cap: "butt" });
      } else if (kind === "waves") {
        for (let j = 0; j < rows; j++) d += wavy(-w / 2 - gap, w / 2 + gap * 2, y0 + j * gap, gap * 0.18, gap * 2.2);
        b.path("marks", "root", w / 2, h / 2, w, h, d, { stroke: colour, line: b.fun ? 2 : 1.5, opacity }, { cap: "round", join: "round" });
      } else {
        // Soft and playful dots sit in a brick pattern, clean ones in rows.
        const r = Math.max(1.4, gap * (b.fun ? 0.13 : 0.1));
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const x = x0 + i * gap + (!b.clean && j % 2 ? gap / 2 : 0), y = y0 + j * gap;
          if (x <= w / 2 - r - 2) d += circle(x, y, r);
        }
        b.path("marks", "root", w / 2, h / 2, w, h, d, { fill: colour, opacity });
      }
      void root;
      b.finish(h);
    },
  },
  {
    id: "divider", kin: "Decoration", name: "Divider", about: "A line between sections: plain, dotted, wavy, or with a word in the middle.", icon: "minus", group: "Elements", width: 320,
    props: [pick("kind", "Line", [["words", "With words"], ["plain", "Plain"], ["dotted", "Dotted"], ["wavy", "Wavy"]]), words("text", "Says", { hint: "or", when: (p) => p.kind === "words" })],
    start: { kind: "words", text: "or" },
    states: [{ name: "With words" }, { name: "Plain", props: { kind: "plain" } }, { name: "Dotted", props: { kind: "dotted" } }, { name: "Wavy", props: { kind: "wavy" } }],
    build(b, p) {
      const kind = t(p, "kind") || "plain", text = kind === "words" ? t(p, "text") : "", w = b.w, colour = b.fun ? "edge-strong" : "edge", line = b.clean ? 1 : b.soft ? 1.5 : 2;
      b.reads(text);
      // A word sits in the middle, the line stops short of it on both sides.
      const as = "words-label", pill = !b.clean, padX = pill ? 12 : 0, room = Math.max(40, Math.round(w * 0.6) - padX * 2);
      const tw = text ? Math.min(room, b.wide(text, as)) : 0, th = text ? b.tall(text, as, tw) : 0, ph = text ? th + (pill ? 8 : 0) : 0, h = Math.max(text ? ph : 0, kind === "wavy" ? 12 : kind === "dotted" ? 8 : 4, 16), mid = h / 2;
      const gapW = text ? tw + padX * 2 + (pill ? 12 : 24) : 0, side = (w - gapW) / 2;
      const draw = (name: string, x0: number, x1: number) => {
        if (x1 - x0 < 1) return;
        if (kind === "wavy") quiet(b, b.path(name, "", (x0 + x1) / 2, mid, x1 - x0, 8, wavy(-(x1 - x0) / 2, (x1 - x0) / 2, 0, 2.6, 16), { stroke: colour, line: Math.max(1.5, line) }, { cap: "round", join: "round" }));
        else if (kind === "dotted") { const n = quiet(b, b.path(name, "", (x0 + x1) / 2, mid, x1 - x0, 4, `M${at(-(x1 - x0) / 2 + 2, 0)}L${at((x1 - x0) / 2 - 2, 0)}`, { stroke: b.clean ? "edge-strong" : colour, line: 3, opacity: b.clean ? 0.6 : 1 }, { cap: "round" })); n.look.dash = [0, 9]; }
        else quiet(b, b.box(name, "", x0, mid - line / 2, x1 - x0, line, { fill: colour, corners: b.clean ? "corner-0" : "corner-round" }));
      };
      if (!text) draw("line", 0, w);
      else {
        draw("line", 0, side); draw("line2", w - side, w);
        const px = (w - tw) / 2 - padX, back = pill ? "soft" : "paper";
        if (pill) quiet(b, b.box("pill", "", px, mid - ph / 2, tw + padX * 2, ph, { fill: "soft", corners: th > b.letters(as).fontSize * b.letters(as).lineHeight * 1.5 ? "corner-3" : "corner-round", ...(b.fun && { stroke: "ink", line: 1.5 }) }));
        quiet(b, b.words("text", pill ? "pill" : "", text, (w - tw) / 2, mid - th / 2, tw, as, b.on(back, 4.5, "quiet", "text", "ink"), "center"));
      }
      b.finish(h);
    },
  },
  {
    id: "picture-frame", kin: "Decoration", name: "Frame", about: "A frame around a picture: simple, a polaroid with words under it, or rounded with a ring.", icon: "frame", group: "Elements", width: 240,
    props: [pick("kind", "Frame", [["polaroid", "Polaroid"], ["simple", "Simple"], ["ring", "Rounded with a ring"]]), PICTURE, words("text", "Words under it", { hint: "None", when: (p) => p.kind === "polaroid" }), ALOUD],
    start: { kind: "polaroid", picture: "", text: "Sunday in the garden", aloud: "" },
    states: [{ name: "Polaroid" }, { name: "Simple", props: { kind: "simple" } }, { name: "Ring", props: { kind: "ring" } }],
    build(b, p) {
      const kind = t(p, "kind") || "simple", pic = hasPicture(b, p), text = kind === "polaroid" ? t(p, "text") : "", aloud = t(p, "aloud");
      b.reads(text);
      /** The picture, or a quiet place where one goes. */
      const inside = (parent: string, x: number, y: number, w: number, h: number, corners: string | number) => {
        if (pic) return b.part("image", "picture", parent, x, y, w, h, { corners }, { look: { image: pic, fit: "cover" } as never, access: aloud ? { role: "image", label: aloud } : { role: "none" } });
        const n = quiet(b, b.box("picture", parent, x, y, w, h, { fill: "soft", corners }));
        quiet(b, b.icon("sign", "picture", "landscape", x + w / 2, y + h / 2, Math.min(48, Math.round(Math.min(w, h) * 0.3)), b.on("soft", 3, "main", "link", "ink"), "accent"));
        if (aloud) b.say(n, { role: "image", label: aloud });
        return n;
      };
      if (kind === "polaroid") {
        // The card is made as wide as lets it, turned, fit the width it was given.
        const as = "words-h6", deg = -3, room = (b.w = Math.max(140, b.w)) - 2, size = (W: number) => {
          const pad = Math.round(W * 0.06), pw = W - pad * 2, th = text ? b.tall(text, as, pw - 8) : 0, foot = text ? Math.max(pad * 3, th + pad * 2) : pad * 3;
          return { W, pad, pw, th, foot, H: pad + pw + foot };
        };
        let f = size(room);
        for (let i = 0; i < 4; i++) f = size(Math.floor(f.W - (turned(f.W, f.H, deg)[0] - room)));
        const { W, pad, pw, th, foot, H } = f, [bw, bh] = turned(W, H, deg), ox = (b.w - W) / 2 - 1, oy = (bh - H) / 2;
        const card = quiet(b, b.box("card", "", ox + 1, oy + 1, W, H, { fill: "raised", corners: "corner-1", shadow: b.shadow("middle"), ...(b.fun ? { stroke: "ink", line: 2 } : b.clean ? { stroke: "edge", line: 1 } : {}) }));
        const parts = [card, inside("card", ox + 1 + pad, oy + 1 + pad, pw, pw, "corner-0")];
        if (!pic) parts.push(b.parts.at(-1)!);
        if (text) parts.push(quiet(b, b.words("text", "card", text, ox + 1 + pad + 4, oy + 1 + pad + pw + (foot - th) / 2, pw - 8, as, b.on("raised", 4.5, "ink", "text"), "center")));
        tilt(b, parts, b.w / 2, (bh + 2) / 2, deg);
        b.finish(Math.ceil(bh) + 2);
        return;
      }
      const w = b.w;
      if (kind === "ring") {
        const gap = 6, ring = b.fun ? 3 : 2.5, inset = gap + ring, ih = Math.round((w - inset * 2) * 0.75), h = ih + inset * 2, ic = b.num("corner-3") + 4;
        quiet(b, b.box("ring", "", ring / 2, ring / 2, w - ring, h - ring, { stroke: b.fun ? "ink" : "main", line: ring, corners: ic + inset - ring / 2, ...(b.soft && { shadow: { x: 0, y: 6, blur: 18, color: `${b.color("main").slice(0, 7)}33` } }) }));
        if (b.fun) quiet(b, b.box("ring2", "", inset - 3, inset - 3, w - (inset - 3) * 2, h - (inset - 3) * 2, { stroke: "accent", line: 2, corners: ic + 3 }));
        inside("", inset, inset, w - inset * 2, ih, ic);
        b.finish(h);
        return;
      }
      const pad = b.clean ? 8 : 10, ih = Math.round((w - pad * 2) * 0.75), h = ih + pad * 2;
      quiet(b, b.box("mat", "", 0, 0, w, h, { fill: "card-fill", corners: b.clean ? "corner-1" : "corner-2", ...(b.fun ? { stroke: "ink", line: 2, shadow: { x: 0, y: 4, blur: 0, color: b.color("ink").slice(0, 7) } } : b.clean ? { stroke: "card-edge", line: 1 } : { shadow: b.shadow("low") }) }));
      inside("mat", pad, pad, w - pad * 2, ih, b.clean ? "corner-0" : "corner-1");
      b.finish(h);
    },
  },
  {
    id: "sticker", kin: "Decoration", name: "Sticker", about: "A short word on a starburst or a round shape, a little turned. For what is new, on sale or hot.", icon: "star", group: "Elements", width: 96,
    props: [
      words("text", "Says", { hint: "New" }),
      pick("shape", "Shape", [["burst", "Starburst"], ["seal", "Seal"], ["round", "Rounded"]]),
      pick("colour", "Colour", [...TONES, ["error", "Red"]]),
      turn("straight", "Sits straight"), turn("wiggle", "Wiggles now and then"), ALOUD,
    ],
    start: { text: "New", shape: "burst", colour: "accent", straight: false, wiggle: false, aloud: "" },
    states: [{ name: "New" }, { name: "Sale", props: { text: "Sale", shape: "seal", colour: "error" } }, { name: "Hot", props: { text: "Hot", shape: "round", colour: "main" } }],
    build(b, p) {
      const text = t(p, "text"), as = "words-h6", many = !!text && b.tall(text, as, 120) > Math.ceil(b.letters(as).fontSize * b.letters(as).lineHeight) * 2 + 1, shape = many ? "round" : t(p, "shape") || "burst", picked = t(p, "colour") || "accent", fill = picked.startsWith("error") ? b.on("white", 4.6, "error-600", "error-700", "error-800") : picked, deg = on(p, "straight") ? 0 : shape === "round" ? -6 : -10;
      b.reads(text);
      const ink = b.on(fill, 4.6, "onMain", "onAccent", "white", "black", "ink", "paper"), tw = text ? Math.min(shape === "round" ? 180 : 120, b.wide(text, as)) : 0, th = text ? b.tall(text, as, tw) : 0;
      const look = { fill, ...(b.fun ? { stroke: "ink", line: 2, shadow: { x: 0, y: 3, blur: 0, color: b.color("ink").slice(0, 7) } } : { shadow: b.shadow("low") }) };
      let body: TeqNode, W: number, H: number;
      if (shape === "round") {
        const bw = Math.max(64, tw + 32), bh = Math.max(36, th + 16), [rw, rh] = turned(bw, bh, deg);
        W = Math.ceil(rw) + 6; H = Math.ceil(rh) + 6;
        body = b.box("body", "", (W - bw) / 2, (H - bh) / 2, bw, bh, { ...look, corners: many ? "corner-3" : "corner-round" });
      } else {
        // The words fit inside the shape's inner circle.
        const need = Math.max(28, Math.hypot(tw / 2, th / 2) + 8), R = shape === "burst" ? need / 0.84 : need / 0.97, n = shape === "burst" ? 16 : 12;
        W = H = Math.ceil(R * 2 * 1.1) + 6;
        let d = "";
        if (shape === "burst") for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? R * 0.84 : R; d += `${i ? "L" : "M"}${at(Math.cos(a) * r, Math.sin(a) * r)}`; }
        else for (let i = 0; i < n; i++) {
          const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, step = a1 - a0, out = R * 1.1, pt = (a: number, r: number) => at(Math.cos(a) * r, Math.sin(a) * r);
          d += `${i ? "" : `M${pt(a0, R)}`}C${pt(a0 + step / 3, out)} ${pt(a0 + (step * 2) / 3, out)} ${pt(a1, R)}`;
        }
        body = b.path("body", "", W / 2, H / 2, R * 2.2, R * 2.2, `${d}Z`, look, { join: "round" });
      }
      b.w = W;
      const parts = [body];
      b.say(body, aloud(t(p, "aloud") || text));
      if (b.clean && shape !== "round") parts.push(quiet(b, b.oval("inner", "body", W / 2, H / 2, (Math.hypot(tw / 2, th / 2) + 4) * 2, (Math.hypot(tw / 2, th / 2) + 4) * 2, { stroke: ink, line: 1, opacity: 0.35 })));
      if (text) parts.push(quiet(b, b.words("text", "body", text, (W - tw) / 2, (H - th) / 2, tw, as, ink, "center")));
      else parts.push(quiet(b, b.icon("sign", "body", "sparkle", W / 2, H / 2, 24, ink)));
      tilt(b, parts, W / 2, H / 2, deg);
      if (on(p, "wiggle")) for (const n of parts) drift(b, n, "wiggle", 4, { rotation: [[0, 0], [3, 0, "out"], [3.15, -5], [3.3, 5], [3.45, -3], [3.6, 2], [4, 0]] });
      b.finish(H);
    },
  },
  {
    id: "mockup", kin: "Decoration", name: "Device mockup", about: "A phone or a laptop with an empty screen, for showing a design inside.", icon: "device", group: "Elements", width: 220,
    props: [pick("device", "Device", [["phone", "Phone"], ["laptop", "Laptop"]]), pick("finish", "Finish", [["dark", "Dark"], ["light", "Light"]]), PICTURE, ALOUD],
    start: { device: "phone", finish: "dark", picture: "", aloud: "" },
    states: [{ name: "Phone" }, { name: "Laptop", props: { device: "laptop" } }, { name: "Light phone", props: { finish: "light" } }],
    build(b, p) {
      const dark = t(p, "finish") !== "light", pic = hasPicture(b, p), label = t(p, "aloud");
      const shell = dark ? "black" : "neutral-100", rim = dark ? "edge-strong" : "neutral-300", edge = b.fun ? { stroke: "ink", line: 2 } : { stroke: rim, line: 1.5 };
      const shadow = b.clean ? undefined : b.fun ? { x: 0, y: 5, blur: 0, color: b.color("ink").slice(0, 7) } : b.shadow("high");
      const screen = (parent: string, x: number, y: number, w: number, h: number, corners: number) => {
        const n = pic ? b.part("image", "screen", parent, x, y, w, h, { corners }, { look: { image: pic, fit: "cover" } as never }) : b.box("screen", parent, x, y, w, h, { fill: "paper", corners });
        b.say(n, label ? { role: "image", label } : { role: "none" });
        return n;
      };
      if (t(p, "device") === "laptop") {
        const w = Math.max(240, b.w), lw = Math.round(w * 0.82), lh = Math.round(lw * 0.64), lx = (w - lw) / 2, bezel = Math.max(8, Math.round(lw * 0.035)), baseH = Math.max(10, Math.round(w * 0.04)), corner = Math.round(lw * 0.04);
        b.w = w;
        quiet(b, b.box("lid", "", lx, 0, lw, lh, { fill: shell, corners: corner, shadow, ...edge }));
        screen("lid", lx + bezel, bezel * 1.4, lw - bezel * 2, lh - bezel * 2.4, Math.max(2, corner - bezel));
        quiet(b, b.oval("camera", "lid", w / 2, bezel * 0.7, 4, 4, { fill: dark ? "neutral-600" : "neutral-400" }));
        // The keyboard half, seen from the front: a thin slab, wider than the lid, a little rounder at the bottom.
        const k = baseH * 0.6, slab = `M${at(-w / 2, -baseH / 2)}L${at(w / 2, -baseH / 2)}L${at(w / 2 - 2, baseH / 2 - k)}C${at(w / 2 - 6, baseH / 2)} ${at(w / 2 - 12, baseH / 2)} ${at(w / 2 - 20, baseH / 2)}L${at(-w / 2 + 20, baseH / 2)}C${at(-w / 2 + 12, baseH / 2)} ${at(-w / 2 + 6, baseH / 2)} ${at(-w / 2 + 2, baseH / 2 - k)}Z`;
        quiet(b, b.path("base", "", w / 2, lh + baseH / 2, w, baseH, slab, { fill: dark ? "neutral-600" : "neutral-300", shadow: b.clean ? undefined : b.shadow("low"), ...(b.fun ? { stroke: "ink", line: 2 } : {}) }));
        quiet(b, b.box("notch", "base", w / 2 - w * 0.08, lh, w * 0.16, Math.max(3, baseH * 0.35), { fill: dark ? "neutral-800" : "neutral-400", corners: "corner-1" }));
        b.finish(lh + baseH);
        return;
      }
      const w = Math.max(120, b.w), bw = w - 6, h = Math.round(bw * 2.05), corner = Math.round(bw * 0.16), bezel = Math.max(5, Math.round(bw * 0.038));
      b.w = w;
      // Buttons on the sides first, so the body covers their inner ends.
      for (const [name, x, y, bh] of [["mute", 0, 0.17, 0.05], ["up", 0, 0.25, 0.085], ["down", 0, 0.35, 0.085], ["power", w - 4, 0.28, 0.12]] as const) quiet(b, b.box(name, "", x, h * y, 4, h * bh, { fill: dark ? rim : "neutral-400", corners: "corner-1" }));
      quiet(b, b.box("body", "", 3, 0, bw, h, { fill: shell, corners: corner, shadow, ...edge }));
      screen("body", 3 + bezel, bezel, bw - bezel * 2, h - bezel * 2, corner - bezel);
      quiet(b, b.box("island", "screen", w / 2 - bw * 0.15, bezel + bw * 0.035, bw * 0.3, Math.max(10, bw * 0.085), { fill: "black", corners: "corner-round" }));
      quiet(b, b.box("home", "screen", w / 2 - bw * 0.18, h - bezel - bw * 0.05, bw * 0.36, 4, { fill: "edge-strong", corners: "corner-round", opacity: 0.6 }));
      b.finish(h);
    },
  },
  {
    id: "empty-picture", kin: "Decoration", name: "Empty illustration", about: "A small calm picture for a screen with nothing on it yet: an open box, a cloud with a magnifier, or a plant.", icon: "image", group: "Elements", width: 200,
    props: [pick("picture", "Shows", [["box", "An open box"], ["search", "A cloud and a magnifier"], ["plant", "A calm plant"]]), turn("drift", "Floats gently"), ALOUD],
    start: { picture: "box", drift: true, aloud: "" },
    states: [{ name: "Box" }, { name: "Search", props: { picture: "search" } }, { name: "Plant", props: { picture: "plant" } }],
    build(b, p) {
      const w = Math.max(140, b.w), h = Math.round(w * 0.8), cx = w / 2, cy = h * 0.48, k = w / 200, kind = t(p, "picture") || "box", moving = on(p, "drift");
      b.w = w;
      const sign = b.on("soft", 3, "main", "link", "ink"), says = { box: "An empty box", search: "Nothing found", plant: "A plant" }[kind] ?? "A picture";
      const back = b.path("back", "", cx, cy, w * 0.8, h * 0.9, blob(w * 0.36, h * 0.4, [1, 0.94, 1.04, 0.97, 1.02, 0.95, 1.03], 0.4), { fill: "soft" });
      b.say(back, { role: "image", label: t(p, "aloud") || says });
      quiet(b, b.oval("floor", "back", cx, h * 0.86, w * 0.42, 9 * k, { fill: "edge", opacity: 0.8 }));
      const float = (n: TeqNode, i: number) => { if (moving) drift(b, n, "float", 4, { y: [[0, 0, "inOut"], [2, -5 * k * (i ? 0.6 : 1), "inOut"], [4, 0]] }); };
      const twinkle = (n: TeqNode, i: number) => { if (moving) drift(b, n, "float", 4, { scale: [[0, 1, "inOut"], [1 + i, 0.7, "inOut"], [4, 1]], opacity: [[0, 1], [1 + i, 0.55], [4, 1]] }); };
      const sparkle = (name: string, x: number, y: number, s: number, colour: string, i: number) => twinkle(quiet(b, b.icon(name, "back", "sparkle", x, y, s * k, colour)), i);
      if (kind === "search") {
        const cloud = quiet(b, b.icon("cloud", "back", "cloud", cx - 10 * k, cy - 6 * k, 104 * k, b.on("soft", 2, "edge-strong", "quiet"), "edge-strong"));
        const lens = quiet(b, b.oval("lens", "back", cx + 32 * k, cy + 26 * k, 50 * k, 50 * k, { fill: "card-fill", shadow: b.shadow("middle"), ...(b.fun && { stroke: "ink", line: 2 }) }));
        const glass = quiet(b, b.icon("glass", "lens", "search", cx + 32 * k, cy + 26 * k, 26 * k, b.on("card-fill", 3, "main", "link", "ink"), "accent"));
        float(cloud, 1);
        for (const n of [lens, glass]) float(n, 0);
        sparkle("spark1", cx - 58 * k, cy - 40 * k, 16, "accent", 0);
        quiet(b, b.oval("dot1", "back", cx + 62 * k, cy - 34 * k, 7 * k, 7 * k, { fill: "accent-500" }));
      } else if (kind === "plant") {
        // A pot, a stem and three leaves, swaying a little.
        const potTop = cy + 18 * k, potW = 64 * k, potH = 46 * k, foot = 46 * k;
        const pot = `M${at(-potW / 2, -potH / 2)}L${at(potW / 2, -potH / 2)}L${at(foot / 2 + 2 * k, potH / 2 - 6 * k)}C${at(foot / 2, potH / 2)} ${at(foot / 2 - 2 * k, potH / 2)} ${at(foot / 2 - 8 * k, potH / 2)}L${at(-foot / 2 + 8 * k, potH / 2)}C${at(-foot / 2 + 2 * k, potH / 2)} ${at(-foot / 2, potH / 2)} ${at(-foot / 2 - 2 * k, potH / 2 - 6 * k)}Z`;
        const edge = b.fun ? { stroke: "ink", line: 2 } : {};
        const leaf = (name: string, len: number, wide: number, angle: number, fill: string, i: number) => {
          const a = (angle * Math.PI) / 180, bx = cx, by = potTop - 4 * k, d = `M0 ${r2(len / 2)}C${at(wide, len / 4)} ${at(wide, -len / 4)} 0 ${r2(-len / 2)}C${at(-wide, -len / 4)} ${at(-wide, len / 4)} 0 ${r2(len / 2)}Z`;
          const n = quiet(b, b.path(name, "back", bx + Math.sin(a) * len / 2, by - Math.cos(a) * len / 2, wide * 2, len, d, { fill, ...edge }));
          n.look.rotation = b.flip ? -angle : angle;
          if (moving) drift(b, n, "float", 4, { rotation: [[0, 0, "inOut"], [2, i % 2 ? 3 : -3, "inOut"], [4, 0]] });
        };
        quiet(b, b.path("stem", "back", cx, potTop - 22 * k, 4 * k, 40 * k, `M0 ${r2(20 * k)}L0 ${r2(-20 * k)}`, { stroke: "success-600", line: 3 * k }, { cap: "round" }));
        leaf("leaf1", 58 * k, 15 * k, -38, "success-400", 0);
        leaf("leaf2", 50 * k, 13 * k, 40, "success-500", 1);
        leaf("leaf3", 70 * k, 16 * k, 4, "success-500", 2);
        quiet(b, b.path("pot", "back", cx, potTop + potH / 2 + 6 * k, potW, potH, pot, { fill: "accent", ...edge }));
        quiet(b, b.box("rim", "pot", cx - potW / 2 - 5 * k, potTop, potW + 10 * k, 12 * k, { fill: "secondary-600", corners: "corner-1", ...edge }));
        sparkle("spark1", cx + 56 * k, cy - 46 * k, 18, "accent", 0);
        sparkle("spark2", cx - 60 * k, cy - 16 * k, 13, sign, 1);
      } else {
        const box = quiet(b, b.icon("box", "back", "box-open", cx, cy + 2 * k, 92 * k, sign, "accent"));
        float(box, 0);
        sparkle("spark1", cx + 52 * k, cy - 44 * k, 20, "accent", 0);
        sparkle("spark2", cx - 56 * k, cy - 22 * k, 14, sign, 1);
        quiet(b, b.oval("dot1", "back", cx + 64 * k, cy + 8 * k, 7 * k, 7 * k, { fill: "accent-500" }));
        quiet(b, b.oval("dot2", "back", cx - 40 * k, cy - 52 * k, 5 * k, 5 * k, { fill: sign }));
      }
      b.finish(h);
    },
  },
];

/** A sticker's words are read, as a picture with a name. */
function aloud(label: string) { return { role: "image", label: label || "Sticker" }; }
