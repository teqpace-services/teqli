// Gets a design ready for a print shop: its real size, bleed, and what to check first.
// The file itself is made by render/src/print.rs. MIT OR Apache-2.0.
import { documentSvg } from "../web/player.js";

const POINT = 72 / 25.4; // points in a millimetre
const num = (v, or = 0) => (Number.isFinite(+v) && v !== null ? +v : or);

/** Millimetres for one board unit. A design with no print size counts as 96 units an inch, like a web page. */
export const unitMm = (doc) => (num(doc.board.print?.width) > 0 ? doc.board.print.width / doc.board.width : 25.4 / 96);
/** The finished page in millimetres. */
export const pageMm = (doc) => [doc.board.width, doc.board.height].map((v) => v * unitMm(doc));
export const bleedMm = (doc) => Math.min(50, Math.max(0, num(doc.board.print?.bleed, 3)));

/**
 * The design with room for `by` units around it. What touches an edge is carried on past it, so a cut that is a
 * little off leaves no white line.
 */
export function withBleed(doc, by) {
  const { width: W, height: H } = doc.board, out = [];
  for (const n of doc.nodes ?? []) {
    const k = { ...n.look }, w = num(k.width), h = num(k.height);
    const at = { ...n, look: k };
    k.x = num(k.x) + by; k.y = num(k.y) + by;
    const turned = Math.abs(num(k.rotation) % 360) > 0.01;
    if (by > 0 && !turned && !k.curve && !k.textPath && ["rect", "ellipse", "path", "image", "frame"].includes(n.type)) {
      const l = num(n.look.x) - w / 2, t = num(n.look.y) - h / 2, r = l + w, b = t + h, near = 1;
      // Only what reaches the edge. Something that is already past the bleed is left alone.
      const over = (gap) => (gap <= near && gap > -by ? by + gap : 0); // gap: how far inside the edge it stops
      const inside = r > 0 && l < W && b > 0 && t < H;
      const add = inside ? [over(l), over(t), over(W - r), over(H - b)] : [0, 0, 0, 0];
      // Round shapes only touch an edge, so carrying them on would change them.
      if (add.some(Boolean) && n.type !== "ellipse" && w > 0 && h > 0) {
        if (k.text) { // its words stay where they are
          const { text, lines } = k;
          out.push({ ...at, id: `${n.id}~shape`, look: k });
          out.push({ ...at, id: `${n.id}~words`, type: "text", mask: n.mask, clip: undefined, look: { ...k, text, lines, shadow: undefined } });
          k.text = undefined; k.lines = undefined;
          // Others may be attached to it or cut by it, so the shape keeps the name.
          out[out.length - 2].id = n.id;
        } else out.push(at);
        k.width = w + add[0] + add[2]; k.height = h + add[1] + add[3];
        k.x += (add[2] - add[0]) / 2; k.y += (add[3] - add[1]) / 2;
        if (n.type === "path" && typeof k.path === "string") {
          const sx = k.width / w, sy = k.height / h;
          let i = 0;
          k.path = k.path.replace(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi, (v) => String(+(v * (i++ % 2 ? sy : sx)).toFixed(3)));
        }
        continue;
      }
    }
    out.push(at);
  }
  return { ...doc, board: { ...doc.board, width: W + by * 2, height: H + by * 2 }, nodes: out };
}

const MARKS = 8; // millimetres of room for crop marks

/** The job for the print engine, and the whole sheet as SVG, in points. */
export function printSheet(doc, { marks = true, flat = false, scene } = {}) {
  const [width, height] = pageMm(doc), bleed = bleedMm(doc), edge = (bleed + (marks ? MARKS : 0)) * POINT, room = marks ? MARKS * POINT : 0;
  const W = width * POINT + edge * 2, H = height * POINT + edge * 2;
  const inner = documentSvg(withBleed(doc, bleed / unitMm(doc)), scene).replace(/^<svg xmlns="[^"]*" width="[^"]*" height="[^"]*"/, `<svg x="${room}" y="${room}" width="${W - room * 2}" height="${H - room * 2}" preserveAspectRatio="none"`);
  const id = [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return {
    job: { width, height, bleed, unit: unitMm(doc) * POINT, marks: marks ? MARKS : null, flat, title: doc.name ?? "", date: new Date().toISOString(), id, inks: (doc.inks ?? []).map((i) => ({ color: i.color, cmyk: i.cmyk, spot: i.spot ?? null })) },
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${inner}</svg>`,
  };
}

/** The colours a design uses, most used first, as #RRGGBB. */
export function coloursOf(doc) {
  const count = new Map();
  const add = (c) => { if (typeof c === "string" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c) && !/^#.{6}00$/.test(c)) { const k = c.slice(0, 7).toUpperCase(); count.set(k, (count.get(k) ?? 0) + 1); } };
  add(doc.board.background);
  for (const { look: k, type } of doc.nodes ?? []) {
    if (Array.isArray(k.gradient?.stops)) k.gradient.stops.forEach((s) => add(s.color)); else if (!["text", "group", "image"].includes(type)) add(k.fill);
    if (num(k.strokeWidth) > 0 || type === "teqon") add(k.stroke);
    if (k.text) { add(k.textColor); add(k.textStroke); }
    add(k.shadow?.color);
    for (const l of type === "teqon" && Array.isArray(k.icon?.layers) ? k.icon.layers : []) { add(l.fill); add(l.stroke); }
  }
  return [...count].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

/** What to look at before sending it: pictures too small, type too fine, words near the cut. */
export function checkPrint(doc) {
  const mm = unitMm(doc), [w, h] = [doc.board.width, doc.board.height], notes = [], name = (n) => n.name || n.look.text?.split("\n")[0]?.slice(0, 30) || n.type;
  const say = (node, text) => notes.push({ id: node.id, text });
  for (const n of doc.nodes ?? []) {
    const k = n.look;
    if (num(k.opacity, 1) === 0) continue;
    if (n.type === "image") {
      const a = doc.assets?.[k.image];
      if (a?.width > 0 && a?.height > 0 && a.type !== "image/svg+xml" && !k.mesh) {
        const cover = k.fit !== "contain", s = (cover ? Math.max : Math.min)(k.width / a.width, k.height / a.height) * (cover ? Math.max(1, num(k.imageZoom, 1)) : 1);
        // Big things are looked at from further away, so they need fewer dots.
        const dots = Math.round(25.4 / (s * mm)), need = Math.max(w, h) * mm > 900 ? 100 : 200;
        if (dots < need) say(n, `“${name(n)}” has ${dots} dots an inch at this size and will look soft. Use a picture ${Math.ceil((need / dots) * 10) / 10}× larger, or make it smaller.`);
      }
    }
    if (k.text) {
      const points = num(k.fontSize, 16) * mm * POINT;
      if (points < 5) say(n, `“${name(n)}” is ${points.toFixed(1)} point text. Below 5 it's hard to read in print.`);
      if (n.type === "text" && !num(k.rotation)) {
        const safe = 3 / mm, half = [k.width / 2, k.height / 2], gap = Math.min(k.x - half[0], k.y - half[1], w - k.x - half[0], h - k.y - half[1]);
        if (gap < safe - 0.5) say(n, `“${name(n)}” is ${gap < 0 ? "over" : `${(gap * mm).toFixed(1)} mm from`} the cut. Keep words 3 mm inside.`);
      }
    }
    const line = num(k.strokeWidth) * mm * POINT;
    if (k.stroke && line > 0 && line < 0.25 && n.type !== "teqon") say(n, `The outline of “${name(n)}” is too fine to print well.`);
  }
  return notes;
}
