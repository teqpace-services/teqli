import { describe, expect, it } from "vitest";
import { dress, part, small, Subject } from "../src/lib/subject";

/** A busy street of coloured patches, and somebody in it: a head, a yellow body, going on past the bottom. */
function photo(w: number, h: number) {
  let seed = 11; const r = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), px = new Uint8ClampedArray(w * h * 4), who = new Uint8Array(w * h);
  const stalls = [[60, 90, 150], [40, 110, 70], [150, 60, 60], [90, 80, 120], [170, 170, 180], [50, 50, 60]], cells = Array.from({ length: 400 }, () => stalls[(r() * 6) | 0]);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const head = ((x / w - 0.5) / 0.09) ** 2 + ((y / h - 0.27) / 0.1) ** 2 < 1, body = y / h > 0.36 && Math.abs(x / w - 0.5) < 0.1 + (y / h - 0.36) * 0.25;
    const c = head ? [120, 78, 52] : body ? [226, 178, 40] : cells[(((y * 20) / h) | 0) * 20 + (((x * 20) / w) | 0)], n = (r() - 0.5) * 34;
    who[i] = +(head || body); for (let j = 0; j < 3; j++) px[i * 4 + j] = c[j] + n; px[i * 4 + 3] = 255;
  }
  return { px, who };
}
const alike = (a: Uint8Array, b: Uint8Array) => { let both = 0, any = 0; for (let i = 0; i < a.length; i++) { both += a[i] & b[i]; any += a[i] | b[i]; } return both / any; };

describe("cutting out a subject", () => {
  it("parts a network at its weakest", () => { expect([...part(4, new Float32Array([9, 0, 0, 0]), new Float32Array([0, 0, 0, 9]), new Int32Array([0, 1, 2]), new Int32Array([1, 2, 3]), new Float32Array([5, 1, 5]))]).toEqual([1, 1, 0, 0]); });
  it("finds somebody in a busy street by itself", () => { const { px, who } = photo(220, 300), s = new Subject(small(px, 220, 300)); expect(alike(s.find(), who)).toBeGreaterThan(0.95); });
  it("does as a stroke says", () => {
    const { px } = photo(220, 300), s = new Subject(small(px, 220, 300)), m = new Uint8Array(220 * 300), at = (x: number, y: number) => y * 220 + x;
    for (let y = 60; y < 100; y++) for (let x = 95; x < 125; x++) m[at(x, y)] = 2;
    for (let y = 20; y < 50; y++) for (let x = 20; x < 50; x++) m[at(x, y)] = 1;
    const first = s.find(), on = s.find(m, first, m); expect(on[at(110, 80)]).toBe(0); expect(on[at(35, 35)]).toBe(1); expect(on[at(110, 200)]).toBe(1);
    for (let y = 180; y < 300; y++) for (let x = 0; x < 220; x++) if (on[at(x, y)] !== first[at(x, y)]) throw new Error("a stroke changed something far away");
  });
  it("clears what is behind on the whole picture, and leaves the inside as it was", () => {
    const { px, who } = photo(440, 600), low = photo(220, 300), was = px.slice(); dress(px, 440, 600, low.px, low.who, 220, 300);
    let wrong = 0; for (let i = 0; i < who.length; i++) if ((px[i * 4 + 3] > 127 ? 1 : 0) !== who[i]) wrong++; expect(wrong / who.length).toBeLessThan(0.02);
    const mid = (400 * 440 + 220) * 4; expect([...px.slice(mid, mid + 4)]).toEqual([...was.slice(mid, mid + 4)]);
  });
});
