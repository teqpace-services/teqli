// Guides, columns and rows: what things are lined up with. Only in the editor.
import { boxOf, type Doc, type Grid, type Rect } from "./model";

/** The columns and rows of a grid, inside a box. */
export function cells(g: Grid, b: Rect): Rect[] {
  const split = (n: number, long: number) => { const each = (long - g.margin * 2 - g.gap * (n - 1)) / n; return each > 0 ? Array.from({ length: n }, (_, i) => [g.margin + i * (each + g.gap), each]) : []; };
  return [
    ...split(g.columns, b.width).map(([x, width]) => ({ x: b.x + x, y: b.y, width, height: b.height })),
    ...split(g.rows ?? 0, b.height).map(([y, height]) => ({ x: b.x, y: b.y + y, width: b.width, height })),
  ];
}
/** Every line a dragged thing holds on to, as boxes for `snap`. */
export function stops(doc: Doc): Rect[] {
  const { board, nodes = [] } = doc, whole = { x: 0, y: 0, width: board.width, height: board.height };
  return [
    ...(board.guides?.x ?? []).map((x) => ({ ...whole, x, width: 0 })), ...(board.guides?.y ?? []).map((y) => ({ ...whole, y, height: 0 })),
    ...(board.grid ? cells(board.grid, whole) : []),
    ...nodes.filter((n) => n.grid && !n.look.rotation).flatMap((n) => cells(n.grid!, boxOf(n))),
  ];
}
/** Marks along a ruler: how far apart the numbers are, for them to have room at this zoom. */
export function marks(from: number, to: number, zoom: number): { at: number; long: boolean }[] {
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((s) => s * zoom >= 50) ?? 10000, small = step / (String(step)[0] === "2" ? 4 : 5), out = [];
  for (let i = Math.ceil(from / small); i * small <= to; i++) out.push({ at: +(i * small).toFixed(2), long: Math.abs((i * small) % step) < 1e-6 });
  return out;
}
