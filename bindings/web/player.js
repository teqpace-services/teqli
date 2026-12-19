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
  const r = Math.min(Math.max(0, num(k.cornerRadius)), w / 2, h / 2);
  return `<rect x="${ox - w / 2}" y="${oy - h / 2}" width="${w}" height="${h}" rx="${r}" ${attrs}/>`;
}
const shifted = (d, ox, oy) =>
  d.replace(/([MLC])([^MLCZ]*)/g, (_, c, args) => {
    let i = 0;
    return c + (args.match(/-?[\d.]+(?:[eE][-+]?\d+)?/g) ?? []).map((v) => num(+v + (i++ % 2 ? oy : ox))).join(" ");
  });

/** Where the whole picture goes, before its shape cuts it. `focus` says which part a crop keeps. */
function imageBox(k, asset) {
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

/**
 * SVG markup for one node, drawn around (0, 0). `doc` is needed for images.
 * `paint` replaces the node's own fill, stroke and text colours.
 */
export function shapeSvg(node, doc, paint) {
  const k = node.look;
  const w = Math.max(0, num(k.width)), h = Math.max(0, num(k.height));
  const fill = paint?.fill ?? color(k.fill, "none"), stroke = paint?.stroke ?? color(k.stroke, "none");
  const caps = ` stroke-linecap="${oneOf(k.cap, ["butt", "round", "square"])}" stroke-linejoin="${oneOf(k.join, ["miter", "round", "bevel"])}"`;
  const pen = stroke !== "none" && num(k.strokeWidth) > 0 ? ` stroke="${stroke}" stroke-width="${num(k.strokeWidth)}"${caps}` : "";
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
    const size = Math.max(1, num(k.fontSize, 16)), gap = size * num(k.lineHeight, 1.25);
    const lines = Array.isArray(k.lines) && k.lines.length ? k.lines : String(k.text).split("\n");
    const side = oneOf(k.align, ["center", "left", "right"]);
    const x = side === "left" ? -w / 2 : side === "right" ? w / 2 : 0;
    const anchor = { left: "start", center: "middle", right: "end" }[side];
    const spans = lines
      .map((t, i) => `<tspan x="${x}" y="${num((i - (lines.length - 1) / 2) * gap + size * 0.35)}">${esc(t)}</tspan>`)
      .join("");
    const own = family(k.font);
    out += `<text text-anchor="${anchor}" font-family="${fontStack(k.text, own)}" font-size="${size}" font-weight="${num(k.fontWeight, 400)}" fill="${paint?.text ?? color(k.textColor, DEFAULT_TEXT)}">${spans}</text>`;
  }
  return out;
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

/** Indexes of the frames that clip node i, outermost first. */
export function clippers(nodes, i) {
  const at = new Map(nodes.map((n, j) => [n.id, j])), out = [];
  for (let j = at.get(nodes[i].rig?.parent), d = 0; j !== undefined && d <= nodes.length; j = at.get(nodes[j].rig?.parent), d++) {
    if (nodes[j].clip) out.unshift(j);
  }
  return out;
}

/**
 * Markup for every node, with clipping. `place(i)` gives { transform, opacity, paint }.
 * Elements carry data-n (the node) and data-c (a clip that follows a node).
 */
function nodesSvg(doc, place, attrs = () => "") {
  const nodes = doc.nodes ?? [];
  return nodes
    .map((n, i) => {
      const p = place(i);
      let out = `<g data-n="${i}" transform="${p.transform}" opacity="${p.opacity}"${attrs(n)}>${shapeSvg(n, doc, p.paint)}</g>`;
      for (const j of clippers(nodes, i).reverse()) {
        const id = newId();
        out = `<clipPath id="${id}">${outlineSvg(nodes[j], `data-c="${j}" transform="${place(j).transform}"`)}</clipPath><g clip-path="url(#${id})">${out}</g>`;
      }
      return out;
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

let engine;

const Base = typeof HTMLElement === "undefined" ? class {} : HTMLElement;

export class TeqliPlayer extends Base {
  static observedAttributes = ["src"];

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
  #svg;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>:host{display:block}svg{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none}[tabindex]{cursor:pointer;outline:none}[tabindex]:focus-visible{outline:3px solid #7c5cff;outline-offset:3px}</style><svg></svg>`;
    this.#svg = root.querySelector("svg");
    const s = this.#svg;
    s.addEventListener("pointermove", (e) => this.#point(e, true));
    s.addEventListener("pointerleave", (e) => this.#point(e, false));
    s.addEventListener("pointercancel", (e) => this.#point(e, false));
    s.addEventListener("pointerup", (e) => e.pointerType !== "mouse" && this.#point(e, false));
    s.addEventListener("pointerdown", (e) => this.#press(...this.#board(e)));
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
    this.#seen = new IntersectionObserver(([e]) => {
      this.#visible = e.isIntersecting;
      this.wake();
    });
    this.#seen.observe(this);
    this.#applyMotion();
  }

  disconnectedCallback() {
    this.#motion.removeEventListener("change", this.#applyMotion);
    this.#seen.disconnect();
    cancelAnimationFrame(this.#raf);
    this.#raf = 0;
  }

  async attributeChangedCallback(name, _old, src) {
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

  /** Show a document (JSON text or an object). Throws with the core's reason if it's not valid. */
  async load(doc) {
    const id = ++this.#loadId;
    const json = typeof doc === "string" ? doc : JSON.stringify(doc);
    const teqli = await (engine ??= loadTeqli());
    if (id !== this.#loadId) return; // a newer document took over
    const scene = teqli.load(json);
    this.#scene?.free();
    this.#scene = scene;
    const { board, nodes = [], name } = scene.doc;
    loadFonts(scene.doc);
    const s = this.#svg;
    s.setAttribute("viewBox", `0 0 ${num(board.width)} ${num(board.height)}`);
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
    const awake = this.#scene.step(dt);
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

  #board(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(this.#svg.getScreenCTM().inverse());
    return [p.x, p.y];
  }

  #point(e, present) {
    this.#scene?.setPointer(...this.#board(e), present);
    this.wake();
  }

  #press(x, y) {
    if (!this.#scene) return;
    this.#flush(this.#scene.pointerDown(x, y));
    this.wake();
  }

  #flush(events = this.#scene.events()) {
    for (const ev of events) {
      const cut = ev.lastIndexOf(":");
      this.dispatchEvent(new CustomEvent("teqli", { detail: { node: ev.slice(0, cut), event: ev.slice(cut + 1) }, bubbles: true, composed: true }));
    }
  }
}

if (typeof customElements !== "undefined" && !customElements.get("teqli-player")) {
  customElements.define("teqli-player", TeqliPlayer);
}
