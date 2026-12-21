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
  const lottie = join(out, "x.json");
  assert.equal(run("render", file, "-o", lottie, "--timeline", "go", "--seconds", "1").code, 0);
  const a = JSON.parse(readFileSync(lottie)), move = a.layers.find((l) => l.nm === "a").ks.p;
  assert.deepEqual([a.w, a.op, move.a, move.k[0].s[0], move.k.at(-1).s[0]], [100, 30, 1, 20, 80]);
  assert.equal(run("render", file, "-o", join(out, "x.lottie")).code, 0);
  assert.ok(readFileSync(join(out, "x.lottie"), "latin1").startsWith("PK"));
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

test("merge makes one for each row", () => {
  const card = join(out, "card.teq.json"), table = join(out, "people.csv"), to = join(out, "people");
  const name = { id: "n", type: "text", look: { x: 50, y: 20, width: 40, height: 15, text: "{{Name}}", fontSize: 12 } }, photo = { id: "p", type: "image", name: "{{Photo}}", look: { x: 50, y: 40, width: 10, height: 10 } };
  writeFileSync(card, JSON.stringify({ ...doc, timelines: [], inputs: [], assets: {}, nodes: [name, photo] }));
  writeFileSync(join(out, "dot.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
  writeFileSync(table, 'name,Photo\n"Adé, Ọlá",dot.png\nOluwaseunfunmi Adebayo-Ogunbanjo,none.png\n');
  const r = run("merge", card, table, "-o", to, "--kind", "teq");
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /2 files[\s\S]*not found: none\.png/);
  const a = JSON.parse(readFileSync(join(to, "Ade-Ola.teq.json"))), b = JSON.parse(readFileSync(join(to, "Oluwaseunfunmi-Adebayo-Ogunbanjo.teq.json")));
  assert.equal(a.nodes[0].look.text, "Adé, Ọlá"); assert.equal(a.nodes[0].look.fontSize, 12); assert.equal(a.assets["row-p"].width, 1);
  assert.ok(b.nodes[0].look.fontSize < 8, "a long name is made to fit"); assert.ok(b.nodes[0].look.width <= 92.1);
  assert.equal(run("merge", card, table, "-o", to).code, 0);
  assert.ok(readFileSync(join(to, "Ade-Ola.png"), "latin1").startsWith("\x89PNG"));
  writeFileSync(table, "Person\nAda\n");
  assert.match(run("merge", card, table, "-o", to).text, /no column called "Name" or "Photo"/);
});

test("diff says what changed, and merge joins two people's work", () => {
  const save = (name, d) => { const f = join(out, name); writeFileSync(f, JSON.stringify(d, null, 2)); return f; };
  const base = save("base.teq.json", doc), ours = structuredClone(doc), theirs = structuredClone(doc), clash = structuredClone(doc);
  ours.nodes[0].look.x = 40;
  theirs.nodes[0].look.fill = "#0000FF";
  theirs.nodes.push({ id: "dot", type: "ellipse", name: "Dot", look: { x: 10, y: 10, width: 8, height: 8, fill: "#00AA55" } });
  clash.nodes[0].look.x = 70;
  const o = save("ours.teq.json", ours), t = save("theirs.teq.json", theirs), c = save("clash.teq.json", clash);
  let r = run("diff", base, t);
  assert.equal(r.code, 0);
  assert.match(r.text, /~ .*red → blue/);
  assert.match(r.text, /\+ Added Dot/);
  assert.match(run("diff", base, base).text, /Nothing changed/);
  // Git hands an outside diff seven things.
  assert.match(run("diff", "d.teq.json", base, "0", "100644", t, "0", "100644").text, /^d\.teq\.json\n[\s\S]*Added Dot/);
  const joined = join(out, "joined.teq.json");
  r = run("merge", base, o, t, "-o", joined);
  assert.equal(r.code, 0, r.text);
  const j = JSON.parse(readFileSync(joined, "utf8"));
  assert.equal(j.nodes[0].look.x, 40);
  assert.equal(j.nodes[0].look.fill, "#0000FF");
  assert.ok(j.nodes.some((n) => n.id === "dot"));
  assert.equal(run("validate", joined).code, 0);
  // Both moved the same thing: ours stays, the clash is told, and Git hears it.
  r = run("merge", base, o, c, "-o", joined);
  assert.equal(r.code, 1);
  assert.match(r.text, /both changed/);
  assert.equal(JSON.parse(readFileSync(joined, "utf8")).nodes[0].look.x, 40);
  // Without -o it writes into ours, as Git needs.
  assert.equal(run("merge", base, o, t, "d.teq.json").code, 0);
  assert.ok(JSON.parse(readFileSync(o, "utf8")).nodes.some((n) => n.id === "dot"));
});

test("report tells a pull request what changed, with pictures", () => {
  const repo = mkdtempSync(join(tmpdir(), "teqli-report-")), git = (...a) => spawnSync("git", ["-C", repo, ...a], { encoding: "utf8" });
  git("init", "-q", "-b", "main"); git("config", "user.email", "t@t"); git("config", "user.name", "T");
  writeFileSync(join(repo, "a.teq.json"), JSON.stringify(doc)); git("add", "-A"); git("commit", "-qm", "one");
  writeFileSync(join(repo, "a.teq.json"), JSON.stringify({ ...doc, nodes: [{ ...doc.nodes[0], look: { ...doc.nodes[0].look, fill: "#0000FF" } }, doc.nodes[1]] }));
  git("commit", "-qam", "two");
  const r = spawnSync(process.execPath, [here("teqli.js"), "report", "HEAD~1", "-o", "pics"], { cwd: repo, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const text = readFileSync(join(repo, "pics/report.md"), "utf8");
  assert.match(text, /### a\.teq\.json[\s\S]*red → blue[\s\S]*before: a\.teq\.json\.before\.png, after: a\.teq\.json\.after\.png/);
  assert.ok(readFileSync(join(repo, "pics/a.teq.json.after.png"), "latin1").startsWith("\x89PNG"));
});
