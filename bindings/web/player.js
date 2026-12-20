// <teqli-player src="button.teq.json">: draws a .teq v0 document as SVG and
// runs it live. MIT OR Apache-2.0.
//
//   const el = document.querySelector("teqli-player");
//   el.setInput("confirmed", true);
//   el.play("intro");
//   el.addEventListener("teqli", (e) => console.log(e.detail.node, e.detail.event));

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

/** One outline element for a node, around (ox, oy): the shape that is filled, stroked or clipped to. */
export function outlineSvg(node, attrs, ox = 0, oy = 0) {
  const k = node.look;
  const w = Math.max(0, num(k.width)), h = Math.max(0, num(k.height));
  if (node.type === "ellipse") return `<ellipse cx="${ox}" cy="${oy}" rx="${w / 2}" ry="${h / 2}" ${attrs}/>`;
  if (node.type === "path") return `<path d="${ox || oy ? shifted(pathData(k.path), ox, oy) : pathData(k.path)}"${k.evenOdd ? ' fill-rule="evenodd" clip-rule="evenodd"' : ""} ${attrs}/>`;
  if (node.type === "text") return textSvg(k, "#000", attrs);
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

// ---- text ----------------------------------------------------------------------

const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u{10800}-\u{10FFF}\u{1E900}-\u{1E95F}]/u;
/** Whether a line runs right to left: what its first letter says. */
export const isRtl = (t) => { const c = String(t).match(/\p{L}/u)?.[0]; return !!c && RTL.test(c); };
// An isolate keeps punctuation on the right side of such a line without moving the line.
const line = (t) => (isRtl(t) ? `\u2067${esc(t)}\u2069` : esc(t));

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

function textSvg(k, fill, attrs = "") {
  const w = num(k.width), size = Math.max(1, num(k.fontSize, 16)), gap = size * num(k.lineHeight, 1.25);
  const lines = Array.isArray(k.lines) && k.lines.length ? k.lines : String(k.text ?? "").split("\n");
  const side = oneOf(k.align, ["center", "left", "right"]);
  const x = side === "left" ? -w / 2 : side === "right" ? w / 2 : 0;
  const anchor = { left: "start", center: "middle", right: "end" }[side];
  const pen = color(k.textStroke, ""), width = num(k.textStrokeWidth, 1);
  const look = `font-family="${fontStack(k.text, family(k.font))}" font-size="${size}" font-weight="${num(k.fontWeight, 400)}" fill="${fill}"${num(k.letterSpacing) ? ` letter-spacing="${num(k.letterSpacing)}"` : ""}${pen && width > 0 ? ` stroke="${pen}" stroke-width="${num(width * 2)}" stroke-linejoin="round" paint-order="stroke"` : ""} ${attrs}`;
  const on = pathData(k.textPath) || curvePath(k)?.d;
  if (on) {
    const id = newId(), at = { left: "0%", center: "50%", right: "100%" }[pathData(k.textPath) ? side : "center"];
    return `<defs><path id="${id}" d="${on}"/></defs><text text-anchor="${pathData(k.textPath) ? anchor : "middle"}" ${look}><textPath href="#${id}" startOffset="${at}">${line(lines.join(" "))}</textPath></text>`;
  }
  const spans = lines
    .map((t, i) => `<tspan x="${x}" y="${num((i - (lines.length - 1) / 2) * gap + size * 0.35)}">${line(t)}</tspan>`)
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
  let out = "";
  if (["rect", "ellipse", "path", "frame"].includes(node.type)) {
    const g = k.gradient && typeof k.gradient === "object" ? gradientFill(node) : null;
    if (g) out += `<defs>${g.defs}</defs>${g.body}`;
    out += outlineSvg(node, `fill="${g ? g.paint : fill}"${pen}`);
  } else if (node.type === "image") {
    const url = assetUrl(doc, k.image);
    const id = newId();
    const r = imageBox(k, doc?.assets?.[k.image]);
    out += `<defs><clipPath id="${id}">${outlineSvg(node, "")}</clipPath></defs>`;
    if (url) out += `<g clip-path="url(#${id})"><image href="${url}" x="${num(r.x)}" y="${num(r.y)}" width="${num(r.width)}" height="${num(r.height)}" preserveAspectRatio="${r.how}"${k.flipX || k.flipY ? ` transform="scale(${k.flipX ? -1 : 1} ${k.flipY ? -1 : 1})"` : ""}/></g>`;
    else out += outlineSvg(node, `fill="#dfe4ea"`);
    if (pen) out += outlineSvg(node, `fill="none"${pen}`);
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
  return withEffects(k, out);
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
  const nodes = doc.nodes ?? [], hidden = masks(nodes);
  return nodes
    .map((n, i) => {
      const p = place(i), blend = blendStyle(n.look);
      let out = `<g data-n="${i}" transform="${p.transform}" opacity="${p.opacity}"${attrs(n)}>${hidden.has(n.id) ? "" : shapeSvg(n, doc, p.paint)}</g>`;
      for (const j of clippers(nodes, i).reverse()) {
        const id = newId();
        out = `<clipPath id="${id}">${outlineSvg(nodes[j], `data-c="${j}" transform="${place(j).transform}"`)}</clipPath><g clip-path="url(#${id})">${out}</g>`;
      }
      return blend ? `<g${blend}>${out}</g>` : out;
    })
    .join("");
}

/** How opaque a node is as designed, with everything it's attached to. */
function restOpacity(nodes, node) {
  let o = 1;
  for (let n = node, d = 0; n && d <= nodes.length; n = nodes.find((p) => p.id === n.rig?.parent), d++) o *= num(n.look.opacity, 1);
  return num(o);
}

const rgba = ([r, g, b, a]) => "#" + [r, g, b, a].map((v) => hex2(v * 255)).join("");
/** Live colours as the text shapeSvg wants. */
export const livePaint = (v) => ({ fill: rgba(v.fill), stroke: rgba(v.stroke), text: rgba(v.textColor) });

/**
 * The document with its tokens put in: `theme` is "light" or "dark". A token without a dark value stays as it is.
 * Files are saved with their light values already in place, so this only matters for dark.
 */
export function themed(doc, theme) {
  if (!Array.isArray(doc?.tokens) || theme !== "dark") return doc;
  const values = new Map(doc.tokens.map((t) => [t.id, t.dark ?? t.value]));
  const put = (to, from) => {
    if (!from) return to;
    const out = { ...to };
    for (const [k, id] of Object.entries(from)) if (values.has(id)) out[k] = values.get(id);
    return out;
  };
  return { ...doc, board: put(doc.board, doc.board?.tokens), nodes: (doc.nodes ?? []).map((n) => (n.tokens ? { ...n, look: put(n.look, n.tokens) } : n)) };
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
  const place = scene
    ? (i) => { const v = scene.node(i); return { transform: liveTransform(v), opacity: num(v.opacity), paint: livePaint(v) }; }
    : (i) => ({ transform: restTransform(nodes[i]), opacity: restOpacity(nodes, nodes[i]) });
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
/** A screen of a project with its links made pressable: the core runs them as a reaction that tells the player. */
const linked = (doc, all) => ({
  ...doc,
  nodes: (doc.nodes ?? []).map((n) => (n.link?.back || all.has(n.link?.to)
    ? { ...n, behavior: { ...n.behavior, rules: [...(n.behavior?.rules ?? []), { when: { press: true }, then: [{ emit: LINK }] }] } } : n)),
});

let engine;

const Base = typeof HTMLElement === "undefined" ? class {} : HTMLElement;

export class TeqliPlayer extends Base {
  static observedAttributes = ["src", "theme"];

  #scene = null;
  #groups = [];
  #clips = [];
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
  #view = null;
  #swipe = null;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>:host{display:block;position:relative;overflow:hidden}svg{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none}[tabindex]{cursor:pointer;outline:none}[tabindex]:focus-visible{outline:3px solid #7c5cff;outline-offset:3px}</style><svg></svg>`;
    this.#svg = root.querySelector("svg");
    const s = this.#svg;
    s.addEventListener("pointermove", (e) => (this.#swipe ? this.#drag(e) : this.#point(e, true)));
    s.addEventListener("pointerleave", (e) => this.#point(e, false));
    s.addEventListener("pointercancel", (e) => { this.#swipe = null; this.#point(e, false); });
    s.addEventListener("pointerup", (e) => {
      const swipe = this.#swipe;
      this.#swipe = null;
      if (swipe && !swipe.moved) this.#press(...this.#board(e));
      if (e.pointerType !== "mouse") this.#point(e, false);
    });
    // On a screen taller than it shows, a finger may be about to scroll: it only presses once it lifts.
    s.addEventListener("pointerdown", (e) => {
      if (this.#view && e.pointerType !== "mouse") { s.setPointerCapture(e.pointerId); this.#swipe = { y: e.clientY, top: this.#view.top, moved: false }; }
      else this.#press(...this.#board(e));
    });
    s.addEventListener("wheel", (e) => { if (this.#view && this.#scroll(this.#view.top + e.deltaY)) { e.preventDefault(); this.#point(e, true); } }, { passive: false });
    s.addEventListener("keydown", (e) => {
      const i = this.#groups.indexOf(e.target);
      if (i < 0 || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      const n = this.#scene.node(i);
      this.#press(n.x, n.y);
      this.#scene?.setPointer(n.x, n.y, false);
    });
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
    this.#applyMotion();
  }

  disconnectedCallback() {
    this.#motion.removeEventListener("change", this.#applyMotion);
    this.#dark.removeEventListener("change", this.#applyTheme);
    this.#seen.disconnect();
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
    if (typeof doc === "string" && /"(tokens|screens)"/.test(doc)) try { doc = JSON.parse(doc); } catch { /* the core says what is wrong */ }
    this.#ghost?.remove();
    this.#project = null;
    if (!Array.isArray(doc?.screens) || !doc.screens.length) return this.#show(doc);
    const { screens, pages: _, ...first } = doc, { board: _b, nodes: _n, inputs: _i, timelines: _t, madeFrom: _m, ...shared } = first;
    const all = new Map([first, ...screens.map((s) => ({ ...shared, ...s }))].map((d) => [d.board?.id, d]));
    const start = all.has(at) ? at : first.board.id, project = { all, at: start, trail: [] };
    this.#project = project;
    await this.#show(linked(all.get(start), all));
    if (this.#project === project) this.#arrived();
  }

  /** The id of the screen of a project being shown, or null. */
  get screen() { return this.#project?.at ?? null; }
  /** The ids of the screens gone through to get here, first to last. */
  get trail() { return this.#project?.trail.map((t) => t.id) ?? []; }
  /** How wide and how tall what is shown is: less than the whole board when it scrolls. */
  get size() {
    const b = this.#scene?.doc.board;
    return b ? { width: b.width, height: this.#view?.height ?? b.height, top: this.#view?.top ?? 0 } : null;
  }

  /** Go to another screen of the project. `link` says how: { how: "slide", "rise", "fade", "grow" or "none", time }. */
  async open(id, link = {}) {
    const p = this.#project;
    if (!p?.all.has(id) || id === p.at) return false;
    p.trail.push({ id: p.at, link });
    return this.#turn(id, link, false);
  }
  /** Go back the way you came. Returns false on the first screen. */
  async back() {
    const last = this.#project?.trail.pop();
    if (!last) return false;
    return this.#turn(last.id, last.link.reverse === false ? { how: "none" } : last.link, true);
  }

  async #turn(id, link, back) {
    const p = this.#project, s = this.#svg, from = link.origin ?? [50, 50], still = this.#inputs.has("reduceMotion") ? !!this.#inputs.get("reduceMotion") : !!this.#motion?.matches;
    this.#ghost?.remove();
    const ghost = (this.#ghost = s.cloneNode(true)), how = ["slide", "rise", "fade", "grow"].includes(link.how ?? "slide") ? link.how ?? "slide" : "none";
    p.at = id;
    Object.assign(ghost.style, { position: "absolute", inset: 0, pointerEvents: "none", background: s.style.background });
    ghost.setAttribute("aria-hidden", "true");
    s.after(ghost);
    try { await this.#show(linked(p.all.get(id), p.all)); } catch (e) { ghost.remove(); throw e; }
    if (this.#project !== p) { ghost.remove(); return false; }
    if (how === "none" || (still && how !== "fade") || !s.animate) ghost.remove();
    else {
      // Coming in, the new screen lands on top of the old one. Going back, the old one leaves and shows it.
      const top = back ? ghost : s, under = back ? s : ghost;
      top.style.zIndex = 1; under.style.zIndex = 0; s.style.position = "relative";
      const away = { slide: { transform: "translateX(100%)" }, rise: { transform: "translateY(100%)" }, fade: { opacity: 0 }, grow: { transform: "scale(0.25)", opacity: 0 } }[how];
      const here = how === "fade" ? { opacity: 1 } : how === "grow" ? { transform: "none", opacity: 1 } : { transform: "translate(0)" };
      const time = { duration: Math.min(3, Math.max(0.05, num(link.time, 0.3))) * (1000 / this.speed), easing: "cubic-bezier(0.22, 0.8, 0.2, 1)", fill: "both" };
      if (how === "grow") top.style.transformOrigin = `${num(from[0], 50)}% ${num(from[1], 50)}%`;
      const runs = [top.animate(back ? [here, away] : [away, here], time)];
      if (how === "slide") runs.push(under.animate(back ? [{ transform: "translateX(-30%)" }, { transform: "translate(0)" }] : [{ transform: "translate(0)" }, { transform: "translateX(-30%)" }], time));
      runs[0].finished.catch(() => {}).then(() => {
        ghost.remove();
        if (this.#ghost !== ghost) return;
        runs.forEach((r) => r.cancel());
        for (const k of ["zIndex", "position", "transformOrigin"]) s.style[k] = "";
      });
    }
    this.#arrived();
    return true;
  }
  #arrived() {
    const p = this.#project, b = p.all.get(p.at).board;
    this.dispatchEvent(new CustomEvent("screen", { detail: { id: p.at, name: b.name ?? "", ...this.size, first: !p.trail.length }, bubbles: true, composed: true }));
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
    const high = num(this.#project?.all.get(this.#project.at)?.board.scroll);
    this.#view = high > 0 && high < board.height ? { top: 0, height: high, most: board.height - high } : null;
    this.#swipe = null;
    s.setAttribute("viewBox", `0 0 ${num(board.width)} ${num(this.#view?.height ?? board.height)}`);
    s.setAttribute("aria-label", name || "Teqli design");
    s.style.background = color(board.background, "");
    this.#colored = nodes.map(changesColor);
    const live = { fill: "var(--f)", stroke: "var(--s)", text: "var(--t)" };
    s.innerHTML = nodesSvg(
      scene.doc,
      (i) => ({ transform: liveTransform(scene.node(i)), opacity: num(scene.node(i).opacity), paint: this.#colored[i] ? live : undefined }),
      (n) => (n.behavior?.rules?.some((r) => r.when?.press) ? ` tabindex="0" role="button" aria-label="${esc(n.look.text || n.name || n.id)}"` : ""),
    );
    this.#groups = [...s.querySelectorAll("[data-n]")];
    this.#clips = [...s.querySelectorAll("[data-c]")];
    for (const [k, v] of this.#inputs) scene.setInput(k, v);
    this.#applyMotion();
    this.#draw();
    this.wake();
    this.dispatchEvent(new CustomEvent("load"));
  }

  /** "light" or "dark". Follows the device unless the `theme` attribute says which. */
  get theme() {
    const t = this.getAttribute("theme");
    return t === "light" || t === "dark" ? t : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  #applyTheme = () => { if (this.#source) this.#show(this.#source).catch((e) => console.error("teqli-player:", e)); };

  /** Set an app input. Values set before the document loads are kept for it. */
  setInput(id, value) {
    this.#inputs.set(id, value);
    const known = this.#scene?.setInput(id, value) ?? true;
    this.wake();
    return known;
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
    this.#raf = awake && this.#visible ? requestAnimationFrame(this.#frame) : 0;
  };

  #draw() {
    const places = [];
    this.#groups.forEach((g, i) => {
      const v = this.#scene.node(i);
      g.setAttribute("transform", (places[i] = liveTransform(v)));
      g.setAttribute("opacity", num(v.opacity));
      if (this.#colored[i]) {
        const p = livePaint(v);
        g.style.setProperty("--f", p.fill);
        g.style.setProperty("--s", p.stroke);
        g.style.setProperty("--t", p.text);
      }
    });
    for (const c of this.#clips) c.setAttribute("transform", places[+c.dataset.c]);
  }

  /** Move what is seen of a tall screen. Returns false when it is already at that end. */
  #scroll(to) {
    const v = this.#view, top = Math.min(v.most, Math.max(0, to));
    if (top === v.top) return false;
    v.top = top;
    this.#svg.setAttribute("viewBox", `0 ${num(top)} ${num(this.#scene.doc.board.width)} ${num(v.height)}`);
    return true;
  }
  #drag(e) {
    const by = this.#swipe.y - e.clientY;
    if (!this.#swipe.moved && Math.abs(by) < 8) return;
    this.#swipe.moved = true;
    this.#scroll(this.#swipe.top + (by * this.#view.height) / (this.#svg.clientHeight || 1));
  }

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
    this.#flush(this.#scene.pointerDown(x, y));
    this.wake();
  }

  #flush(events = this.#scene.events()) {
    let gone = false;
    for (const ev of events) {
      const cut = ev.lastIndexOf(":");
      if (this.#project && ev.slice(cut + 1) === LINK) {
        // Two links under one press: the one in front is the one that was meant.
        if (!gone) this.#follow(ev.slice(0, cut));
        gone = true;
        continue;
      }
      this.dispatchEvent(new CustomEvent("teqli", { detail: { node: ev.slice(0, cut), event: ev.slice(cut + 1) }, bubbles: true, composed: true }));
    }
  }

  #follow(id) {
    const { board, nodes } = this.#scene.doc, node = nodes.find((n) => n.id === id), link = node?.link;
    const failed = (e) => console.error("teqli-player:", e);
    if (link?.back) this.back().catch(failed);
    else if (link?.to) this.open(link.to, { ...link, origin: [(node.look.x / board.width) * 100, ((node.look.y - (this.#view?.top ?? 0)) / (this.#view?.height ?? board.height)) * 100] }).catch(failed);
  }
}

if (typeof customElements !== "undefined" && !customElements.get("teqli-player")) {
  customElements.define("teqli-player", TeqliPlayer);
}
