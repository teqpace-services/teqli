// Values, code and distances for developers, in a real browser.
import assert from "node:assert/strict";
import { board, editorPage, rect } from "./kit.mjs";

const doc = board({}, [rect("Card", 50, 40, 100, 60, { cornerRadius: 12 }), rect("Dot", 200, 50, 40, 40, { fill: "#2E7D5B" })]);
const e = await editorPage({ doc, context: { permissions: ["clipboard-read", "clipboard-write"] } }), { page, button } = e;
const clip = () => page.evaluate(() => navigator.clipboard.readText());
await e.run("inspect", async () => {
  await e.click(100, 70);
  await page.getByRole("tab", { name: "Code", exact: true }).click();
  await page.getByRole("button", { name: "Copy Fill: #BC2229" }).click(); assert.equal(await clip(), "#BC2229");
  await button("Copy the code").click(); assert.match(await clip(), /border-radius: 12px;/);
  await page.getByLabel("Code for", { exact: true }).selectOption("swiftui"); await button("Copy the code").click(); assert.match(await clip(), /RoundedRectangle\(cornerRadius: 12\)/);
  const before = await e.saved();
  await page.mouse.move(...(await e.at(220, 70))); await page.keyboard.down("Alt"); await page.mouse.move(...(await e.at(221, 71)));
  assert.deepEqual(await page.locator("g.much text").allTextContents(), ["50"], "the gap to the other layer"); await page.waitForTimeout(300); await e.shot("inspect");
  await page.mouse.move(...(await e.at(300, 250)));
  assert.deepEqual(await page.locator("g.much text").allTextContents(), ["50", "250", "40", "200"], "and to the edges of the screen");
  await page.keyboard.up("Alt"); await page.locator("g.much").first().waitFor({ state: "detached", timeout: 2000 });
  assert.deepEqual(await e.saved(), before, "looking changes nothing");
});
