import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { documentSvg, themed } from "../../bindings/web/player.js";
import { instanceOf, makeComponent, placeInstance, settle } from "../src/lib/compose";
import { CASES, enlarged, inCase, troublesOf } from "../src/lib/element-checks";
import { draw, isOurs } from "../src/lib/element-kit";
import { newElement, sample } from "../src/lib/element-samples";
import { KINDS } from "../src/lib/elements";
import { clone, copyNodes, type Doc, find } from "../src/lib/model";
import { READY, resolved } from "../src/lib/style";
import { loadTeqons } from "../src/lib/teqons";

const LOOKS = ["clean", "soft", "playful"] as const;
const sheets = READY.map(([style]) => ({ style, tokens: resolved(style) }));
beforeAll(async () => { await loadTeqons(); });

describe("every element", () => {
  it("there are twelve, six loaders and three answers", () => {
    expect(KINDS.filter((k) => k.group === "Elements")).toHaveLength(12);
    expect(KINDS.filter((k) => k.group === "Simple" || k.group === "With a feeling")).toHaveLength(6);
    expect(KINDS.filter((k) => k.group === "Answers")).toHaveLength(3);
  });
  for (const kind of KINDS) describe(kind.name, () => {
    it("passes real words in every look and style", () => {
      const bad: string[] = [];
      for (const [i, sheet] of sheets.entries()) for (const look of LOOKS) for (const c of CASES) {
        const doc = sample(kind, { style: sheet.style, tokens: enlarged(sheet.tokens, c.big) }, { look, props: inCase(kind, c), state: kind.states[0] });
        for (const t of troublesOf(doc)) bad.push(`${READY[i][0].name} ${look} ${c.id}: ${t.says}`);
      }
      expect(bad).toEqual([]);
    });
    it("passes in every state", () => {
      const bad: string[] = [];
      for (const [i, sheet] of sheets.entries()) for (const look of LOOKS) for (const state of kind.states) for (const t of troublesOf(sample(kind, sheet, { look, state }))) if (!(t.what === "read" && /off|not now/i.test(state.name))) bad.push(`${READY[i][0].name} ${look} ${state.name}: ${t.says}`);
      expect(bad).toEqual([]);
    });
    it("can be read in the dark, in every state", () => {
      const bad = new Set<string>();
      for (const [i, sheet] of sheets.entries()) for (const look of LOOKS) for (const state of kind.states) for (const t of troublesOf(themed(sample(kind, sheet, { look, state }), "dark") as Doc)) if (!(t.what === "read" && /off|not now/i.test(state.name))) bad.add(`${READY[i][0].name} ${look} ${state.name}: ${t.says}`);
      expect([...bad]).toEqual([]);
    });
    it("settles once, and its picture has no broken numbers", () => {
      for (const look of LOOKS) {
        const doc = sample(kind, sheets[0], { look }), was = clone(doc);
        settle(doc);
        expect(doc).toEqual(was);
        expect(documentSvg(doc)).not.toMatch(/NaN|undefined/);
        for (const n of doc.nodes!) if (n.part) expect(n.id.startsWith(`${kind.id}.`)).toBe(true);
        expect(new Set(doc.nodes!.map((n) => n.id)).size).toBe(doc.nodes!.length);
        // The phone players only know these letters in a path.
        for (const n of doc.nodes!) expect(n.look.path ?? "").toMatch(/^[MLCZ0-9eE ,.+-]*$/);
        for (const t of doc.timelines ?? []) expect(isOurs(doc, t.id)).toBe(true);
      }
    });
    it("a copy has parts and switches of its own", () => {
      const doc = sample(kind, sheets[0]), twins = copyNodes(doc.nodes!, 20);
      doc.nodes = [...doc.nodes!, ...twins]; settle(doc);
      const id = twins[0].id, a = doc.nodes!.filter((n) => n.part === kind.id), b = doc.nodes!.filter((n) => n.part === id);
      expect(b.map((n) => n.id.slice(id.length))).toEqual(a.map((n) => n.id.slice(kind.id.length)));
      expect(JSON.stringify(b)).not.toContain(`"${kind.id}.`);
      const named = (k: string) => doc.inputs!.filter((i) => i.id.startsWith(`${k}.`)).length;
      expect(named(id)).toBe(named(kind.id));
    });
    it("works as a component", () => {
      const doc = sample(kind, sheets[0]);
      doc.board.width = 900;
      makeComponent(doc, kind.id);
      const main = doc.nodes!.find((n) => n.component)!;
      const made = placeInstance(doc, main, 600, 60);
      settle(doc);
      const copy = find(doc, typeof made === "string" ? made : doc.nodes!.find((n) => n.instance)!.id)!;
      const inside = doc.nodes!.filter((n) => instanceOf(doc, n) === copy);
      expect(inside.length).toBeGreaterThan(1);
      const ids = new Set(doc.inputs?.map((i) => i.id));
      for (const n of inside) for (const r of n.behavior?.rules ?? []) if ("input" in r.when) expect(ids.has(r.when.input), r.when.input).toBe(true);
      expect(documentSvg(doc)).not.toMatch(/NaN|undefined/);
    });
  });
  it("is gone with everything of its own", () => {
    const doc = sample(KINDS.find((k) => k.id === "excited")!, sheets[0]);
    doc.nodes = doc.nodes!.filter((n) => n.id !== "excited"); settle(doc);
    expect(doc.nodes!.filter((n) => n.id.startsWith("excited."))).toHaveLength(0);
    expect(doc.timelines ?? []).toHaveLength(0);
    expect((doc.inputs ?? []).filter((i) => i.id.startsWith("excited."))).toHaveLength(0);
  });
});
void readFileSync; void newElement; void draw; void ({} as Doc);
