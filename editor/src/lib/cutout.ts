// Takes a plain background away from a picture: a product on white, a logo on one colour.
// It works inwards from the edges, so the same colour inside the subject stays.

/** Changes the pixels' see-through values in place. `reach` from 0 to 1 is how different a colour may be. Returns how much went, 0 to 1. */
export function cutOut(px: Uint8ClampedArray, width: number, height: number, reach = 0.2): number {
  const n = width * height, gone = new Uint8Array(n), todo: number[] = [], limit = (30 + reach * 190) ** 2;
  // The colour most of the edge has.
  const bins = new Map<number, number[]>();
  const edge = (f: (i: number) => void) => { for (let x = 0; x < width; x++) { f(x); f(n - 1 - x); } for (let y = 1; y < height - 1; y++) { f(y * width); f(y * width + width - 1); } };
  edge((i) => { const o = i * 4; if (px[o + 3] < 8) return; const k = ((px[o] >> 5) << 6) | ((px[o + 1] >> 5) << 3) | (px[o + 2] >> 5), b = bins.get(k) ?? [0, 0, 0, 0]; b[0]++; b[1] += px[o]; b[2] += px[o + 1]; b[3] += px[o + 2]; bins.set(k, b); });
  const top = [...bins.values()].sort((a, b) => b[0] - a[0])[0];
  if (!top) return 0;
  const bg = [top[1] / top[0], top[2] / top[0], top[3] / top[0]];
  const far = (i: number) => { const o = i * 4, r = px[o] - bg[0], g = px[o + 1] - bg[1], b = px[o + 2] - bg[2]; return 2 * r * r * 0.3 + 4 * g * g * 0.3 + 3 * b * b * 0.3; };
  const take = (i: number) => { if (!gone[i] && (px[i * 4 + 3] < 8 || far(i) < limit)) { gone[i] = 1; todo.push(i); } };
  edge(take);
  let count = 0;
  while (todo.length) {
    const i = todo.pop()!, x = i % width;
    count++;
    if (x) take(i - 1);
    if (x < width - 1) take(i + 1);
    if (i >= width) take(i - width);
    if (i < n - width) take(i + width);
  }
  for (let i = 0; i < n; i++) if (gone[i]) px[i * 4 + 3] = 0;
  // The rim is part subject, part background: make it partly see-through and take the background's colour out of it.
  for (let i = 0; i < n; i++) {
    if (gone[i]) continue;
    const x = i % width;
    if (!((x && gone[i - 1]) || (x < width - 1 && gone[i + 1]) || (i >= width && gone[i - width]) || (i < n - width && gone[i + width]))) continue;
    const a = Math.min(1, Math.max(0.15, Math.sqrt(far(i)) / (Math.sqrt(limit) * 2.2))), o = i * 4;
    if (a >= 1) continue;
    for (let c = 0; c < 3; c++) px[o + c] = (px[o + c] - bg[c] * (1 - a)) / a;
    px[o + 3] *= a;
  }
  return count / n;
}
