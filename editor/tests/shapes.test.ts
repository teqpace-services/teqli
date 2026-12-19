import { describe, expect, it } from "vitest";
import { blend, mixColour } from "../src/lib/blend";
import { cutOut } from "../src/lib/cutout";
import { paintMesh } from "../src/lib/mesh";
import type { TeqNode } from "../src/lib/model";
import { bounds, parse } from "../src/lib/paths";

describe("blends", () => {
  const square: TeqNode = { id: "a", type: "rect", look: { x: 50, y: 50, width: 40, height: 40, fill: "#FF0000" } }, round: TeqNode = { id: "b", type: "ellipse", look: { x: 250, y: 50, width: 80, height: 80, fill: "#0000FF", opacity: 0.5 } };
  it("goes evenly from one shape to the other", () => {
    const [a, b, c] = blend(square, round, 3)!;
    expect([a.look.x, b.look.x, c.look.x].map(Math.round)).toEqual([100, 150, 200]);
    expect(b.look.fill).toBe("#800080"); expect(b.look.opacity).toBe(0.75);
    expect(b.look.width).toBeGreaterThan(52); expect(b.look.width).toBeLessThan(68);
    expect(bounds(b.look.path!).width).toBeCloseTo(b.look.width, 0);
  });
  it("doesn't twist, whichever way the outlines go", () => {
    const back: TeqNode = { ...square, id: "c", type: "path", look: { ...square.look, x: 150, path: "M-20 -20L-20 20L20 20L20 -20Z" } };
    const [m] = blend(square, back, 1)!;
    expect([m.look.width, m.look.height].map(Math.round)).toEqual([40, 40]);
    expect(parse(m.look.path!)[0].closed).toBe(true);
  });
  it("refuses what has no single outline", () => {
    expect(blend(square, { id: "t", type: "text", look: { x: 0, y: 0, width: 10, height: 10, text: "a" } }, 2)).toBeNull();
    expect(mixColour("#000000", "#FFFFFF00", 0.5)).toBe("#80808080");
  });
});

it("soft colours are each colour at its own place", () => {
  const px = paintMesh({ points: [{ x: 0, y: 0, color: "#FF0000" }, { x: 1, y: 1, color: "#0000FF" }] }, 20, 20);
  expect(px[0]).toBeGreaterThan(240); expect(px[2]).toBeLessThan(40);
  expect(px.at(-2)).toBeGreaterThan(235);
});

it("cuts out the background but not the same colour inside", () => {
  const w = 20, px = new Uint8ClampedArray(w * w * 4).fill(255), at = (x: number, y: number) => (y * w + x) * 4;
  for (let y = 5; y < 15; y++) for (let x = 5; x < 15; x++) px.set([200, 20, 30, 255], at(x, y));
  px.set([255, 255, 255, 255], at(10, 10));
  expect(cutOut(px, w, w)).toBeCloseTo(0.75, 2);
  expect([px[at(0, 0) + 3], px[at(8, 8) + 3], px[at(10, 10) + 3]]).toEqual([0, 255, 255]);
});
