// The roadmap's gate, done by a script in headless Chrome: draw a button and a
// mascot, give them life, export, and see the file react in another web page.
// Run with `pnpm e2e`. Set SHOTS=<folder> to keep screenshots and the export.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";

const root = new URL("../..", import.meta.url).pathname;
const shots = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), "teqli-"));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json" };
let exported = "";
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (path === "/host.html") {
    res.setHeader("content-type", "text/html");
    return res.end(`<script type="module" src="/bindings/web/player.js"></script><teqli-player src="/out.teq.json" style="width:800px"></teqli-player>`);
  }
  if (path === "/out.teq.json") return res.end(exported);
  try {
    const body = readFileSync(join(root, path.endsWith("/") ? path + "index.html" : path));
    res.setHeader("content-type", TYPES[extname(path)] ?? "text/html");
    res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 820 }, acceptDownloads: true });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon|\/api\/me$/.test(m.location().url) && errors.push(m.text()));
  await page.goto(`${url}/editor/dist/`);
  await page.getByRole("button", { name: /^Left pupil( Alive)?$/ }).waitFor(); // first visit opens the mascot, under the start screen
  await page.screenshot({ path: join(shots, "1-first-visit.png") });
  await page.getByRole("button", { name: "Back to the design" }).click();

  const menu = async (name) => { await page.locator("summary").first().click(); await page.getByRole("button", { name, exact: true }).click(); };
  await menu("New");
  await page.getByText("Nothing here yet").waitFor();

  // Board positions to screen positions.
  const at = async (x, y) => {
    const b = await page.locator(".paper").boundingBox();
    return [b.x + (x / 800) * b.width, b.y + (y / 560) * b.height];
  };
  const drag = async (x0, y0, x1, y1) => {
    await page.mouse.move(...(await at(x0, y0))); await page.mouse.down();
    await page.mouse.move(...(await at((x0 + x1) / 2, (y0 + y1) / 2))); await page.mouse.move(...(await at(x1, y1)), { steps: 4 });
    await page.mouse.up();
  };
  const value = (name) => page.getByLabel(name, { exact: true }).inputValue().then(Number);
  const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, expected about ${b}`);

  // A button with a label.
  await page.keyboard.press("r");
  await drag(80, 420, 260, 480);
  near(await value("Width"), 180, 2, "drawn width");
  near(await value("Centre X"), 170, 2, "drawn centre");
  await page.getByRole("textbox", { name: "Words", exact: true }).fill("Say hi");
  await page.getByRole("tab", { name: "Life" }).click();
  await page.getByRole("button", { name: /^Bouncy/ }).click();

  // A mascot with eyes.
  await page.keyboard.press("o");
  await drag(340, 160, 520, 330);
  await page.getByRole("button", { name: /^Playful/ }).click();
  await page.getByRole("button", { name: "Give it eyes" }).click();
  await page.screenshot({ path: join(shots, "2-behave.png") });

  // Drag the mascot: its parts come too. Undo puts it back in one step.
  await page.getByRole("tab", { name: "Look" }).click();
  const x0 = await value("Centre X");
  await drag(430, 310, 560, 310);
  near(await value("Centre X"), x0 + 130, 8, "moved");
  await page.getByRole("button", { name: /^Left eye( Alive)?$/ }).click();
  near(await value("Centre X"), x0 + 130 - 180 * 0.17, 9, "eye came along");
  await page.keyboard.press("Control+z");
  near(await value("Centre X"), x0 - 180 * 0.17, 2, "undo moved the eye back");

  // Resize and turn with the handles.
  await page.getByRole("button", { name: /^Rectangle 1( Alive)?$/ }).click();
  await drag(260, 480, 300, 500);
  near(await value("Width"), 220, 3, "resized");
  near(await value("Centre X"), 190, 3, "other corner stayed put");
  await page.keyboard.press("Control+z");
  near(await value("Width"), 180, 2, "undo resize");

  // An app input and a reaction that waits for it.
  await page.getByRole("tab", { name: "Life" }).click();
  await page.getByRole("button", { name: "What the app tells it" }).click();
  await page.getByRole("button", { name: "Add on/off" }).click();
  await page.getByLabel("Input name").fill("happy"); await page.keyboard.press("Tab");
  await page.getByRole("button", { name: "Add a sentence" }).click();
  await page.getByLabel("When", { exact: true }).nth(1).selectOption({ label: "happy is on" });
  await page.screenshot({ path: join(shots, "3-reactions.png") });

  // Play: the mascot leans in, the button reports presses.
  const player = (p) => p.locator("teqli-player");
  const live = (p, id) => player(p).evaluate((el, id) => ({ ...el.scene.node(el.scene.nodeIndex(id)) }), id);
  const react = async (p, doc, label) => {
    const find = (name) => doc.nodes.find((n) => n.name === name);
    const body = find("Ellipse 1"), button = find("Rectangle 1");
    await p.waitForFunction(() => document.querySelector("teqli-player")?.scene);
    const box = await player(p).boundingBox(), k = box.width / 800;
    const to = (x, y) => [box.x + x * k, box.y + y * k];
    for (let i = 0; i < 30; i++) { await p.mouse.move(...to(700 + i, 245)); await p.waitForTimeout(30); }
    const b = await live(p, body.id), pupil = await live(p, find("Left pupil").id), eye = await live(p, find("Left eye").id);
    assert.ok(b.x > body.look.x + 15, `${label}: the mascot should lean in, moved ${b.x - body.look.x}`);
    assert.ok(pupil.x > eye.x + 2, `${label}: the pupil should look right`);
    await p.mouse.move(...to(button.look.x, button.look.y));
    await p.mouse.down(); await p.mouse.up();
    let widest = 0;
    for (let i = 0; i < 12; i++) { widest = Math.max(widest, (await live(p, button.id)).scaleX); await p.waitForTimeout(16); }
    assert.ok(widest > 1.04, `${label}: the button should squash, widest ${widest}`);
  };
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("teqli.editor.doc")));
  await page.waitForTimeout(400);
  const doc = await saved();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await react(page, doc, "editor");
  assert.match(await page.getByRole("log").innerText(), /Rectangle 1: pressed/);
  await page.getByRole("checkbox", { name: "happy" }).check();
  await page.screenshot({ path: join(shots, "4-play.png") });
  await page.getByRole("button", { name: "Back to editing" }).click();
  await page.waitForTimeout(400);
  assert.deepEqual(await saved(), doc, "playing must not change the design");

  // Export everything, then use the .teq file in a page that isn't the editor.
  const save = async (name, file) => {
    await page.getByText("Share", { exact: true }).click();
    const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name }).click()]);
    await d.saveAs(join(shots, file));
    return readFileSync(join(shots, file));
  };
  exported = (await save(".teq file, live", "out.teq.json")).toString();
  const png = await save("PNG picture", "out.png");
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1600, 1120], "PNG size");
  assert.match((await save("SVG picture", "out.svg")).toString(), /^<svg .*Say hi/s);
  const host = await browser.newPage({ viewport: { width: 820, height: 600 } });
  host.on("pageerror", (e) => errors.push(e.message));
  await host.goto(`${url}/host.html`);
  await react(host, JSON.parse(exported), "other page");

  // Closing and coming back keeps the work; a bad file is refused and changes nothing.
  await page.reload();
  await page.getByRole("button", { name: /^Rectangle 1( Alive)?$/ }).waitFor();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), menu("Open…")]);
  await chooser.setFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from('{"format":"nope"}') });
  await page.getByText(/couldn't be opened/).waitFor();
  assert.equal(await page.getByRole("button", { name: /^Rectangle 1( Alive)?$/ }).count(), 1);

  await page.setViewportSize({ width: 390, height: 780 });
  await page.screenshot({ path: join(shots, "5-narrow.png") });
  assert.deepEqual(errors, [], "errors on the page");
  console.log("ok: drawn, played, exported and reacting in another page");
} catch (e) {
  failed = true;
  console.error(e, errors);
} finally {
  await browser.close();
  server.close();
  console.log("files in", shots);
}
process.exitCode = failed ? 1 : 0;
