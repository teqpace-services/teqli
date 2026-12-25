// The everyday design tools, used by hand in a real browser.
import assert from "node:assert/strict";
import { board, editorPage, rect } from "./kit.mjs";

const text = (id, x, y, width, words, look = {}) => ({ id, type: "text", name: id, look: { x: x + width / 2, y: y + 12, width, height: 25, text: words, fontSize: 18, textColor: "#231733", align: "left", wrap: true, ...look } });
const doc = board({}, [
  rect("Card", 40, 40, 120, 80, { cornerRadius: 12 }), rect("Dot", 220, 40, 40, 40), rect("Leaf", 300, 40, 40, 40, { fill: "#2E7D5B" }), text("Offer", 40, 160, 200, "Buy green tea"), text("Note", 40, 220, 200, "Green for all"),
]);
const e = await editorPage({ doc }), { page, button } = e, field = (name) => page.getByLabel(name, { exact: true });
const node = async (id) => (await e.saved()).nodes.find((n) => n.id === id);
const number = async (name, v) => { await field(name).fill(String(v)); await field(name).press("Enter"); };
page.setDefaultTimeout(6000);
await e.run("everyday tools", async () => {
  await e.click(100, 80);
  // Corners, fills, outlines and shadows
  await field("Each corner on its own").check(); await number("Top right corner", 0);
  assert.deepEqual((await node("Card")).look.corners, [12, 0, 12, 12]);
  await button("Add another fill").click(); await field("Fill 2 is").selectOption("linear");
  assert.equal((await node("Card")).look.fills[0].gradient.type, "linear");
  await button("Add outline").click(); await number("Outline width", 6); await field("Outline is drawn").selectOption("outside"); await button("Add another outline").click();
  let k = (await node("Card")).look; assert.equal(k.strokeAlign, "outside"); assert.deepEqual(k.strokes, [{ color: "#FFFFFF", width: 2 }]);
  await button("Add shadow").click(); await button("Add shadow").click(); await field("Inside the shape").check(); await number("Shadow 2 grows by", 4);
  k = (await node("Card")).look; assert.equal(k.shadows[0].inner, true); assert.equal(k.shadows[0].spread, 4); await e.shot("tools-look");
  await field("Shadow 2").getByRole("button", { name: /Remove/ }).click(); assert.equal((await node("Card")).look.shadows, undefined);

  // Some of the words
  await e.click(80, 172);
  await field("Words").first().evaluate((el) => { el.focus(); el.setSelectionRange(4, 9); });
  await page.getByText("Changing green").waitFor();
  await page.keyboard.press("ControlOrMeta+b"); await button("Underline").click(); await field("Words hex code").fill("#2E7D5B"); await field("Words hex code").press("Enter");
  k = (await node("Offer")).look;
  assert.deepEqual(k.runs, [{ from: 4, to: 9, fontWeight: 700, underline: true, textColor: "#2E7D5B" }]); assert.equal(k.pieces[0].length, 3); assert.equal(k.fontWeight, undefined); await e.shot("tools-words");
  await field("Words").first().evaluate((el) => { el.focus(); el.setSelectionRange(0, 0); }); await page.keyboard.type("Please ");
  k = (await node("Offer")).look; assert.equal(k.text.slice(k.runs[0].from, k.runs[0].to), "green");
  await button("Bullet list").click(); await field("Capitals").selectOption("upper");
  k = (await node("Offer")).look; assert.equal(k.pieces[0][0].text, "•  "); assert.match(k.lines[0], /PLEASE BUY/); await e.shot("tools-list");
  await button("Bullet list").click(); await field("Capitals").selectOption("");

  // Alike, find and replace, new names
  await e.click(240, 60); await e.find("Select what's alike"); await page.getByRole("menuitem", { name: "The same fill", exact: true }).click();
  await page.getByText("2 layers have the same fill.").waitFor();
  await e.find("Rename layers"); await field("New name").fill("Tile ##"); await e.shot("tools-names"); await button("Rename 2").click();
  assert.deepEqual((await e.saved()).nodes.filter((n) => /^Tile/.test(n.name)).map((n) => n.name), ["Tile 01", "Tile 02"]);
  await page.keyboard.press("Escape"); await page.keyboard.press("ControlOrMeta+f"); await field("Find").fill("green"); await field("Change to").fill("mint"); await page.getByText("Found 2 times.").waitFor(); await e.shot("tools-find"); await button("Change 2 places").click();
  assert.equal((await node("Note")).look.text, "mint for all"); k = (await node("Offer")).look; assert.equal(k.text, "Please Buy mint tea"); assert.equal(k.text.slice(k.runs[0].from, k.runs[0].to), "mint", "the look stays on the new word");
  await page.keyboard.press("ControlOrMeta+z"); assert.equal((await node("Note")).look.text, "Green for all", "one undo");

  // Rulers and guides
  await page.keyboard.press("Escape"); await page.keyboard.press("Shift+R");
  const [gx, gy] = await e.at(200, 150); const left = (await page.locator(".stage").boundingBox()).x; await page.mouse.move(left + 5, gy); await page.mouse.down(); await page.mouse.move(gx - 50, gy); await page.mouse.move(gx, gy, { steps: 3 }); await e.shot("tools-ruler"); await page.mouse.up();
  let b = (await e.saved()).board; assert.equal(b.guides.x.length, 1); const at = b.guides.x[0]; assert.ok(Math.abs(at - 200) <= 1);
  await e.drag(240, 60, 240 - 18, 130); let n = await node("Dot"); assert.equal(n.look.x - 20, at, "it holds on to the guide");
  await e.drag(at, 280, 250, 280); assert.ok((await e.saved()).board.guides.x[0] > 240, "a guide can be moved");
  const [hx, hy] = await e.at(250, 280); await page.mouse.move(hx, hy); await page.mouse.down(); await page.mouse.move(left + 40, hy, { steps: 4 }); await page.mouse.move(left + 4, hy); await page.mouse.up(); assert.equal((await e.saved()).board.guides, undefined, "back on the ruler it is gone");
  await page.keyboard.press("Escape"); await field("Columns to line up with").check(); await number("Columns", 6); assert.equal((await e.saved()).board.grid.columns, 6); await e.shot("tools-grid");
  await page.keyboard.press("Escape"); await page.locator(".cell").first().waitFor(); await page.mouse.click(...(await e.at(390, 290))); await page.keyboard.press("Shift+G"); assert.equal(await page.locator(".cell").count(), 0);

  // Auto-layout: each side, limits, by hand
  await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.press("Shift+A");
  await field("Space on each side on its own").check(); await number("Padding on the right", 60);
  const frame = (await e.saved()).nodes.find((x) => x.layout); assert.equal(frame.layout.right, 60); await e.shot("tools-layout");
});
