import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { documentSvg, themed } from "../../bindings/web/player.js";
import { instanceOf, makeComponent, placeInstance, settle } from "../src/lib/compose";
import { CASES, enlarged, inCase, troublesOf } from "../src/lib/element-checks";
import { draw, isOurs } from "../src/lib/element-kit";
import { newElement, sample } from "../src/lib/element-samples";
import { KINDS } from "../src/lib/elements";
import { clone, copyNodes, type Doc, find, LOOK_IDS } from "../src/lib/model";
import { READY, resolved } from "../src/lib/style";
import { loadTeqons } from "../src/lib/teqons";

const LOOKS = ["clean", "soft", "playful"] as const;
const MORE_LOOKS = LOOK_IDS.filter((l) => !(LOOKS as readonly string[]).includes(l));
const sheets = READY.map(([style]) => ({ style, tokens: resolved(style) }));
beforeAll(async () => { await loadTeqons(); });

describe("every element", () => {
  it("every element is on a shelf, and loaders and answers are all there", () => {
    expect(KINDS.filter((k) => k.group === "Elements" && !k.kin)).toEqual([]);
    expect(new Set(KINDS.map((k) => k.id)).size, "ids are their own").toBe(KINDS.length);
    expect(KINDS.filter((k) => k.group === "Simple" || k.group === "With a feeling")).toHaveLength(24);
    // The plan's 88 on eight shelves, then living things and decoration.
    const on = (kin: string) => KINDS.filter((k) => k.group === "Elements" && k.kin === kin).length;
    expect(Object.fromEntries(["Actions", "Forms", "Navigation", "Feedback", "Content", "Charts", "Chat and media", "Money and shopping", "Living things", "Decoration"].map((k) => [k, on(k)])))
      .toEqual({ Actions: 10, Forms: 16, Navigation: 11, Feedback: 12, Content: 14, Charts: 7, "Chat and media": 9, "Money and shopping": 9, "Living things": 4, Decoration: 7 });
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
    it("passes in the other seven looks, in every state, light and dark", () => {
      const bad = new Set<string>();
      for (const [i, [base]] of READY.entries()) for (const look of MORE_LOOKS) {
        const style = { ...base, look }, sheet = { style, tokens: resolved(style) };
        for (const state of kind.states) for (const mode of ["light", "dark"] as const) {
          const doc = sample(kind, sheet, { look, state, props: inCase(kind, CASES[0]) });
          for (const t of troublesOf((mode === "dark" ? themed(doc, "dark") : doc) as Doc)) if (!(t.what === "read" && /off|not now/i.test(state.name))) bad.add(`${READY[i][0].name} ${look} ${state.name} ${mode}: ${t.says}`);
        }
      }
      expect([...bad]).toEqual([]);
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

it("a picture in the library never squeezes an element narrower than its words", () => {
  // The picture's board shrinks to the element, then the element is drawn again on it.
  for (const id of ["split-button", "share", "button", "chip"]) {
    const kind = KINDS.find((k) => k.id === id)!, sheet = sheets[0];
    const wide = (o: Parameters<typeof sample>[2]) => sample(kind, sheet, o).nodes!.find((n) => n.id === id)!.look.width;
    expect(wide({ fits: true, pad: 6, width: 120 }), id).toBe(wide({ width: 600 }));
    expect(wide({ width: 600 }), id).toBeGreaterThan(90);
  }
});

it("the password's eye shows what was typed, and hides it again", () => {
  const kind = KINDS.find((k) => k.id === "password")!, svg = (name: string) => documentSvg(sample(kind, sheets[0], { state: kind.states.find((s) => s.name === name) }));
  expect(svg("Shown")).toContain("sunflower22");
  expect(svg(kind.states.find((s) => s.typed === "sunflower22" && s.name !== "Shown")!.name)).not.toContain("sunflower22");
  // The eye and the app both use `see`; the field follows it.
  const doc = sample(kind, sheets[0]), rules = doc.nodes!.flatMap((n) => n.behavior?.rules ?? []);
  expect(rules.filter((r) => "input" in r.when && r.when.input === "password.see").flatMap((r) => r.then).filter((a) => "set" in a)).toEqual([{ set: "password.text.shown", to: true }, { set: "password.text.shown", to: false }]);
});

it("the players count the time played from their length", () => {
  const svg = (id: string, name: string) => { const kind = KINDS.find((k) => k.id === id)!; return documentSvg(sample(kind, sheets[0], { state: kind.states.find((s) => s.name === name) })); };
  // 3:40 is 220 seconds: a third of the way is 1:10, and playing at 0.55 is 2:01.
  expect(svg("audio", "Paused")).toContain("1:10 / 3:40");
  expect(svg("audio", "Playing")).toContain("2:01 / 3:40");
  expect(svg("video", "Paused")).toContain("0:49 / 4:05");
  // A voice note shows how long it is, and while it plays, the time so far.
  expect(svg("voice-note", "Ready")).toContain("0:42");
  expect(svg("voice-note", "Playing")).toContain("0:18");
  const audio = sample(KINDS.find((k) => k.id === "audio")!, sheets[0]);
  expect(audio.nodes!.find((n) => n.counts)?.counts).toMatchObject({ input: "audio.value", times: 220, as: "time", after: " / 3:40" });
});
