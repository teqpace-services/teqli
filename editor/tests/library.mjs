// The library, the way a person uses it: elements, fields, going away and a sign-up that works, in headless
// Chrome. Run with `node tests/library.mjs` after `pnpm build`. SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";

const root = new URL("../..", import.meta.url).pathname;
const shots = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), "teqli-"));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".ttf": "font/ttf" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
  try {
    const body = readFileSync(join(root, path.endsWith("/") ? path + "index.html" : path));
    res.setHeader("content-type", TYPES[extname(path)] ?? "text/html");
    res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
let failed = false;
const page = await browser.newPage({ viewport: { width: 1400, height: 860 } });
page.setDefaultTimeout(8000);
try {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon|\/api\/me$/.test(m.location().url) && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/editor/dist/`);
  // ---- the library: elements, real fields, going away, and three screens that work
  const button = (name) => page.getByRole("button", { name, exact: true }), tab = (name) => page.getByRole("tab", { name, exact: true });
  const saved = async () => { await page.waitForTimeout(350); return page.evaluate(() => JSON.parse(localStorage.getItem("teqli.editor.doc"))); };
  await button("Back to the design").click(); await tab("Insert").click();
  await page.getByLabel("Search the library").fill("switch"); await button("Add switch").click();
  let d = await saved();
  const turned = d.nodes.find((x) => x.element?.kind === "switch");
  assert.ok(d.style && d.tokens.some((x) => x.id === "ink"), "the first element brings a style");
  assert.ok(d.nodes.filter((x) => x.part === turned.id).length > 3, "it is drawn from parts");
  await page.locator("#node-text").fill("Wake me up");
  d = await saved();
  assert.ok(d.nodes.some((x) => x.part === turned.id && x.look.text === "Wake me up"), "its words change");
  await page.getByLabel("Search the library").fill(""); await button("Add button").click();
  await tab("Life").click(); await page.getByText("What your app can tell it").waitFor();
  assert.equal(await page.getByRole("button", { name: /^Pop out/ }).count(), 0, "an element opens and closes by itself");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.mouse.click(710, 480);
  await tab("Life").click(); await button("Goes away").click();
  await page.getByRole("button", { name: /^Fly off/ }).click();
  d = await saved();
  const gone = d.nodes.find((x) => x.tracks?.some((k) => k.timeline === "leave"));
  assert.ok(gone && d.inputs.some((i) => i.id === `${gone.id}.shown` && i.default === true), "it goes when told");
  await button("Play").click();
  await page.waitForFunction(() => document.querySelector("teqli-player")?.scene);
  const shows = () => page.evaluate((id) => document.querySelector("teqli-player").scene.node(JSON.parse(localStorage.getItem("teqli.editor.doc")).nodes.findIndex((x) => x.id === id)).opacity, gone.id);
  assert.ok((await shows()) > 0.9, "there at first");
  await page.evaluate((id) => document.querySelector("teqli-player").setInput(`${id}.shown`, false), gone.id); await page.waitForTimeout(1100);
  assert.ok((await shows()) < 0.05, "and then it is gone");
  await page.evaluate((id) => document.querySelector("teqli-player").setInput(`${id}.shown`, true), gone.id); await page.waitForTimeout(400);
  assert.ok((await shows()) > 0.9, "and back");
  await page.keyboard.press("Escape");
  await tab("Screens").click(); await page.getByRole("button", { name: /^Sign up, code, welcome/ }).click();
  const phone = page.locator(".screen teqli-player");
  await phone.getByRole("button", { name: "Send my code" }).press("Enter");
  await page.locator("tspan", { hasText: "Tell us what to call you" }).waitFor();
  await phone.getByLabel("Your name").fill("Ada Obi"); await phone.getByLabel("Email").first().fill("ada@me.com");
  await phone.getByRole("button", { name: "Send my code" }).press("Enter");
  await phone.getByLabel("Your code").waitFor(); await page.waitForTimeout(700); // until the screen has arrived
  await phone.getByLabel("Your code").fill("0000"); await phone.getByRole("button", { name: "Check it" }).press("Enter");
  await page.locator("tspan", { hasText: "the code we sent" }).waitFor();
  await phone.getByLabel("Your code").fill("4207"); await phone.getByRole("button", { name: "Check it" }).press("Enter");
  await page.waitForFunction(() => document.querySelector(".screen teqli-player").screen === "flow3");
  await page.waitForTimeout(700); await page.screenshot({ path: join(shots, "24-sign-up.png") });
  await button("Add these 3 screens").click();
  await page.getByText("Three screens added").waitFor();
  assert.equal((await saved()).screens.length, 3, "three more, beside the one there was");
  // A website's home page: one long screen that scrolls, with a heading that writes itself in.
  await tab("Screens").click(); await page.getByRole("button", { name: /^A home page/ }).click();
  await page.locator(".device.wide teqli-player").waitFor();
  await button("Add this screen").click();
  await page.getByText("A screen added").waitFor();
  const home = (await saved()).screens.find((s) => s.board.width === 1440);
  assert.ok(home.board.width === 1440 && home.board.scroll === 900 && home.board.height > 1500, "a tall page that scrolls");
  assert.equal(home.nodes.find((n) => n.id === "title").look.writeBy, "words", "its heading writes itself in");
  assert.deepEqual(errors, [], "errors on the page");
  console.log("ok: elements, their words and looks, leaving, the sign-up flow, a home page");
} catch (e) {
  failed = true;
  await page.screenshot({ path: join(shots, "failed.png") }).catch(() => {});
  console.error(e, errors);
} finally {
  await browser.close();
  server.close();
  console.log("files in", shots);
}
process.exitCode = failed ? 1 : 0;
