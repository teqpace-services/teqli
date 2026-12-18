// <teqli-player src="button.teq.json">: draws a .teq v0 document as SVG and
// runs it live. MIT OR Apache-2.0.
//
//   const el = document.querySelector("teqli-player");
//   el.setInput("confirmed", true);
//   el.addEventListener("teqli", (e) => console.log(e.detail.node, e.detail.event));

import { loadTeqli } from "./teqli.js";

const FONT = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

// Documents can come from anywhere, so nothing from one reaches the markup
// without passing through one of these.
const num = (v, fallback = 0) => (Number.isFinite(+v) ? +(+v).toFixed(4) : fallback);
const color = (v, fallback) => (typeof v === "string" && /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ? v : fallback);
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** SVG markup for one node, drawn around (0, 0). */
export function shapeSvg(node) {
  const k = node.look;
  const w = Math.max(0, num(k.width)), h = Math.max(0, num(k.height));
  const isText = node.type === "text";
  const fill = isText ? "none" : color(k.fill, "none");
  const stroke = color(k.stroke);
  const paint = `fill="${fill}"${stroke && num(k.strokeWidth) > 0 ? ` stroke="${stroke}" stroke-width="${num(k.strokeWidth)}"` : ""}`;
  let out = "";
  if (node.type === "ellipse") {
    out += `<ellipse rx="${w / 2}" ry="${h / 2}" ${paint}/>`;
  } else if (node.type === "rect") {
    const r = Math.min(Math.max(0, num(k.cornerRadius)), w / 2, h / 2);
    out += `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${r}" ${paint}/>`;
  }
  if (k.text) {
    const size = Math.max(1, num(k.fontSize, 16));
    const lines = String(k.text).split("\n");
    const tspans = lines
      .map((t, i) => `<tspan x="0" y="${num((i - (lines.length - 1) / 2) * size * 1.25 + size * 0.35)}">${esc(t)}</tspan>`)
      .join("");
    out += `<text text-anchor="middle" font-family="${FONT}" font-size="${size}" font-weight="${num(k.fontWeight, 400)}" fill="${color(k.textColor, "#1d1b29")}">${tspans}</text>`;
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
  return `translate(${v.x} ${v.y}) rotate(${(v.rotation * 180) / Math.PI}) scale(${v.scaleX} ${v.scaleY})`;
}

/** The whole document as standalone SVG, as designed. */
export function documentSvg(doc) {
  const { width, height, background } = doc.board;
  const bg = color(background);
  const nodes = (doc.nodes ?? [])
    .map((n) => `<g transform="${restTransform(n)}" opacity="${num(n.look.opacity, 1)}">${shapeSvg(n)}</g>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${num(width)}" height="${num(height)}" viewBox="0 0 ${num(width)} ${num(height)}">${bg ? `<rect width="100%" height="100%" fill="${bg}"/>` : ""}${nodes}</svg>`;
}

let engine;

const Base = typeof HTMLElement === "undefined" ? class {} : HTMLElement;

export class TeqliPlayer extends Base {
  static observedAttributes = ["src"];

  #scene = null;
  #groups = [];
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
    const s = this.#svg;
    s.setAttribute("viewBox", `0 0 ${num(board.width)} ${num(board.height)}`);
    s.setAttribute("aria-label", name || "Teqli design");
    s.style.background = color(board.background, "");
    s.innerHTML = nodes
      .map((n) => {
        const pressable = n.behavior?.rules?.some((r) => r.when?.press);
        const a11y = pressable ? ` tabindex="0" role="button" aria-label="${esc(n.look.text || n.name || n.id)}"` : "";
        return `<g opacity="${num(n.look.opacity, 1)}"${a11y}>${shapeSvg(n)}</g>`;
      })
      .join("");
    this.#groups = [...s.children];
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
    this.#groups.forEach((g, i) => g.setAttribute("transform", liveTransform(this.#scene.node(i))));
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
