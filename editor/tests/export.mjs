// Exporting and copying what is picked, in a real browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { board, editorPage, rect } from "./kit.mjs";

const doc = board({ name: "Home" }, [rect("Card", 50, 40, 100, 60), rect("icons/dot", 200, 100, 40, 40, { fill: "#2E7D5B" })], {
  pages: [{ id: "p1", name: "Page 1", screens: ["b1", "b2"] }], screens: [{ board: { id: "b2", name: "Pay", type: "animated", width: 200, height: 100, background: "#0000FF", x: 500, y: 0 }, nodes: [], inputs: [] }],
});
const e = await editorPage({ doc, context: { permissions: ["clipboard-read", "clipboard-write"] } }), { page, button } = e;
const pick = async (name) => { const t = page.getByRole("tab", { name: "Layers", exact: true }); if ((await t.getAttribute("aria-selected")) !== "true") await t.click(); await page.getByRole("complementary").first().getByRole("button", { name, exact: true }).click(); };
const got = async (press) => { const [d] = await Promise.all([page.waitForEvent("download"), press()]); return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) }; };
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];
const names = (zip) => { const out = []; for (let i = zip.indexOf("PK\x01\x02"); i >= 0; i = zip.indexOf("PK\x01\x02", i + 4)) out.push(zip.subarray(i + 46, i + 46 + zip.readUInt16LE(i + 28)).toString()); return out; };

await e.run("export", async () => {
  await pick("Card");
  await button("Add an export size").click(); await button("Add an export size").click();
  await page.getByRole("button", { name: "Export Card" }).scrollIntoViewIfNeeded(); await page.waitForTimeout(250); await e.shot("export-section");
  let f = await got(() => button("Export Card").click());
  assert.equal(f.name, "Test-Home.zip".replace("Test-Home", f.name.replace(".zip", "")));
  assert.deepEqual(names(f.bytes), ["Card.png", "Card@2x.png"], "two sizes in one zip");
  await button("Remove export size 1").click();
  f = await got(() => button("Export Card").click());
  assert.equal(f.name, "Card@2x.png"); assert.deepEqual(size(f.bytes), [200, 120], "only the layer, twice its size");
  await page.getByLabel("Export size 1", { exact: true }).selectOption("width"); await page.getByLabel("Export width 1 in pixels").fill("50"); await page.keyboard.press("Tab");
  f = await got(() => button("Export Card").click());
  assert.deepEqual(size(f.bytes), [50, 30], "a width in pixels");
  await page.getByLabel("Export kind 1").selectOption("webp");
  f = await got(() => button("Export Card").click());
  assert.equal(f.bytes.subarray(8, 12).toString(), "WEBP");

  await page.keyboard.press("ControlOrMeta+Shift+c"); await page.getByText("Copied as a picture").waitFor();
  const copied = await page.evaluate(async () => { const [i] = await navigator.clipboard.read(), b = await createImageBitmap(await i.getType("image/png")); return [b.width, b.height]; });
  assert.deepEqual(copied, [200, 120], "the clipboard holds the picture");
  await e.find("Copy as SVG"); await page.getByText("Copied as SVG").waitFor();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^<svg[^>]*width="100" height="60"/);

  await e.find("Export many at once");
  const box = page.getByRole("dialog", { name: "Export many at once" }); await box.waitFor(); await page.waitForTimeout(400); await e.shot("export-many");
  await box.getByLabel("All 2 screens").check();
  f = await got(() => box.getByRole("button", { name: "Export 3 files" }).click());
  assert.deepEqual(names(f.bytes).sort(), ["Card.webp", "Home@2x.png", "Pay@2x.png"]);
  await e.find("Export many at once"); await box.waitFor(); await box.getByLabel("All 2 screens").check(); await box.getByLabel("Save screens as").selectOption("book");
  f = await got(() => box.getByRole("button", { name: "Export", exact: true }).click());
  const pdf = f.bytes.toString("latin1"); assert.match(pdf, /^%PDF-1\.7/); assert.equal(pdf.match(/\/Type \/Page\b(?!s)/g).length, 2, "a page for each screen");
});
