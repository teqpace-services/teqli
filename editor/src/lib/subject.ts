// Cuts somebody or something out of a busy photo, here in the browser: nothing is sent anywhere and nothing is downloaded.
// It learns the colours of the subject and of what is behind it, finds the line between them that crosses the fewest
// soft places, and learns again. The person shows it what it got wrong with a few strokes.

export interface Small { width: number; height: number; px: Float32Array }
const NONE = 0, KEEP = 1, AWAY = 2;
/** How far a stroke reaches, of the longer side: to keep something, and to take something away. */
const REACH = [0, 0.16, 0.5];

/** The least that has to be cut to part a network: 1 for what stays with the start. `edges` are pairs with one strength both ways. */
export function part(n: number, start: Float32Array, end: Float32Array, from: Int32Array, to: Int32Array, strength: Float32Array, count = from.length): Uint8Array {
  const S = n, T = n + 1, m = count + n * 2, head = new Int32Array(n + 2).fill(-1), next = new Int32Array(m * 2), at = new Int32Array(m * 2), cap = new Float32Array(m * 2);
  let e = 0;
  const link = (a: number, b: number, c: number, d: number) => { at[e] = b; cap[e] = c; next[e] = head[a]; head[a] = e++; at[e] = a; cap[e] = d; next[e] = head[b]; head[b] = e++; };
  for (let i = 0; i < count; i++) link(from[i], to[i], strength[i], strength[i]);
  for (let i = 0; i < n; i++) { const d = Math.min(start[i], end[i]); if (start[i] > d) link(S, i, start[i] - d, 0); if (end[i] > d) link(i, T, end[i] - d, 0); }
  const level = new Int32Array(n + 2), turn = new Int32Array(n + 2), line = new Int32Array(n + 2), way = new Int32Array(n + 2);
  for (;;) {
    level.fill(-1); level[S] = 0; line[0] = S;
    for (let q = 0, end = 1; q < end; q++) { const a = line[q]; for (let i = head[a]; i >= 0; i = next[i]) if (cap[i] > 1e-5 && level[at[i]] < 0) { level[at[i]] = level[a] + 1; line[end++] = at[i]; } }
    if (level[T] < 0) break;
    turn.set(head);
    for (let deep = 0, a = S; ; ) {
      if (a === T) {
        let least = Infinity, cut = 0;
        for (let i = 0; i < deep; i++) if (cap[way[i]] < least) { least = cap[way[i]]; cut = i; }
        for (let i = 0; i < deep; i++) { cap[way[i]] -= least; cap[way[i] ^ 1] += least; }
        deep = cut; a = at[way[cut] ^ 1]; continue;
      }
      let i = turn[a];
      while (i >= 0 && !(cap[i] > 1e-5 && level[at[i]] === level[a] + 1)) i = next[i];
      turn[a] = i;
      if (i >= 0) { way[deep++] = i; a = at[i]; continue; }
      level[a] = -1;
      if (!deep) break;
      a = at[way[--deep] ^ 1];
    }
  }
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = level[i] >= 0 ? 1 : 0;
  return out;
}

// ---- colours ---------------------------------------------------------------------------------

/** Colours as the eye tells them apart, about 0 to 100. */
export function small(rgba: Uint8ClampedArray, width: number, height: number): Small {
  const px = new Float32Array(width * height * 3), lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  for (let i = 0; i < width * height; i++) {
    const r = lin(rgba[i * 4]), g = lin(rgba[i * 4 + 1]), b = lin(rgba[i * 4 + 2]);
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    px[i * 3] = 100 * (0.2105 * l + 0.7936 * m - 0.0041 * s); px[i * 3 + 1] = 200 * (1.978 * l - 2.4286 * m + 0.4506 * s); px[i * 3 + 2] = 200 * (0.0259 * l + 0.7828 * m - 0.8087 * s);
  }
  return { width, height, px };
}

const K = 6;
/** A few heaps of colour. Gives how unlikely a colour is. */
function heaps(px: Float32Array, weight: Float32Array): (o: number) => number {
  const n = weight.length, mean = new Float64Array(K * 3), share = new Float64Array(K), on = new Uint8Array(n);
  let all = 0; for (let i = 0; i < n; i++) all += weight[i];
  if (!all) return () => 50;
  // Begin far apart from each other.
  const far = new Float32Array(n).fill(Infinity); let first = 0, sum = 0; for (let i = 0; i < n; i++) { sum += weight[i]; if (sum >= all / 2) { first = i; break; } }
  for (let k = 0, i = first; k < K; k++) { for (let c = 0; c < 3; c++) mean[k * 3 + c] = px[i * 3 + c]; let best = -1; for (let j = 0; j < n; j++) { let d = 0; for (let c = 0; c < 3; c++) d += (px[j * 3 + c] - mean[k * 3 + c]) ** 2; if (d < far[j]) far[j] = d; const w = far[j] * weight[j]; if (w > best) { best = w; i = j; } } }
  for (let round = 0; round < 6; round++) {
    const s = new Float64Array(K * 3); share.fill(0);
    for (let i = 0; i < n; i++) { if (!weight[i]) continue; let b = 0, least = Infinity; for (let k = 0; k < K; k++) { const d = (px[i * 3] - mean[k * 3]) ** 2 + (px[i * 3 + 1] - mean[k * 3 + 1]) ** 2 + (px[i * 3 + 2] - mean[k * 3 + 2]) ** 2; if (d < least) { least = d; b = k; } } on[i] = b; share[b] += weight[i]; for (let c = 0; c < 3; c++) s[b * 3 + c] += px[i * 3 + c] * weight[i]; }
    for (let k = 0; k < K; k++) if (share[k]) for (let c = 0; c < 3; c++) mean[k * 3 + c] = s[k * 3 + c] / share[k];
  }
  // How each heap spreads, and the way it leans.
  const co = new Float64Array(K * 6);
  for (let i = 0; i < n; i++) if (weight[i]) { const k = on[i], a = px[i * 3] - mean[k * 3], b = px[i * 3 + 1] - mean[k * 3 + 1], c = px[i * 3 + 2] - mean[k * 3 + 2], w = weight[i]; co[k * 6] += a * a * w; co[k * 6 + 1] += a * b * w; co[k * 6 + 2] += a * c * w; co[k * 6 + 3] += b * b * w; co[k * 6 + 4] += b * c * w; co[k * 6 + 5] += c * c * w; }
  const inv = new Float64Array(K * 7);
  for (let k = 0; k < K; k++) {
    if (!share[k]) continue;
    const [a, b, c, d, e, f] = [0, 1, 2, 3, 4, 5].map((j) => co[k * 6 + j] / share[k] + (j === 0 || j === 3 || j === 5 ? 4 : 0)), det = a * (d * f - e * e) - b * (b * f - c * e) + c * (b * e - c * d);
    inv.set([(d * f - e * e) / det, (c * e - b * f) / det, (b * e - c * d) / det, (a * f - c * c) / det, (b * c - a * e) / det, (a * d - b * b) / det, Math.log(share[k] / all) - 0.5 * Math.log(det)], k * 7);
  }
  return (o) => {
    let sum = 0;
    for (let k = 0; k < K; k++) { if (!share[k]) continue; const a = px[o * 3] - mean[k * 3], b = px[o * 3 + 1] - mean[k * 3 + 1], c = px[o * 3 + 2] - mean[k * 3 + 2], q = k * 7; sum += Math.exp(inv[q + 6] - 0.5 * (a * a * inv[q] + 2 * a * b * inv[q + 1] + 2 * a * c * inv[q + 2] + b * b * inv[q + 3] + 2 * b * c * inv[q + 4] + c * c * inv[q + 5])); }
    return Math.min(60, -Math.log(sum + 1e-26));
  };
}

/** Little patches of one colour each, so the first rounds have few things to weigh. */
function patches({ width: w, height: h, px }: Small, size: number) {
  const nx = Math.max(1, Math.round(w / size)), ny = Math.max(1, Math.round(h / size)), n = nx * ny, at = new Int32Array(w * h), c = new Float64Array(n * 5), dist = new Float32Array(w * h);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const X = Math.min(w - 1, ((x + 0.5) * w / nx) | 0), Y = Math.min(h - 1, ((y + 0.5) * h / ny) | 0), o = (Y * w + X) * 3; c.set([X, Y, px[o], px[o + 1], px[o + 2]], (y * nx + x) * 5); }
  const near = (10 / size) ** 2;
  for (let round = 0; round < 5; round++) {
    dist.fill(Infinity);
    for (let k = 0; k < n; k++) {
      const X = c[k * 5], Y = c[k * 5 + 1], x1 = Math.min(w - 1, (X + size * 1.5) | 0), y1 = Math.min(h - 1, (Y + size * 1.5) | 0);
      for (let y = Math.max(0, (Y - size * 1.5) | 0); y <= y1; y++) for (let x = Math.max(0, (X - size * 1.5) | 0); x <= x1; x++) { const i = y * w + x, o = i * 3, d = (px[o] - c[k * 5 + 2]) ** 2 + (px[o + 1] - c[k * 5 + 3]) ** 2 + (px[o + 2] - c[k * 5 + 4]) ** 2 + near * ((x - X) ** 2 + (y - Y) ** 2); if (d < dist[i]) { dist[i] = d; at[i] = k; } }
    }
    const s = new Float64Array(n * 6);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const k = at[i] * 6, o = i * 3; s[k] += x; s[k + 1] += y; s[k + 2] += px[o]; s[k + 3] += px[o + 1]; s[k + 4] += px[o + 2]; s[k + 5]++; }
    for (let k = 0; k < n; k++) if (s[k * 6 + 5]) for (let j = 0; j < 5; j++) c[k * 5 + j] = s[k * 6 + j] / s[k * 6 + 5];
  }
  return { n, at };
}

// ---- the subject ------------------------------------------------------------------------------------

/** What was learnt once about a photo, so each stroke is quick. */
export class Subject {
  #p: { n: number; at: Int32Array }; #col: Float32Array; #size: Float32Array; #ex: Float32Array; #ey: Float32Array;
  #from: Int32Array; #to: Int32Array; #len: Float32Array; #soft: number;
  constructor(public s: Small) {
    const { width: w, height: h, px } = s, p = (this.#p = patches(s, Math.max(5, Math.round(Math.sqrt((w * h) / 2600))))), col = (this.#col = new Float32Array(p.n * 3)), size = (this.#size = new Float32Array(p.n));
    this.#ex = new Float32Array(p.n); this.#ey = new Float32Array(p.n);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const k = p.at[i]; size[k]++; this.#ex[k] += x / w; this.#ey[k] += y / h; for (let c = 0; c < 3; c++) col[k * 3 + c] += px[i * 3 + c]; }
    for (let k = 0; k < p.n; k++) if (size[k]) { this.#ex[k] /= size[k]; this.#ey[k] /= size[k]; for (let c = 0; c < 3; c++) col[k * 3 + c] /= size[k]; }
    const len = new Map<number, number>(); let sum = 0, many = 0;
    const meet = (i: number, j: number) => { let d = 0; for (let c = 0; c < 3; c++) d += (px[i * 3 + c] - px[j * 3 + c]) ** 2; sum += d; many++; const a = p.at[i], b = p.at[j]; if (a !== b) { const k = Math.min(a, b) * p.n + Math.max(a, b); len.set(k, (len.get(k) ?? 0) + 1); } };
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { if (x < w - 1) meet(i, i + 1); if (y < h - 1) meet(i, i + w); }
    this.#soft = 1 / (2 * (sum / Math.max(1, many)) + 1e-3);
    this.#from = Int32Array.from(len.keys(), (k) => Math.floor(k / p.n)); this.#to = Int32Array.from(len.keys(), (k) => k % p.n); this.#len = Float32Array.from(len.values());
  }
  /** 1 where the subject is. `strokes` is 1 where it was said to be, and 2 where it was said not to be.
      After a first go, `was` is that one and `fresh` the newest stroke. Keeping only adds, close by. Taking away only removes, and reaches further. */
  find(strokes?: Uint8Array, was?: Uint8Array, fresh?: Uint8Array): Uint8Array {
    const { width: w, height: h, px } = this.s, { n, at } = this.#p, said = new Uint8Array(n), votes = new Float32Array(n * 2), size = this.#size, col = this.#col;
    let kept = false, any = false;
    if (strokes) { for (let i = 0; i < strokes.length; i++) if (strokes[i]) { votes[at[i] * 2 + strokes[i] - 1]++; any = true; if (strokes[i] === KEEP) kept = true; } for (let k = 0; k < n; k++) if (votes[k * 2] || votes[k * 2 + 1]) said[k] = votes[k * 2] >= votes[k * 2 + 1] ? KEEP : AWAY; }
    // To begin with: the sides and the top are behind, the middle is the subject. People often go on past the bottom.
    let on = new Uint8Array(n);
    const lean = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const x = this.#ex[k] - 0.5, y = this.#ey[k] - 0.55, d = (x / 0.3) ** 2 + (y / 0.46) ** 2;
      on[k] = said[k] ? +(said[k] === KEEP) : +(d < 1); lean[k] = Math.max(-2, Math.min(3, (d - 1) * (kept ? 0.7 : 1.3)));
      if (!said[k] && (this.#ex[k] < 0.02 || this.#ex[k] > 0.98 || this.#ey[k] < 0.02)) said[k] = strokes && votes[k * 2] ? KEEP : any ? NONE : AWAY;
    }
    // How much each patch is held to what it was: little by the stroke, and fast far away.
    const hold = new Float32Array(n), away = new Uint8Array(n), kind = fresh?.find(Boolean) ?? NONE, far = REACH[kind] * Math.max(w, h);
    if (was && fresh) {
      const mine = new Float32Array(n), by: number[] = [];
      for (let i = 0; i < was.length; i++) { mine[at[i]] += was[i]; if (fresh[i] && !(i % 7)) by.push(i); }
      for (let k = 0; k < n; k++) { let d = Infinity; for (const i of by) d = Math.min(d, Math.hypot(this.#ex[k] * w - (i % w), this.#ey[k] * h - ((i / w) | 0))); on[k] = +(mine[k] > size[k] / 2); away[k] = +(d > far); hold[k] = d > far || on[k] === +(kind === KEEP) ? 1e4 : kind === KEEP ? 10 * (d / far) ** 2 : 3 * (d / far) ** 2; lean[k] = 0; if (said[k] && !votes[k * 2] && !votes[k * 2 + 1]) said[k] = NONE; }
    }
    const cost = (f: (o: number) => number, k: number) => f(k), S = new Float32Array(n), T = new Float32Array(n), link = new Float32Array(this.#from.length);
    for (let i = 0; i < link.length; i++) { let d = 0; for (let c = 0; c < 3; c++) d += (col[this.#from[i] * 3 + c] - col[this.#to[i] * 3 + c]) ** 2; link[i] = this.#len[i] * (1 + 26 * Math.exp(-d * this.#soft * 0.35)); }
    const on0 = on.slice(); let inside = heaps(col, size), outside = inside;
    for (let round = 0; round < 7; round++) {
      const a = new Float32Array(n), b = new Float32Array(n);
      for (let k = 0; k < n; k++) { const more = votes[k * 2] || votes[k * 2 + 1] ? 25 : 1; if (on[k]) a[k] = size[k] * more; else b[k] = size[k] * more; }
      inside = heaps(col, a); outside = heaps(col, b);
      for (let k = 0; k < n; k++) { const hard = said[k] ? 1e6 : 0, z = size[k]; S[k] = said[k] === KEEP ? hard : said[k] ? 0 : z * (cost(outside, k) + Math.max(0, -lean[k]) + (on0[k] ? hold[k] : 0)); T[k] = said[k] === AWAY ? hard : said[k] ? 0 : z * (cost(inside, k) + Math.max(0, lean[k]) + (on0[k] ? 0 : hold[k])); }
      const last = on;
      on = part(n, S, T, this.#from, this.#to, link) as typeof on;
      if (on.every((v, k) => v === last[k])) break;
    }
    // Then dot by dot, along the edge only.
    const out = new Uint8Array(w * h), near = new Uint8Array(w * h), R = 5;
    for (let i = 0; i < out.length; i++) out[i] = on[at[i]];
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if ((x < w - 1 && out[i] !== out[i + 1]) || (y < h - 1 && out[i] !== out[i + w]) || (strokes?.[i] && +(strokes[i] === KEEP) !== out[i])) for (let v = Math.max(0, y - R); v <= Math.min(h - 1, y + R); v++) near.fill(1, v * w + Math.max(0, x - R), v * w + Math.min(w - 1, x + R) + 1);
    const id = new Int32Array(w * h).fill(-1), dots: number[] = []; for (let i = 0; i < near.length; i++) if (near[i]) { id[i] = dots.length; dots.push(i); }
    const m = dots.length; if (!m) return was ?? out;
    const all = new Float32Array(m * 3); dots.forEach((i, j) => { all[j * 3] = px[i * 3]; all[j * 3 + 1] = px[i * 3 + 1]; all[j * 3 + 2] = px[i * 3 + 2]; });
    // The colours close by say more than those of the whole picture.
    const A = new Float32Array(m), B = new Float32Array(m), hard = (i: number) => strokes?.[i] ?? 0; dots.forEach((i, j) => { if (out[i]) A[j] = 1; else B[j] = 1; });
    const f = heaps(all, A), g = heaps(all, B), s2 = new Float32Array(m), t2 = new Float32Array(m), F = new Int32Array(m * 4), G = new Int32Array(m * 4), C = new Float32Array(m * 4); let e = 0;
    const edge = (i: number, j: number, far: number, me: number) => { let d = 0; for (let c = 0; c < 3; c++) d += (px[i * 3 + c] - px[j * 3 + c]) ** 2; const v = (30 * Math.exp(-d * this.#soft) + 1.5) / far; if (id[j] >= 0) { F[e] = me; G[e] = id[j]; C[e++] = v; } else if (out[j]) s2[me] += v * 2; else t2[me] += v * 2; };
    dots.forEach((i, j) => {
      const x = i % w, y = (i / w) | 0;
      if (hard(i)) { if (hard(i) === KEEP) s2[j] += 1e5; else t2[j] += 1e5; } else { s2[j] += Math.min(14, g(j)) * 0.8 + (out[i] ? 1 : 0); t2[j] += Math.min(14, f(j)) * 0.8 + (out[i] ? 0 : 1); }
      if (x < w - 1) edge(i, i + 1, 1, j); if (y < h - 1) edge(i, i + w, 1, j); if (x < w - 1 && y < h - 1) edge(i, i + w + 1, 1.41, j); if (x && y < h - 1) edge(i, i + w - 1, 1.41, j);
      if (x && id[i - 1] < 0) edge(i, i - 1, 1, j); if (y && id[i - w] < 0) edge(i, i - w, 1, j);
    });
    const fine = part(m, s2, t2, F, G, C, e);
    dots.forEach((i, j) => { out[i] = fine[j]; });
    if (was && fresh) for (let i = 0; i < out.length; i++) if (!fresh[i]) out[i] = away[at[i]] ? was[i] : kind === KEEP ? was[i] | out[i] : was[i] & out[i];
    return tidy(out, w, h, strokes);
  }
}
/** Without crumbs: loose bits much smaller than the subject go, and small holes close, unless a stroke says so. */
function tidy(on: Uint8Array, w: number, h: number, strokes?: Uint8Array): Uint8Array {
  const seen = new Int32Array(w * h), todo = new Int32Array(w * h), bits: { v: number; size: number; at: number; said: boolean }[] = [];
  for (let i = 0; i < on.length; i++) {
    if (seen[i]) continue;
    const id = bits.length + 1, v = on[i]; let end = 0, size = 0, said = false; todo[end++] = i; seen[i] = id;
    while (end) { const j = todo[--end], x = j % w; size++; if (strokes?.[j]) said = true; for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < on.length && !seen[k] && on[k] === v) { seen[k] = id; todo[end++] = k; } }
    bits.push({ v, size, at: i, said });
  }
  const most = Math.max(0, ...bits.filter((b) => b.v).map((b) => b.size));
  for (let i = 0; i < on.length; i++) { const b = bits[seen[i] - 1]; if (!b.said && b.size < (b.v ? most * 0.06 : most * 0.004)) on[i] = 1 - b.v; }
  return on;
}

// ---- the edge ---------------------------------------------------------------------------------------------

function blur(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const a = new Float32Array(v.length), b = new Float32Array(v.length);
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { s += v[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= v[y * w + x - r - 1]; n--; } if (x >= 0) a[y * w + x] = s / n; } }
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += a[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= a[(y - r - 1) * w + x]; n--; } if (y >= 0) b[y * w + x] = s / n; } }
  return b;
}
/** Puts the cut on the whole picture. The edge follows the picture's own, soft where hair is, without the colour of what was behind. */
export function dress(px: Uint8ClampedArray, W: number, H: number, small: Uint8ClampedArray, on: Uint8Array, w: number, h: number): void {
  const n = w * h, light = (p: Uint8ClampedArray, o: number) => (p[o] * 0.3 + p[o + 1] * 0.59 + p[o + 2] * 0.11) / 255, I = new Float32Array(n), P = new Float32Array(n), R = 2;
  for (let i = 0; i < n; i++) { I[i] = light(small, i * 4); P[i] = on[i]; }
  const mul = (a: Float32Array, b: Float32Array) => a.map((v, i) => v * b[i]), mi = blur(I, w, h, R), mp = blur(P, w, h, R), ii = blur(mul(I, I), w, h, R), ip = blur(mul(I, P), w, h, R), a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = (ip[i] - mi[i] * mp[i]) / (ii[i] - mi[i] * mi[i] + 4e-4); b[i] = mp[i] - a[i] * mi[i]; }
  const A = blur(a, w, h, 1), B = blur(b, w, h, 1), sum = blur(P, w, h, 4), own = [0, 1, 2].map((c) => blur(P.map((v, i) => (v && mp[i] > 0.75 ? small[i * 4 + c] : 0)), w, h, 6)), has = blur(P.map((v, i) => (v && mp[i] > 0.75 ? 1 : 0)), w, h, 6);
  const near = (v: Float32Array, x: number, y: number) => { const X = Math.min(w - 1.001, Math.max(0, x)), Y = Math.min(h - 1.001, Math.max(0, y)), i = (Y | 0) * w + (X | 0), u = X % 1, t = Y % 1; return (v[i] * (1 - u) + v[Math.min(n - 1, i + 1)] * u) * (1 - t) + (v[Math.min(n - 1, i + w)] * (1 - u) + v[Math.min(n - 1, i + w + 1)] * u) * t; };
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
    const X = ((x + 0.5) * w) / W - 0.5, Y = ((y + 0.5) * h) / H - 0.5, s = near(sum, X, Y);
    if (s <= 0.001) { px[o + 3] = 0; continue; }
    if (s >= 0.999) continue;
    const v = Math.min(1, Math.max(0, (near(A, X, Y) * light(px, o) + near(B, X, Y) - 0.18) / 0.64)), k = near(has, X, Y);
    if (v < 1 && k > 0.02) for (let c = 0; c < 3; c++) px[o + c] = px[o + c] * v + (near(own[c], X, Y) / k) * (1 - v);
    px[o + 3] *= v;
  }
}
