// The editor beside a chat, on a design in Google Drive: the online connector in a pretend Claude, with a pretend Google.
// node tests/chat-online.mjs [folder for pictures]. Needs `pnpm build:agent && pnpm build:chat` first.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PORT = 4395, shots = process.argv[2], host = spawn(process.execPath, [new URL("../../mcp/test/host.mjs", import.meta.url).pathname, String(PORT), "online"], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r, no) => { host.stdout.once("data", r); host.once("exit", () => no(new Error("the pretend Claude didn't start"))); });
const browser = await chromium.launch({ channel: "chrome", headless: true }), url = `http://localhost:${PORT}`;
const until = async (what, f, ms = 12_000) => { for (const end = Date.now() + ms; ;) { let v; try { v = await f(); } catch { /* not yet */ } if (v) return v; if (Date.now() > end) throw new Error(`Never happened: ${what}`); await new Promise((r) => setTimeout(r, 80)); } };
let step = "opens", page;
try {
  page = await browser.newPage({ viewport: { width: 1800, height: 860 } }); page.setDefaultTimeout(10_000);
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${url}/?wide`);
  const id = /tools\/call","params":|"([0-9a-f]{32})"/.exec(await page.content())[1], look = async (n) => (await (await fetch(`${url}/drive?id=${id}`)).json()).nodes.find((x) => x.id === n).look;
  const claude = (changes) => page.evaluate(([p, c]) => window.rpc("tools/call", { name: "teqli_edit", arguments: { path: p, changes: c } }), [id, changes]);
  const f = page.frameLocator("#view"), title = f.locator('.stage [data-id="title"]').first(); await title.waitFor();
  const middle = async () => { const b = await title.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  step = "drag";
  const was = (await look("title")).y, [x, y] = await middle();
  await page.mouse.click(x, y); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 10, y + 60, { steps: 5 }); await page.mouse.up();
  await until("the drag is in Drive", async () => Math.abs((await look("title")).y - was) > 20);
  step = "type";
  await page.mouse.dblclick(...(await middle())); const words = f.locator("#node-text, #quick-text").first(); await words.fill("Zuri and Kofi");
  await until("the words are in Drive", async () => (await look("title")).text === "Zuri and Kofi");
  step = "Claude changes it";
  await claude([{ op: "set", id: "title", look: { fontSize: 64 } }, { op: "add", type: "text", look: { text: "From Claude", left: 400, top: 60, width: 300, fontSize: 40 } }]);
  await f.locator(".stage", { hasText: "From Claude" }).first().waitFor();
  assert.equal((await look("title")).text, "Zuri and Kofi"); assert.equal((await look("title")).fontSize, 64);
  step = "Claude is told";
  await until("Claude has the link", () => page.evaluate((i) => window.told?.includes(`teqli.teqpace.com/p/${i}`), id));
  step = "share";
  await f.locator(".share summary").first().click(); await f.getByRole("button", { name: "Share a link" }).click();
  assert.equal(await f.getByLabel("Link", { exact: true }).inputValue(), `teqli.teqpace.com/p/${id}`);
  if (shots) await page.screenshot({ path: join(shots, "online-share.png") });
  assert.deepEqual(errors, []);
  console.log("The editor beside the chat, on Google Drive: all good.");
} catch (e) { console.error(`FAILED at ${step}: ${e.message}`); process.exitCode = 1; if (shots) await page?.screenshot({ path: join(shots, "online-failed.png") }).catch(() => {}); }
finally { await browser.close(); host.kill(); }
