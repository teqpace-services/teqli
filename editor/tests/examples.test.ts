// Every example loads, stays still under the editor's own tidying, and does what it is there to show.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadTeqli } from "../../bindings/web/teqli.js";
import { settle } from "../src/lib/compose";
import { clone, type Doc } from "../src/lib/model";

const teqli = await loadTeqli(readFileSync("../bindings/web/teqli.wasm") as Uint8Array);
const read = (name: string) => readFileSync(`../examples/${name}.teq.json`, "utf8");
const play = (name: string) => {
  const s = teqli.load(read(name));
  const at = (id: string) => s.node(s.nodeIndex(id))!;
  const press = (x: number, y: number) => { const said = s.pointerDown(x, y); s.setPointer(0, 0, false); s.advance(240); return said; };
  const fill = (id: string) => "#" + (at(id).fill ?? []).slice(0, 3).map((v: number) => Math.round(v * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
  return { s, at, press, fill };
};

describe("examples", () => {
  const files = readdirSync("../examples").filter((f) => f.endsWith(".teq.json")).map((f) => f.replace(".teq.json", ""));
  it("has at least ten", () => expect(files.length).toBeGreaterThanOrEqual(10));
  it.each(files)("%s loads, and opening it changes nothing", (name) => {
    teqli.load(read(name)).free();
    const doc: Doc = JSON.parse(read(name)), before = clone(doc);
    settle(doc);
    const boxes = (d: Doc) => d.nodes!.map((n) => [n.id, n.look.x, n.look.y, n.look.width, n.look.height]);
    expect(boxes(doc)).toEqual(boxes(before));
  });
  it("switches on and off", () => {
    const { at, press } = play("toggle-switch"), rest = at("knob").x;
    expect(press(200, 150)).toEqual(["track:on"]);
    expect(at("knob").x - rest).toBeCloseTo(80, 0);
    expect(press(200, 150)).toEqual(["track:off"]);
    expect(at("knob").x).toBeCloseTo(rest, 0);
  });
  it("likes and unlikes", () => {
    const { press, fill } = play("like-button");
    expect(press(200, 150)).toEqual(["heart:liked"]);
    expect(fill("heart")).toBe("#BC2229");
    expect(press(200, 150)).toEqual(["heart:unliked"]);
    expect(fill("heart")).toBe("#B8C1CA");
  });
  it("has a tail that swings and then rests", () => {
    const { s, at } = play("cat"), tip = () => at("tail_6").rotation - at("body").rotation, rest = tip();
    let most = 0;
    for (let i = 0; i < 180; i++) { s.setPointer(700 + (i % 2), 330, true); s.advance(1); most = Math.max(most, Math.abs(tip() - rest)); }
    expect(most).toBeGreaterThan(0.3);
    s.setInput("reduceMotion", true); s.advance(2);
    expect(tip()).toBeCloseTo(rest, 4);
  });
  it("clears the badge and shows the message when the app says so", () => {
    const bell = play("notification-bell");
    bell.s.setInput("unread", false); bell.s.advance(120);
    expect(bell.at("badge").opacity).toBe(0);
    const note = play("saved-message");
    const below = note.at("toast").y;
    expect(below).toBeGreaterThan(330);
    note.s.setInput("show", true); note.s.advance(240);
    expect(note.at("toast").y - below).toBeCloseTo(-110, 0);
  });
});
