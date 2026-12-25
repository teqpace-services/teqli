// Screens over screens, things that move to their new place, and pushing: made in the editor, then played.
import assert from "node:assert/strict";
import { board, editorPage, rect } from "./kit.mjs";

const said = (id, x, y, w, h, words, fill, link, look = {}) => rect(id, x, y, w, h, { text: words, textColor: "#FFFFFF", fontSize: 18, cornerRadius: 14, fill, ...look }, link ? { link } : {});
const screen = (id, name, nodes, more = {}) => ({ board: { id, type: "animated", name, width: 390, height: 700, background: "#FFF8F3", ...more }, nodes });
const home = screen("home", "Home", [
  rect("Picture", 24, 80, 120, 120, { cornerRadius: 20, fill: "#FF7050" }, { link: { to: "detail", how: "move", time: 0.6 } }),
  { id: "title", type: "text", name: "Title", look: { x: 84, y: 230, width: 120, height: 30, text: "Pots", fontSize: 18, textColor: "#231733", lines: ["Pots"] } },
  rect("Only here", 200, 80, 120, 120, { fill: "#2E7D5B" }), said("Menu", 24, 600, 342, 56, "Menu", "#231733"),
]);
const detail = screen("detail", "Detail", [
  rect("Picture", 0, 0, 390, 320, { cornerRadius: 0, fill: "#7C5CFF" }), { id: "t2", type: "text", name: "Title", look: { x: 195, y: 380, width: 300, height: 50, text: "Pots", fontSize: 36, textColor: "#231733", lines: ["Pots"] } },
  said("Back", 24, 600, 342, 56, "Back", "#231733", { back: true }), said("On", 24, 520, 342, 56, "On", "#FF7050", { to: "last", how: "push" }),
]);
const sheet = screen("sheet", "Sheet", [said("Close", 24, 30, 342, 56, "Close", "#231733", { back: true }), said("Ask", 24, 110, 342, 56, "Ask", "#FF7050", { to: "ask", over: "middle", stay: true }), said("Leave", 24, 190, 342, 56, "Go to detail", "#2E7D5B", { to: "detail" })], { height: 280, background: "#FFFFFF" });
const ask = screen("ask", "Ask", [said("Yes", 20, 20, 240, 56, "Yes", "#231733", { back: true })], { width: 280, height: 96, background: "#FFFFFF" });
const last = screen("last", "Last", [said("Home", 24, 600, 342, 56, "Back", "#231733", { back: true })]);
[home, detail, sheet, ask, last].forEach((s, i) => Object.assign(s.board, { x: i * 470, y: 0 }));
const doc = { ...board(), ...home, pages: [{ id: "p1", name: "Page 1", screens: ["home", "detail", "sheet", "ask", "last"] }], screens: [detail, sheet, ask, last] };

const e = await editorPage({ doc, width: 1500, height: 900 }), { page, button } = e, field = (name) => page.getByLabel(name, { exact: true });
page.setDefaultTimeout(6000);
await e.run("overlays and moving", async () => {
  // Made by hand: a sheet at the bottom
  await e.click(195, 628); await e.shot("over-1"); if (!(await field("When pressed").isVisible())) await page.getByRole("tab", { name: "Life" }).or(page.getByRole("button", { name: "Life" })).first().click();
  await field("When pressed").selectOption("open"); await e.shot("over-2");
  await page.locator(".picks button", { hasText: "Sheet" }).click();
  await field("Where it opens").selectOption("bottom"); await e.shot("over-3");
  const made = (await e.saved()).nodes.find((n) => n.id === "Menu").link; assert.deepEqual(made, { to: "sheet", over: "bottom" });

  // Played
  await button("Play").click(); await page.waitForTimeout(500);
  const p = page.locator("teqli-player").first(), state = () => p.evaluate((x) => ({ at: x.screen, trail: x.trail, overs: x.shadowRoot.querySelectorAll(".over").length, still: x.shadowRoot.querySelector(".stage").inert }));
  const tap = async (x, y) => { const b = await p.boundingBox(); await page.mouse.click(b.x + (x / 390) * b.width, b.y + (y / 700) * b.height); };
  const look = async (id) => p.evaluate((x, id) => { const i = x.scene.doc.nodes.findIndex((n) => n.id === id), g = x.shadowRoot.querySelector(`.stage:not([aria-hidden]) [data-n="${i}"]`), r = g.getBoundingClientRect(), o = x.getBoundingClientRect(); return { x: ((r.x - o.x) / o.width) * 390, w: (r.width / o.width) * 390, fill: g.firstElementChild.getAttribute("fill") }; }, id);
  await tap(195, 628); await page.waitForTimeout(600); await e.shot("over-sheet");
  assert.deepEqual(await state(), { at: "sheet", trail: ["home"], overs: 1, still: true });
  await tap(195, 420 + 138); await page.waitForTimeout(600); await e.shot("over-two");
  assert.deepEqual(await state(), { at: "ask", trail: ["home", "sheet"], overs: 2, still: true });
  await tap(20, 20); await page.waitForTimeout(400); assert.equal((await state()).at, "ask", "it stays until it is answered");
  await tap(195, 350); await page.waitForTimeout(500); assert.deepEqual((await state()).at, "sheet");
  await page.keyboard.press("Escape"); await page.waitForTimeout(500); assert.deepEqual(await state(), { at: "home", trail: [], overs: 0, still: false });
  await tap(195, 628); await page.waitForTimeout(500); await tap(195, 60); await page.waitForTimeout(500); assert.equal((await state()).overs, 0, "pressing outside closes it");
  await tap(195, 628); await page.waitForTimeout(500); await tap(195, 420 + 218); await page.waitForTimeout(700);
  assert.deepEqual(await state(), { at: "detail", trail: ["home"], overs: 0, still: false }, "a sheet can lead on");
  await tap(195, 628); await page.waitForTimeout(700); assert.equal((await state()).at, "home");

  // Moving to its new place
  await page.getByLabel("Slowly").check(); await tap(84, 140); await page.waitForTimeout(260); const mid = await look("Picture"); await e.shot("over-moving");
  assert.ok(mid.w > 125 && mid.w < 388, `on its way: ${mid.w}`); assert.ok(!["#FF7050", "#7C5CFF"].includes(mid.fill), mid.fill);
  await page.waitForTimeout(2000); const end = await look("Picture"); await e.shot("over-moved");
  assert.ok(Math.abs(end.w - 390) < 1 && Math.abs(end.x) < 1, JSON.stringify(end)); assert.equal(await p.evaluate((x) => x.shadowRoot.querySelectorAll(".stage").length), 1);
  await tap(195, 548); await page.waitForTimeout(250); await e.shot("over-push"); await page.waitForTimeout(900); assert.equal((await state()).at, "last");
  await tap(195, 628); await page.waitForTimeout(1200); await tap(195, 628); await page.waitForTimeout(2200); assert.deepEqual(await state(), { at: "home", trail: [], overs: 0, still: false });
  const back = await look("Picture"); assert.ok(Math.abs(back.w - 120) < 1, "and back"); await e.shot("over-back");
});
