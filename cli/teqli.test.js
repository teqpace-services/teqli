import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const out = mkdtempSync(join(tmpdir(), "teqli-cli-")), here = (p) => new URL(p, import.meta.url).pathname;
const run = (...args) => { const r = spawnSync(process.execPath, [here("teqli.js"), ...args], { encoding: "utf8" }); return { code: r.status, text: r.stdout + r.stderr }; };
const doc = {
  format: "teq", formatVersion: "0.0.3", name: "T", board: { id: "b", width: 100, height: 50, background: "#FFFFFF" },
  inputs: [{ id: "on", type: "boolean", default: false }], timelines: [{ id: "go", duration: 1 }],
  assets: { old: { type: "image/png", data: "AAAA" } },
  nodes: [
    { id: "a", type: "rect", look: { x: 20, y: 25, width: 20, height: 20, fill: "#FF0000" }, layout: {}, tracks: [{ timeline: "go", property: "x", keys: [{ t: 0, v: 0, ease: "linear" }, { t: 1, v: 60 }] }],
      behavior: { rules: [{ when: { input: "on", is: true }, then: [{ state: "big" }] }] }, states: { big: { scale: 2, duration: 0.1 } } },
    { id: "t", type: "text", look: { x: 50, y: 25, width: 80, height: 20, text: "Ẹ káàárọ̀", fontSize: 12 } },
  ],
};
const file = join(out, "a.teq.json");
writeFileSync(file, JSON.stringify(doc, null, 2));

test("validate says what's wrong", () => {
  assert.equal(run("validate", file).code, 0);
  const bad = join(out, "bad.json");
  writeFileSync(bad, JSON.stringify({ ...doc, nodes: [{ ...doc.nodes[0], rig: { parent: "zz" } }] }));
  const r = run("validate", file, bad);
  assert.equal(r.code, 1);
  assert.match(r.text, /a\.teq\.json: ok, 2 layers[\s\S]*bad\.json: .*zz/);
  assert.match(run("validate", "nowhere.json").text, /can't be read/);
});

test("render makes every kind of file, at any moment", () => {
  for (const [ext, start] of [["png", "\x89PNG"], ["jpg", "\xff\xd8"], ["pdf", "%PDF"], ["svg", "<svg"]]) {
    const r = run("render", file, "-o", join(out, `x.${ext}`));
    assert.equal(r.code, 0, r.text);
    assert.ok(readFileSync(join(out, `x.${ext}`), "latin1").startsWith(start), ext);
  }
  const svg = (...args) => { const f = join(out, "m.svg"); assert.equal(run("render", file, "-o", f, ...args).code, 0); return readFileSync(f, "utf8"); };
  assert.match(svg("--timeline", "go", "--at", "0.5"), /translate\(50 25\)/);
  assert.match(svg("--input", "on=true", "--at", "1"), /scale\(2 2\)/);
  assert.equal(svg("--at", "0.3"), svg("--at", "0.3"), "the same every time");
  assert.match(run("render", file, "-o", join(out, "x.png"), "--input", "nope=1").text, /no input called "nope"/);
  assert.equal(run("render", file, "-o", "x.bmp").code, 1);
});

test("build leaves out what players don't use", () => {
  const small = join(out, "s.json");
  assert.equal(run("build", file, "-o", small, "--page", join(out, "page")).code, 0);
  const d = JSON.parse(readFileSync(small));
  assert.equal(d.assets, undefined); assert.equal(d.nodes[0].layout, undefined); assert.equal(d.nodes[0].tracks.length, 1);
  assert.match(readFileSync(join(out, "page/index.html"), "utf8"), /teqli-player/);
});

test("render --print makes a file for a print shop", () => {
  const pdf = join(out, "p.pdf"), r = run("render", file, "-o", pdf, "--print", "--width", "90", "--bleed", "3");
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /90 × 45 mm, PDF\/X-4/);
  const s = readFileSync(pdf, "latin1");
  assert.match(s, /\/TrimBox/); assert.match(s, /GTS_PDFX/); assert.doesNotMatch(s, /DeviceRGB|ICCBased/);
  assert.match(run("render", file, "-o", pdf, "--print", "--flat", "--no-marks").text, /PDF\/X-1a/);
  assert.match(run("render", file, "-o", join(out, "p.png"), "--print").text, /makes a \.pdf/);
  assert.match(run("render", file, "-o", pdf, "--print", "--profile", file).text, /colour profile can't be used/);
});
