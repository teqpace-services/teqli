// Fields, dragging, dialogs and bound values in the real player, in headless Chrome.
// Run from the repository with `node bindings/web/tests/player.mjs`, after scripts/build-web.sh and `pnpm install` in editor/.
// Set SHOTS=<folder> to keep screenshots.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, normalize } from "node:path";
import { atRest, countText, documentSvg, fieldFits, plainValue, shapeSvg, shownValue, themed, writtenUnits } from "../player.js";

const root = new URL("../../..", import.meta.url).pathname, shots = process.env.SHOTS;
const { chromium } = createRequire(join(root, "editor/package.json"))("playwright-core");

// ---- what needs no browser
assert.deepEqual([[0.256, {}], [1234.5, { times: 1, after: "", places: 1 }], [-0.001, {}], [1.5, { times: 1, before: "₦", after: "" }], [25, { times: 1000, before: "₦", after: "", places: 2 }]].map(([v, c]) => countText(c, v)),
  ["26%", "1,234.5", "0%", "₦2", "₦25,000.00"]);
// Time: the number is seconds.
assert.deepEqual([[0.3, { as: "time", times: 220 }], [3725, { as: "time", times: 1 }], [59.99, { as: "time", times: 1, after: " left" }], [-65, { as: "time", times: 1 }], [NaN, { as: "time" }]].map(([v, c]) => countText(c, v)),
  ["1:06", "1:02:05", "0:59 left", "-1:05", "0:00"]);
// Words that write themselves in: the rest of each line is there but clear, so nothing moves.
{
  const said = (written, writeBy) => shapeSvg({ id: "t", type: "text", look: { x: 0, y: 0, width: 200, height: 40, text: "Hello there", lines: ["Hello there", "Ada Obi"], written, writeBy } });
  assert.equal(writtenUnits("Hello there Ada Obi"), 16);
  assert.equal(writtenUnits("Hello there Ada Obi", "words"), 4);
  assert.match(said(0.5), />Hello the<tspan fill-opacity="0" stroke-opacity="0">re<\/tspan>/);
  assert.match(said(0.5), /><tspan fill-opacity="0" stroke-opacity="0">Ada Obi<\/tspan>/);
  assert.match(said(0.75, "words"), />Ada<tspan fill-opacity="0" stroke-opacity="0"> Obi<\/tspan>/);
  assert.doesNotMatch(said(1), /fill-opacity="0"/);
}
const amount = { kind: "amount", currency: "₦", max: 9 };
assert.deepEqual(["₦25,000", "0012", "1.2.3", "١٢٣", "", "1234567890123", "."].map((t) => plainValue(amount, t)), ["25000", "12", "1.23", "123", "", "123456789", "0."]);
assert.equal(shownValue(amount, "1234567.5"), "₦1,234,567.5");
assert.equal(plainValue({ kind: "number" }, "-1,200.5"), "-1200.5");
for (const [f, good, bad] of [
  [{ kind: "email" }, ["", "ada@me.com", "a.b+c@mail.co.uk"], ["ada", "ada@me", "a b@me.com", "ada@me.c"]],
  [{ required: true }, ["x"], ["", "  "]], [{ pattern: "[A-Z]{2}\\d+" }, ["AB1"], ["xAB1", "AB1x"]], [{ pattern: "(" }, ["anything"], []],
  [amount, ["25000", "1.5"], ["1."]], [{ kind: "phone" }, ["+234 803 123 4567", "(020) 79460000"], ["12", "call me"]], [{ kind: "code", max: 6 }, ["123456"], ["1234"]],
]) { for (const v of good) assert.ok(fieldFits(f, v), `${f.kind} ${v}`); for (const v of bad) assert.ok(!fieldFits(f, v), `${f.kind} ${v}`); }
const dark = themed({
  board: {}, tokens: [{ id: "c", type: "color", value: "#FFFFFF", dark: "#000000" }, { id: "w", type: "words", value: { fontSize: 9 }, dark: { fontSize: 8 } }, { id: "s", type: "shadow", value: { x: 0 }, dark: { x: 5 } }, { id: "n", type: "number", value: 4, dark: 5 }],
  nodes: [{ id: "a", look: { fill: "#FFFFFF", fontSize: 9, shadow: { x: 0 } }, states: { "on.top": { fill: "#FFFFFF", x: 1 } }, field: { kind: "text", hintColor: "#FFFFFF" }, tokens: { hintColor: "c", fill: "c", words: "w", shadow: "s", gap: "n", sides: "n", "states.on.top.fill": "c", "states.nope.fill": "c", cornerRadius: "gone" } }],
}, "dark").nodes[0];
assert.deepEqual([dark.look, dark.states, dark.field], [{ fill: "#000000", fontSize: 9, shadow: { x: 5 } }, { "on.top": { fill: "#000000", x: 1 } }, { kind: "text", hintColor: "#000000" }]);

// How parts look before anything happens.
{
  const inputs = [{ id: "on", type: "boolean", default: true }, { id: "n", type: "number", default: 0.5 }, { id: "tab", type: "number" }], look = { x: 50, y: 50, width: 20, height: 20, fill: "#111111", opacity: 0.5 };
  const when = (input, is, state, more) => ({ when: { input, is }, then: [{ state }], ...more });
  const rest = (n) => atRest({ id: "a", type: "rect", look, ...n }, inputs), some = (n, ...keys) => { const r = rest(n); return keys.map((k) => r[k]); };
  assert.equal(rest({}), null);
  assert.equal(rest({ states: { on: { x: 9 } }, behavior: { rules: [when("on", false, "on")] } }), null);
  const states = { idle: { opacity: 0 }, on: { x: 4, rotation: 10, scale: 2, opacity: 1, fill: "#222222" }, late: { x: 7 } };
  assert.deepEqual(some({ states }, "x", "opacity", "fill"), [0, 0, "#111111"]);
  assert.deepEqual(some({ states, behavior: { rules: [when("on", true, "on")] } }, "x", "y", "rotation", "scale", "opacity", "fill"), [4, 0, 10, 2, 1, "#222222"]);
  assert.deepEqual(some({ states, behavior: { rules: [when("on", true, "on"), when("tab", 0, "late"), when("on", true, "idle", { if: [{ hover: true }] }), when("on", true, "x", { when: { press: true } })] } }, "x", "opacity"), [7, 0.5]);
  assert.deepEqual(some({ bind: [{ input: "n", property: "x", from: [0, 1], to: [-20, 0] }, { input: "n", property: "scaleX", from: [0, 1], to: [0, 1] }, { input: "n", property: "opacity", from: [0, 0.5], to: [0, 0.4] }] }, "x", "scaleX", "scaleY", "opacity"), [-10, 0.5, 1, 0.2]);
  assert.deepEqual(some({ counts: { input: "n" } }, "text"), ["50%"]);
  assert.deepEqual(some({ look: { ...look, text: "Name", textColor: "#123456" }, field: { kind: "text" } }, "text", "textColor"), ["Name", "#1234568c"]);
  assert.deepEqual(some({ field: { kind: "amount", currency: "₦", value: "2500" } }, "text", "textColor"), ["₦2,500", undefined]);
  assert.deepEqual(some({ drag: { axis: "x", input: "n", within: { x: 0, y: 0, width: 220, height: 20 } } }, "x", "y"), [60, 0]);
  // A picture shows it for parts only, and a part of something hidden is hidden too.
  const svg = (part) => documentSvg({ board: { width: 100, height: 100 }, inputs, nodes: [{ id: "e", type: "rect", look, states, part }, { id: "k", type: "rect", look: { ...look, opacity: 1 }, rig: { parent: "e" } }] });
  assert.deepEqual([...svg("el").matchAll(/ opacity="([^"]+)"/g)].map((m) => +m[1]), [0, 0]);
  assert.deepEqual([...svg().matchAll(/ opacity="([^"]+)"/g)].map((m) => +m[1]), [0.5, 0.5]);
}

// ---- in the browser
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
  res.setHeader("content-type", path.endsWith(".js") ? "text/javascript" : path.endsWith(".wasm") ? "application/wasm" : path.endsWith(".json") ? "application/json" : "text/html");
  if (path === "/") return res.end(`<!doctype html><body style="margin:0;height:3000px"><script type="module" src="/bindings/web/player.js"></script><teqli-player style="width:390px"></teqli-player><button id="outside">Outside</button>`);
  try { res.end(readFileSync(join(root, path))); } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({ channel: "chrome", headless: true }), errors = [];
const open = async (doc, options = {}) => {
  const page = await browser.newPage({ viewport: { width: 420, height: 860 }, ...options });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon/.test(m.location().url) && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async (doc) => {
    await customElements.whenDefined("teqli-player");
    const p = (window.p = document.querySelector("teqli-player"));
    window.heard = [];
    p.addEventListener("teqli", (e) => heard.push([`${e.detail.node}:${e.detail.event}`, e.detail.value]));
    await p.load(doc);
  }, doc);
  return page;
};
const signUp = JSON.parse(readFileSync(join(root, "demos/web/sign-up.teq.json")));
const heard = (page) => page.evaluate(() => heard.splice(0).map(([e, v]) => (v === undefined ? e : `${e}=${v}`)));
const shot = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });
const active = (page) => page.evaluate(() => { const a = p.shadowRoot.activeElement; return a?.name || a?.getAttribute("aria-label") || null; });
const input = (page, id) => page.evaluate((id) => p.input(id), id);
const doc = (nodes, inputs = []) => ({ format: "teq", formatVersion: "0.0.6", board: { id: "b", width: 400, height: 400 }, inputs, nodes });

try {
  const page = await open(signUp);
  await shot(page, "1-form");
  // The control sits on its node, with its name, keyboard and autofill.
  const email = page.getByLabel("Email", { exact: true });
  assert.deepEqual(await email.evaluate((e) => [e.type, e.autocomplete, e.placeholder, e.enterKeyHint, e.getAttribute("aria-required")]), ["email", "email", "ada@me.com", "next", "true"]);
  const b = await email.boundingBox();
  assert.ok(Math.abs(b.x - 40) < 1 && Math.abs(b.y - 248) < 1 && Math.abs(b.width - 310) < 1, JSON.stringify(b));
  assert.equal(await page.evaluate(() => p.shadowRoot.querySelectorAll("text").length), 2 + 1); // title, button, the date's hint

  // Pressing Continue checks: the first wrong one gets the focus and the screen stays.
  await page.mouse.click(195, 680);
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => p.screen), "form");
  assert.equal(await active(page), "name");
  assert.deepEqual([await input(page, "name.wrong"), await input(page, "email.wrong"), await input(page, "amount.wrong"), await input(page, "name.focused")], [1, 1, 0, 1]);
  await page.waitForTimeout(300);
  await shot(page, "2-wrong");

  // Typing puts it right; return goes to the next one.
  await heard(page);
  await page.keyboard.type("Ọlá");
  assert.deepEqual([await input(page, "name.wrong"), await input(page, "name.filled")], [0, 1]);
  await page.keyboard.press("Enter");
  assert.equal(await active(page), "email");
  assert.deepEqual(await heard(page), ["name:changed=Ọ", "name:changed=Ọl", "name:changed=Ọlá", "name:done=Ọlá"]);
  await page.keyboard.type("ola@me");
  assert.equal(await page.evaluate(() => p.input("email.wrong")), 1);
  await page.keyboard.press("Tab");
  assert.equal(await active(page), "secret");
  assert.equal(await email.getAttribute("aria-invalid"), "true");
  assert.equal(await email.evaluate((e) => e.getRootNode().getElementById(e.getAttribute("aria-describedby")).textContent), "Use a whole email, like ada@me.com");
  await email.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.type(".ng");
  assert.equal(await input(page, "email.wrong"), 0);
  await page.getByLabel("Password").fill("correct horse");
  assert.equal(await input(page, "secret.filled"), 1);

  // An amount: separators as you type, the caret stays put, the value is plain.
  const saving = page.getByLabel("First saving");
  await saving.focus();
  await page.keyboard.type("25000");
  assert.equal(await saving.inputValue(), "₦25,000");
  assert.equal(await page.evaluate(() => p.value("amount")), "25000");
  await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("1");
  assert.equal(await saving.inputValue(), "₦251,000");
  await page.keyboard.type("7");
  assert.equal(await saving.inputValue(), "₦2,517,000");
  await page.evaluate(() => p.setValue("amount", 1200));
  assert.equal(await saving.inputValue(), "₦1,200");
  await page.getByLabel("About you").fill("One line\nand another");
  await page.evaluate(() => p.setValue("birth", "1990-02-31"));
  assert.equal(await page.evaluate(() => p.value("birth")), "");
  await page.evaluate(() => p.setValue("birth", "1990-02-28"));
  await shot(page, "3-filled");

  // Now it goes on, and what was typed is still there after coming back.
  await page.mouse.click(195, 680);
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => p.screen), "home");
  assert.equal(await page.evaluate(() => p.values().email), "ola@me.ng");

  // The slider: drag, snap, count, fill, arrow keys.
  const x = (id) => page.evaluate((id) => p.scene.node(p.scene.nodeIndex(id)).x, id), words = () => page.evaluate(() => p.shadowRoot.querySelectorAll("[data-n]")[1].textContent);
  assert.equal(Math.round(await x("knob")), 115);
  await page.mouse.move(118, 300); await page.mouse.down(); await page.mouse.move(200, 400, { steps: 5 });
  await page.waitForTimeout(60);
  assert.equal(Math.round(await x("knob")), 197);
  await page.mouse.up();
  await page.waitForTimeout(1500);
  assert.equal(Math.round(await x("knob")), 195);
  assert.equal(await words(), "50%");
  assert.equal(Math.round(await x("fill")), 35);
  const knob = page.getByRole("slider", { name: "Goal" });
  await knob.focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(50);
  assert.deepEqual([await input(page, "goal"), await knob.getAttribute("aria-valuenow"), await page.getByRole("progressbar").getAttribute("aria-valuenow")], [0.75, "75", "75"]);
  await page.keyboard.press("End");
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(() => p.shadowRoot.querySelector(".say").textContent), "All of it");

  // A card: a drag isn't a tap.
  await heard(page);
  await page.mouse.move(110, 420); await page.mouse.down(); await page.mouse.move(210, 470, { steps: 4 }); await page.waitForTimeout(40); await page.mouse.up();
  assert.deepEqual(await heard(page), ["card:picked", "card:dropped"]);
  await page.waitForTimeout(1800);
  assert.ok(Math.abs((await x("card")) - 210) < 2);
  await page.mouse.click(210, 470);
  assert.deepEqual(await heard(page), ["card:picked", "card:dropped", "card:tapped"]);

  // A toast that closes by itself, though nothing else moves.
  const faded = (name) => page.evaluate((id) => p.scene.hidden(p.scene.nodeIndex(id)), name);
  await page.mouse.click(100, 640);
  await page.waitForTimeout(500);
  assert.equal(await faded("toastbox"), false);
  assert.equal(await page.evaluate(() => p.shadowRoot.querySelector(".say").textContent), "Saved");
  await page.waitForTimeout(2300);
  assert.equal(await faded("toastbox"), true);

  // The dialog keeps the focus and the presses, and gives the focus back.
  await page.getByRole("button", { name: "Delete" }).first().focus();
  assert.equal(await page.getByRole("button", { name: "Keep it" }).count(), 0, "can't be reached while shut");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  await shot(page, "4-dialog");
  assert.equal(await active(page), "Keep it");
  const seen = [];
  for (let i = 0; i < 3; i++) { await page.keyboard.press("Tab"); seen.push(await active(page)); }
  assert.deepEqual(seen, ["Delete", "Keep it", "Delete"]);
  await heard(page);
  await page.mouse.click(100, 640); // Save is behind it
  await page.waitForTimeout(100);
  assert.equal(await input(page, "toast"), 0);
  await page.getByRole("button", { name: "Keep it" }).focus();
  await page.keyboard.press(" ");
  await page.waitForTimeout(500);
  assert.deepEqual([await input(page, "ask"), await active(page), await heard(page)], [0, "Delete", ["no:changed"]]);

  await page.mouse.click(195, 720);
  await page.waitForTimeout(700);
  assert.deepEqual(await page.evaluate(() => p.values()), { name: "Ọlá", email: "ola@me.ng", secret: "correct horse", amount: "1200", birth: "1990-02-28", about: "One line\nand another" });
  assert.equal(await page.getByLabel("First saving").inputValue(), "₦1,200");
  assert.equal(await input(page, "email.filled"), 1);
  await page.close();

  // Bottom tabs share one number. One that is off is skipped by the keyboard.
  const bar = await open(doc([0, 1, 2].map((is) => ({ id: `t${is}`, type: "rect", look: { x: 70 + 130 * is, y: 100, width: 100, height: 40, text: `Tab ${is}` }, access: { role: "tab", checked: "tab", is, ...(is === 1 && { off: "shut" }) }, behavior: { rules: [{ when: { press: true }, then: [{ set: "tab", to: is }] }] } })), [{ id: "tab", type: "number" }, { id: "shut", type: "boolean", default: true }]));
  const tabs = () => bar.evaluate(() => [...p.shadowRoot.querySelectorAll("[role=tab]")].map((g) => [g.getAttribute("aria-selected"), g.getAttribute("aria-disabled"), g.getAttribute("tabindex")].join()));
  assert.deepEqual(await tabs(), ["true,,0", "false,true,-1", "false,,0"]);
  await bar.getByRole("tab", { name: "Tab 0" }).focus();
  await bar.keyboard.press("Tab"); await bar.keyboard.press("Enter"); await bar.waitForTimeout(200);
  assert.deepEqual(await tabs(), ["false,,0", "false,true,-1", "true,,0"]);
  await bar.evaluate(() => p.shadowRoot.querySelectorAll("[role=tab]")[1].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))); await bar.waitForTimeout(100);
  assert.equal(await input(bar, "tab"), 2);
  await bar.evaluate(() => p.setInput("shut", false)); await bar.waitForTimeout(100);
  assert.deepEqual(await tabs(), ["false,,0", "false,,0", "true,,0"]);
  await bar.close();

  // Covered, clipped, turned, off, and right to left.
  const odd = await open(doc([
    { id: "back", type: "rect", look: { x: 200, y: 60, width: 300, height: 60, fill: "#EEEEEE" }, drag: {} },
    { id: "a", type: "text", look: { x: 200, y: 60, width: 200, height: 30, text: "Hint", fontSize: 12 }, field: { kind: "text", label: "A" }, states: { moved: { x: 20, rotation: 90, scale: 2 } }, behavior: { rules: [{ when: { input: "move", is: true }, then: [{ state: "moved" }] }] } },
    { id: "frame", type: "frame", clip: true, look: { x: 200, y: 200, width: 100, height: 100, fill: "#DDDDDD" } },
    { id: "c", type: "text", rig: { parent: "frame" }, look: { x: 240, y: 200, width: 100, height: 30, text: "\u0645\u0631\u062d\u0628\u0627", fontSize: 16 }, field: { label: "C", autofill: false } },
    { id: "cover", type: "rect", stops: true, look: { x: 200, y: 200, width: 400, height: 400, fill: "#0000007F" }, states: { idle: { opacity: 0 }, on: {} }, behavior: { rules: [{ when: { input: "dim", is: true }, then: [{ state: "on" }] }] } },
  ], [{ id: "move", type: "boolean" }, { id: "dim", type: "boolean" }, { id: "a.off", type: "boolean" }]));
  await odd.waitForTimeout(600);
  const A = odd.getByLabel("A", { exact: true });
  assert.deepEqual(await odd.getByLabel("C").evaluate((e) => [e.dir, e.autocomplete, e.style.clipPath]), ["rtl", "off", "inset(0px 40px 0px 0px)"]);
  await A.fill("typed");
  await odd.mouse.move(150, 58); await odd.mouse.down(); await odd.mouse.move(250, 120, { steps: 3 }); await odd.mouse.up();
  assert.ok(!(await heard(odd)).includes("back:picked"), "choosing text isn't dragging");
  await odd.evaluate(() => p.setInput("move", true));
  await odd.waitForTimeout(600);
  const turned = await A.boundingBox(), scale = 390 / 400;
  assert.ok(Math.abs(turned.width - 60 * scale) < 1.5 && Math.abs(turned.height - 400 * scale) < 1.5, JSON.stringify(turned));
  await odd.evaluate(() => { p.setInput("move", false); p.setInput("a.off", true); });
  await odd.waitForTimeout(600);
  assert.equal(await A.isDisabled(), true);
  await odd.evaluate(() => p.setInput("dim", true));
  await odd.waitForTimeout(600);
  assert.equal(await A.isVisible(), false);
  assert.equal(await odd.evaluate(() => p.shadowRoot.querySelectorAll("[data-n]")[1].textContent), "typed");
  await shot(odd, "5-covered");
  await odd.evaluate(() => { p.remove(); });
  await odd.close();

  // A finger: the page scrolls, except from something that can be dragged.
  const touch = await open(doc([
    { id: "chip", type: "rect", look: { x: 100, y: 300, width: 80, height: 80, fill: "#5B3DF5" }, drag: {} },
    { id: "t", type: "text", look: { x: 250, y: 60, width: 200, height: 30, text: "Hint", fontSize: 16 }, field: { label: "T" } },
  ]), { hasTouch: true, isMobile: true });
  const cdp = await touch.context().newCDPSession(touch);
  const swipe = async (x, y, to) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + ((to - y) * i) / 8 }] }); await touch.waitForTimeout(16); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await touch.waitForTimeout(500);
  };
  const chip = () => touch.evaluate(() => p.scene.node(0).y), top = () => touch.evaluate(() => scrollY);
  await swipe(100, 290, 90);
  assert.ok((await chip()) < 120 && (await top()) === 0, `${await chip()} ${await top()}`);
  await swipe(250, 350, 150);
  assert.ok((await top()) > 100);
  await touch.close();

  // ---- a list that scrolls, inside a design on a page that scrolls too
  const rows = Array.from({ length: 6 }, (_, i) => ({ id: `row${i}`, type: "rect", look: { x: 200, y: 140 + i * 80, width: 360, height: 70, fill: i % 2 ? "#E6E0FF" : "#C9BDFF" }, rig: { parent: "list" },
    behavior: { rules: [{ when: { press: true }, then: [{ emit: "tap" }] }] } }));
  const listed = { ...doc([{ id: "list", type: "frame", look: { x: 200, y: 200, width: 380, height: 200 }, clip: true, scroll: "y" }, ...rows]), formatVersion: "0.0.7" };
  const list = await open(listed, { hasTouch: true, isMobile: true });
  const lcdp = await list.context().newCDPSession(list);
  const drag = async (x, y, to) => {
    await lcdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) { await lcdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + ((to - y) * i) / 8 }] }); await list.waitForTimeout(16); }
    await lcdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await list.waitForTimeout(600);
  };
  const scrolled = (page, id = "list") => page.evaluate((id) => p.scene.scrolled(id), id);
  await drag(200, 280, 140);
  assert.ok((await scrolled(list)) > 100, `the list scrolled: ${await scrolled(list)}`);
  assert.equal(await list.evaluate(() => scrollY), 0, "and the page didn't");
  assert.deepEqual((await heard(list)).filter((e) => e.endsWith(":tap")), [], "a scroll is not a press");
  await list.touchscreen.tap(200, 190); await list.waitForTimeout(200);
  assert.equal((await heard(list)).filter((e) => e.endsWith(":tap")).length, 1, "a tap is");
  await shot(list, "list");
  await list.close();
  const wheel = await open(listed);
  await wheel.mouse.move(200, 200); await wheel.mouse.wheel(0, 120); await wheel.waitForTimeout(200);
  assert.ok((await scrolled(wheel)) > 60, "a wheel scrolls it");
  await wheel.close();

  // ---- a screen taller than it shows, with tabs that stay
  const tall = await open({ ...doc([
    { id: "card", type: "rect", look: { x: 200, y: 500, width: 300, height: 200, fill: "#C9BDFF" } },
    { id: "tabs", type: "rect", look: { x: 200, y: 360, width: 400, height: 80, fill: "#222222" }, fixed: true },
  ]), formatVersion: "0.0.7", board: { id: "b", width: 400, height: 900, scroll: 400 } });
  assert.deepEqual(await tall.evaluate(() => p.size), { width: 400, height: 400, top: 0 });
  await tall.mouse.move(200, 150); await tall.mouse.wheel(0, 300); await tall.waitForTimeout(200);
  const [cardY, tabsY, screenTop] = await tall.evaluate(() => [p.scene.node(0).y, p.scene.node(1).y, p.size.top]);
  assert.ok(screenTop > 250 && Math.abs(cardY - (500 - screenTop)) < 1 && Math.abs(tabsY - 360) < 1, `${cardY} ${tabsY} ${screenTop}`);
  await shot(tall, "tall");
  await tall.close();

  // ---- a buzz and a small sound, when the design has them on
  const felt = await open({ ...doc([
    { id: "go", type: "rect", look: { x: 200, y: 200, width: 200, height: 80, fill: "#222222" }, behavior: { rules: [{ when: { press: true }, then: [{ feel: "done" }, { emit: "go" }] }] } },
  ]), formatVersion: "0.0.7", feel: { buzz: true, sound: true } });
  await felt.evaluate(() => {
    window.buzzed = []; window.notes = 0;
    navigator.vibrate = (v) => (buzzed.push(v), true);
    const make = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () { notes++; return make.call(this); };
  });
  await felt.mouse.click(200, 200); await felt.waitForTimeout(200);
  assert.deepEqual(await heard(felt), ["go:go"], "the app hears only its own events");
  assert.deepEqual(await felt.evaluate(() => [buzzed, notes]), [[[10, 60, 14]], 2], "it buzzed once and played two notes");
  await felt.evaluate(() => p.setAttribute("quiet", ""));
  await felt.mouse.click(200, 200); await felt.waitForTimeout(200);
  assert.deepEqual(await felt.evaluate(() => [buzzed.length, notes]), [1, 2], "a quiet player stays still and silent");
  await felt.close();

  assert.deepEqual(errors, []);
  console.log("The player's fields, dragging, dialogs, bound values, scrolling and feel work.");
} finally {
  await browser.close();
  server.close();
}
