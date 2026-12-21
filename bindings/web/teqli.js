// Teqli web runtime: a thin wrapper over the core's WebAssembly
// exports. No generated glue: the .wasm exposes a plain C ABI.
// MIT OR Apache-2.0.

const OUT = ["x", "y", "scaleX", "scaleY", "rotation", "lookX", "lookY", "blink", "interest", "awake", "opacity"];

export async function loadTeqli(wasmUrl = new URL("./teqli.wasm", import.meta.url)) {
  const bytes = wasmUrl instanceof Uint8Array ? wasmUrl : await (await fetch(wasmUrl)).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return new Teqli(instance.exports);
}

export class Teqli {
  constructor(exports) {
    this.x = exports;
    this.enc = new TextEncoder();
    this.dec = new TextDecoder();
    this.stride = exports.teqli_output_stride();
  }

  withString(s, fn) {
    const bytes = this.enc.encode(s);
    const ptr = this.x.teqli_alloc(bytes.length);
    new Uint8Array(this.x.memory.buffer, ptr, bytes.length).set(bytes);
    try {
      return fn(ptr, bytes.length);
    } finally {
      this.x.teqli_free(ptr, bytes.length);
    }
  }

  read(ptr, len) {
    return this.dec.decode(new Uint8Array(this.x.memory.buffer, ptr, len).slice());
  }

  /** Load a .teq v0 document (JSON text). Throws with the core's reason if it can't. */
  load(json) {
    const h = this.withString(json, (p, n) => this.x.teqli_scene_load(p, n));
    if (!h) throw new Error(this.read(this.x.teqli_last_error_ptr(), this.x.teqli_last_error_len()));
    return new TeqliScene(this, h, JSON.parse(json));
  }
}

export class TeqliScene {
  constructor(t, handle, doc) {
    this.t = t;
    this.h = handle;
    this.doc = doc;
    this.count = t.x.teqli_scene_node_count(handle);
  }

  /** Advance by dt seconds. Returns false once everything has settled. */
  step(dt) {
    return this.t.x.teqli_scene_step(this.h, dt) !== 0;
  }

  setPointer(x, y, present = true) {
    this.t.x.teqli_scene_set_pointer(this.h, x, y, present ? 1 : 0);
  }

  /** A press at (x, y). Returns the events it caused, e.g. ["n_delete:delete"]. */
  pointerDown(x, y) {
    this.t.x.teqli_scene_pointer_down(this.h, x, y);
    return this.events();
  }

  /** The press ended at (x, y): lets go of what was dragged. Returns the events it caused. */
  pointerUp(x, y) {
    this.t.x.teqli_scene_pointer_up(this.h, x, y);
    return this.events();
  }

  /** The index of the node a press at (x, y) would pick up, or -1. */
  draggableAt(x, y) {
    return this.t.x.teqli_scene_draggable_at(this.h, x, y);
  }

  /** Scroll what is under (x, y) by a wheel's movement. Returns whether anything moved. */
  scrollBy(x, y, dx, dy) {
    return this.t.x.teqli_scene_scroll_by(this.h, x, y, dx, dy) !== 0;
  }

  /** How far a frame has scrolled, or the screen with no id. Undefined when it doesn't scroll. */
  scrolled(id = "") {
    const v = id ? this.t.withString(id, (p, n) => this.t.x.teqli_scene_scrolled(this.h, p, n)) : this.t.x.teqli_scene_scrolled(this.h, 0, 0);
    return Number.isNaN(v) ? undefined : v;
  }

  /** Whether a finger is scrolling something now. */
  get scrolling() {
    return this.t.x.teqli_scene_scrolling(this.h) !== 0;
  }

  /** The index of the node being dragged, or -1. */
  get dragged() {
    return this.t.x.teqli_scene_dragged(this.h);
  }

  /** Whether node i has faded out, so it can't be pressed. */
  hidden(i) {
    return this.t.x.teqli_scene_node_hidden(this.h, i) !== 0;
  }

  /** An input's value now (booleans as 0 or 1), or undefined if there is no such input. */
  input(id) {
    const v = this.t.withString(id, (p, n) => this.t.x.teqli_scene_get_input(this.h, p, n));
    return Number.isNaN(v) ? undefined : v;
  }

  /** Take the events waiting since the last call (rules can emit between presses). */
  events() {
    const events = [];
    for (;;) {
      const n = this.t.x.teqli_scene_next_event(this.h);
      if (!n) return events;
      events.push(this.t.read(this.t.x.teqli_text_ptr(this.h), n));
    }
  }

  setInput(id, value) {
    const v = typeof value === "boolean" ? (value ? 1 : 0) : value;
    return this.t.withString(id, (p, n) => this.t.x.teqli_scene_set_input(this.h, p, n, v)) !== 0;
  }

  /** Play a timeline from its start. Returns false for an unknown id. */
  play(id) {
    return this.t.withString(id, (p, n) => this.t.x.teqli_scene_play(this.h, p, n)) !== 0;
  }

  /** Stop a timeline and drop what it was doing. */
  stop(id) {
    return this.t.withString(id, (p, n) => this.t.x.teqli_scene_stop(this.h, p, n)) !== 0;
  }

  /** Hold a timeline at a moment, in seconds. */
  seek(id, seconds) {
    return this.t.withString(id, (p, n) => this.t.x.teqli_scene_seek(this.h, p, n, seconds)) !== 0;
  }

  /** Run exactly n fixed steps of 1/120 second. */
  advance(n) {
    this.t.x.teqli_scene_advance_steps(this.h, n);
  }

  nodeIndex(id) {
    return this.t.withString(id, (p, n) => this.t.x.teqli_scene_node_index(this.h, p, n));
  }

  /** The live values of node i: x, y, scaleX, scaleY, rotation, lookX, lookY, blink, interest, awake,
   *  opacity, fill, stroke, textColor as [r, g, b, a] from 0 to 1, and write: how much of the words show. */
  node(i) {
    const s = this.t.stride;
    const f = new Float32Array(this.t.x.memory.buffer, this.t.x.teqli_scene_output(this.h) + i * s * 4, s);
    const o = {};
    OUT.forEach((k, j) => (o[k] = f[j]));
    o.fill = [...f.subarray(11, 15)];
    o.stroke = [...f.subarray(15, 19)];
    o.textColor = [...f.subarray(19, 23)];
    o.write = s > 23 ? f[23] : 1;
    return o;
  }

  state(i) {
    const n = this.t.x.teqli_scene_node_state(this.h, i);
    return this.t.read(this.t.x.teqli_text_ptr(this.h), n);
  }

  personality(i) {
    const p = this.t.x.teqli_alloc(20);
    this.t.x.teqli_scene_get_personality(this.h, i, p);
    const f = Array.from(new Float32Array(this.t.x.memory.buffer, p, 5));
    this.t.x.teqli_free(p, 20);
    const [energy, curiosity, shyness, playfulness, calm] = f;
    return { energy, curiosity, shyness, playfulness, calm };
  }

  mood(i) {
    const p = this.t.x.teqli_alloc(12);
    this.t.x.teqli_scene_get_mood(this.h, i, p);
    const [excited, bored, tired] = new Float32Array(this.t.x.memory.buffer, p, 3);
    this.t.x.teqli_free(p, 12);
    return { excited, bored, tired };
  }

  setPersonality(i, { energy, curiosity, shyness, playfulness, calm }) {
    this.t.x.teqli_scene_set_personality(this.h, i, energy, curiosity, shyness, playfulness, calm);
  }

  setPreset(i, name) {
    return this.t.withString(name, (p, n) => this.t.x.teqli_scene_set_preset(this.h, i, p, n)) !== 0;
  }

  free() {
    this.t.x.teqli_scene_free(this.h);
    this.h = 0;
  }
}

/**
 * Drive a scene from requestAnimationFrame, sleeping when it settles.
 * Call `wake()` after changing the pointer or an input.
 */
export function runLoop(scene, draw) {
  let last = 0;
  let raf = 0;
  const stats = { frames: 0, stepMs: 0, asleep: false };
  const frame = (now) => {
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
    last = now;
    const t0 = performance.now();
    const awake = scene.step(dt);
    stats.stepMs = stats.stepMs * 0.9 + (performance.now() - t0) * 0.1;
    stats.frames++;
    draw(stats);
    if (awake) {
      raf = requestAnimationFrame(frame);
    } else {
      raf = 0;
      stats.asleep = true;
      draw(stats);
    }
  };
  const wake = () => {
    stats.asleep = false;
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };
  wake();
  return { wake, stats };
}

/** Map a pointer event to board pixels for a canvas showing a board of the given size. */
export function boardPoint(canvas, board, e) {
  const r = canvas.getBoundingClientRect();
  return [((e.clientX - r.left) / r.width) * board.width, ((e.clientY - r.top) / r.height) * board.height];
}

/** Size a canvas for crisp drawing; returns its 2D context scaled to board pixels. */
export function setupCanvas(canvas, board, onResize = () => {}) {
  const ctx = canvas.getContext("2d");
  const fit = () => {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(((w * board.height) / board.width) * dpr);
    ctx.setTransform(canvas.width / board.width, 0, 0, canvas.height / board.height, 0, 0);
  };
  fit();
  new ResizeObserver(() => {
    fit();
    onResize();
  }).observe(canvas);
  return ctx;
}
