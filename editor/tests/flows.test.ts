import { beforeAll, describe, expect, it } from "vitest";
import { troublesOf } from "../src/lib/element-checks";
import { FLOWS } from "../src/lib/flow";
import type { Doc, TeqNode } from "../src/lib/model";
import { READY, resolved } from "../src/lib/style";
import { loadTeqons } from "../src/lib/teqons";

const sheets = READY.map(([style]) => ({ style, tokens: resolved(style) }));
beforeAll(async () => { await loadTeqons(); });

/** The outermost layers: what a screen is put together from. */
const tops = (nodes: TeqNode[]) => nodes.filter((n) => !n.rig);
const box = (n: TeqNode) => ({ left: n.look.x - n.look.width / 2, right: n.look.x + n.look.width / 2, top: n.look.y - n.look.height / 2, bottom: n.look.y + n.look.height / 2 });

describe("flows", () => {
  it("every flow has a page in the library, a name for each screen and things to try", () => {
    expect(FLOWS.map((f) => f.id)).toEqual(["flow", "money", "trouble", "home"]);
    for (const f of FLOWS) {
      expect(f.build(sheets[0]).length, f.name).toBe(f.names.length);
      expect(f.tries.length, f.name).toBeGreaterThan(1);
    }
  });

  for (const f of FLOWS) it(`${f.name}: fits, links where it should, and nothing overlaps, in every style`, () => {
    for (const sheet of sheets) {
      const parts = f.build(sheet), ids = new Set(parts.map((p) => p.board.id));
      for (const p of parts) {
        const nodes = p.nodes ?? [], { width, height } = p.board, where = `${f.name}, ${sheet.style.name}, ${p.board.id}`;
        for (const n of nodes) if (n.link?.to) expect(ids.has(n.link.to), `${where}: ${n.id} links to ${n.link.to}`).toBe(true);
        const laid = tops(nodes).filter((n) => n.type !== "text" || n.look.text);
        for (const n of laid) {
          const b = box(n);
          expect(b.left >= -0.5 && b.right <= width + 0.5 && b.top >= -0.5 && b.bottom <= height + 0.5, `${where}: ${n.id} is inside the screen`).toBe(true);
        }
        // A dialog sits over what is behind it on purpose; everything else has its own place.
        const own = laid.filter((n) => n.element?.kind !== "dialog");
        for (const [i, a] of own.entries()) for (const b of own.slice(i + 1)) {
          const x = box(a), y = box(b), over = Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1;
          expect(over, `${where}: ${a.id} and ${b.id} overlap`).toBe(false);
        }
        expect(troublesOf({ format: "teq", formatVersion: "0.0.7", board: p.board, nodes, inputs: p.inputs, style: sheet.style, tokens: sheet.tokens } as unknown as Doc).map((t) => `${where}: ${t.says}`)).toEqual([]);
      }
    }
  });

  it("the home page scrolls, its heading writes itself in, and its cards come one after another", () => {
    const [home] = FLOWS.find((f) => f.id === "home")!.build(sheets[0]);
    expect(home.board.scroll).toBe(900);
    const title = home.nodes!.find((n) => n.id === "title")!;
    expect(title.look.writeBy).toBe("words");
    expect(title.tracks?.map((t) => t.property)).toEqual(["write"]);
    const waits = [1, 2, 3].map((i) => home.timelines!.find((t) => t.id === home.nodes!.find((n) => n.id === `card${i}`)!.tracks![0].timeline)!.duration);
    expect(waits[0]).toBeLessThan(waits[1]);
    expect(waits[1]).toBeLessThan(waits[2]);
  });
});

describe("when things go wrong", () => {
  it("pressing Basil asks before it goes, and that stays after the screen is built", () => {
    const last = FLOWS.find((f) => f.id === "trouble")!.build(sheets[0])[2];
    expect(last.nodes!.find((n) => n.id === "row1")!.behavior?.rules).toEqual([{ when: { press: true }, then: [{ set: "ask.open", to: true }] }]);
    expect(last.inputs?.find((i) => i.id === "ask.open")?.default).toBe(false);
  });
});
