import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "vitest";
import { settle } from "../src/lib/compose";
import { contrast } from "../src/lib/looks";
import { clone, type Doc, type Style, type Token } from "../src/lib/model";
import { split, troubles } from "../src/lib/project";
import { mixed } from "../src/lib/template-kinds";
import { aBlank, anApp, aWebsite } from "../src/lib/starters";
import { adopt, asCode, bare, circles, dress, fillIn, findNames, fits, fromBrand, inUse, PAIRS, ramp, READY, resolved, sheetOf, slim, standard, TEQLI, wear, without } from "../src/lib/style";
import { TEMPLATES } from "../src/lib/template-list";
import { build } from "../src/lib/templates";

const all = (s: Style, have: Token[] = []) => new Map(resolved(s, have).map((t) => [t.id, t]));
const at = (m: Map<string, Token>, id: string, dark = false) => { const t = m.get(id)!; return String(dark ? t.dark ?? t.value : t.value); };
const drawn = (d: Doc) => JSON.stringify([d.board.background, d.nodes?.map((n) => [n.id, n.look, n.states, n.layout])]);

test("a main colour is its own 500, with lighter and darker shades around it", () => {
  for (const c of ["#2457F5", "#C6F24E", "#11101A", "#FFFFFF", "#9A3412"]) {
    const r = ramp(c);
    assert.equal(r.length, 10); assert.equal(r[5], c);
    for (let i = 1; i < 10; i++) assert.ok(contrast(r[i], "#FFFFFF") >= contrast(r[i - 1], "#FFFFFF") - 0.01, `${c} ${i}`);
  }
});

test("every style can be read, in light and in dark", () => {
  const primaries = ["#2457F5", "#7B2FBE", "#1F7A4D", "#0E7490", "#BE2457", "#1E2A44", "#FFC400", "#C6F24E", "#E4532F"];
  const styles = [...READY.map(([s]) => s), ...primaries.flatMap((primary) => [["#FFFFFF", "#151A2D"], ["#FBF4EE", "#2A1730"], ["#10131C", "#F5F7FF"]].map(([background, text]) => ({ ...TEQLI, primary, background, text })))];
  const pairs: [string, string, number][] = [["ink", "paper", 7], ["text", "card", 7], ["quiet", "paper", 4.5], ["quiet", "card", 4.5], ["link", "paper", 4.5], ["onMain", "main", 4.5], ["onAccent", "accent", 4.5], ["edge-strong", "paper", 3], ["focus", "paper", 3], ["good-text", "good", 4.5], ["warn-text", "warn", 4.5], ["bad-text", "bad", 4.5], ["info-text", "info", 4.5], ["ink", "soft", 7]];
  for (const s of styles) for (const look of ["clean", "soft", "playful"] as const) { const m = all({ ...s, look }); for (const dark of [false, true]) for (const [a, b, need] of pairs) { const c = contrast(at(m, a, dark), at(m, b, dark)); assert.ok(c >= need - 0.01, `${s.name} ${s.primary} on ${s.background}, ${dark ? "dark" : "light"}: ${a} on ${b} is ${c.toFixed(2)}`); } }
});

test("one that starts dark has no other side, and one that is told not to turn has none either", () => {
  for (const s of [READY[3][0], { ...TEQLI, dark: false }]) assert.ok(resolved(s).every((t) => t.dark === undefined), s.name);
});

test("no design there is changes how it looks when it takes on a style", async () => {
  const folder = new URL("../../examples/", import.meta.url), docs: [string, Doc][] = [["a website", aWebsite()]];
  for (const f of readdirSync(folder).filter((x) => x.endsWith(".teq.json"))) docs.push([f, JSON.parse(readFileSync(new URL(f, folder), "utf8"))]);
  for (const t of TEMPLATES) docs.push([t.id, await build(t, t.size)]);
  for (const [name, file] of docs) {
    const { shared, parts } = split(file);
    for (const part of Object.values(parts)) {
      const doc = { ...clone(shared), ...clone(part) } as Doc;
      delete doc.style; delete doc.library;
      settle(doc);
      const was = drawn(doc), darks = JSON.stringify(doc.tokens?.filter((t) => t.dark !== undefined).map((t) => [t.id, t.dark]).sort());
      adopt(doc); settle(doc);
      assert.equal(drawn(doc), was, name);
      const used = inUse(doc);
      assert.equal(JSON.stringify(doc.tokens!.filter((t) => used.has(t.id) && t.dark !== undefined).map((t) => [t.id, t.dark]).sort()), darks ?? "[]", `${name}, in the dark`);
      const again = JSON.parse(JSON.stringify(slim(doc))) as Doc;
      fillIn(again); settle(again);
      assert.equal(drawn(again), was, `${name}, saved and opened`);
    }
  }
});

test("putting a style on a design reaches everything that follows a name, and keeps what was the design's own", () => {
  const doc = aWebsite(), sheet = sheetOf(aBlank());
  doc.tokens!.push({ id: "t_sky", name: "Sky", type: "color", value: "#88CCFF" });
  doc.nodes![0].tokens = { textColor: "t_sky" };
  sheet.style = { ...sheet.style, primary: "#7B2FBE" };
  wear(doc, sheet); settle(doc);
  assert.equal(doc.nodes!.find((n) => n.name === "See the pots")!.look.fill, "#7B2FBE");
  assert.equal(doc.nodes![0].look.textColor, "#88CCFF");
  assert.ok(doc.tokens!.some((t) => t.name === "From before/Sky"));
  assert.ok(doc.nodes!.filter((n) => n.look.text).every((n) => n.look.font));
});

test("what was changed by hand stays when the style's choices change, and only used names go in the file", () => {
  const doc = aBlank(); doc.style = clone(TEQLI); fillIn(doc);
  Object.assign(doc.tokens!.find((t) => t.id === "primary-700")!, { own: true, value: "#123456" });
  doc.style.primary = "#E4532F"; fillIn(doc);
  const t = (id: string) => doc.tokens!.find((x) => x.id === id)!;
  assert.equal(t("primary-700").value, "#123456"); assert.equal(t("main").value, "#E4532F");
  doc.nodes!.push({ id: "n", type: "rect", look: { x: 0, y: 0, width: 10, height: 10 }, tokens: { fill: "main", words: "words-h1", shadow: "shadow-low" } });
  settle(doc);
  assert.equal(doc.nodes![0].look.fontSize, 40); assert.equal(doc.nodes![0].look.font, "Bricolage"); assert.ok(doc.nodes![0].look.shadow);
  assert.deepEqual(slim(doc).tokens!.map((x) => x.id).sort(), ["main", "primary-700", "shadow-low", "words-h1"]);
});

test("a name can't point round in a circle, and taking one out leaves what followed it as it was", () => {
  const tokens = resolved(TEQLI);
  assert.ok(circles(tokens, "primary-500", "button-fill")); assert.ok(!circles(tokens, "button-fill", "primary-700"));
  const loop = resolved(undefined, [{ id: "a", name: "A", type: "color", value: "#111111", of: "b" }, { id: "b", name: "B", type: "color", value: "#222222", of: "a" }]);
  assert.equal(loop.length, 2);
  const gone = without({ style: TEQLI, tokens }, "main", "accent"), t = (id: string) => gone.tokens.find((x) => x.id === id);
  assert.equal(t("main"), undefined); assert.equal(t("button-fill")!.value, TEQLI.secondary);
  const left = without({ style: TEQLI, tokens }, "main");
  assert.equal(left.tokens.find((x) => x.id === "button-fill")!.value, TEQLI.primary);
  const again = resolved(bare(left).style, bare(left).tokens);
  assert.ok(!again.some((x) => x.id === "main")); assert.equal(again.find((x) => x.id === "button-fill")!.value, TEQLI.primary);
});

test("only names that fit are offered, and typing finds them", () => {
  const tokens = resolved(TEQLI), named = (prop: string, typed: string) => findNames(tokens, prop, typed, TEQLI).flatMap(([, l]) => l.map((t) => t.name));
  assert.ok(named("fill", "/pri").includes("Action/Normal")); assert.ok(named("fill", "/pri").includes("Palette/Primary/500"));
  assert.ok(named("cornerRadius", "").every((n) => /Corners/.test(n))); assert.ok(named("gap", "16").includes("Space/16"));
  assert.ok(tokens.every((t) => t.type !== "words" || fits("words", t, TEQLI)));
  assert.equal(new Set(tokens.map((t) => t.name)).size, tokens.length); assert.equal(new Set(tokens.map((t) => t.id)).size, tokens.length);
});

test("an old brand becomes a style, and the names become code", () => {
  const s = fromBrand({ name: "Nook", main: "#1F6B4A", accent: "#F08A5D", paper: "#FFFFFF", ink: "#16301F", enter: "slide-up" });
  assert.deepEqual([s.style.name, s.style.primary, s.style.secondary, s.style.text, s.style.moves.arrive], ["Nook", "#1F6B4A", "#F08A5D", "#16301F", "slide-up"]);
  const tokens = resolved(s.style);
  assert.match(asCode(tokens, "css"), /--action-normal: #1F6B4A;/); assert.match(asCode(tokens, "css"), /prefers-color-scheme: dark/);
  assert.match(asCode(tokens, "dart"), /static const actionNormal = Color\(0xFF1F6B4A\);/);
  assert.match(asCode(tokens, "kotlin"), /val corners\w+ = 12.dp/); assert.match(asCode(tokens, "swift"), /static let actionNormal = Color\(red:/);
  assert.ok(PAIRS.length >= 3); assert.ok(standard(s.style).length > 150);
});

test("an app to start from has nothing wrong with it, in every look", () => {
  const p = split(dress(anApp()));
  assert.deepEqual(p.pages[0].screens.map((id) => p.parts[id].board.name), ["Welcome", "Sign up", "Code", "Home"]);
  assert.deepEqual(troubles(p), []);
  assert.deepEqual(p.shared.style!.fonts, TEQLI.fonts);
  const home = Object.values(p.parts).find((x) => x.board.name === "Home")!;
  assert.ok(home.board.scroll && home.board.height > home.board.scroll, "home is longer than a phone, so it scrolls");
  assert.ok(home.nodes!.find((n) => n.element?.kind === "tabs")!.fixed, "and its tabs stay put");
  for (const part of Object.values(p.parts)) for (const n of part.nodes ?? []) if (n.link?.to) assert.ok(p.parts[n.link.to], "links lead to a screen that is there");
  for (const look of ["clean", "soft", "playful"] as const) for (const part of Object.values(p.parts)) {
    const doc = { ...clone(p.shared), ...clone(part) } as Doc;
    wear(doc, { style: { ...doc.style!, look }, tokens: [] }); settle(doc);
    const tops = doc.nodes!.filter((n) => !n.rig?.parent && !n.part && !n.fixed && n.look.height < 700).sort((a, b) => a.look.y - b.look.y);
    for (let i = 1; i < tops.length; i++) if (tops[i].type !== "ellipse" && tops[i - 1].look.x === tops[i].look.x) assert.ok(tops[i].look.y - tops[i].look.height / 2 >= tops[i - 1].look.y + tops[i - 1].look.height / 2 - 1, `${look}, ${part.board.name}: ${tops[i].id} is on ${tops[i - 1].id}`);
  }
});

test("the first designs shown are of many kinds", () => {
  const first = mixed(TEMPLATES).slice(0, 10);
  assert.equal(new Set(first.map((t) => t.category)).size, 10);
  assert.equal(mixed(TEMPLATES).length, TEMPLATES.length);
});

test("each save of a style is the next edition, with what it changed", async () => {
  const kept = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  const { saveStyle, since, goneFrom } = await import("../src/lib/style");
  const sheet = sheetOf({ ...aBlank(), style: clone(TEQLI) } as Doc, TEQLI);
  const one = await saveStyle(sheet);
  assert.equal(one.edition, 1);
  await new Promise((r) => setTimeout(r, 2));
  const mine = { ...sheet, style: { ...sheet.style, from: { id: one.id, made: one.made } } };
  const two = await saveStyle(mine, [], "  A warmer main colour ");
  assert.equal(two.id, one.id);
  assert.equal(two.edition, 2);
  assert.deepEqual(two.notes!.map((n) => [n.edition, n.note ?? "", !!n.big]), [[1, "", false], [2, "A warmer main colour", false]]);
  await new Promise((r) => setTimeout(r, 2));
  const fewer = without(mine, mine.tokens.at(-1)!.id);
  const three = await saveStyle(fewer, [], "Tidied up");
  assert.equal(three.edition, 3);
  assert.ok(three.notes!.at(-1)!.big, "taking a name out is a big change");
  assert.deepEqual(three.notes!.at(-1)!.gone, goneFrom(sheet, fewer));
  // A design on edition 1 is told about 2 and 3.
  assert.deepEqual(since(three, one.made).map((n) => n.edition), [2, 3]);
});
