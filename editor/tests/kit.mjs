// What the smaller browser checks share: a server, a browser, and an editor with an empty design in it.
// Each check is a file of its own, so they can run side by side. SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { chromium, firefox, webkit } from "playwright-core";

const root = new URL("../..", import.meta.url).pathname, DIST = process.env.DIST ?? "editor/dist";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".ttf": "font/ttf" };
export const shots = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), "teqli-"));

export async function editorPage({ width = 1400, height = 860, doc, pro = true, context = {} } = {}) {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
    try { const body = readFileSync(join(root, path.endsWith("/") ? `${path}index.html` : path)); res.setHeader("content-type", TYPES[extname(path)] ?? "text/html"); res.end(body); } catch { res.statusCode = 404; res.end(); }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const which = process.env.BROWSER ?? "chrome", browser = which === "firefox" ? await firefox.launch() : which === "webkit" ? await webkit.launch() : await chromium.launch({ channel: "chrome", headless: true });
  const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true, ...context }), page = await ctx.newPage(), errors = [], base = `http://127.0.0.1:${server.address().port}`;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon|\/api\/me$/.test(m.location().url) && errors.push(m.text()));
  await page.goto(`${base}/${DIST}/`);
  await page.getByRole("dialog", { name: "Start" }).waitFor();
  await page.getByRole("button", { name: "Back to the design" }).click();
  await page.getByRole("button", { name: "Left pupil", exact: true }).waitFor();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const saved = async () => { await page.waitForTimeout(350); return page.evaluate(() => JSON.parse(localStorage.getItem("teqli.editor.doc"))); };
  const at = async (x, y) => { const b = await page.locator(".paper").first().boundingBox(), d = await saved(); return [b.x + (x / d.board.width) * b.width, b.y + (y / d.board.height) * b.height]; };
  const click = async (x, y, o) => page.mouse.click(...(await at(x, y)), o);
  const drag = async (x0, y0, x1, y1) => { const a = await at(x0, y0), b = await at(x1, y1); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up(); };
  const open = async (d) => {
    const [c] = await Promise.all([page.waitForEvent("filechooser"), page.keyboard.press("ControlOrMeta+o")]);
    await c.setFiles({ name: "test.teq.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(d)) });
    await page.waitForFunction((id) => JSON.parse(localStorage.getItem("teqli.editor.doc") ?? "{}").board?.id === id, d.board.id);
  };
  const find = async (name) => { await page.keyboard.press("ControlOrMeta+k"); await page.keyboard.type(name); await page.keyboard.press("Enter"); };
  if (pro && await page.evaluate(() => !!document.querySelector('[aria-label="Simple or Pro"] [aria-pressed="true"]')?.textContent.includes("Simple"))) await find("Switch between Simple and Pro");
  if (doc) await open(doc);
  return {
    page, base, errors, browser, button, saved, at, click, drag, open, find, shot: (name) => page.screenshot({ path: join(shots, `${name}.png`) }),
    /** Runs the check, says how it went, and tidies up. */
    async run(name, job) {
      let bad = false;
      try { await job(); assert.deepEqual(errors, [], "no errors on the page"); console.log(`ok: ${name}`); }
      catch (e) { bad = true; console.error(e); await page.screenshot({ path: join(shots, "failed.png") }).catch(() => {}); console.error("errors:", errors, `\npictures: ${shots}`); }
      await browser.close(); server.close(); process.exit(bad ? 1 : 0);
    },
  };
}
export const board = (over = {}, nodes = [], more = {}) => ({ format: "teq", formatVersion: "0.0.7", name: "Test", board: { id: "b1", type: "animated", width: 400, height: 300, background: "#FFFFFF", ...over }, inputs: [], nodes, ...more });
export const rect = (id, x, y, width, height, look = {}, more = {}) => ({ id, type: "rect", name: id, look: { x: x + width / 2, y: y + height / 2, width, height, fill: "#BC2229", ...look }, ...more });
