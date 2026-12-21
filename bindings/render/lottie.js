// Turns a design into a Lottie animation, by watching it run. MIT OR Apache-2.0.
// What a Lottie file can't do is lost: it plays one take, and no longer answers to a pointer or an input.
import { BLENDS, clippers, imageBox, livePaint, masks, outlineSvg, shapeSvg } from "../web/player.js";
import { keep, unwound } from "./frames.js";
import { zip } from "./zip.js";

const num = (v, or = 0) => (Number.isFinite(+v) && v !== null ? +v : or);
const r3 = (v) => +v.toFixed(3);
const still = (k) => ({ a: 0, k });
const rgb = (hex) => [1, 3, 5].map((i) => r3(parseInt(hex.slice(i, i + 2), 16) / 255));
const ONE = [1, 0, 0, 1, 0, 0];
const times = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const on = (m, x, y) => [r3(m[0] * x + m[2] * y + m[4]), r3(m[1] * x + m[3] * y + m[5])];
const matrix = (s) => { const v = s?.match(/matrix\(([^)]+)\)/)?.[1].trim().split(/[\s,]+/).map(Number); return v?.length === 6 ? v : ONE; };

/** Path data as Lottie outlines, one for each part. */
function outlines(d, m) {
  const out = [];
  let k = null, x = 0, y = 0;
  const go = (nx, ny, c1, c2) => {
    const p = on(m, nx, ny), from = k.v.at(-1);
    if (c1) { const a = on(m, ...c1), b = on(m, ...c2); k.o[k.o.length - 1] = [r3(a[0] - from[0]), r3(a[1] - from[1])]; k.i.push([r3(b[0] - p[0]), r3(b[1] - p[1])]); } else k.i.push([0, 0]);
    k.v.push(p); k.o.push([0, 0]);
    x = nx; y = ny;
  };
  for (const [, c, args] of d.matchAll(/([MLHVCQZ])([^MLHVCQZ]*)/gi)) {
    const a = (args.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    if (c === "M") {
      k = { i: [[0, 0]], o: [[0, 0]], v: [on(m, a[0], a[1])], c: false };
      out.push(k);
      x = a[0]; y = a[1];
      for (let i = 2; i + 1 < a.length; i += 2) go(a[i], a[i + 1]);
    } else if (!k) continue;
    else if (c === "L") for (let i = 0; i + 1 < a.length; i += 2) go(a[i], a[i + 1]);
    else if (c === "H") go(a[0], y);
    else if (c === "V") go(x, a[0]);
    else if (c === "C") for (let i = 0; i + 5 < a.length; i += 6) go(a[i + 4], a[i + 5], [a[i], a[i + 1]], [a[i + 2], a[i + 3]]);
    else if (c === "Q") for (let i = 0; i + 3 < a.length; i += 4) go(a[i + 2], a[i + 3], [x + (2 / 3) * (a[i] - x), y + (2 / 3) * (a[i + 1] - y)], [a[i + 2] + (2 / 3) * (a[i] - a[i + 2]), a[i + 3] + (2 / 3) * (a[i + 1] - a[i + 3])]);
    else if (c === "Z") {
      k.c = true;
      const n = k.v.length - 1;
      if (n && Math.hypot(k.v[n][0] - k.v[0][0], k.v[n][1] - k.v[0][1]) < 0.01) { k.i[0] = k.i[n]; k.v.pop(); k.i.pop(); k.o.pop(); }
    }
  }
  return out.filter((s) => s.v.length > 1);
}

/** Reads the renderer's plain SVG: groups, paths and gradients. */
function drawn(svg, shift) {
  const paths = [], paints = new Map(), stack = [{ m: shift, o: 1 }];
  let hidden = 0, paint = null;
  for (const [, shut, name, rest, self] of svg.matchAll(/<(\/?)([\w:]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g)) {
    const at = Object.fromEntries([...rest.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
    if (["mask", "clipPath", "filter", "pattern", "image"].includes(name)) { if (shut) hidden--; else if (!self) hidden++; continue; }
    if (hidden) continue;
    if (name === "linearGradient" || name === "radialGradient") { paint = shut ? null : { type: name[0] === "l" ? 1 : 2, at, stops: [] }; if (paint) paints.set(at.id, paint); }
    else if (name === "stop" && paint) paint.stops.push({ at: num(at.offset), color: at["stop-color"] ?? "#000000", o: num(at["stop-opacity"], 1) });
    else if (name === "g") { if (shut) stack.pop(); else if (!self) { const top = stack.at(-1); stack.push({ m: times(top.m, matrix(at.transform)), o: top.o * num(at.opacity, 1) }); } }
    else if (name === "path") { const top = stack.at(-1); paths.push({ at, m: times(top.m, matrix(at.transform)), o: top.o }); }
  }
  return { paths, paints };
}

const size = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
function gradient(g, m, opacity, rule) {
  const t = times(m, matrix(g.at.gradientTransform)), v = (k, or = 0) => num(g.at[k], or);
  const [s, e] = g.type === 1 ? [on(t, v("x1"), v("y1")), on(t, v("x2", 1), v("y2"))] : (() => { const c = on(t, v("cx"), v("cy")); return [c, [r3(c[0] + v("r", 1) * size(t)), c[1]]]; })();
  const see = g.stops.some((x) => x.o < 1) ? g.stops.flatMap((x) => [x.at, r3(x.o)]) : [];
  return { ty: "gf", nm: "Gradient", o: still(r3(opacity * 100)), r: rule, t: g.type, s: still(s), e: still(e), ...(g.type === 2 && { h: still(0), a: still(0) }), g: { p: g.stops.length, k: still([...g.stops.flatMap((x) => [x.at, ...rgb(x.color)]), ...see]) } };
}

/** One group for each path. `live` gives keys for a resting colour that changes. */
function shapesOf({ paths, paints }, live = () => null) {
  const out = [];
  for (const { at, m, o } of paths) {
    const it = outlines(at.d ?? "", m).map((k, i) => ({ ty: "sh", nm: `Outline ${i + 1}`, ks: still(k) }));
    if (!it.length) continue;
    const find = (v) => paints.get(v?.match(/url\(#([^)]+)\)/)?.[1]);
    const solid = (v) => live(v) ?? still([...rgb(v), 1]);
    const rule = at["fill-rule"] === "evenodd" ? 2 : 1, fill = at.fill ?? "#000000";
    if (at.stroke && at.stroke !== "none") {
      const g = find(at.stroke), dash = at["stroke-dasharray"]?.split(/[\s,]+/).map(Number).filter(Number.isFinite);
      it.push({ ty: "st", nm: "Line", c: solid(g ? g.stops[0].color : at.stroke), o: still(r3(num(at["stroke-opacity"], 1) * o * 100)), w: still(r3(num(at["stroke-width"], 1) * size(m))), lc: { round: 2, square: 3 }[at["stroke-linecap"]] ?? 1, lj: { round: 2, bevel: 3 }[at["stroke-linejoin"]] ?? 1, ml: 4,
        ...(dash?.length && { d: [...dash.map((v, i) => ({ n: i % 2 ? "g" : "d", nm: i % 2 ? "gap" : "dash", v: still(r3(v * size(m))) })), { n: "o", nm: "offset", v: still(0) }] }) });
    }
    if (fill !== "none") { const g = find(fill), see = num(at["fill-opacity"], 1) * o; it.push(g ? gradient(g, m, see, rule) : { ty: "fl", nm: "Fill", c: solid(fill), o: still(r3(see * 100)), r: rule }); }
    if (at["paint-order"]?.startsWith("stroke") && it.at(-1).ty !== "st") it.push(it.splice(it.findIndex((x) => x.ty === "st"), 1)[0]);
    it.push({ ty: "tr", p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100) });
    out.unshift({ ty: "gr", nm: "Shape", it });
  }
  return out;
}

const line = { i: { x: [1], y: [1] }, o: { x: [0], y: [0] } };
/** Sampled values as a property with as few keys as will do. */
function property(values, slack, flat = false) {
  const at = keep(values, slack);
  if (at.length < 2) return still(flat ? r3(values[0][0]) : values[0].map(r3));
  return { a: 1, k: at.map((i, j) => ({ t: i, s: values[i].map(r3), ...(j < at.length - 1 && line) })) };
}

/**
 * @param scene the design, loaded in the engine and not yet run
 * @param renderer from render.js, with the design's fonts added
 * @param options seconds and fps of the take; `timeline` to show only that one
 * @returns the animation, and what had to be left out
 */
export function toLottie(doc, scene, renderer, { seconds = 4, fps = 30, timeline } = {}) {
  const nodes = doc.nodes ?? [], W = doc.board.width, H = doc.board.height, total = Math.max(1, Math.round(seconds * fps)), lost = new Set();
  const takes = nodes.map(() => []);
  for (let i = 0, steps = 0; i <= total; i++) {
    if (timeline) scene.seek(timeline, i / fps);
    else { const until = Math.round((i / fps) * 120); if (until > steps) scene.advance(until - steps); steps = until; scene.events(); }
    nodes.forEach((_, n) => takes[n].push(scene.node(n)));
  }
  const hidden = masks(nodes), assets = [], layers = [];
  const read = (body) => drawn(renderer.outline(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}"><g transform="translate(${W} ${H})">${body}</g></svg>`), [1, 0, 0, 1, -W, -H]);
  const edge = (n) => outlineSvg(n, n.type === "text" ? "" : 'fill="#000000"');
  const place = (n, fade = true) => {
    const t = takes[n], slack = Math.max(W, H) / 8000;
    return { o: fade ? property(t.map((v) => [v.opacity * 100]), [0.5], true) : still(100), r: property(unwound(t.map((v) => (v.rotation * 180) / Math.PI)).map((v) => [v]), [0.1], true), p: property(t.map((v) => [v.x, v.y, 0]), [slack, slack, 1]), a: still([0, 0, 0]), s: property(t.map((v) => [v.scaleX * 100, v.scaleY * 100, 100]), [0.2, 0.2, 1]) };
  };
  const layer = (o) => { layers.push({ ddd: 0, ind: layers.length + 1, sr: 1, ao: 0, ip: 0, op: total, st: 0, bm: 0, ...o }); };
  const colour = (n, key) => {
    const t = takes[n].map((v) => v[key].slice(0, 3));
    return t.some((c) => c.some((v, i) => Math.abs(v - t[0][i]) > 0.004)) ? { a: 1, k: keep(t, [0.01, 0.01, 0.01]).map((i, j, all) => ({ t: i, s: [...t[i].map(r3), 1], ...(j < all.length - 1 && line) })) } : null;
  };

  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i], k = n.look;
    if (hidden.has(n.id) || n.type === "group" || takes[i].every((v) => v.opacity < 0.002)) continue;
    if (k.shadow || k.blur) lost.add("shadows and blur");
    if (k.adjust) lost.add("picture colours");
    if ([...(n.tracks ?? []), ...(n.bind ?? [])].some((t) => t.property === "write")) lost.add("words writing themselves in");
    if (k.icon?.layers?.some((l) => l.cut?.length)) lost.add("gaps in icons");
    const plain = { ...k, shadow: undefined, blur: undefined, adjust: undefined };
    if (k.gradient?.type === "angular") { lost.add("angular gradients"); plain.gradient = { ...k.gradient, type: "linear" }; }
    const windows = clippers(nodes, i), bm = Math.max(0, BLENDS.indexOf(k.blend));
    if (windows.length > 1) lost.add("a window inside a window");
    const put = (o) => {
      const w = windows.at(-1);
      if (w !== undefined) layer({ ty: 4, nm: `${nodes[w].name ?? nodes[w].id}, window`, td: 1, ks: place(w, false), shapes: shapesOf(read(edge(nodes[w]))) });
      layer({ nm: n.name ?? n.id, ks: place(i), bm, ...o, ...(w !== undefined && { tt: 1 }) });
    };
    const asset = n.type === "image" && doc.assets?.[k.image];
    const label = n.type === "image" ? { ...plain, image: undefined, stroke: k.stroke } : plain;
    if (n.type !== "image" || k.text || (k.stroke && k.strokeWidth)) {
      const rest = { fill: livePaint(takes[i][0]).fill, stroke: livePaint(takes[i][0]).stroke, textColor: livePaint(takes[i][0]).text };
      const body = n.type === "image" ? (k.stroke && k.strokeWidth ? outlineSvg(n, `fill="none" stroke="${k.stroke.slice(0, 7)}" stroke-width="${num(k.strokeWidth)}"`) : "") : shapeSvg({ ...n, look: label }, doc, { fill: rest.fill, stroke: rest.stroke, text: rest.textColor });
      const shapes = body && shapesOf(read(body), (c) => { for (const key of ["textColor", "fill", "stroke"]) if (rest[key].slice(0, 7).toLowerCase() === c.toLowerCase()) { const keys = colour(i, key); if (keys) return keys; } return null; });
      if (shapes?.length) put({ ty: 4, shapes });
    }
    if (asset) {
      const box = imageBox(k, asset), id = `image_${i}`;
      let { x, y, width, height } = box;
      const aw = num(asset.width, width), ah = num(asset.height, height);
      if (/meet|slice/.test(box.how)) { const s = (/slice/.test(box.how) ? Math.max : Math.min)(width / aw, height / ah); x += (width - aw * s) / 2; y += (height - ah * s) / 2; width = aw * s; height = ah * s; }
      const fx = k.flipX ? -1 : 1, fy = k.flipY ? -1 : 1, scaled = place(i), sx = (width / aw) * fx, sy = (height / ah) * fy;
      const grow = (v) => [r3(v[0] * sx), r3(v[1] * sy), 100];
      scaled.s = scaled.s.a ? { a: 1, k: scaled.s.k.map((q) => ({ ...q, s: grow(q.s) })) } : still(grow(scaled.s.k));
      const back = ([px, py]) => [r3(px / sx - x / (width / aw)), r3(py / sy - y / (height / ah))];
      scaled.a = still([...back([0, 0]), 0]);
      const cut = shapesOf(read(edge(n)))[0]?.it.find((s) => s.ty === "sh")?.ks.k;
      assets.push({ id, w: aw, h: ah, u: "", p: `data:${asset.type};base64,${asset.data}`, e: 1 });
      const bend = (v) => v.map(([a, b]) => [r3(a / sx), r3(b / sy)]);
      put({ ty: 2, refId: id, ks: scaled, ...(cut && { hasMask: true, masksProperties: [{ inv: false, mode: "a", pt: still({ c: true, v: cut.v.map(back), i: bend(cut.i), o: bend(cut.o) }), o: still(100), x: still(0), nm: "Edge" }] }) });
    }
  }
  if (/^#[0-9a-f]{6}/i.test(doc.board.background ?? "")) layer({ ty: 1, nm: "Background", ks: { o: still(100), r: still(0), p: still([W / 2, H / 2, 0]), a: still([W / 2, H / 2, 0]), s: still([100, 100, 100]) }, sw: W, sh: H, sc: doc.board.background.slice(0, 7) });
  return { animation: { v: "5.9.0", fr: fps, ip: 0, op: total, w: W, h: H, nm: doc.name ?? "Teqli", ddd: 0, assets, layers, markers: [] }, lost: [...lost] };
}

/** The same, packed as a .lottie file. */
export const dotLottie = (animation) => zip([
  { name: "manifest.json", bytes: new TextEncoder().encode(JSON.stringify({ version: "1.0", generator: "Teqli", animations: [{ id: "design", loop: true, autoplay: true }] })) },
  { name: "animations/design.json", bytes: new TextEncoder().encode(JSON.stringify(animation)) },
]);
