import { describe, expect, it, vi } from "vitest";
import { type Cells, patched } from "../src/lib/cells";
import { InStep, Line, newKey, type Said, type Signer } from "../src/lib/live";

/** Three people and a server that gives everybody everything in one order. */
class Table {
  line: { from: number; n: number; p: [string, string | null][] }[] = [];
  people: { step: InStep; now: Cells; n: number; heard: number }[];
  constructor(first: Cells, many = 3) { this.people = Array.from({ length: many }, () => ({ step: new InStep(first), now: new Map(first), n: 0, heard: 0 })); }
  change(i: number, p: [string, string | null][]) { this.people[i].now = patched(this.people[i].now, new Map(p)); }
  tell(i: number) { const a = this.people[i], p = a.step.news(a.now); if (!p) return; a.step.sent(++a.n, p); this.line.push({ from: i, n: a.n, p }); }
  hear(i: number, many = 1e9) {
    const a = this.people[i];
    for (; many-- > 0 && a.heard < this.line.length; a.heard++) {
      const m = this.line[a.heard];
      if (m.from === i) { a.step.back(m.n); continue; }
      this.tell(i);
      a.now = patched(a.now, a.step.take(m.p, a.now).put);
    }
  }
  settle() { for (let k = 0; k < 50; k++) { const was = this.line.length; for (let i = 0; i < this.people.length; i++) { this.tell(i); this.hear(i); this.tell(i); } if (this.line.length === was && this.people.every((p) => p.heard === was)) return k; } throw new Error("it never settles"); }
  get same() { const s = this.people.map((p) => JSON.stringify([...p.now].sort())); return s.every((x) => x === s[0]); }
}
const first: Cells = new Map([["n#/b", '["a","b"]'], ["n/b/a/look.fill", '"red"'], ["n/b/a/look.x", "1"], ["n/b/b/look.x", "2"]]);

describe("in step", () => {
  it("two different things both stay", () => { const t = new Table(first); t.change(0, [["n/b/a/look.x", "50"]]); t.change(1, [["n/b/a/look.fill", '"blue"']]); t.settle(); expect(t.same).toBe(true); expect(t.people[2].now.get("n/b/a/look.x")).toBe("50"); expect(t.people[2].now.get("n/b/a/look.fill")).toBe('"blue"'); });
  it("the same thing at once ends the same for all", () => { const t = new Table(first); t.change(0, [["n/b/a/look.x", "50"]]); t.change(1, [["n/b/a/look.x", "90"]]); t.tell(0); t.tell(1); t.settle(); expect(t.same).toBe(true); expect(t.people[0].now.get("n/b/a/look.x")).toBe("90"); });
  it("two new layers at once are both in the list", () => { const t = new Table(first); t.change(0, [["n#/b", '["a","b","c"]']]); t.change(1, [["n#/b", '["d","a","b"]']]); t.tell(0); t.tell(1); t.settle(); expect(t.same).toBe(true); expect(JSON.parse(t.people[2].now.get("n#/b")!).sort()).toEqual(["a", "b", "c", "d"]); });
  it("says nothing back", () => { const t = new Table(first); t.change(0, [["n/b/a/look.x", "50"]]); t.settle(); expect(t.line.length).toBe(1); });
  it("a picture waits for Google Drive", () => { const t = new Table(first); t.change(0, [["a/pic", `"${"x".repeat(70_000)}"`], ["n/b/a/image", '"pic"']]); t.settle(); expect(t.people[1].now.has("a/pic")).toBe(false); expect(t.people[1].now.get("n/b/a/image")).toBe('"pic"'); });
  it("any mess settles", () => {
    let seed = 7; const r = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let round = 0; round < 300; round++) {
      const t = new Table(first);
      for (let k = 0; k < 30; k++) {
        const i = r(3), what = r(5);
        if (what < 2) t.change(i, [[`n/b/${"ab"[r(2)]}/look.${["x", "fill"][r(2)]}`, r(6) ? `${r(1000) * 10}` : null]]);
        else if (what === 2) { const l: string[] = JSON.parse(t.people[i].now.get("n#/b")!); if (r(3)) l.splice(r(l.length + 1), 0, `n${round}-${k}`); else l.reverse(); t.change(i, [["n#/b", JSON.stringify(l)]]); }
        else if (what === 3) t.tell(i); else t.hear(i, r(4));
      }
      t.settle(); expect(t.same).toBe(true);
    }
  });
});

/** The relay, without a network. `all` is everything that went through it. */
class Wire {
  static open: Wire[] = []; static all: Uint8Array[] = []; static count = 0;
  binaryType = ""; readyState = 0; id = ++Wire.count; room = "";
  onopen?: () => void; onmessage?: (e: { data: unknown }) => void; onclose?: () => void;
  constructor() { queueMicrotask(() => { this.readyState = 1; this.onopen?.(); }); }
  send(d: string | Uint8Array) {
    if (typeof d === "string") { this.room = d; const here = Wire.open.filter((w) => w.room === d).map((w) => w.id); Wire.open.push(this); this.onmessage?.({ data: JSON.stringify({ you: this.id, here }) }); return; }
    Wire.all.push(d); Wire.pass(this, d);
  }
  static pass(from: Wire, d: Uint8Array) { const out = new Uint8Array(4 + d.length); new DataView(out.buffer).setUint32(0, from.id); out.set(d, 4); for (const w of Wire.open) if (w.room === from.room) w.onmessage?.({ data: out.slice().buffer }); }
  close() {}
}
describe("the sealed line", () => {
  const sign = async (): Promise<Signer> => { const k = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair; return { name: (await crypto.subtle.exportKey("jwk", k.publicKey)).x!, key: k.privateKey }; };
  it("believes only those who may change it, once, and with the right key", async () => {
    vi.stubGlobal("WebSocket", Wire); vi.stubGlobal("window", globalThis);
    const key = newKey(), [ada, tobi, eve] = await Promise.all([sign(), sign(), sign()]), names: Record<string, string[]> = { ada: [ada.name], tobi: [tobi.name] };
    const join = (me: string, signer: Signer | null, k = key) => { const got: Said[] = [], strange: string[] = []; const line = new Line({ project: "p", key: k, me, signer, names: (w) => names[w] ?? [], up() {}, down() {}, came() {}, gone() {}, heard: (_, m, own) => { if (!own) got.push(m); }, strange: (w) => strange.push(w) }); return { line, got, strange }; };
    // Each wait is for something that must come, however busy the computer is.
    const till = (f: () => void) => vi.waitFor(f, { timeout: 5000, interval: 5 }), there = (n: number) => till(() => expect(Wire.open.length).toBe(n));
    const a = join("ada", ada); await there(1); const t = join("tobi", tobi); await there(2); const reader = join("eve", eve); await there(3); const actor = join("ada", eve); await there(4); const other = join("tobi", tobi, newKey()); await there(5);
    const change: Said["do"] = [["n/b/a/look.x", "5"]];
    t.line.say({ do: change }); await till(() => expect(a.got.map((m) => m.do)).toEqual([change]));
    reader.line.say({ do: change }); await till(() => expect(t.strange).toEqual(["eve"])); actor.line.say({ do: change }); actor.line.say({ at: { name: "Ada" } });
    await till(() => expect([a.strange, t.strange]).toEqual([["eve", "ada", "ada"], ["eve", "ada", "ada"]])); // even Ada sees somebody using that name
    expect(a.got.length).toBe(1); expect(t.got.length).toBe(0);
    reader.line.say({ at: { name: "Eve" } }); await till(() => expect(a.got.at(-1)?.at).toEqual({ name: "Eve" })); // looking shows
    const n = a.got.length; for (const d of [...Wire.all]) Wire.pass(Wire.open[1], d); // played again
    t.line.say({ saved: true }); await till(() => expect(a.got.at(-1)?.saved).toBe(true)); expect(a.got.length).toBe(n + 1);
    expect(other.got.length).toBe(0);
    expect(new TextDecoder("latin1").decode(Wire.all[0])).not.toContain("look.x");
    for (const x of [a, t, reader, actor, other]) x.line.close(); vi.unstubAllGlobals();
  });
});
