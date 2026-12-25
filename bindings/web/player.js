// <teqli-player src="button.teq.json">: draws a .teq v0 document as SVG and
// runs it live. MIT OR Apache-2.0.
//
//   const el = document.querySelector("teqli-player");
//   el.setInput("confirmed", true);
//   el.play("intro");
//   el.addEventListener("teqli", (e) => console.log(e.detail.node, e.detail.event));
//   if (el.check()) send(el.values()); // what was typed

import { loadTeqli } from "./teqli.js";

const FONT = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
// Apple's system font misplaces marks stacked on a letter, as in Yoruba ọ̀, so such text does without it.
const MARKS_FONT = "Inter, Roboto, 'Segoe UI', Arial, 'Noto Sans', sans-serif";
/** The fonts to try for some text, best first, as CSS. */
export const fontStack = (text, own) => `${own ? `'${own}', ` : ""}${/\p{M}/u.test(String(text ?? "").normalize("NFC")) ? MARKS_FONT : FONT}`;
const DEFAULT_TEXT = "#1d1b29";

// Documents can come from anywhere, so nothing from one reaches the markup
// without passing through one of these.
const num = (v, fallback = 0) => (Number.isFinite(+v) ? +(+v).toFixed(4) : fallback);
const color = (v, fallback) => (typeof v === "string" && /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ? v : fallback);
const pathData = (v) => (typeof v === "string" && /^[MLCZ0-9eE ,.+-]*$/.test(v) ? v : "");
const oneOf = (v, list) => (list.includes(v) ? v : list[0]);
const family = (v) => (typeof v === "string" && /^[\p{L}\p{N} _-]{1,80}$/u.test(v) ? v : "");
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const base64 = (v) => (typeof v === "string" && /^[A-Za-z0-9+/=]*$/.test(v) ? v : "");

/** An embedded image as a data: address, or "". */
export function assetUrl(doc, id) {
  const a = typeof id === "string" && Object.hasOwn(doc?.assets ?? {}, id) ? doc.assets[id] : null;
  return a && /^image\/(png|jpeg|webp|gif)$/.test(a.type) && base64(a.data) ? `data:${a.type};base64,${a.data}` : "";
}

// Ids for gradients and clips have to be unique on the whole page.
let serial = 0;
const newId = () => `tq${++serial}`;

/** Each corner's own radius, clockwise from the top left, made to fit the way CSS does it. Null when they are all the same. */
export function cornersOf(k, w = num(k.width), h = num(k.height)) {
  if (!Array.isArray(k.corners) || k.corners.length !== 4) return null;
  const r = k.corners.map((v) => Math.max(0, num(v))), fit = Math.min(1, w / (r[0] + r[1] || 1), h / (r[1] + r[2] || 1), w / (r[2] + r[3] || 1), h / (r[3] + r[0] || 1));
  return r.map((v) => v * fit);
}
/** A box with its own radius at each corner, as M, L, C and Z. */
function rounded(x, y, w, h, [a, b, c, d], ox = 0, oy = 0) {
  const t = 0.44771525, X = x + ox, Y = y + oy, R = X + w, B = Y + h, p = (...v) => v.map((n) => num(+n.toFixed(4))).join(" ");
  return `M${p(X + a, Y)}L${p(R - b, Y)}C${p(R - b * t, Y, R, Y + b * t, R, Y + b)}L${p(R, B - c)}C${p(R, B - c * t, R - c * t, B, R - c, B)}L${p(X + d, B)}C${p(X + d * t, B, X, B - d * t, X, B - d)}L${p(X, Y + a)}C${p(X, Y + a * t, X + a * t, Y, X + a, Y)}Z`;
}
/** An outline drawn inside or outside the edge instead of half over it. Boxes and ovals move the line itself; a drawn shape is cut. */
function strokeSvg(node, colour, width, align, more) {
  const k = node.look, w = Math.max(0, num(k.width)), h = Math.max(0, num(k.height)), pen = (by) => `fill="none" stroke="${colour}" stroke-width="${by}"${more}`;
  if (align !== "inside" && align !== "outside") return outlineSvg(node, pen(width));
  if (node.type === "path") {
    const id = newId(), far = width * 2 + 8, all = `x="${-w / 2 - far}" y="${-h / 2 - far}" width="${w + far * 2}" height="${h + far * 2}"`;
    return align === "inside" ? `<clipPath id="${id}">${outlineSvg(node, "")}</clipPath><g clip-path="url(#${id})">${outlineSvg(node, pen(width * 2))}</g>`
      : `<mask id="${id}" maskUnits="userSpaceOnUse" ${all}><rect ${all} fill="#fff"/>${outlineSvg(node, 'fill="#000"')}</mask><g mask="url(#${id})">${outlineSvg(node, pen(width * 2))}</g>`;
  }
  const by = align === "inside" ? -Math.min(width, w, h) / 2 : width / 2, r = cornersOf(k, w, h) ?? Array(4).fill(Math.min(Math.max(0, num(k.cornerRadius)), w / 2, h / 2)), moved = r.map((v) => (v ? Math.max(0, v + by) : 0));
  const { corners: _, ...look } = k, size = { ...look, width: w + by * 2, height: h + by * 2 };
  return outlineSvg({ ...node, look: moved.every((v) => v === moved[0]) ? { ...size, cornerRadius: moved[0] } : { ...size, corners: moved } }, pen(width));
}
/** A shadow that falls inside the shape: everything but the shape, softened, seen only inside it. */
function innerSvg(node, s) {
  const k = node.look, w = num(k.width), h = num(k.height), blur = Math.min(200, Math.max(0, num(s.blur))), grow = Math.max(0, num(s.spread)), x = num(s.x), y = num(s.y), c = color(s.color, "#00000066");
  const far = blur * 3 + grow + Math.abs(x) + Math.abs(y) + 8, all = `x="${-w / 2 - far}" y="${-h / 2 - far}" width="${w + far * 2}" height="${h + far * 2}"`, cut = newId(), hole = newId(), soft = newId();
  return `<clipPath id="${cut}">${outlineSvg(node, "")}</clipPath><mask id="${hole}" maskUnits="userSpaceOnUse" ${all}><rect ${all} fill="#fff"/><g transform="translate(${x} ${y})">${outlineSvg(node, 'fill="#000"')}${grow ? outlineSvg(node, `fill="none" stroke="#fff" stroke-width="${grow * 2}"`) : ""}</g></mask>`
    + (blur ? `<filter id="${soft}" filterUnits="userSpaceOnUse" ${all} color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${blur}"/></filter>` : "")
    + `<g clip-path="url(#${cut})"><g${blur ? ` filter="url(#${soft})"` : ""}><g mask="url(#${hole})"><rect ${all} fill="${c.slice(0, 7)}" fill-opacity="${alpha(c)}"/></g></g></g>`;
}
const listOf = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object").slice(0, 12) : []);
/** What goes on top of the first fill and outline: more fills, shadows inside, more outlines. */
function layersSvg(node, first) {
  const k = node.look; let out = "";
  for (const f of listOf(k.fills)) {
    const see = Math.min(1, Math.max(0, num(f.opacity, 1))), g = f.gradient && typeof f.gradient === "object" ? gradientFill({ ...node, look: { ...k, gradient: f.gradient } }) : null, body = g ? `<defs>${g.defs}</defs>${g.body}${outlineSvg(node, `fill="${g.paint}"`)}` : outlineSvg(node, `fill="${color(f.color, "none")}"`);
    out += see < 1 ? `<g opacity="${see}">${body}</g>` : body;
  }
  for (const s of listOf(k.shadows)) if (s.inner === true) out += innerSvg(node, s);
  out += first;
  for (const s of listOf(k.strokes)) if (num(s.width) > 0) out += strokeSvg(node, color(s.color, "none"), num(s.width), s.align, "");
  return out;
}

/** One outline element for a node, around (ox, oy): the shape that is filled, stroked or clipped to. */
export function outlineSvg(node, attrs, ox = 0, oy = 0) {
  const k = node.look;
  const w = Math.max(0, num(k.width)), h = Math.max(0, num(k.height));
  if (node.type === "ellipse") return `<ellipse cx="${ox}" cy="${oy}" rx="${w / 2}" ry="${h / 2}" ${attrs}/>`;
  if (node.type === "path") return `<path d="${ox || oy ? shifted(pathData(k.path), ox, oy) : pathData(k.path)}"${k.evenOdd ? ' fill-rule="evenodd" clip-rule="evenodd"' : ""} ${attrs}/>`;
  if (node.type === "text") return textSvg(k, "#000", attrs);
  const own = cornersOf(k, w, h);
  if (own) return `<path d="${rounded(-w / 2, -h / 2, w, h, own, ox, oy)}" ${attrs}/>`;
  const r = Math.min(Math.max(0, num(k.cornerRadius)), w / 2, h / 2);
  return `<rect x="${ox - w / 2}" y="${oy - h / 2}" width="${w}" height="${h}" rx="${r}" ${attrs}/>`;
}
const shifted = (d, ox, oy) =>
  d.replace(/([MLC])([^MLCZ]*)/g, (_, c, args) => {
    let i = 0;
    return c + (args.match(/-?[\d.]+(?:[eE][-+]?\d+)?/g) ?? []).map((v) => num(+v + (i++ % 2 ? oy : ox))).join(" ");
  });

/** Where the whole picture goes, before its shape cuts it. `focus` says which part a crop keeps. */
export function imageBox(k, asset) {
  const w = num(k.width), h = num(k.height), fit = oneOf(k.fit, ["cover", "contain", "fill"]);
  const aw = num(asset?.width), ah = num(asset?.height);
  if (!(aw > 0 && ah > 0) || fit === "fill") {
    return { x: -w / 2, y: -h / 2, width: w, height: h, how: { cover: "xMidYMid slice", contain: "xMidYMid meet", fill: "none" }[fit] };
  }
  const s = fit === "cover" ? Math.max(w / aw, h / ah) * Math.max(1, num(k.imageZoom, 1)) : Math.min(w / aw, h / ah);
  const [fx, fy] = fit === "cover" && Array.isArray(k.focus) ? k.focus.map((v) => Math.min(1, Math.max(0, num(v, 0.5)))) : [0.5, 0.5];
  const width = aw * s, height = ah * s;
  return { x: -w / 2 + (w - width) * fx, y: -h / 2 + (h - height) * fy, width, height, how: "none" };
}

/** Linear and radial gradients are SVG's own. SVG has no angular one, so it is drawn as thin slices. */
function gradientFill(node) {
  const { gradient: g, width, height } = node.look;
  const stops = (Array.isArray(g.stops) ? g.stops : [])
    .map((s) => ({ at: Math.min(1, Math.max(0, num(s?.at))), color: color(s?.color, "#00000000") }))
    .sort((a, b) => a.at - b.at);
  if (stops.length < 2) return null;
  const w = num(width), h = num(height), id = newId();
  const a = (num(g.angle) * Math.PI) / 180;
  if (g.type !== "angular") {
    const marks = stops.map((s) => `<stop offset="${s.at}" stop-color="${s.color.slice(0, 7)}" stop-opacity="${alpha(s.color)}"/>`).join("");
    const at = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2;
    const x = num(Math.cos(a) * at), y = num(Math.sin(a) * at);
    // The PDF maker loses see-through gradients at negative coordinates, so those are drawn around (w, h).
    const [ox, oy] = stops.some((s) => alpha(s.color) < 1) ? [w, h] : [0, 0];
    const defs = g.type === "radial"
      ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${ox} ${oy}) scale(${w / 2 || 1} ${h / 2 || 1})">${marks}</radialGradient>`
      : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${ox - x}" y1="${oy - y}" x2="${ox + x}" y2="${oy + y}">${marks}</linearGradient>`;
    return ox || oy
      ? { defs, paint: "none", body: `<g transform="translate(${-ox} ${-oy})">${outlineSvg(node, `fill="url(#${id})"`, ox, oy)}</g>` }
      : { defs, paint: `url(#${id})`, body: "" };
  }
  const SLICES = 120, r = Math.hypot(w, h) / 2 + 1, step = (2 * Math.PI) / SLICES;
  // Something under the middle, where the slices are too thin to cover it.
  let slices = stops.every((s) => alpha(s.color) === 1) ? `<circle r="${num(Math.min(w, h) / 30)}" fill="${mixStops(stops, 0.5)}"/>` : "";
  for (let i = 0; i < SLICES; i++) {
    const from = a + i * step, to = from + step * (i < SLICES - 1 ? 1.6 : 1); // overlap, or hairlines show through
    slices += `<path d="M0 0L${num(Math.cos(from) * r)} ${num(Math.sin(from) * r)}L${num(Math.cos(to) * r)} ${num(Math.sin(to) * r)}Z" fill="${mixStops(stops, (i + 0.5) / SLICES)}"/>`;
  }
  return { defs: `<clipPath id="${id}">${outlineSvg(node, "")}</clipPath>`, paint: "none", body: `<g clip-path="url(#${id})">${slices}</g>` };
}
const dashes = (k) => (Array.isArray(k.dash) && k.dash.some((v) => num(v) > 0) ? ` stroke-dasharray="${k.dash.slice(0, 8).map((v) => Math.max(0, num(v))).join(" ")}"` : "");
const alpha = (c) => (c.length === 9 ? num(parseInt(c.slice(7), 16) / 255) : 1);
const hex2 = (v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
function mixStops(stops, t) {
  const i = stops.findIndex((s) => s.at >= t);
  if (i === 0) return stops[0].color;
  if (i < 0) return stops.at(-1).color;
  const a = stops[i - 1], b = stops[i], k = (t - a.at) / (b.at - a.at || 1);
  const ch = (c, j) => (j === 3 ? alpha(c) * 255 : parseInt(c.slice(1 + j * 2, 3 + j * 2), 16));
  return "#" + [0, 1, 2, 3].map((j) => hex2(ch(a.color, j) + (ch(b.color, j) - ch(a.color, j)) * k)).join("");
}

// ---- effects ------------------------------------------------------------------

export const BLENDS = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"];
/** A node's blend mode as a style attribute, or "". It goes on the outermost element drawn for the node. */
export const blendStyle = (k) => (BLENDS.includes(k.blend) && k.blend !== "normal" ? ` style="mix-blend-mode:${k.blend}"` : "");

/**
 * Picture adjustments as one 4 x 5 colour matrix, rows for R, G, B and A, or null when there are none.
 * Every player works it out the same way: exposure and brightness, contrast, warmth, saturation, hue, then two-colour.
 */
export function adjustMatrix(a) {
  if (!a || typeof a !== "object") return null;
  const v = (key, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, num(a[key])));
  let m = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
  const then = (n) => {
    const out = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
      let t = c === 4 ? n[r * 5 + 4] : 0;
      for (let i = 0; i < 4; i++) t += n[r * 5 + i] * m[i * 5 + c];
      out.push(t);
    }
    m = out;
  };
  const gain = (r, g, b, o = 0) => then([r, 0, 0, 0, o, 0, g, 0, 0, o, 0, 0, b, 0, o, 0, 0, 0, 1, 0]);
  if (v("exposure")) { const k = 2 ** v("exposure"); gain(k, k, k); }
  if (v("brightness")) gain(1, 1, 1, v("brightness") * 0.5);
  if (v("contrast")) { const k = v("contrast") < 0 ? 1 + v("contrast") : 1 + v("contrast") * 2; gain(k, k, k, (1 - k) / 2); }
  if (v("warmth")) gain(1 + v("warmth") * 0.2, 1, 1 - v("warmth") * 0.2);
  const spin = (c, s, k) => then([
    0.213 + c * 0.787 * k - s * 0.213, 0.715 - c * 0.715 * k - s * 0.715, 0.072 - c * 0.072 * k + s * 0.928, 0, 0,
    0.213 - c * 0.213 * k + s * 0.143, 0.715 + c * 0.285 * k + s * 0.14, 0.072 - c * 0.072 * k - s * 0.283, 0, 0,
    0.213 - c * 0.213 * k - s * 0.787, 0.715 - c * 0.715 * k + s * 0.715, 0.072 + c * 0.928 * k + s * 0.072, 0, 0,
    0, 0, 0, 1, 0,
  ]);
  if (v("saturation")) spin(1, 0, 1 + v("saturation"));
  if (v("hue", -180, 180)) { const t = (v("hue", -180, 180) * Math.PI) / 180; spin(Math.cos(t), Math.sin(t), 1); }
  if (Array.isArray(a.duotone)) {
    const [dark, light] = a.duotone.map((c, i) => rgb(color(c, i ? "#FFFFFF" : "#000000")));
    if (dark && light) then([0, 1, 2].flatMap((i) => [...[0.213, 0.715, 0.072].map((l) => l * (light[i] - dark[i])), 0, dark[i]]).concat([0, 0, 0, 1, 0]));
  }
  return m.every((x, i) => Math.abs(x - (i % 6 === 0 ? 1 : 0)) < 1e-6) ? null : m.map((x) => num(x));
}
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);

/** Wrap drawn markup in the node's shadow, blur and colour adjustments. */
function withEffects(k, out) {
  const blur = Math.min(200, Math.max(0, num(k.blur))), sh = k.shadow && typeof k.shadow === "object" ? k.shadow : null;
  const matrix = adjustMatrix(k.adjust);
  if (!out || (!blur && !sh && !matrix)) return out;
  const spread = Math.min(200, Math.max(0, num(sh?.blur))), x = num(sh?.x), y = num(sh?.y), c = color(sh?.color, "#00000066");
  const room = blur * 3 + spread * 3 + Math.abs(x) + Math.abs(y) + num(k.strokeWidth) * 2 + num(k.textStrokeWidth) * 2 + (k.text ? num(k.fontSize, 16) * 2 : 0) + 8;
  const w = num(k.width) + room * 2, h = num(k.height) + room * 2, id = newId();
  let f = "", from = "SourceGraphic";
  if (matrix) { f += `<feColorMatrix in="${from}" type="matrix" values="${matrix.join(" ")}" result="a"/>`; from = "a"; }
  if (blur) { f += `<feGaussianBlur in="${from}" stdDeviation="${blur}" result="b"/>`; from = "b"; }
  if (sh) f += `<feGaussianBlur in="${from}" stdDeviation="${spread}"/><feOffset dx="${x}" dy="${y}" result="o"/><feFlood flood-color="${c.slice(0, 7)}" flood-opacity="${alpha(c)}"/><feComposite in2="o" operator="in" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="${from}"/></feMerge>`;
  return `<filter id="${id}" filterUnits="userSpaceOnUse" x="${num(-w / 2)}" y="${num(-h / 2)}" width="${num(w)}" height="${num(h)}" color-interpolation-filters="sRGB">${f}</filter><g filter="url(#${id})">${out}</g>`;
}

/** Shadows behind it besides the first. `spread` makes what casts it bigger all round, or smaller. */
function shadowsSvg(node, out) {
  const k = node.look, list = listOf(k.shadows).filter((s) => s.inner !== true);
  if (!out || !list.length) return "";
  const has = ["rect", "ellipse", "path", "frame", "image"].includes(node.type);
  return list.reverse().map((s) => {
    const blur = Math.min(200, Math.max(0, num(s.blur))), grow = has ? num(s.spread) : 0, x = num(s.x), y = num(s.y), c = color(s.color, "#00000066"), id = newId();
    const far = blur * 3 + Math.abs(grow) + num(k.strokeWidth) * 2 + num(k.blur) * 3 + (k.text ? num(k.fontSize, 16) * 2 : 0) + Math.abs(x) + Math.abs(y) + Math.max(0, ...listOf(k.strokes).map((l) => num(l.width) * 2)) + 8;
    const all = `x="${num(-num(k.width) / 2 - far)}" y="${num(-num(k.height) / 2 - far)}" width="${num(num(k.width) + far * 2)}" height="${num(num(k.height) + far * 2)}"`;
    let what = out, defs = "";
    if (grow > 0) what += outlineSvg(node, `fill="none" stroke="#000" stroke-width="${grow * 2}" stroke-linejoin="round"`);
    if (grow < 0) { const m = newId(); defs = `<mask id="${m}" maskUnits="userSpaceOnUse" ${all}><rect ${all} fill="#fff"/>${outlineSvg(node, `fill="none" stroke="#000" stroke-width="${-grow * 2}"`)}</mask>`; what = `<g mask="url(#${m})">${what}</g>`; }
    return `${defs}<filter id="${id}" filterUnits="userSpaceOnUse" ${all} color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="${Math.hypot(blur, num(k.blur))}"/><feOffset dx="${x}" dy="${y}" result="o"/><feFlood flood-color="${c.slice(0, 7)}" flood-opacity="${alpha(c)}"/><feComposite in2="o" operator="in"/></filter><g filter="url(#${id})">${what}</g>`;
  }).join("");
}

// ---- text ----------------------------------------------------------------------

const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u{10800}-\u{10FFF}\u{1E900}-\u{1E95F}]/u;
/** Whether a line runs right to left: what its first letter says. */
export const isRtl = (t) => { const c = String(t).match(/\p{L}/u)?.[0]; return !!c && RTL.test(c); };
// An isolate keeps punctuation on the right side of such a line without moving the line.
const line = (t) => (isRtl(t) ? `\u2067${esc(t)}\u2069` : esc(t));
/** A line with its first `cut` characters drawn and the rest there but clear, so nothing moves as it writes. */
const writing = (t, cut) => {
  if (cut >= t.length) return line(t);
  const a = esc(t.slice(0, cut)), b = `<tspan fill-opacity="0" stroke-opacity="0">${esc(t.slice(cut))}</tspan>`;
  return isRtl(t) ? `\u2067${a}${b}\u2069` : `${a}${b}`;
};
/** How much of words written a letter or a word at a time shows: the number of letters or words. */
export const writtenUnits = (text, by) => (by === "words" ? String(text ?? "").match(/\S+/g)?.length ?? 0 : Array.from(String(text ?? "").replace(/\s+/g, "")).length);
/** Where each line is cut when `w` (0 to 1) of the words are written. Spaces come free, so a word never waits on one. */
function writtenCuts(lines, w, by) {
  let left = by === "words" ? Math.floor(w * writtenUnits(lines.join(" "), "words") + 1e-6) : Math.round(w * writtenUnits(lines.join(""), "letters"));
  return lines.map((l) => {
    let cut = 0;
    if (by === "words") for (const m of l.matchAll(/\S+/g)) { if (left <= 0) break; left--; cut = m.index + m[0].length; }
    else for (const ch of l) { if (!/\s/.test(ch)) { if (left <= 0) break; left--; } cut += ch.length; }
    return cut;
  });
}

/**
 * The line text bent by `curve` sits on: an arc as long as the box is wide. `curve` is how many degrees it
 * turns; positive arches up. Returns the outline and how tall the bend is.
 */
export function curvePath(k) {
  const deg = Math.min(360, Math.max(-360, num(k.curve)));
  if (!deg) return null;
  const w = Math.max(1, num(k.width)), size = Math.max(1, num(k.fontSize, 16)), turn = (Math.abs(deg) * Math.PI) / 180;
  const r = w / turn, up = deg > 0 ? 1 : -1, bend = r * (1 - Math.cos(Math.min(turn, Math.PI * 2) / 2));
  const cy = size * 0.35 - (up * bend) / 2 + up * r;
  const half = Math.min(Math.PI, turn / 2 + (size * 2) / r), steps = Math.max(2, Math.ceil((half * 2) / (Math.PI / 4)));
  const at = (t) => [Math.sin(t) * r, cy - up * Math.cos(t) * r], slope = (t) => [Math.cos(t) * r, up * Math.sin(t) * r];
  const step = (half * 2) / steps, reach = (4 / 3) * Math.tan(step / 4);
  let d = `M${at(-half).map((v) => num(v)).join(" ")}`;
  for (let i = 0; i < steps; i++) {
    const a = -half + i * step, b = a + step, [ax, ay] = at(a), [bx, by] = at(b), [sx, sy] = slope(a), [ex, ey] = slope(b);
    d += `C${[ax + sx * reach, ay + sy * reach, bx - ex * reach, by - ey * reach, bx, by].map((v) => num(v)).join(" ")}`;
  }
  return { d, bend };
}

/** The lines in pieces with looks of their own, if they are still the words the lines hold. */
export function piecesOf(k, lines) {
  const p = k.pieces;
  return Array.isArray(p) && p.length === lines.length && p.every((l, i) => Array.isArray(l) && l.map((x) => x?.text ?? "").join("") === lines[i]) ? p : null;
}
/** One line in pieces. A piece with `x` starts that far from the line's start, like the words after a bullet. */
function piecesSvg(k, all, { x, y, anchor, look, size, cut }) {
  let done = 0;
  const spans = all.map((p) => {
    const t = String(p.text ?? ""), from = done; done += t.length;
    const own = [p.font ? `font-family="${fontStack(t, family(p.font))}"` : "", p.fontSize !== undefined ? `font-size="${Math.max(1, num(p.fontSize, size))}"` : "", p.fontWeight !== undefined ? `font-weight="${num(p.fontWeight, 400)}"` : "", p.textColor ? `fill="${color(p.textColor, DEFAULT_TEXT)}"` : "",
      p.underline || p.strike ? `text-decoration="${[p.underline && "underline", p.strike && "line-through"].filter(Boolean).join(" ")}"` : "", p.x !== undefined ? `x="${num(-num(k.width) / 2 + num(p.x))}"` : ""].filter(Boolean).join(" ");
    return `<tspan${own ? ` ${own}` : ""}>${from + t.length <= cut ? esc(t) : from >= cut ? `<tspan fill-opacity="0" stroke-opacity="0">${esc(t)}</tspan>` : writing(t, cut - from)}</tspan>`;
  }).join("");
  const rtl = isRtl(all.map((p) => p.text ?? "").join(""));
  return `<text xml:space="preserve" text-anchor="${anchor}" x="${x}" y="${y}" ${look}>${rtl ? "\u2067" : ""}${spans}${rtl ? "\u2069" : ""}</text>`;
}

function textSvg(k, fill, attrs = "") {
  const w = num(k.width), size = Math.max(1, num(k.fontSize, 16)), gap = size * num(k.lineHeight, 1.25);
  const lines = Array.isArray(k.lines) && k.lines.length ? k.lines : String(k.text ?? "").split("\n");
  const side = oneOf(k.align, ["center", "left", "right"]);
  const x = side === "left" ? -w / 2 : side === "right" ? w / 2 : 0;
  const anchor = { left: "start", center: "middle", right: "end" }[side];
  const pen = color(k.textStroke, ""), width = num(k.textStrokeWidth, 1), written = Math.min(1, Math.max(0, num(k.written, 1)));
  const look = `font-family="${fontStack(k.text, family(k.font))}" font-size="${size}" font-weight="${num(k.fontWeight, 400)}" fill="${fill}"${num(k.letterSpacing) ? ` letter-spacing="${num(k.letterSpacing)}"` : ""}${pen && width > 0 ? ` stroke="${pen}" stroke-width="${num(width * 2)}" stroke-linejoin="round" paint-order="stroke"` : ""} ${attrs}`;
  const on = pathData(k.textPath) || curvePath(k)?.d;
  if (on) {
    const id = newId(), at = { left: "0%", center: "50%", right: "100%" }[pathData(k.textPath) ? side : "center"];
    const all = lines.join(" ");
    return `<defs><path id="${id}" d="${on}"/></defs><text text-anchor="${pathData(k.textPath) ? anchor : "middle"}" ${look}><textPath href="#${id}" startOffset="${at}">${written < 1 ? writing(all, writtenCuts([all], written, k.writeBy)[0]) : line(all)}</textPath></text>`;
  }
  const cuts = written < 1 ? writtenCuts(lines, written, k.writeBy) : null;
  const styled = piecesOf(k, lines);
  if (styled) return styled.map((all, i) => piecesSvg(k, all, { x, y: num((i - (lines.length - 1) / 2) * gap + size * 0.35), anchor, look, size, fill, cut: cuts?.[i] ?? Infinity })).join("");
  const spans = lines
    .map((t, i) => `<tspan x="${x}" y="${num((i - (lines.length - 1) / 2) * gap + size * 0.35)}">${cuts ? writing(t, cuts[i]) : line(t)}</tspan>`)
    .join("");
  return `<text text-anchor="${anchor}" ${look}>${spans}</text>`;
}

/**
 * SVG markup for one node, drawn around (0, 0). `doc` is needed for images.
 * `paint` replaces the node's own fill, stroke and text colours.
 */
export function shapeSvg(node, doc, paint) {
  const k = node.look;
  const w = Math.max(0, num(k.width)), h = Math.max(0, num(k.height));
  const fill = paint?.fill ?? color(k.fill, "none"), stroke = paint?.stroke ?? color(k.stroke, "none");
  const caps = ` stroke-linecap="${oneOf(k.cap, ["butt", "round", "square"])}" stroke-linejoin="${oneOf(k.join, ["miter", "round", "bevel"])}"`;
  const pen = stroke !== "none" && num(k.strokeWidth) > 0 ? ` stroke="${stroke}" stroke-width="${num(k.strokeWidth)}"${caps}${dashes(k)}` : "";
  const line = (on) => (on ? strokeSvg(node, stroke, num(k.strokeWidth), k.strokeAlign, `${caps}${dashes(k)}`) : "");
  let out = "";
  if (["rect", "ellipse", "path", "frame"].includes(node.type)) {
    const g = k.gradient && typeof k.gradient === "object" ? gradientFill(node) : null;
    if (g) out += `<defs>${g.defs}</defs>${g.body}`;
    const more = k.fills || k.strokes || k.strokeAlign || listOf(k.shadows).some((s) => s.inner === true);
    out += outlineSvg(node, `fill="${g ? g.paint : fill}"${more ? "" : pen}`);
    if (more) out += layersSvg(node, line(pen));
  } else if (node.type === "image") {
    const url = assetUrl(doc, k.image);
    const id = newId();
    const r = imageBox(k, doc?.assets?.[k.image]);
    out += `<defs><clipPath id="${id}">${outlineSvg(node, "")}</clipPath></defs>`;
    if (url) out += `<g clip-path="url(#${id})"><image href="${url}" x="${num(r.x)}" y="${num(r.y)}" width="${num(r.width)}" height="${num(r.height)}" preserveAspectRatio="${r.how}"${k.flipX || k.flipY ? ` transform="scale(${k.flipX ? -1 : 1} ${k.flipY ? -1 : 1})"` : ""}/></g>`;
    else out += outlineSvg(node, `fill="#dfe4ea"`);
    out += layersSvg(node, line(pen));
  } else if (node.type === "teqon" && k.icon && Array.isArray(k.icon.box)) {
    const [bx, by, bw, bh] = k.icon.box.map((v) => num(v));
    const role = (v) => (v === "primary" ? fill : v === "secondary" ? stroke : color(v, "none"));
    out += `<g transform="scale(${num(w / (bw || 1))} ${num(h / (bh || 1))}) translate(${-(bx + bw / 2)} ${-(by + bh / 2)})" stroke-linecap="round" stroke-linejoin="round">`;
    for (const l of Array.isArray(k.icon.layers) ? k.icon.layers : []) {
      let mask = "";
      if (Array.isArray(l.cut) && l.cut.length) {
        const id = newId();
        const all = `x="${bx - 2}" y="${by - 2}" width="${bw + 4}" height="${bh + 4}"`;
        out += `<mask id="${id}" maskUnits="userSpaceOnUse" ${all}><rect ${all} fill="#fff"/>${l.cut.map((c) => `<path d="${pathData(c.path)}" fill="${c.fill === false ? "none" : "#000"}" stroke="${num(c.width) ? "#000" : "none"}" stroke-width="${num(c.width)}"/>`).join("")}</mask>`;
        mask = ` mask="url(#${id})"`;
      }
      out += `<path${mask}${l.sharp ? ' stroke-linecap="square" stroke-linejoin="miter"' : ""} d="${pathData(l.path)}" fill="${role(l.fill)}" stroke="${role(l.stroke)}" stroke-width="${num(l.strokeWidth)}" opacity="${num(l.opacity, 1)}"${l.evenOdd ? ' fill-rule="evenodd"' : ""}/>`;
    }
    out += "</g>";
  }
  if (k.text) {
    out += textSvg(k, paint?.text ?? color(k.textColor, DEFAULT_TEXT));
  }
  return shadowsSvg(node, out) + withEffects(k, out);
}

// ---- numbers and typing ----------------------------------------------------------
// Every player works these out the same way: see "Fields" and "Numbers as words" in spec/README.md.

const finite = (v, fallback = 0) => (Number.isFinite(+v) ? +v : fallback);
const grouped = (digits) => digits.replace(/\B(?=(\d{3})+$)/g, ",");
/** What a node with `counts` shows for the input's value: before + number + after. */
export function countText(c, value) {
  if (c.as === "time") {
    const n = finite(value) * finite(c.times ?? 100, 100), all = Math.min(1e12, Math.floor(Math.abs(n) + 1e-9));
    const h = Math.floor(all / 3600), m = Math.floor(all / 60) % 60, sec = String(all % 60).padStart(2, "0");
    return `${c.before ?? ""}${n < 0 && all ? "-" : ""}${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${sec}${c.after ?? ""}`;
  }
  const places = Math.min(6, Math.max(0, Math.round(finite(c.places)))), n = finite(value) * finite(c.times ?? 100, 100);
  const digits = String(Math.min(1e15, Math.floor(Math.abs(n) * 10 ** places + 0.5))).padStart(places + 1, "0");
  const whole = digits.slice(0, digits.length - places), rest = places ? `.${digits.slice(-places)}` : "";
  return `${c.before ?? ""}${n < 0 && +digits ? "-" : ""}${grouped(whole)}${rest}${c.after ?? "%"}`;
}

const isDate = (v) => /^\d{4}-\d\d-\d\d$/.test(v) && new Date(`${v}T00:00:00Z`).toJSON()?.slice(0, 10) === v;
/** The value of a field for what was typed or pasted: plain digits for an amount, whatever it looked like. */
export function plainValue(f, typed) {
  let v = String(typed ?? ""), most = num(f.max) > 0 ? Math.floor(num(f.max)) : Infinity;
  if (f.kind === "date") return isDate(v) ? v : "";
  if (["amount", "number", "code", "phone"].includes(f.kind)) v = v.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (c) => c.charCodeAt(0) & 15);
  if (f.kind === "code") v = v.replace(/\s/g, "");
  if (f.kind !== "amount" && f.kind !== "number") return v.slice(0, most);
  const minus = f.kind === "number" && /^\s*-/.test(v) ? "-" : "";
  const [whole, ...rest] = [...v.replace(/[^\d.]/g, "")].filter((c) => c === "." || most-- > 0).join("").split(".");
  const start = whole.replace(/^0+(?=\d)/, "");
  return minus + (rest.length ? `${start || "0"}.${rest.join("")}` : start);
}
/** What the field shows for a value: an amount gets its currency and thousands separators. */
export function shownValue(f, value) {
  if (f.kind !== "amount" || !value) return value;
  const [whole, rest] = value.split(".");
  return `${f.currency ?? ""}${grouped(whole)}${rest === undefined ? "" : `.${rest}`}`;
}
/** Whether a value is all right for its field. Empty is, unless the field is required. */
export function fieldFits(f, value) {
  if (!value.trim()) return !f.required;
  if (f.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(value)) return false;
  if ((f.kind === "number" || f.kind === "amount") && !/^-?\d+(\.\d+)?$/.test(value)) return false;
  if (f.kind === "phone" && !(/^\+?[\d\s().-]+$/.test(value) && /^\d{5,15}$/.test(value.replace(/\D/g, "")))) return false;
  if (f.kind === "code" && num(f.max) > 0 && value.length !== Math.floor(num(f.max))) return false;
  if (typeof f.pattern !== "string" || !f.pattern) return true;
  try { return new RegExp(`^(?:${f.pattern})$`, "u").test(value); } catch { return true; } // a pattern nobody can read can't be failed
}

/** The transform for a node at rest, as designed. */
export function restTransform(node) {
  const k = node.look;
  return `translate(${num(k.x)} ${num(k.y)}) rotate(${num(k.rotation)})`;
}

/** The transform for a node's live values from `scene.node(i)`. */
export function liveTransform(v) {
  return `translate(${num(v.x)} ${num(v.y)}) rotate(${num((v.rotation * 180) / Math.PI)}) scale(${num(v.scaleX)} ${num(v.scaleY)})`;
}

/** Indexes of what cuts node i, outermost first: frames it is in, and masks on it or on what it is in. */
export function clippers(nodes, i) {
  const at = new Map(nodes.map((n, j) => [n.id, j])), out = [];
  for (let j = i, d = 0; j !== undefined && d <= nodes.length; j = at.get(nodes[j].rig?.parent), d++) {
    if (j !== i && nodes[j].clip) out.unshift(j);
    const mask = at.get(nodes[j].mask);
    if (mask !== undefined && mask !== i) out.unshift(mask);
  }
  return [...new Set(out)];
}
/** Ids of the nodes used as masks. They cut other nodes and aren't drawn themselves. */
export const masks = (nodes) => new Set(nodes.map((n) => n.mask).filter((id) => typeof id === "string"));

/**
 * Markup for every node, with clipping. `place(i)` gives { transform, opacity, paint }.
 * Elements carry data-n (the node) and data-c (a clip that follows a node).
 */
function nodesSvg(doc, place, attrs = () => "") {
  const nodes = doc.nodes ?? [], hidden = masks(nodes), glass = nodes.some((n) => backBlur(n.look) > 0), names = nodes.map(() => (glass ? newId() : ""));
  return nodes
    .map((n, i) => {
      const p = place(i), blend = blendStyle(n.look);
      const said = p.text === undefined ? n : saying(n, p.text), shown = p.written < 1 ? { ...said, look: { ...said.look, written: p.written } } : said;
      let out = `<g data-n="${i}" transform="${p.transform}" opacity="${p.opacity}"${attrs(n)}>${hidden.has(n.id) ? "" : shapeSvg(shown, doc, p.paint)}</g>`;
      const soft = hidden.has(n.id) ? 0 : backBlur(n.look);
      if (soft) out = behindSvg(doc, i, soft, names, p) + out;
      for (const j of clippers(nodes, i).reverse()) {
        const id = newId();
        out = `<clipPath id="${id}">${outlineSvg(nodes[j], `data-c="${j}" transform="${place(j).transform}"`)}</clipPath><g clip-path="url(#${id})">${out}</g>`;
      }
      if (blend) out = `<g${blend}>${out}</g>`;
      return glass ? `<g id="${names[i]}">${out}</g>` : out;
    })
    .join("");
}

/** How much a node blurs what is behind it. */
const backBlur = (look) => Math.min(100, Math.max(0, num(look?.backBlur)));

/**
 * What is behind node i, blurred, inside its shape: everything drawn before it, again.
 * The shape follows the node (data-c) and so does how much shows (data-o).
 */
function behindSvg(doc, i, soft, names, p) {
  const { width, height, background } = doc.board, clip = newId(), blur = newId(), pad = soft * 3;
  const under = names.slice(0, i).map((id) => `<use href="#${id}"/>`).join("");
  return `<clipPath id="${clip}">${outlineSvg(doc.nodes[i], `data-c="${i}" transform="${p.transform}"`)}</clipPath>`
    + `<filter id="${blur}" filterUnits="userSpaceOnUse" x="${num(-pad)}" y="${num(-pad)}" width="${num(width + pad * 2)}" height="${num(height + pad * 2)}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${num(soft)}" edgeMode="duplicate"/></filter>`
    + `<g data-o="${i}" opacity="${p.opacity}" clip-path="url(#${clip})"><g filter="url(#${blur})">${background ? `<rect x="${num(-pad)}" y="${num(-pad)}" width="${num(width + pad * 2)}" height="${num(height + pad * 2)}" fill="${color(background, "#FFFFFF")}"/>` : ""}${under}</g></g>`;
}

/** A node with other words in it. */
const saying = (n, text, look) => ({ ...n, look: { ...n.look, ...look, text, lines: undefined } });

/** How opaque a node is before anything happens, with everything it's attached to. */
function restOpacity(nodes, node, rest) {
  let o = 1;
  for (let n = node, d = 0; n && d <= nodes.length; n = nodes.find((p) => p.id === n.rig?.parent), d++) o *= rest.get(n)?.opacity ?? num(n.look.opacity, 1);
  return num(o);
}

const share = (v) => Math.min(1, Math.max(0, v));
const faint = (f, k) => color(f.hintColor, color(k.textColor, DEFAULT_TEXT).slice(0, 7) + FAINT);
/**
 * How a node looks before anything happens, with every input at its default: for pictures of a design that isn't running.
 * Null when that's as it was designed. x and y are added to where it is; the rest are the values to draw with.
 */
export function atRest(node, inputs = []) {
  const k = node.look, starts = new Map(inputs.map((x) => [x.id, finite(x.default)])), start = (id) => starts.get(id) ?? 0;
  const so = (c) => starts.has(c?.input) && start(c.input) === (typeof c.is === "object" ? start(c.is?.input) : +c.is);
  const said = (node.behavior?.rules ?? []).findLast((r) => so(r.when) && (r.if ?? []).every(so) && r.then?.some((a) => a.state));
  const name = said?.then.findLast((a) => a.state).state ?? "idle", s = Object.hasOwn(node.states ?? {}, name) ? node.states[name] : {};
  const out = {
    x: num(s.x), y: num(s.y), rotation: num(k.rotation) + num(s.rotation), scale: num(s.scale, 1), scaleX: 1, scaleY: 1, opacity: share(num(s.opacity, num(k.opacity, 1))),
    fill: color(s.fill, k.fill), stroke: color(s.stroke, k.stroke), textColor: color(s.textColor, k.textColor), text: k.text,
  };
  const was = { x: 0, y: 0, rotation: num(k.rotation), scale: 1, scaleX: 1, scaleY: 1, opacity: share(num(k.opacity, 1)), fill: k.fill, stroke: k.stroke, textColor: k.textColor, text: k.text };
  for (const { input, property, from, to } of node.bind ?? []) {
    if (!(property in out) || typeof out[property] !== "number") continue;
    const [a, b] = from, part = a === b ? +(start(input) >= b) : share((start(input) - a) / (b - a)), v = num(to[0] + (to[1] - to[0]) * part);
    if (property === "x" || property === "y" || property === "rotation") out[property] += v; else out[property] *= v;
  }
  out.opacity = share(out.opacity);
  // What is dragged along an input starts where that says. Without a `within` it goes by the board, which isn't known here.
  const { input, axis, within: w } = node.drag ?? {};
  if (w && starts.has(input)) {
    const [at, size] = axis === "y" ? ["y", "height"] : ["x", "width"], half = num(k[size]) / 2, room = num(w[size]) - 2 * half;
    if (room >= 0) out[at] += num(w[at]) + half + room * share(start(input)) - num(k[at]);
  }
  if (node.counts) out.text = countText(node.counts, start(node.counts.input));
  else if (node.field) {
    const value = plainValue(node.field, node.field.value);
    out.text = !value ? String(node.field.hint ?? k.text ?? "") : node.field.kind === "password" && !start(`${node.id}.shown`) ? "\u2022".repeat(value.length) : shownValue(node.field, value);
    if (!value) out.textColor = faint(node.field, k);
  }
  return Object.keys(was).some((key) => out[key] !== was[key]) ? out : null;
}

const rgba = ([r, g, b, a]) => "#" + [r, g, b, a].map((v) => hex2(v * 255)).join("");
/** Live colours as the text shapeSvg wants. */
export const livePaint = (v) => ({ fill: rgba(v.fill), stroke: rgba(v.stroke), text: rgba(v.textColor) });

// Followed by the editor only: what they stand for has no dark version of its own.
const NOT_THEMED = ["words", "sides", "ends", "gap"];
/**
 * The document with its tokens put in: `theme` is "light" or "dark". A token without a dark value stays as it is.
 * Files are saved with their light values already in place, so this only matters for dark.
 * A key is a look property, "states.<state>.<property>" for the look of one state, or "hintColor" for a field's hint.
 */
export function themed(doc, theme) {
  if (!Array.isArray(doc?.tokens) || theme !== "dark") return doc;
  const values = new Map(doc.tokens.map((t) => [t.id, t.dark ?? t.value]));
  const each = (from, put) => {
    for (const [k, id] of Object.entries(from ?? {})) {
      const v = values.get(id);
      if (v !== undefined && !NOT_THEMED.includes(k) && (typeof v !== "object" || k === "shadow")) put(k, v);
    }
  };
  const board = doc.board && { ...doc.board };
  each(doc.board?.tokens, (k, v) => { board[k] = v; });
  const nodes = (doc.nodes ?? []).map((n) => {
    if (!n.tokens) return n;
    const look = { ...n.look }, states = { ...n.states }, field = n.field && { ...n.field };
    each(n.tokens, (k, v) => {
      const end = k.lastIndexOf("."), state = k.slice(7, end);
      if (k === "hintColor") { if (field) field.hintColor = v; }
      else if (!k.startsWith("states.")) look[k] = v;
      else if (end > 7 && Object.hasOwn(states, state)) states[state] = { ...states[state], [k.slice(end + 1)]: v };
    });
    return { ...n, look, ...(n.states && { states }), ...(field && { field }) };
  });
  return { ...doc, board, nodes };
}

const fontFaces = (doc) =>
  (doc.fonts ?? [])
    .filter((f) => family(f.family) && base64(f.data))
    .map((f) => `@font-face{font-family:'${f.family}';font-weight:${num(f.weight, 400)};src:url(data:font/ttf;base64,${f.data})}`)
    .join("");

/** The whole document as standalone SVG: as designed, or as it is now in a running `scene`. */
export function documentSvg(doc, scene) {
  const { width, height, background } = doc.board;
  const bg = color(background), nodes = doc.nodes ?? [], faces = fontFaces(doc);
  // Parts drawn for an element have states of their own, like a ticked box: show the one they start in.
  const rest = new Map(scene ? [] : nodes.filter((n) => n.part).map((n) => [n, atRest(n, doc.inputs)]));
  const still = (n) => {
    const r = rest.get(n), opacity = restOpacity(nodes, n, rest), k = n.look;
    if (!r) return { transform: restTransform(n), opacity };
    return {
      transform: `translate(${num(num(k.x) + r.x)} ${num(num(k.y) + r.y)}) rotate(${num(r.rotation)}) scale(${num(r.scale * r.scaleX)} ${num(r.scale * r.scaleY)})`, opacity,
      paint: { fill: color(r.fill, "none"), stroke: color(r.stroke, "none"), text: color(r.textColor, DEFAULT_TEXT) }, text: r.text === k.text ? undefined : r.text,
    };
  };
  const place = scene
    ? (i) => { const v = scene.node(i); return { transform: liveTransform(v), opacity: num(v.opacity), paint: livePaint(v), text: nodes[i].counts ? countText(nodes[i].counts, scene.input?.(nodes[i].counts.input)) : undefined, written: num(v.write, 1) }; }
    : (i) => still(nodes[i]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${num(width)}" height="${num(height)}" viewBox="0 0 ${num(width)} ${num(height)}">${faces ? `<style>${faces}</style>` : ""}${bg ? `<rect width="100%" height="100%" fill="${bg}"/>` : ""}${nodesSvg(doc, place)}</svg>`;
}

const loadedFonts = new Map();
/** Make a document's own fonts available on the page. Never throws: a bad font just isn't used. */
export async function loadFonts(doc) {
  if (typeof FontFace === "undefined") return;
  await Promise.all((doc.fonts ?? []).map((f) => {
    const name = family(f.family), data = base64(f.data);
    if (!name || !data) return;
    const key = `${name} ${num(f.weight, 400)} ${data.length} ${data.slice(-40)}`;
    if (!loadedFonts.has(key)) {
      const face = new FontFace(name, `url(data:font/ttf;base64,${data})`, { weight: String(num(f.weight, 400)) });
      loadedFonts.set(key, face.load().then((x) => { document.fonts.add(x); }, () => {}));
    }
    return loadedFonts.get(key);
  }));
}

const COLORS = ["fill", "stroke", "textColor"];
const changesColor = (n) =>
  Object.values(n.states ?? {}).some((s) => COLORS.some((c) => s?.[c])) || (n.tracks ?? []).some((t) => COLORS.includes(t.property));

const LINK = "teqli-link";

// Buzzes and small sounds, when a design turns them on. Phones that can't buzz from a web page (iPhones) just don't.
const BUZZES = { tap: [8], tick: [5], done: [10, 60, 14], oops: [30, 50, 30], firm: [24] };
/** Each sound is a few short notes: [pitch, start, length] in hertz and seconds. Quiet, and made here, so nothing is loaded. */
const SOUNDS = { tap: [[1100, 0, 0.03]], tick: [[1900, 0, 0.018]], done: [[660, 0, 0.07], [990, 0.07, 0.11]], oops: [[330, 0, 0.09], [247, 0.1, 0.13]], firm: [[140, 0, 0.07]] };
let hearing = null;
/** Buzzes or plays a feel by itself, such as to try one out. */
export function feel(kind, { buzz = true, sound: play = true } = {}) {
  if (buzz) navigator.vibrate?.(BUZZES[kind] ?? 0);
  if (play) sound(kind);
}
function sound(kind) {
  const notes = SOUNDS[kind];
  if (!notes || typeof AudioContext === "undefined") return;
  hearing ??= new AudioContext();
  const now = hearing.currentTime;
  for (const [pitch, at, long] of notes) {
    const tone = hearing.createOscillator(), level = hearing.createGain();
    tone.type = kind === "firm" ? "triangle" : "sine";
    tone.frequency.value = pitch;
    level.gain.setValueAtTime(0.0001, now + at);
    level.gain.exponentialRampToValueAtTime(0.06, now + at + 0.005);
    level.gain.exponentialRampToValueAtTime(0.0001, now + at + long);
    tone.connect(level).connect(hearing.destination);
    tone.start(now + at); tone.stop(now + at + long + 0.02);
  }
}
const HOWS = ["slide", "push", "rise", "fade", "grow", "move"];
/** Where a screen shown over another comes in from, and how. */
const OVERS = { middle: "grow", top: "down", bottom: "rise", left: "right", right: "slide" };
const mix = (a, b, t) => a + (b - a) * t;
const mixColor = (a, b, t) => rgba([0, 1, 2, 3].map((i) => { const x = a[3] ? a[i] : i < 3 ? b[i] : 0, y = b[3] ? b[i] : i < 3 ? a[i] : 0; return mix(x, y, t); }));
/** What every node is called, with what it's in: two screens' nodes are the same thing when these are. */
function namesOf(nodes) {
  const at = new Map(nodes.map((n) => [n.id, n])), seen = new Map();
  return nodes.map((n) => {
    let key = n.type;
    for (let p = n, d = 0; p && d < 50; p = at.get(p.rig?.parent), d++) key += `\n${p.name ?? (p.part ? p.id.slice(p.part.length) : p.id)}`;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return `${key}\n${count}`;
  });
}
const leads = (n, all) => n.link?.back || n.link?.check || all?.has(n.link?.to);
/** A design with its links made pressable: the core runs them as a reaction that tells the player. `all` is the project's screens. */
const linked = (doc, all) => (doc?.nodes?.some((n) => leads(n, all)) ? {
  ...doc,
  nodes: doc.nodes.map((n) => (leads(n, all)
    ? { ...n, behavior: { ...n.behavior, rules: [...(n.behavior?.rules ?? []), { when: { press: true }, then: [{ emit: LINK }] }] } } : n)),
} : doc);

const ROLES = { button: "button", checkbox: "checkbox", switch: "switch", tab: "tab", progress: "progressbar", status: "status", alert: "alert", dialog: "dialog", image: "img", heading: "heading", slider: "slider" };
/** What a node is to a screen reader and the keyboard, or null if there's nothing to say about it. */
function part(n) {
  const a = n.access && typeof n.access === "object" ? n.access : {}, press = !!n.behavior?.rules?.some((r) => r.when?.press), slides = !!n.drag?.input;
  if (a.role === "none") return { role: "", press, slides, focus: false, label: "", a };
  const role = (Object.hasOwn(ROLES, a.role) && ROLES[a.role]) || (press ? "button" : slides ? "slider" : a.value ? "progressbar" : a.label ? "group" : "");
  return role ? { role, press, slides, focus: press || slides, label: String(a.label || n.look.text || n.name || n.id), a } : null;
}
const partAttrs = (p) => (!p ? "" : !p.role ? ' aria-hidden="true"'
  : `${p.focus ? ' tabindex="0"' : ""} role="${p.role}" aria-label="${esc(p.label)}"${p.role === "dialog" ? ' aria-modal="true"' : ""}${/^(progressbar|slider)$/.test(p.role) ? ' aria-valuemin="0" aria-valuemax="100"' : ""}`);
const CHECKED = { checkbox: "aria-checked", switch: "aria-checked", tab: "aria-selected", button: "aria-pressed" };

const UNSEEN = 0.02; // fainter than this counts as not there
const FAINT = "8c"; // hints without a colour of their own: the text's, at 55%

let engine;

const Base = typeof HTMLElement === "undefined" ? class {} : HTMLElement;

export class TeqliPlayer extends Base {
  static observedAttributes = ["src", "theme"];

  #scene = null;
  #groups = [];
  #clips = [];
  /** Blurs behind a node, which show as much as it does. */
  #fades = [];
  #colored = [];
  #raf = 0;
  #last = 0;
  #visible = true;
  #inputs = new Map();
  #loadId = 0;
  #seen;
  #motion;
  #dark;
  #source = null;
  #svg;
  /** How fast it runs: 1 is as designed, 0.5 is half as fast. */
  speed = 1;
  #project = null;
  #ghost = null;
  /** Screens over this one, the front one last. Each is a player of its own, that knows who holds it. */
  #overs = [];
  #host = null;
  /** The id of the screen shown over another, for what is typed on it. */
  #own = "";
  /** Things on their way from where they were on the screen before. */
  #morph = null;
  /** On a screen taller than it shows: how much shows. The engine does the scrolling. */
  #view = null;
  #stage;
  #form;
  #fields = new Map();
  #values = new Map();
  #counts = [];
  #parts = [];
  #dialogs = [];
  #open = null;
  #before = null;
  #pressed = -1e9;
  #kept = -1e9;
  #swapped = -1e9;
  #fit;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>:host{display:block;position:relative;overflow:hidden;overflow:clip}.stage{position:relative;width:100%;height:100%}svg{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none}.grabs svg{touch-action:auto}.tall *{touch-action:none}[tabindex]{cursor:pointer;outline:none}[tabindex]:focus-visible{outline:3px solid #7c5cff;outline-offset:3px}[data-grab]{cursor:grab}
form{position:absolute;left:0;top:0;width:0;height:0;margin:0;transform-origin:0 0}
input,textarea{position:absolute;left:0;top:0;box-sizing:border-box;margin:0;padding:0;border:0;border-radius:0;background:none;box-shadow:none;-webkit-appearance:none;appearance:none;resize:none;cursor:text;color:var(--t);caret-color:var(--t);transform-origin:0 0}
input:focus,textarea:focus{outline:none!important}input:disabled,textarea:disabled{opacity:1;-webkit-text-fill-color:currentColor;cursor:default}
::placeholder{color:var(--h);opacity:1}::-webkit-search-decoration,::-webkit-search-cancel-button{display:none}
input:-webkit-autofill{-webkit-text-fill-color:var(--t);transition:background-color 1e6s}
[type=date]::-webkit-date-and-time-value{text-align:inherit}[type=date].empty:not(:focus)::-webkit-datetime-edit{opacity:0}
.over{position:absolute;inset:0;z-index:2;display:flex;align-items:center;justify-content:center;overflow:clip}.over.top{align-items:flex-start}.over.bottom{align-items:flex-end}.over.left{justify-content:flex-start}.over.right{justify-content:flex-end}.dim{position:absolute;inset:0;background:#000}.over>teqli-player{flex:none;max-height:100%}svg:focus{outline:none}
.say{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}</style><div class="stage"><svg></svg><form novalidate></form></div><div class="say" aria-live="polite"></div><div class="say" aria-live="assertive"></div>`;
    this.#svg = root.querySelector("svg");
    this.#stage = root.querySelector(".stage");
    this.#form = root.querySelector("form");
    const s = this.#stage;
    s.addEventListener("pointermove", (e) => { if (!this.#other(e)) this.#point(e, true); });
    s.addEventListener("pointerleave", (e) => { if (!this.#other(e)) this.#point(e, false); });
    s.addEventListener("pointercancel", (e) => { if (this.#other(e)) return; this.#point(e, false); });
    s.addEventListener("pointerup", (e) => {
      if (this.#other(e)) return;
      this.#lift(...this.#board(e));
      this.#finger = null;
      if (e.pointerType !== "mouse") this.#point(e, false);
    });
    // Where something can scroll, the engine waits for the finger to lift before it presses.
    s.addEventListener("pointerdown", (e) => {
      if (!this.#scene || this.#other(e)) return;
      const at = this.#board(e), typing = this.#form.contains(e.target), grabs = this.#scene.draggableAt(...at) >= 0;
      if (grabs && (typing || e.button > 0)) return; // choosing text in a field isn't dragging the card it's on
      const keep = () => { try { if (!typing) this.#svg.setPointerCapture(e.pointerId); } catch { /* it's gone already */ } };
      this.#press(...at);
      if (this.#scene.dragged >= 0 || grabs) { this.#finger = e.pointerId; keep(); }
    });
    // Clicking a button would take the focus back from the field it was just sent to.
    s.addEventListener("mousedown", (e) => { if (performance.now() - this.#kept < 1000 && !this.#form.contains(e.target)) e.preventDefault(); });
    // The same when the press opened or closed a screen over this one: what is under the pointer now isn't what was pressed.
    this.addEventListener("mousedown", (e) => { if (performance.now() - this.#swapped < 1000 && !/^(INPUT|TEXTAREA)$/.test(e.composedPath()[0].tagName)) e.preventDefault(); });
    s.addEventListener("wheel", (e) => {
      const k = (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.#svg.clientHeight : 1) * this.#perPixel();
      if (this.#scene?.scrollBy(...this.#board(e), e.deltaX * k, e.deltaY * k)) { e.preventDefault(); this.#flush(); this.#point(e, true); }
    }, { passive: false });
    s.addEventListener("keydown", (e) => this.#key(e));
    // A screen reader "clicks" without a pointer.
    s.addEventListener("click", (e) => { const i = this.#groups.indexOf(e.target.closest?.("[data-n]")); if (e.detail === 0 && this.#parts[i]?.press) this.#pressNode(i); });
    s.addEventListener("focusin", (e) => this.#reveal(this.#indexOf(e.target)));
    this.#form.addEventListener("submit", (e) => e.preventDefault());
    // What is typed here isn't a shortcut or a paste for the page around it.
    for (const t of ["keydown", "keyup", "keypress", "cut", "copy", "paste"]) this.#form.addEventListener(t, (e) => { if (e.key !== "Escape" && e.key !== "Tab") e.stopPropagation(); });
  }

  connectedCallback() {
    this.#motion = matchMedia("(prefers-reduced-motion: reduce)");
    this.#motion.addEventListener("change", this.#applyMotion);
    this.#dark = matchMedia("(prefers-color-scheme: dark)");
    this.#dark.addEventListener("change", this.#applyTheme);
    this.#seen = new IntersectionObserver(([e]) => {
      this.#visible = e.isIntersecting;
      this.wake();
    });
    this.#seen.observe(this);
    this.#fit = new ResizeObserver(() => this.#place());
    this.#fit.observe(this.#stage);
    this.#applyMotion();
  }

  disconnectedCallback() {
    this.#motion.removeEventListener("change", this.#applyMotion);
    this.#dark.removeEventListener("change", this.#applyTheme);
    this.#seen.disconnect();
    this.#fit.disconnect();
    cancelAnimationFrame(this.#raf);
    this.#raf = 0;
  }

  async attributeChangedCallback(name, old, src) {
    if (name === "theme" && old !== src) return this.#applyTheme();
    if (name !== "src" || !src) return;
    try {
      const res = await fetch(src);
      if (!res.ok) throw new Error(`${src}: ${res.status}`);
      const text = await res.text();
      if (this.getAttribute("src") === src) await this.load(text);
    } catch (error) {
      this.dispatchEvent(new CustomEvent("error", { detail: error }));
      console.error("teqli-player:", error);
    }
  }

  /** The running scene, or null until a document has loaded. */
  get scene() {
    return this.#scene;
  }

  /**
   * Show a document (JSON text or an object). Throws with the core's reason if it's not valid.
   * A project opens on its first screen, or on the screen with the id `at`, and follows its links.
   */
  async load(doc, at) {
    if (typeof doc === "string" && /"(tokens|screens|check)"/.test(doc)) try { doc = JSON.parse(doc); } catch { /* the core says what is wrong */ }
    this.#ghost?.remove();
    this.#morph = null;
    for (const o of this.#overs.splice(0)) o.box.remove();
    this.#stage.inert = false;
    this.#project = null;
    this.#values.clear();
    if (!Array.isArray(doc?.screens) || !doc.screens.length) return this.#show(typeof doc === "string" ? doc : linked(doc));
    const { screens, pages: _, ...first } = doc, { board: _b, nodes: _n, inputs: _i, timelines: _t, madeFrom: _m, ...shared } = first;
    const all = new Map([first, ...screens.map((s) => ({ ...shared, ...s }))].map((d) => [d.board?.id, d]));
    const start = all.has(at) ? at : first.board.id, project = { all, at: start, trail: [] };
    this.#project = project;
    await this.#show(linked(all.get(start), all));
    if (this.#project === project) this.#arrived();
  }

  /** The id of the screen of a project being shown, or null. */
  get screen() { return this.#overs.at(-1)?.id ?? this.#project?.at ?? null; }
  /** The ids of the screens gone through to get here, first to last. */
  get trail() { const p = this.#project; return p ? [...p.trail.map((t) => t.id), ...(this.#overs.length ? [p.at, ...this.#overs.slice(0, -1).map((o) => o.id)] : [])] : []; }
  /** How wide and how tall what is shown is: less than the whole board when it scrolls. */
  get size() {
    const b = this.#scene?.doc.board;
    return b ? { width: b.width, height: this.#view?.height ?? b.height, top: this.#top } : null;
  }

  /**
   * Go to another screen of the project. `link` says how: { how: "slide", "push", "rise", "fade", "grow", "move" or "none", time },
   * and with `over` ("middle", "top", "bottom", "left" or "right") it is shown over this one, which waits as it is.
   */
  async open(id, link = {}) {
    const p = this.#project;
    if (!p?.all.has(id)) return false;
    if (id === this.screen) return false;
    if (Object.hasOwn(OVERS, link.over ?? "") && id !== p.at) return this.#raise(id, link);
    if (this.#overs.length) this.#lower(true, id !== p.at);
    if (id === p.at) return true;
    p.trail.push({ id: p.at, link });
    return this.#turn(id, link, false);
  }
  /** Go back the way you came. Returns false on the first screen. */
  async back() {
    if (this.#overs.length) return this.#lower();
    const last = this.#project?.trail.pop();
    if (!last) return false;
    return this.#turn(last.id, last.link.reverse === false ? { how: "none" } : last.link, true);
  }

  /** Show a screen over this one. */
  async #raise(id, link) {
    const p = this.#project, doc = p.all.get(id), side = link.over, last = this.#overs.at(-1), size = this.size, had = link.swap && last ? last.had : (last?.el ?? this).shadowRoot.activeElement ?? last?.el.#svg;
    if (link.swap && last) this.#lower(false, true);
    const box = document.createElement("div"), dim = document.createElement("div"), el = new this.constructor(), how = [...HOWS, "none"].includes(link.how) ? link.how : OVERS[side];
    box.className = `over ${side}`;
    dim.className = "dim";
    dim.style.opacity = Math.min(1, Math.max(0, num(link.dim, 0.45)));
    // As big on this screen as it was drawn.
    Object.assign(el.style, { width: `${Math.min(100, (num(doc.board.width) / size.width) * 100)}%`, aspectRatio: `${num(doc.board.width)} / ${num(doc.board.scroll) || num(doc.board.height)}` });
    if (this.hasAttribute("theme")) el.setAttribute("theme", this.getAttribute("theme"));
    for (const a of ["quiet", "buzz-out"]) if (this.hasAttribute(a)) el.setAttribute(a, this.getAttribute(a));
    el.#host = this; el.#own = id; el.#values = this.#values; el.speed = this.speed;
    for (const [k, v] of this.#inputs) el.#inputs.set(k, v);
    box.append(dim, el);
    const over = { id, link, box, el, dim, how, had };
    this.#overs.push(over);
    this.shadowRoot.append(box);
    if (link.stay !== true) dim.addEventListener("click", () => { if (this.#overs.at(-1) === over) this.back(); });
    for (const x of [this.#stage, ...this.#overs.slice(0, -1).map((o) => o.box)]) x.inert = true;
    try { await el.#show(linked(doc, p.all)); } catch (e) { this.#overs = this.#overs.filter((o) => o !== over); box.remove(); this.#settle(); throw e; }
    if (!this.#overs.includes(over)) return false;
    this.#glide(over, false);
    el.#svg.tabIndex = -1;
    this.#swapped = performance.now();
    if (had || performance.now() - this.#pressed < 1000) (el.#stops()[0] ?? el.#svg).focus({ preventScroll: true });
    this.#arrived();
    return true;
  }
  /** Take the front one away, or `all` of them. `quiet` when another screen is about to say it has arrived. */
  #lower(all = false, quiet = false) {
    this.#swapped = performance.now();
    const gone = this.#overs.splice(all ? 0 : -1);
    this.#settle();
    for (const o of gone) {
      const run = this.#glide(o, true), end = () => o.box.remove();
      o.box.inert = true;
      if (run) run.finished.then(end, end); else end();
    }
    if (!quiet) { if (gone[0]?.had?.isConnected) gone[0].had.focus({ preventScroll: true }); this.#arrived(); }
    return gone.length > 0;
  }
  #settle() {
    this.#stage.inert = this.#overs.length > 0;
    this.#overs.forEach((o, i) => { o.box.inert = i < this.#overs.length - 1; });
  }
  #still() { return this.#inputs.has("reduceMotion") ? !!this.#inputs.get("reduceMotion") : !!this.#motion?.matches; }
  #time(link) { return { duration: Math.min(3, Math.max(0.05, num(link.time, 0.3))) * (1000 / this.speed), easing: "cubic-bezier(0.22, 0.8, 0.2, 1)", fill: "both" }; }
  #glide({ el, dim, how, link }, leaving) {
    if (leaving && link.reverse === false) return null;
    if (how === "none" || !el.animate) return null;
    if (this.#still() || how === "move") how = "fade";
    const t = this.#time(link), away = { slide: "translateX(100%)", push: "translateX(100%)", right: "translateX(-100%)", rise: "translateY(100%)", down: "translateY(-100%)", grow: "scale(0.85)" }[how];
    const from = { ...(away && { transform: away }), ...((!away || how === "grow") && { opacity: 0 }) }, to = { ...(away && { transform: "none" }), ...((!away || how === "grow") && { opacity: 1 }) };
    const shade = { opacity: 0 }, full = { opacity: dim.style.opacity };
    dim.animate(leaving ? [full, shade] : [shade, full], t);
    return el.animate(leaving ? [to, from] : [from, to], t);
  }

  async #turn(id, link, back) {
    const p = this.#project, s = this.#stage, from = link.origin ?? [50, 50], still = this.#still(), was = this.#scene.doc, wasLive = this.#live, wasGroups = this.#groups;
    this.#ghost?.remove();
    const ghost = (this.#ghost = s.cloneNode(true)), asked = HOWS.includes(link.how ?? "slide") ? link.how ?? "slide" : "none", how = asked === "move" && still ? "fade" : asked;
    this.#morph = null;
    p.at = id;
    Object.assign(ghost.style, { position: "absolute", inset: 0, pointerEvents: "none" });
    ghost.setAttribute("aria-hidden", "true");
    ghost.inert = true;
    const typed = this.#form.querySelectorAll("input,textarea"); // a copy starts out empty
    ghost.querySelectorAll("input,textarea").forEach((el, i) => { el.value = typed[i].value; el.removeAttribute("name"); });
    s.after(ghost);
    try { await this.#show(linked(p.all.get(id), p.all)); } catch (e) { ghost.remove(); throw e; }
    if (this.#project !== p) { ghost.remove(); return false; }
    if (how === "none" || (still && how !== "fade") || !s.animate) ghost.remove();
    else if (how === "move") this.#carry(ghost, was, wasLive, wasGroups.length, this.#time(link).duration);
    else {
      // Coming in, the new screen lands on top of the old one. Going back, the old one leaves and shows it.
      const top = back ? ghost : s, under = back ? s : ghost;
      top.style.zIndex = 1; under.style.zIndex = 0;
      const away = { slide: { transform: "translateX(100%)" }, push: { transform: "translateX(100%)" }, rise: { transform: "translateY(100%)" }, fade: { opacity: 0 }, grow: { transform: "scale(0.25)", opacity: 0 } }[how];
      const here = how === "fade" ? { opacity: 1 } : how === "grow" ? { transform: "none", opacity: 1 } : { transform: "translate(0)" };
      const time = this.#time(link);
      if (how === "grow") top.style.transformOrigin = `${num(from[0], 50)}% ${num(from[1], 50)}%`;
      const runs = [top.animate(back ? [here, away] : [away, here], time)];
      const beside = { slide: { transform: "translateX(-30%)" }, push: { transform: "translateX(-100%)" } }[how];
      if (beside) runs.push(under.animate(back ? [beside, { transform: "translate(0)" }] : [{ transform: "translate(0)" }, beside], time));
      runs[0].finished.catch(() => {}).then(() => {
        ghost.remove();
        if (this.#ghost !== ghost) return;
        runs.forEach((r) => r.cancel());
        for (const k of ["zIndex", "transformOrigin"]) s.style[k] = "";
      });
    }
    this.#arrived();
    return true;
  }
  /** What both screens have goes from where it was to where it is now; the rest fades. */
  #carry(ghost, was, live, count, time) {
    const nodes = this.#scene.doc.nodes ?? [], before = was.nodes ?? [], names = new Map(namesOf(before).map((k, i) => [k, i])), drawn = ghost.querySelectorAll("[data-n]"), items = new Map();
    if (drawn.length === count) namesOf(nodes).forEach((k, i) => {
      const j = names.get(k), from = live[j], n = nodes[i];
      if (j === undefined || n.type === "group" || !from || from.opacity < UNSEEN || this.#live[i].opacity < UNSEEN) return;
      items.set(i, { from, look: before[j].look });
      drawn[j].setAttribute("opacity", 0);
      ghost.querySelectorAll(`[data-o="${j}"]`).forEach((x) => x.setAttribute("opacity", 0));
    });
    const s = this.#svg, old = ghost.querySelector("svg"), paper = [old.style.background, s.style.background], runs = [ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: time, fill: "both", easing: "ease-out" })];
    old.style.background = "none";
    if (paper[0] !== paper[1]) runs.push(s.animate([{ background: paper[0] || "transparent" }, { background: paper[1] || "transparent" }], { duration: time, easing: "ease-out" }));
    ghost.style.zIndex = 1;
    if (this.#fields.size) this.#form.animate([{ opacity: 0 }, { opacity: 1 }], { duration: time, easing: "ease-in" });
    this.#morph = { items, start: performance.now(), time, ghost };
    this.#draw();
    this.wake();
  }
  /** Draw what is on its way, `t` of the way there. */
  #carried(i, v, t) {
    const n = this.#node(i), item = this.#morph.items.get(i), g = this.#groups[i];
    if (!item) { g.setAttribute("opacity", num(v.opacity * t)); return null; }
    const { from, look: a } = item, b = n.look, now = { ...v }, look = { ...b };
    let turn = (v.rotation - from.rotation) % (2 * Math.PI);
    if (Math.abs(turn) > Math.PI) turn -= Math.sign(turn) * 2 * Math.PI;
    for (const k of ["x", "y", "scaleX", "scaleY", "opacity"]) now[k] = mix(from[k], v[k], t);
    now.rotation = from.rotation + turn * t;
    g.setAttribute("opacity", num(now.opacity));
    const drawn = n.type === "path" || n.type === "teqon" || b.icon; // an outline of its own is made bigger as it is
    if (drawn) { now.scaleX *= mix(num(a.width, 1) / (num(b.width) || 1), 1, t); now.scaleY *= mix(num(a.height, 1) / (num(b.height) || 1), 1, t); }
    else {
      for (const k of ["width", "height", "fontSize", "strokeWidth"]) if (a[k] !== undefined || b[k] !== undefined) look[k] = mix(num(a[k], k === "fontSize" ? 16 : 0), num(b[k], k === "fontSize" ? 16 : 0), t);
      if (a.corners || b.corners) { const four = (k) => cornersOf(k) ?? Array(4).fill(num(k.cornerRadius)), p = four(a), q = four(b); look.corners = p.map((c, j) => mix(c, q[j], t)); } else look.cornerRadius = mix(num(a.cornerRadius), num(b.cornerRadius), t);
    }
    const said = (a.text ?? "") === (b.text ?? "");
    if (!drawn || a.fill !== b.fill || a.stroke !== b.stroke) g.innerHTML = shapeSvg({ ...n, look }, this.#scene.doc, { fill: mixColor(from.fill, v.fill, t), stroke: mixColor(from.stroke, v.stroke, t), text: said ? mixColor(from.textColor, v.textColor, t) : mixColor([...v.textColor.slice(0, 3), 0.001], v.textColor, t) });
    return now;
  }
  #arrive() {
    const m = this.#morph;
    this.#morph = null;
    m.ghost.remove();
    for (const i of m.items.keys()) this.#groups[i].innerHTML = shapeSvg(this.#node(i), this.#scene.doc, this.#paint(i));
    for (const c of this.#counts) c.text = null;
    for (const w of this.#writers) w.shown = -1;
  }
  #arrived() {
    const p = this.#project, id = this.screen, b = p.all.get(id).board;
    this.dispatchEvent(new CustomEvent("screen", { detail: { id, name: b.name ?? "", ...this.size, first: !this.trail.length, over: this.#overs.length > 0 }, bubbles: true, composed: true }));
  }

  async #show(doc) {
    const id = ++this.#loadId;
    this.#source = doc?.tokens ? doc : null;
    if (this.#source) doc = themed(doc, this.theme);
    const json = typeof doc === "string" ? doc : JSON.stringify(doc);
    const teqli = await (engine ??= loadTeqli());
    if (id !== this.#loadId) return; // a newer document took over
    const scene = teqli.load(json);
    this.#scene?.free();
    this.#scene = scene;
    const { board, nodes = [], name } = scene.doc;
    loadFonts(scene.doc);
    const s = this.#svg;
    const high = num(board.scroll);
    this.#view = high > 0 && high < board.height ? { height: high } : null;
    this.#finger = null;
    s.setAttribute("viewBox", `0 0 ${num(board.width)} ${num(this.#view?.height ?? board.height)}`);
    s.setAttribute("aria-label", name || "Teqli design");
    s.style.background = color(board.background, "");
    this.#colored = nodes.map(changesColor);
    this.#parts = nodes.map(part);
    const focused = [...this.#fields.values()].find((f) => f.el === this.shadowRoot.activeElement)?.node.id;
    s.innerHTML = nodesSvg(
      scene.doc,
      (i) => ({ transform: liveTransform(scene.node(i)), opacity: num(scene.node(i).opacity), paint: this.#paint(i) }),
      (n) => `${partAttrs(this.#parts[nodes.indexOf(n)])}${n.drag ? ' data-grab=""' : ""}`,
    );
    this.#groups = [...s.querySelectorAll("[data-n]")];
    this.#clips = [...s.querySelectorAll("[data-c]")];
    this.#fades = [...s.querySelectorAll("[data-o]")];
    for (const [k, v] of this.#inputs) scene.setInput(k, v);
    this.#applyMotion();
    const grabs = nodes.some((n) => n.drag || n.scroll) && !this.#view;
    this.#stage.className = `stage${this.#view ? " tall" : grabs ? " grabs" : ""}`;
    this.#stage[grabs ? "addEventListener" : "removeEventListener"]("touchstart", this.#claim, { passive: false });
    this.#counts = nodes.flatMap((n, i) => (n.counts && typeof n.counts === "object" ? [{ i, text: null }] : []));
    // Words that write themselves in are drawn again only when one more letter or word shows.
    const writes = (n) => [...(n.tracks ?? []), ...(n.bind ?? [])].some((t) => t.property === "write");
    this.#writers = nodes.flatMap((n, i) => (n.look.text && writes(n) ? [{ i, units: writtenUnits(n.look.text, n.look.writeBy), shown: -1 }] : []));
    this.#dialogs = this.#parts.flatMap((p, i) => (p?.role === "dialog" ? [{ i, parts: this.#attached(i) }] : []));
    this.#open = this.#before = null;
    this.#makeFields();
    this.#place();
    this.#draw(true);
    for (const f of this.#fields.values()) if (f.node.id === focused) f.el.focus({ preventScroll: true });
    this.wake();
    this.dispatchEvent(new CustomEvent("load"));
  }

  /** "light" or "dark". Follows the device unless the `theme` attribute says which. */
  get theme() {
    const t = this.getAttribute("theme");
    return t === "light" || t === "dark" ? t : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  #applyTheme = () => { for (const o of this.#overs) if (this.hasAttribute("theme")) o.el.setAttribute("theme", this.getAttribute("theme")); if (this.#source) this.#show(this.#source).catch((e) => console.error("teqli-player:", e)); };

  /** Set an app input. Values set before the document loads are kept for it. */
  setInput(id, value) {
    this.#inputs.set(id, value);
    for (const o of this.#overs) o.el.setInput(id, value);
    const known = this.#scene?.setInput(id, value) ?? true;
    this.wake();
    return known;
  }

  /** An input's value now, whether the app or the design set it. Booleans are 0 or 1. */
  input(id) {
    return this.#scene?.input(id);
  }

  /** Play a timeline from its start. */
  play(timeline) {
    const ok = this.#scene?.play(timeline) ?? false;
    this.wake();
    return ok;
  }

  /** Stop a timeline and drop what it was doing. */
  stop(timeline) {
    const ok = this.#scene?.stop(timeline) ?? false;
    this.wake();
    return ok;
  }

  /** Carry on after something changed. The player sleeps once everything settles. */
  wake() {
    if (this.#raf || !this.#scene || !this.#visible || !this.isConnected) return;
    this.#last = 0;
    this.#raf = requestAnimationFrame(this.#frame);
  }

  #applyMotion = () => {
    if (!this.#inputs.has("reduceMotion")) this.#scene?.setInput("reduceMotion", !!this.#motion?.matches);
    this.wake();
  };

  #frame = (now) => {
    const dt = this.#last ? Math.min((now - this.#last) / 1000, 0.1) : 1 / 60;
    this.#last = now;
    const awake = this.#scene.step(dt * this.speed);
    this.#draw();
    this.#flush();
    this.#raf = (awake || this.#morph) && this.#visible ? requestAnimationFrame(this.#frame) : 0;
  };

  #draw(first = false) {
    const places = [], live = (this.#live = this.#groups.map((_, i) => this.#scene.node(i)));
    if (this.#morph && performance.now() - this.#morph.start >= this.#morph.time) this.#arrive();
    const gone = this.#morph ? (performance.now() - this.#morph.start) / this.#morph.time : 1, t = 1 - (1 - gone) ** 3;
    this.#groups.forEach((g, i) => {
      const v = live[i];
      g.setAttribute("opacity", num(v.opacity));
      g.setAttribute("transform", (places[i] = liveTransform((this.#morph && this.#carried(i, v, t)) || v)));
      if (this.#colored[i]) {
        const p = livePaint(v);
        g.style.setProperty("--f", p.fill);
        g.style.setProperty("--s", p.stroke);
        g.style.setProperty("--t", p.text);
      }
    });
    for (const c of this.#clips) c.setAttribute("transform", places[+c.dataset.c]);
    for (const f of this.#fades) f.setAttribute("opacity", num(live[+f.dataset.o].opacity));
    for (const c of this.#counts) {
      const { counts } = this.#node(c.i), text = countText(counts, this.#scene.input(counts.input));
      if (text === c.text) continue;
      this.#dress(c.i, (c.text = text));
      if (this.#parts[c.i]?.role && !this.#parts[c.i].a.label) this.#groups[c.i].setAttribute("aria-label", text);
    }
    for (const w of this.#writers) {
      const n = this.#node(w.i), v = Math.min(1, Math.max(0, num(live[w.i].write, 1))), shown = n.look.writeBy === "words" ? Math.floor(v * w.units + 1e-6) : Math.round(v * w.units);
      if (shown === w.shown) continue;
      w.shown = shown;
      this.#groups[w.i].innerHTML = shapeSvg(v < 1 ? { ...n, look: { ...n.look, written: v } } : n, this.#scene.doc, this.#paint(w.i));
    }
    this.#tell(first);
    for (const f of this.#fields.values()) this.#drawField(f);
  }
  #live = [];
  #writers = [];
  #node(i) { return this.#scene.doc.nodes[i]; }
  #paint(i) { return this.#colored[i] ? { fill: "var(--f)", stroke: "var(--s)", text: "var(--t)" } : undefined; }
  /** Draw node i again with other words. `color` is for those words only. */
  #dress(i, text, look, color) {
    const paint = this.#paint(i);
    this.#groups[i].innerHTML = shapeSvg(saying(this.#node(i), text, { ...look, ...(color && { textColor: color }) }), this.#scene.doc, paint && color ? { ...paint, text: color } : paint);
  }
  /** Node i and everything attached to it, however deep. */
  #attached(i) {
    const { nodes } = this.#scene.doc, at = new Map(nodes.map((n, j) => [n.id, j]));
    return new Set(nodes.flatMap((_, j) => {
      for (let k = j, d = 0; k !== undefined && d <= nodes.length; k = at.get(nodes[k].rig?.parent), d++) if (k === i) return [j];
      return [];
    }));
  }

  // ---- for screen readers and the keyboard

  /** Keep roles, focus and what is said in step with what shows. */
  #tell(first) {
    const live = this.#live, shown = (i) => live[i].opacity >= UNSEEN;
    const open = this.#dialogs.findLast((d) => shown(d.i)) ?? null, shut = this.#dialogs.filter((d) => !shown(d.i));
    const set = (i, name, v) => { const g = this.#groups[i]; if (v === null) g.hasAttribute(name) && g.removeAttribute(name); else if (g.getAttribute(name) !== String(v)) g.setAttribute(name, v); };
    const order = (i) => (this.#fields.size ? i + 1 : 0); // fields and drawings are in two lists: number them as one
    const away = (i) => this.#scene.hidden(i) || shut.some((d) => d.parts.has(i));
    this.#parts.forEach((p, i) => {
      if (!p) return set(i, "aria-hidden", shown(i) ? null : "true");
      if (!p.role) return;
      const gone = away(i) || (p.role === "dialog" && !shown(i));
      set(i, "aria-hidden", gone ? "true" : null);
      p.off = !!p.a.off && !!this.#scene.input(p.a.off);
      if (p.a.off) set(i, "aria-disabled", p.off ? "true" : null);
      if (p.focus) set(i, "tabindex", (p.can = !gone && !p.off && (!open || open.parts.has(i))) ? order(i) : -1);
      if (p.a.checked && CHECKED[p.role]) set(i, CHECKED[p.role], p.a.is === undefined ? !!this.#scene.input(p.a.checked) : this.#scene.input(p.a.checked) === +p.a.is);
      const from = p.a.value ?? (p.slides ? this.#node(i).drag.input : null);
      if (from) {
        const v = this.#scene.input(from) ?? 0, say = Object.hasOwn(p.a.says ?? {}, v) ? String(p.a.says[v]) : null;
        if (/^(progressbar|slider)$/.test(p.role)) { set(i, "aria-valuenow", Math.round(Math.min(1, Math.max(0, v)) * 100)); set(i, "aria-valuetext", say); }
        if (!first && v !== p.was && say && !gone) this.#say(say);
        p.was = v;
      }
      if (!first && !gone && shown(i) && !p.shown && (p.role === "alert" || p.role === "status")) this.#say(this.#groups[i].getAttribute("aria-label"), p.role === "alert");
      p.shown = !gone && shown(i);
    });
    for (const f of this.#fields.values()) {
      f.can = !away(f.i) && shown(f.i) && (!open || open.parts.has(f.i));
      const t = f.can ? order(f.i) : -1;
      if (f.el.tabIndex !== t) f.el.tabIndex = t;
    }
    if (open?.i !== this.#open?.i) this.#turnTo(open);
  }
  #say(text, now = false) {
    const el = this.shadowRoot.querySelectorAll(".say")[now ? 1 : 0];
    el.textContent = el.textContent === text ? `${text}\u00a0` : text; // the same words again are said again
  }
  /** A dialog opened or closed: take the focus into it, or back to where it was. */
  #turnTo(open) {
    const had = this.shadowRoot.activeElement, busy = had || performance.now() - this.#pressed < 1000;
    if (open && !this.#open) this.#before = had;
    this.#open = open;
    if (!busy) return;
    const back = open ? this.#stops()[0] ?? this.#groups[open.i] : this.#before;
    if (!open) this.#before = null;
    if (!back?.isConnected) return;
    if (open && !back.hasAttribute("tabindex")) back.setAttribute("tabindex", "-1");
    this.#kept = performance.now();
    back.focus({ preventScroll: true });
  }
  /** What Tab goes through, in order. */
  #stops() {
    const all = [...this.#parts.flatMap((p, i) => (p?.focus && p.can ? [[i, this.#groups[i]]] : [])), ...[...this.#fields.values()].flatMap((f) => (f.can && !f.el.disabled ? [[f.i, f.el]] : []))];
    return all.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }
  #indexOf(el) {
    for (const f of this.#fields.values()) if (f.el === el) return f.i;
    return this.#groups.indexOf(el);
  }
  #key(e) {
    if (e.key === "Escape" && this.#host) { e.stopPropagation(); const o = this.#host.#overs.at(-1); if (o?.el === this && o.link.stay !== true) this.#host.back(); return; }
    if (e.key === "Tab" && this.#open) {
      const all = this.#stops(), at = all.indexOf(this.shadowRoot.activeElement), next = at < 0 ? (e.shiftKey ? all.length - 1 : 0) : at + (e.shiftKey ? -1 : 1);
      e.preventDefault();
      return all.at(next % (all.length || 1))?.focus();
    }
    const i = this.#groups.indexOf(e.target), p = this.#parts[i];
    if (!p || p.off) return;
    if (p.press && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); this.#pressNode(i); }
    if (p.slides) this.#slide(i, e);
  }
  #pressNode(i) {
    const n = this.#scene.node(i);
    this.#press(n.x, n.y);
    this.#lift(n.x, n.y);
    this.#scene?.setPointer(n.x, n.y, false);
  }
  /** Arrow keys move a slider by one stop, or a twentieth. */
  #slide(i, e) {
    const { drag, id } = this.#node(i), was = this.#scene.input(drag.input), down = drag.axis === "y" ? 1 : -1;
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -down, ArrowDown: down, Home: -Infinity, End: Infinity }[e.key];
    if (!by || was === undefined) return;
    e.preventDefault();
    const gaps = num(drag.steps) >= 2 ? Math.floor(num(drag.steps)) - 1 : 20, keep = (v) => Math.min(1, Math.max(0, v));
    const to = num(drag.steps) >= 2 ? keep((Math.round(was * gaps) + by) / gaps) : keep(Math.round((was + by / gaps) * 1e6) / 1e6);
    if (to === was) return;
    this.#scene.setInput(drag.input, to);
    this.#send(id, "dropped");
    this.wake();
  }

  // ---- fields

  #makeFields() {
    const { nodes = [], inputs = [] } = this.#scene.doc, known = new Set(inputs.map((x) => x.id)), screen = this.#own || (this.#project?.at ?? ""), away = masks(nodes);
    this.#fields = new Map();
    this.#form.replaceChildren();
    nodes.forEach((node, i) => {
      if (!node.field || typeof node.field !== "object" || away.has(node.id)) return;
      const key = `${screen}\n${node.id}`, own = this.#attached(i);
      const f = { i, node, def: node.field, key, value: this.#values.get(key) ?? plainValue(node.field, node.field.value), wrong: false, focused: false, drawn: null, off: known.has(`${node.id}.off`), shows: node.field.kind === "password" && known.has(`${node.id}.shown`), shown: false };
      // What may lie on top of it: things that stop presses, and things you can't see through.
      f.over = nodes.flatMap((n, j) => (j > i && !own.has(j) && !away.has(n.id) && (n.stops || (n.type !== "group" && n.type !== "text" && (n.look.gradient || n.look.image || color(n.look.fill)))) ? [j] : []));
      f.cut = clippers(nodes, i);
      this.#fields.set(node.id, f);
    });
    const all = [...this.#fields.values()];
    all.forEach((f, at) => this.#makeControl(f, all[at + 1]));
  }

  #makeControl(f, next) {
    const { def, node } = f, k = node.look, kind = def.kind, long = kind === "long";
    const el = (f.el = document.createElement(long ? "textarea" : "input")), size = Math.max(1, num(k.fontSize, 16));
    // iPhones zoom in on fields with small text. Make the control bigger and show it smaller.
    const z = (f.zoom = Math.max(1, 16 / size));
    f.hint = String(def.hint ?? k.text ?? "");
    f.hintColor = faint(def, k);
    if (!long) el.type = { email: "email", password: "password", phone: "tel", search: "search", date: "date" }[kind] ?? "text";
    const off = def.autofill === false, fill = { email: "email", password: off ? "new-password" : "current-password", phone: "tel", code: "one-time-code", text: "on" }[kind ?? "text"];
    const attrs = {
      name: node.id, placeholder: f.hint, autocomplete: (off && kind !== "password") || !fill ? "off" : fill,
      inputmode: { number: "decimal", amount: "decimal", code: "numeric" }[kind], enterkeyhint: long ? null : kind === "search" ? "search" : next ? "next" : "done",
      autocapitalize: ["email", "password", "code"].includes(kind) ? "none" : null, spellcheck: ["text", "long", undefined].includes(kind) ? null : "false",
      maxlength: num(def.max) > 0 && !["number", "amount", "date"].includes(kind) ? Math.floor(num(def.max)) : null,
      "aria-label": String(def.label || f.hint || node.name || node.id), "aria-required": def.required ? "true" : null,
    };
    for (const [name, v] of Object.entries(attrs)) if (v != null) el.setAttribute(name, v);
    Object.assign(el.style, {
      width: `${num(k.width) * z}px`, height: `${num(k.height) * z}px`, fontFamily: fontStack(f.hint, family(k.font)), fontSize: `${size * z}px`, fontWeight: num(k.fontWeight, 400),
      letterSpacing: num(k.letterSpacing) ? `${num(k.letterSpacing) * z}px` : "normal", textAlign: oneOf(k.align, ["center", "left", "right"]), lineHeight: long ? num(k.lineHeight, 1.25) : "normal",
    });
    el.style.setProperty("--h", f.hintColor);
    // The browser's own bits, like the calendar button, go with the text and not with the page around it.
    el.style.colorScheme = rgb(color(k.textColor, DEFAULT_TEXT)).reduce((a, b) => a + b) > 1.5 ? "dark" : "light";
    el.style.setProperty("--t", color(k.textColor, DEFAULT_TEXT));
    this.#form.append(el);
    if (def.wrong) {
      const why = Object.assign(document.createElement("span"), { id: `why${f.i}`, hidden: true, textContent: String(def.wrong) });
      this.#form.append(why);
    }
    this.#fill(f, f.value);
    this.#tellField(f);
    const mine = (fn) => (e) => { if (this.#fields.get(node.id) === f) fn(e); };
    el.addEventListener("input", mine((e) => this.#typed(f, e)));
    el.addEventListener("focus", mine(() => this.#mark(f, { focused: true })));
    el.addEventListener("blur", mine(() => {
      if (this.shadowRoot.activeElement === el) return; // only the window lost it
      this.#mark(f, { focused: false, wrong: !fieldFits(def, f.value) });
    }));
    el.addEventListener("keydown", mine((e) => {
      if (e.key !== "Enter" || long || e.isComposing) return;
      e.preventDefault();
      this.#send(node.id, "done", f.value);
      if (this.shadowRoot.activeElement !== el) return; // the app has taken it somewhere
      if (next?.can) next.el.focus();
      else if (kind !== "search") el.blur();
    }));
  }

  #typed(f, e) {
    const { el, def } = f, plain = def.kind === "amount" || def.kind === "number";
    let raw = el.value, caret = plain ? el.selectionStart ?? raw.length : 0;
    // On many keyboards the decimal key is a comma.
    if (plain && e.data === "," && !f.value.includes(".")) raw = `${raw.slice(0, caret - 1)}.${raw.slice(caret)}`;
    const value = plainValue(def, raw), text = shownValue(def, value);
    if (text !== el.value && def.kind !== "date") {
      // The same digits stay to the left of the caret.
      let left = raw.slice(0, caret).replace(/[^\d.-]/g, "").length;
      el.value = text;
      caret = def.kind === "amount" && text ? String(def.currency ?? "").length : 0;
      while (left > 0 && caret < text.length) if (/[\d.-]/.test(text[caret++])) left--;
      if (plain) el.setSelectionRange(caret, caret);
    }
    if (value === f.value) return this.#fill(f, value, false);
    this.#keep(f, value);
    this.#send(f.node.id, "changed", value);
  }
  #keep(f, value) {
    f.value = value;
    this.#values.set(f.key, value);
    this.#fill(f, value, false);
    this.#mark(f, { wrong: f.wrong && !fieldFits(f.def, value) });
  }
  /** Show a value, and which way it runs. */
  #fill(f, value, put = true) {
    if (put) f.el.value = shownValue(f.def, value);
    f.el.dir = ["email", "number", "amount", "phone", "code", "date"].includes(f.def.kind) ? "ltr" : isRtl(value || f.hint) ? "rtl" : "ltr";
    f.el.classList.toggle("empty", !value);
  }
  #mark(f, { focused = f.focused, wrong = f.wrong }) {
    f.focused = focused;
    f.wrong = wrong;
    f.el.toggleAttribute("aria-invalid", false);
    if (wrong) f.el.setAttribute("aria-invalid", "true");
    if (wrong && f.def.wrong) f.el.setAttribute("aria-describedby", `why${f.i}`);
    else f.el.removeAttribute("aria-describedby");
    this.#tellField(f);
    this.wake();
  }
  #tellField(f) {
    for (const [k, v] of [["focused", f.focused], ["filled", f.value !== ""], ["wrong", f.wrong]]) this.#scene.setInput(`${f.node.id}.${k}`, v);
  }

  /** Put a control where its node is, or draw its words instead when something lies on top of it. */
  #drawField(f) {
    const { el, node, zoom: z } = f, v = this.#live[f.i], k = node.look, w = num(k.width), h = num(k.height);
    const off = f.off && this.#scene.input(`${node.id}.off`) === 1;
    if (el.disabled !== off) { if (off) el.blur(); el.disabled = off; }
    // A password shows what is typed while its `.shown` input is on.
    const shown = f.shows && this.#scene.input(`${node.id}.shown`) === 1;
    if (shown !== f.shown) { f.shown = shown; el.type = shown ? "text" : "password"; f.drawn = null; }
    const box = (j) => { const o = this.#live[j], l = this.#node(j).look, c = Math.abs(Math.cos(o.rotation)), s = Math.abs(Math.sin(o.rotation)), a = (Math.abs(o.scaleX) * num(l.width)) / 2, b = (Math.abs(o.scaleY) * num(l.height)) / 2; return [o.x - a * c - b * s, o.y - a * s - b * c, o.x + a * c + b * s, o.y + a * s + b * c]; };
    const gone = v.opacity < UNSEEN || !f.can && this.#scene.hidden(f.i), me = f.over.length && !gone ? box(f.i) : null;
    const covered = !!me && f.over.some((j) => {
      const o = this.#live[j], n = this.#node(j);
      if (o.opacity < UNSEEN) return false;
      const b = box(j);
      if (n.stops) return b[0] < me[2] && b[2] > me[0] && b[1] < me[3] && b[3] > me[1];
      return o.opacity * (n.look.gradient || n.look.image ? 1 : o.fill[3]) > 0.9 && b[0] <= me[0] && b[1] <= me[1] && b[2] >= me[2] && b[3] >= me[3];
    });
    // A date field can't show a hint of its own.
    const hint = !f.value && f.def.kind === "date" && !f.focused, drawn = covered || hint ? `${covered}\n${f.value}` : "";
    if (drawn !== f.drawn) {
      f.drawn = drawn;
      if (drawn) this.#drawWords(f);
      else this.#dress(f.i, "");
    }
    const set = (name, to) => { if (f[`_${name}`] !== to) el.style[name] = f[`_${name}`] = to; };
    set("visibility", gone || covered ? "hidden" : "visible");
    if (gone || covered) return;
    set("opacity", String(num(v.opacity)));
    set("transform", `translate(${num(v.x)}px,${num(v.y)}px) rotate(${num(v.rotation)}rad) scale(${num(v.scaleX / z)},${num(v.scaleY / z)}) translate(-50%,-50%)`);
    if (this.#colored[f.i]) { const t = rgba(v.textColor); if (t !== f.color) el.style.setProperty("--t", (f.color = t)); }
    // Frames cut it as they cut the drawing. By their boxes: round corners are for the drawing only.
    let cut = [-w / 2, -h / 2, w / 2, h / 2];
    for (const j of f.cut) {
      const b = box(j), c = Math.cos(-v.rotation), s = Math.sin(-v.rotation), xs = [], ys = [];
      for (const [x, y] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) { xs.push(((x - v.x) * c - (y - v.y) * s) / (v.scaleX || 1)); ys.push(((x - v.x) * s + (y - v.y) * c) / (v.scaleY || 1)); }
      cut = [Math.max(cut[0], Math.min(...xs)), Math.max(cut[1], Math.min(...ys)), Math.min(cut[2], Math.max(...xs)), Math.min(cut[3], Math.max(...ys))];
    }
    const inset = [cut[1] + h / 2, w / 2 - cut[2], h / 2 - cut[3], cut[0] + w / 2].map((x) => num(x * z));
    set("clipPath", inset.some((x) => x > 0.01) ? `inset(${inset.map((x) => `${x}px`).join(" ")})` : "none");
  }
  #drawWords(f) {
    const { node, def, value } = f, k = node.look, size = num(k.fontSize, 16), hint = value ? undefined : f.hintColor;
    if (!value) return this.#dress(f.i, f.hint, f.hint === k.text ? { lines: k.lines } : {}, hint);
    const pen = (this.#pen ??= document.createElement("canvas").getContext("2d"));
    pen.font = `${num(k.fontWeight, 400)} ${size}px ${fontStack(value, family(k.font))}`;
    const room = (t) => pen.measureText(t).width <= num(k.width), text = def.kind === "password" && !f.shown ? "\u2022".repeat(value.length) : shownValue(def, value);
    const fitting = (t) => { const c = [...t]; while (c.length > 1 && !room(c.join(""))) c.pop(); return c.join(""); };
    if (def.kind !== "long") return this.#dress(f.i, fitting(text));
    const lines = [];
    for (const row of text.split("\n")) {
      let line = "";
      for (const word of row.split(/(?<=\s)/)) { if (line && !room((line + word).trimEnd())) { lines.push(line); line = ""; } line += word; }
      lines.push(line);
    }
    const gap = size * num(k.lineHeight, 1.25), fits = lines.slice(0, Math.max(1, Math.floor(num(k.height) / gap))).map(fitting);
    this.#dress(f.i, fits.join("\n"));
    this.#groups[f.i].innerHTML = `<g transform="translate(0 ${num((fits.length * gap - num(k.height)) / 2)})">${this.#groups[f.i].innerHTML}</g>`;
  }
  #pen;

  /** What was typed into a field, or undefined if there is no such field on this screen or one before it. */
  value(id) {
    return this.values()[id];
  }
  /** Put text into a field. Returns false if this screen has no such field. */
  setValue(id, value) {
    const f = this.#fields.get(id);
    if (!f) return false;
    const plain = plainValue(f.def, value);
    this.#fill(f, plain);
    this.#keep(f, plain);
    return true;
  }
  /** What every field holds, by node id: this screen's, and those of screens already filled in. */
  values() {
    const all = {};
    for (const [key, v] of this.#values) all[key.slice(key.indexOf("\n") + 1)] = v;
    for (const [id, f] of this.#fields) all[id] = f.value;
    return all;
  }
  /** Check every field that shows. Marks the wrong ones, goes to the first of them, and returns whether all are fine. */
  check() {
    let first = null;
    for (const f of this.#fields.values()) {
      const skip = f.el.disabled || this.#scene.node(f.i).opacity < UNSEEN, wrong = !skip && !fieldFits(f.def, f.value);
      this.#mark(f, { wrong });
      if (wrong) first ??= f;
    }
    if (first) { this.#kept = performance.now(); first.el.focus(); }
    return !first;
  }

  /** Keep the controls on the drawing, whatever size it's shown at. */
  #place() {
    const b = this.#scene?.doc.board, W = this.#stage.clientWidth, H = this.#stage.clientHeight;
    if (!b || !this.#fields.size) return;
    const high = this.#view?.height ?? b.height, s = Math.min(W / b.width, H / high);
    this.#form.style.transform = `translate(${num((W - b.width * s) / 2)}px,${num((H - high * s) / 2)}px) scale(${+s.toFixed(6)})`;
  }
  /** How far the screen has scrolled. */
  get #top() { return this.#scene?.scrolled() ?? 0; }
  /** Board pixels for one pixel on screen. */
  #perPixel() { return (this.#view?.height ?? this.#scene?.doc.board.height ?? 1) / (this.#svg.clientHeight || 1); }
  /** Bring node i into view on a tall screen. */
  #reveal(i) {
    if (!this.#view || i < 0 || !this.#scene) return;
    const { y } = this.#scene.node(i), half = num(this.#node(i).look.height) / 2 + 16, height = this.#view.height, top = this.#top;
    // Where it is drawn has the scroll in it already.
    const by = y - half < 0 ? y - half : y + half > height ? y + half - height : 0;
    if (by) { this.#scene.setInput("screen.scroll", top + by); this.wake(); }
  }

  /** The finger that is dragging something. Others are ignored until it lifts. */
  #finger = null;
  #other(e) { return this.#finger !== null && (this.#scene?.dragged ?? -1) >= 0 && e.pointerId !== this.#finger; }
  /** The page keeps its scrolling, except when the finger has something. */
  #claim = (e) => { if ((this.#scene?.dragged ?? -1) >= 0 || this.#finger !== null) e.preventDefault(); };

  #board(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(this.#svg.getScreenCTM().inverse());
    return [p.x, p.y];
  }

  #point(e, present) {
    this.#scene?.setPointer(...this.#board(e), present);
    this.wake();
  }

  #press(x, y) {
    if (this.#ghost?.isConnected) return; // a screen is still arriving: what's under the finger isn't where it will be
    if (!this.#scene) return;
    this.#pressed = performance.now();
    this.#flush(this.#scene.pointerDown(x, y));
    this.wake();
  }
  #lift(x, y) {
    if (!this.#scene) return;
    this.#flush(this.#scene.pointerUp(x, y));
    this.wake();
  }

  #flush(events = this.#scene.events()) {
    let gone = false;
    for (const ev of events) {
      const cut = ev.lastIndexOf(":"), from = ev.slice(0, cut);
      if (from === "teqli-buzz" || from === "teqli-sound") {
        // `quiet` on the player keeps it still and silent, whatever the design says.
        // With `buzz-out`, the page that holds the player buzzes instead (a web view can't), told by a `teqli-buzz` event.
        const kind = ev.slice(cut + 1), out = from === "teqli-buzz" && this.hasAttribute("buzz-out");
        if (out) this.dispatchEvent(new CustomEvent("teqli-buzz", { detail: { kind, pattern: BUZZES[kind] ?? [] }, bubbles: true, composed: true }));
        else if (!this.hasAttribute("quiet")) from === "teqli-buzz" ? navigator.vibrate?.(BUZZES[kind] ?? 0) : sound(kind);
        continue;
      }
      if (ev.slice(cut + 1) === LINK) {
        // Two links under one press: the one in front is the one that was meant.
        if (!gone) this.#follow(ev.slice(0, cut));
        gone = true;
        continue;
      }
      this.#send(ev.slice(0, cut), ev.slice(cut + 1));
    }
  }
  #send(node, event, value) {
    this.dispatchEvent(new CustomEvent("teqli", { detail: { node, event, ...(value !== undefined && { value }) }, bubbles: true, composed: true }));
  }

  #follow(id) {
    const { board, nodes } = this.#scene.doc, node = nodes.find((n) => n.id === id), link = node?.link;
    const failed = (e) => console.error("teqli-player:", e);
    if (link?.check && !this.check()) return;
    const at = this.#host ?? this; // a screen over another one asks the player that holds it
    if (link?.back) at.back().catch(failed);
    else if (link?.to) at.open(link.to, { ...link, origin: [(node.look.x / board.width) * 100, ((node.look.y - this.#top) / (this.#view?.height ?? board.height)) * 100] }).catch(failed);
  }
}

if (typeof customElements !== "undefined" && !customElements.get("teqli-player")) {
  customElements.define("teqli-player", TeqliPlayer);
}
