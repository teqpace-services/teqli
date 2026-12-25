// Cutting somebody out of a busy photo, by hand in a real browser. The photo is made up: no such person exists.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { board, editorPage } from "./kit.mjs";

const data = readFileSync(new URL("media/market.jpg", import.meta.url)).toString("base64");
const doc = board({ width: 600, height: 800, background: "#4FC3A1" }, [{ id: "Photo", type: "image", name: "Photo", look: { x: 300, y: 400, width: 600, height: 800, image: "p", fit: "cover" } }], { assets: { p: { type: "image/jpeg", data, name: "Market", width: 600, height: 800 } } });
const e = await editorPage({ doc }), { page, button } = e;
page.setDefaultTimeout(8000);
/** How solid the layer's picture is at a place, 0 to 1. */
const solid = (...places) => page.evaluate(async (places) => {
  const d = JSON.parse(localStorage.getItem("teqli.editor.doc")), a = d.assets[d.nodes[0].look.image], img = new Image();
  img.src = `data:${a.type};base64,${a.data}`; await img.decode();
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; const pen = c.getContext("2d"); pen.drawImage(img, 0, 0);
  return places.map(([x, y]) => pen.getImageData(Math.round(x * c.width), Math.round(y * c.height), 1, 1).data[3] / 255);
}, places);
await e.run("cutting out a subject", async () => {
  await e.click(300, 400); await button("Cut out the subject").click();
  const box = page.getByRole("dialog", { name: "Cut out the subject" }), canvas = box.locator("canvas");
  await box.getByText("Paint over anything it got wrong").waitFor(); await e.shot("cut-first");
  const stroke = async (...points) => { const b = await canvas.boundingBox(), at = ([x, y]) => [b.x + x * b.width, b.y + y * b.height]; await page.mouse.move(...at(points[0])); await page.mouse.down(); for (const p of points.slice(1)) await page.mouse.move(...at(p), { steps: 6 }); await page.mouse.up(); };
  const look = () => canvas.evaluate((c) => c.toDataURL()), first = await look();
  await stroke([0.36, 0.17], [0.45, 0.12], [0.54, 0.17]);
  await box.getByRole("radio", { name: "Take away" }).click(); const kept = await look(); assert.notEqual(kept, first);
  await stroke([0.12, 0.45], [0.19, 0.42]); assert.notEqual(await look(), kept);
  await box.getByRole("button", { name: "Undo" }).click(); assert.equal(await look(), kept, "undo takes back one stroke");
  await stroke([0.12, 0.45], [0.19, 0.42]); await stroke([0.67, 0.35], [0.68, 0.38]); await e.shot("cut-strokes");
  await button("Cut it out").click(); await box.waitFor({ state: "detached" }); await e.saved();
  const [face, dress, hair, sky, fruit, man, corner] = await solid([0.45, 0.25], [0.45, 0.65], [0.45, 0.13], [0.7, 0.05], [0.12, 0.45], [0.83, 0.42], [0.02, 0.98]);
  assert.deepEqual([face, dress, hair].map(Math.round), [1, 1, 1]); assert.deepEqual([sky, fruit, man, corner], [0, 0, 0, 0]); await e.shot("cut-done");
  await page.keyboard.press("ControlOrMeta+z"); await e.saved(); assert.equal((await e.saved()).nodes[0].look.image, "p", "one undo brings the photo back");
});
