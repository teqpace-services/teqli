// The editor beside a chat with Claude, tried by hand in a pretend Claude: node tests/chat.mjs [folder for pictures].
// Needs `pnpm build:agent && pnpm build:chat` first.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PORT = 4197, shots = process.argv[2], host = spawn(process.execPath, [new URL("../../mcp/test/host.mjs", import.meta.url).pathname, String(PORT)], { stdio: ["ignore", "pipe", "inherit"] });
const home = String(await new Promise((r) => host.stdout.once("data", r))).trim().split("designs in ")[1];
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
const until = async (what, f, ms = 8000) => { for (const end = Date.now() + ms; ;) { let v; try { v = await f(); } catch { /* not yet */ } if (v) return v; if (Date.now() > end) throw new Error(`Never happened: ${what}`); await new Promise((r) => setTimeout(r, 60)); } };
try {
  const one = async ([name, query, width]) => { let step = "opens"; try {
    const file = join(home, `${name}.teq.json`), page = await browser.newPage({ viewport: { width, height: 860 } });
    page.setDefaultTimeout(8000);
    const doc = () => JSON.parse(readFileSync(file, "utf8")), look = (id) => doc().nodes.find((n) => n.id === id).look;
    page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/favicon|404/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
    await page.goto(`http://localhost:${PORT}/?none`);
    const claude = async (tool, args) => { const r = await page.evaluate(([n, a]) => window.rpc("tools/call", { name: n, arguments: a }), [tool, args]); assert.ok(!r.result?.isError, JSON.stringify(r.result?.content?.[0])); return r.result; };
    step = "opens";
    await claude("teqli_create", { template: "events-wedding-invitation", path: `${name}.teq.json`, name });
    const asMade = readFileSync(file, "utf8");
    await page.goto(`http://localhost:${PORT}/?${query}&path=${name}.teq.json`);
    const f = page.frameLocator("#view"), title = f.locator('.stage [data-id="title"]').first();
    await title.waitFor({ timeout: 10_000 });
    await page.waitForTimeout(2200);
    assert.equal(readFileSync(file, "utf8"), asMade, "only looking must not change the file");
    if (shots) await page.screenshot({ path: join(shots, `${name}-open.png`) });

    step = "drag";
    const middle = async () => { const b = await title.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const was = look("title"), [x, y] = await middle();
    await page.mouse.click(x, y); await page.waitForTimeout(300);
    assert.ok(Math.abs((await middle())[1] - y) < 2, "picking something must not move the design under the mouse"); await page.mouse.down(); await page.mouse.move(x + 20, y + 30, { steps: 4 }); await page.mouse.move(x + 30, y + 60, { steps: 4 }); await page.mouse.up();
    await until("the drag is in the file", () => Math.abs(look("title").y - was.y) > 20);
    if (shots) await page.screenshot({ path: join(shots, `${name}-picked.png`) });
    step = "Claude is told what is picked";
    await until("Claude knows", () => page.evaluate(() => /picked: .*id title/.test(window.told)));

    step = "type on the design";
    await page.mouse.dblclick(...(await middle()));
    const words = f.locator("#node-text, #quick-text").first(); await words.waitFor(); await words.fill("Zuri and Kofi");
    await until("the words are in the file", () => look("title").text === "Zuri and Kofi");

    step = "Claude changes it";
    await claude("teqli_edit", { path: `${name}.teq.json`, changes: [{ op: "set", id: "title", look: { fontSize: 61 } }, { op: "add", type: "text", look: { text: "From Claude", left: 400, top: 60, width: 300, fontSize: 40 } }] });
    await f.locator(".stage", { hasText: "From Claude" }).first().waitFor({ timeout: 6000 });
    assert.equal(look("title").text, "Zuri and Kofi"); assert.equal(look("title").fontSize, 61);

    step = "both at once";
    await words.fill("Both of us");
    await claude("teqli_edit", { path: `${name}.teq.json`, changes: [{ op: "set", id: "title", look: { fontSize: 72 } }] });
    await until("both changes stay", () => look("title").text === "Both of us" && look("title").fontSize === 72);

    step = "undo takes back only the person's own";
    await f.getByRole("button", { name: "Undo" }).first().click();
    await until("undone in the file", () => look("title").text !== "Both of us" && look("title").fontSize === 72 && doc().nodes.some((n) => n.look.text === "From Claude"));

    step = "a comment goes to Claude";
    const said = () => page.evaluate(() => (window.said ?? []).map((m) => m.content[0].text)), box = f.getByRole("textbox", { name: "What should change" }), press = async () => { const [x, y] = await middle(); await page.mouse.click(x, y + 12); }; // clear of the line across it
    const done = f.getByRole("button", { name: "Done", exact: true }); if (await done.isVisible()) await done.click();
    const button = f.getByRole("button", { name: "Comment for Claude" });
    await button.first().click(); await box.waitFor(); // about what is picked
    if (shots) { await page.waitForTimeout(250); await page.screenshot({ path: join(shots, `${name}-ask-picked.png`) }); }
    await page.keyboard.press("Escape"); await box.waitFor({ state: "detached" });
    await page.mouse.click(...(await f.locator(".stage").evaluate((el) => { const r = el.getBoundingClientRect(); return [r.x + 14, r.y + r.height * 0.6]; }).then(async ([x, y]) => { const v = await page.locator("#view").boundingBox(); return [v.x + x, v.y + y]; })));
    await f.locator(".tools").getByRole("button", { name: "Comment for Claude" }).click();
    const still = JSON.stringify(look("title"));
    await press(); await box.waitFor(); await page.waitForTimeout(150);
    assert.ok(await box.evaluate((el) => el === document.activeElement), "one can type at once");
    await page.keyboard.type("Make this gold");
    if (shots) await page.screenshot({ path: join(shots, `${name}-ask.png`) });
    await page.keyboard.press("Enter");
    const [first] = await until("the message is in the chat", async () => { const s = await said(); return s.length && s; });
    assert.match(first, /\(id title\).*: Make this gold$/); assert.ok(first.includes(file), "it says which design");
    assert.equal(JSON.stringify(look("title")), still, "commenting must not change or move anything");

    step = "several comments at once";
    await page.waitForTimeout(300);
    await f.getByRole("button", { name: "Comment for Claude" }).last().click();
    await press(); await box.fill("First thing"); await f.getByRole("button", { name: "Add another" }).click();
    await page.mouse.click((await middle())[0], (await middle())[1] + 90); await box.waitFor(); await box.fill("Second thing");
    await until("comments not sent are told apart", () => page.evaluate(() => /haven't sent[\s\S]*First thing/.test(window.told)));
    if (shots) await page.screenshot({ path: join(shots, `${name}-ask-two.png`) });
    await f.getByRole("button", { name: "Send all 2" }).click();
    const both = await until("both are in one message", async () => (await said())[1]);
    assert.match(both, /1\. .*First thing\n2\. .*Second thing/);
    await until("nothing waits any more", async () => !(await f.locator(".asks .pin").count()) && page.evaluate(() => !/haven't sent/.test(window.told)));

    step = "export";
    const share = f.locator(".share summary").first();
    for (const [kind, starts] of [["PNG", "iVBOR"], ["PDF", "JVBER"]]) {
      await share.click();
      if (shots) await page.screenshot({ path: join(shots, `${name}-share.png`) });
      await page.evaluate(() => { window.gave = null; });
      await f.locator(".share").getByRole("button", { name: new RegExp(kind) }).first().click();
      await until(`${kind} was given to Claude to save`, () => page.evaluate((s) => window.gave?.blob.startsWith(s), starts), 10_000);
    }
    await page.close(); console.log(`${name}: ok`);
  } catch (e) { throw new Error(`${name}, ${step}: ${e.message}`); } };
  // At the same time, each on its own design.
  const went = await Promise.allSettled([["narrow", "wide", 1400], ["wide", "wide&theme=dark", 1900], ["strict", "wide&strict", 1400]].map(one));
  const bad = went.filter((w) => w.status === "rejected"); if (bad.length) throw new Error(bad.map((w) => w.reason.message).join("\n"));
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await page.goto(`http://localhost:${PORT}/`);
  const edit = page.frameLocator("#view").getByRole("button", { name: "Edit" }); await edit.waitFor();
  if (shots) { await page.waitForTimeout(800); await page.screenshot({ path: join(shots, "card.png") }); }
  await edit.click(); await page.frameLocator("#view").locator(".stage [data-id]").first().waitFor();
  // A chat that takes no messages: the comment is kept, and Claude can still be told to look at it.
  await page.goto(`http://localhost:${PORT}/?wide&mute`);
  const q = page.frameLocator("#view"); await q.locator('.stage [data-id="title"]').first().waitFor(); await page.waitForTimeout(500);
  const t = await q.locator('.stage [data-id="title"]').first().boundingBox();
  await page.keyboard.press("Tab"); await q.locator("body").press("c"); await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
  await q.getByRole("textbox", { name: "What should change" }).fill("Kept words"); await q.getByRole("button", { name: "Send to Claude" }).click();
  await q.getByText("do my comments").waitFor(); assert.equal(await q.locator(".asks button.pin").count(), 1);
  await until("Claude can see it", () => page.evaluate(() => /Kept words/.test(window.told)));
  if (shots) await page.screenshot({ path: join(shots, "mute.png") });
  assert.deepEqual(errors, []);
  console.log("The editor beside the chat: all good.");
} catch (e) {
  console.error(`FAILED: ${e.message}`, errors); process.exitCode = 1;
  if (shots) for (const [i, p] of browser.contexts().flatMap((c) => c.pages()).entries()) await p.screenshot({ path: join(shots, `failed-${i}.png`) }).catch(() => {});
} finally { await browser.close(); host.kill(); }
