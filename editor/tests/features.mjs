// Every drawing and animation feature, used the way a person would, in headless
// Chrome. Run with `node tests/features.mjs` after `pnpm build`. SHOTS=<folder> keeps screenshots.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";

const root = new URL("../..", import.meta.url).pathname;
const shots = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), "teqli-"));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".ttf": "font/ttf" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
  try {
    const body = readFileSync(join(root, path.endsWith("/") ? path + "index.html" : path));
    res.setHeader("content-type", TYPES[extname(path)] ?? "text/html");
    res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
let failed = false;
const page = await browser.newPage({ viewport: { width: 1400, height: 860 }, acceptDownloads: true });
// WIDE=1.35 pretends the system font is that much wider, as it is on Linux.
if (process.env.WIDE) await page.addInitScript((by) => {
  const real = CanvasRenderingContext2D.prototype.measureText;
  CanvasRenderingContext2D.prototype.measureText = function (t) { return { width: real.call(this, t).width * by }; };
}, Number(process.env.WIDE));
try {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon/.test(m.location().url) && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/editor/dist/`);
  await page.getByRole("button", { name: "Left pupil" }).waitFor();

  const shot = (name) => page.screenshot({ path: join(shots, `${name}.png`) });
  const at = async (x, y) => {
    const b = await page.locator(".paper").boundingBox(), d = await saved();
    return [b.x + (x / d.board.width) * b.width, b.y + (y / d.board.height) * b.height];
  };
  const saved = async () => {
    await page.waitForTimeout(350);
    return page.evaluate(() => JSON.parse(localStorage.getItem("teqli.editor.doc")));
  };
  const click = async (x, y, o) => page.mouse.click(...(await at(x, y)), o);
  const drag = async (x0, y0, x1, y1) => {
    const a = await at(x0, y0), b = await at(x1, y1);
    await page.mouse.move(...a); await page.mouse.down();
    await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await page.mouse.move(...b, { steps: 4 });
    await page.mouse.up();
  };
  const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, expected about ${b}`);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const tab = (name) => page.getByRole("tab", { name }).click();
  const fresh = async () => {
    await page.locator("summary").first().click(); await button("New").click();
    await page.getByText("Nothing here yet").waitFor();
  };
  const named = (d, name) => d.nodes.find((n) => n.name === name);
  const layer = async (name, o) => page.getByRole("complementary").first().getByRole("button", { name: new RegExp(`^${name}( Alive)?$`) }).click(o);

  // ---- shapes
  await fresh();
  await page.keyboard.press("p");
  for (const [x, y] of [[60, 60], [200, 60], [200, 180]]) await click(x, y);
  await drag(60, 180, 30, 150); // a curved corner
  await click(60, 60); // close it
  let d = await saved();
  let n = named(d, "Shape");
  assert.match(n.look.path, /^M.*C.*Z$/, "pen draws a closed curve");
  await page.mouse.dblclick(...(await at(130, 120)));
  assert.ok((await page.locator("[data-anchor]").count()) >= 4, "points show");
  await drag(200, 60, 240, 40);
  await page.keyboard.press("Escape");
  d = await saved();
  near(named(d, "Shape").look.x + named(d, "Shape").look.width / 2, 240, 2, "a point was dragged");
  await page.keyboard.press("Escape");

  await page.keyboard.press("s"); await drag(280, 40, 400, 160);
  await button("Use a gradient").click();
  await page.getByLabel("Gradient type").selectOption("angular");
  await page.keyboard.press("Shift+L"); await drag(440, 160, 560, 60);
  await page.keyboard.press("y"); await drag(600, 40, 740, 160);
  await page.keyboard.press("r"); await drag(80, 240, 200, 340);
  await page.keyboard.press("o"); await drag(150, 260, 270, 380);
  await page.keyboard.down("Shift"); await click(100, 260); await page.keyboard.up("Shift");
  await button("Subtract").click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("teqli.editor.doc")).nodes.length === 5);
  d = await saved();
  near(named(d, "Rectangle 1").look.width, 120, 2, "subtract keeps the back shape's box");
  assert.match(named(d, "Rectangle 1").look.path, /C/, "with a bite out of it");
  await button("Simplify").click();

  // An SVG and a picture, dropped in.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" width="200"><style>.a{fill:teal}</style><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="red"/><stop offset="100%" stop-color="#00f" stop-opacity=".5"/></linearGradient></defs>
    <script>document.title="bad"</script><g transform="translate(10 0)"><rect class="a" width="30" height="30" rx="4" onclick="bad()"/><circle cx="60" cy="20" r="15" fill="url(#g)" stroke="black" stroke-width="2"/></g><text x="5" y="48" font-size="8">Hi</text><image href="https://example.com/x.png" width="5" height="5"/></svg>`;
  const pic = Buffer.from(await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 300; c.height = 200; const x = c.getContext("2d"); x.fillStyle = "#e6a23c"; x.fillRect(0, 0, 300, 200); x.fillStyle = "#fff"; x.beginPath(); x.arc(220, 70, 40, 0, 7); x.fill(); return c.toDataURL("image/png").split(",")[1]; }), "base64");
  await tab("Insert");
  const choose = async (files) => {
    const [c] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Add image or SVG/ }).click()]);
    await c.setFiles(files);
  };
  await choose({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg) });
  await page.getByText(/Left out: script, linked pictures/).waitFor();
  d = await saved();
  n = named(d, "logo");
  const parts = d.nodes.filter((x) => x.rig?.parent === n.id);
  assert.equal(parts.length, 3, "two shapes and a text");
  assert.equal(parts[0].look.fill, "#008080"); near(parts[0].look.width, 60, 1, "scaled by the viewBox");
  assert.deepEqual(parts[1].look.gradient.stops.map((s) => s.color), ["#FF0000", "#0000FF80"]);
  assert.doesNotMatch(JSON.stringify(d), /bad|example\.com/);
  await drag(n.look.x, n.look.y - 20, 420, 300);
  await choose({ name: "photo.png", mimeType: "image/png", buffer: pic });
  d = await saved(); n = named(d, "photo");
  assert.equal(d.assets[n.look.image].width, 300);
  await tab("Design");
  await page.getByLabel("Width", { exact: true }).fill("120"); await page.keyboard.press("Tab");
  await page.getByLabel("Crop across").fill("1");
  await page.getByLabel("Corner radius").fill("24"); await page.keyboard.press("Tab");
  await page.getByLabel("Centre X").fill("660"); await page.keyboard.press("Tab");
  await page.getByLabel("Centre Y").fill("330"); await page.keyboard.press("Tab");

  // ---- icons in every style
  await tab("Insert");
  await page.getByLabel("Search icons").fill("bell");
  const styles = ["line", "mono", "solid", "duo", "aurora", "frost", "gel"];
  for (const [i, style] of styles.entries()) {
    await click(780, 550); // nothing selected, so this adds instead of swapping
    await page.getByLabel("Icon style").selectOption(style);
    await page.locator(".icons").getByRole("button", { name: "bell", exact: true }).click();
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem("teqli.editor.doc")).nodes.filter((n) => n.look.icon).length === k, i + 1);
    await tab("Design");
    await page.getByLabel("Centre X").fill(String(80 + i * 100)); await page.keyboard.press("Tab");
    await page.getByLabel("Centre Y").fill("490"); await page.keyboard.press("Tab");
    await tab("Insert");
  }
  d = await saved();
  assert.deepEqual(d.nodes.filter((x) => x.look.icon).map((x) => x.type), ["teqon", "teqon", "teqon", "teqon", "image", "image", "image"]);
  await shot("1-shapes");
  const pictures = async () => {
    const save = async (name, file) => {
      await page.getByText("Export", { exact: true }).click();
      const [x] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name, exact: name === "PDF" }).click()]);
      await x.saveAs(join(shots, file));
      return readFileSync(join(shots, file));
    };
    await save("PNG picture", "shapes.png"); await save("SVG picture", "shapes.svg");
    assert.equal((await save("JPG picture", "shapes.jpg")).readUInt16BE(0), 0xffd8);
    assert.match((await save("PDF", "shapes.pdf")).toString("latin1"), /^%PDF/);
    return JSON.parse((await save(".teq file, live", "shapes.teq.json")).toString());
  };
  const out = await pictures();
  assert.equal(Object.keys(out.assets).length, 4, "only the pictures in use are saved");

  // ---- a frame with auto-layout, made into a component
  await fresh();
  await page.keyboard.press("f"); await drag(60, 60, 360, 160);
  await page.keyboard.press("r"); await drag(80, 90, 120, 130);
  await page.keyboard.press("t"); await click(220, 110);
  await page.waitForFunction(() => document.activeElement?.id === "node-text");
  await page.keyboard.type("Save");
  d = await saved();
  const frame = named(d, "Frame 1");
  assert.equal(named(d, "Rectangle 1").rig.parent, frame.id, "drawn into the frame");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await layer("Frame 1");
  await button("Auto-layout").click();
  d = await saved();
  const w0 = named(d, "Frame 1").look.width;
  near(w0, 16 * 2 + 12 + 40 + named(d, "Text 1").look.width, 1, "the frame hugs what's in it");
  await layer("Text 1");
  await page.getByRole("textbox", { name: "Text", exact: true }).fill("Save everything");
  d = await saved();
  assert.ok(named(d, "Frame 1").look.width > w0 + 40, "and grows with its text");
  await layer("Frame 1");
  await button("Make component").click();
  await button("Place a copy").click();
  d = await saved();
  const copy = d.nodes.find((x) => x.instance);
  await page.getByLabel("Centre Y").fill("300"); await page.keyboard.press("Tab");
  await page.mouse.dblclick(...(await at(d.board.width / 2 + 20, 300))); // into the copy
  d = await saved();
  await button("Add variant").count();
  const label = d.nodes.find((x) => x.id === `${copy.id}.${named(d, "Text 1").id}`);
  await page.getByRole("complementary").first().getByRole("button", { name: "Text 1" }).first().click();
  await page.getByRole("textbox", { name: "Text", exact: true }).fill("Delete");
  await layer("Frame 1", { position: { x: 60, y: 10 } }).catch(() => page.getByRole("complementary").first().getByRole("button", { name: "Frame 1", exact: true }).last().click());
  d = await saved();
  assert.equal(d.nodes.find((x) => x.id === label.id).look.text, "Delete", "the copy has its own text");
  assert.equal(named(d, "Text 1").look.text, "Save everything", "the main doesn't change");
  await shot("2-component");
  writeFileSync(join(shots, "component.teq.json"), JSON.stringify(d));

  // ---- keys, a state, and playing both
  await fresh();
  await page.keyboard.press("r"); await drag(60, 240, 160, 320);
  await page.getByRole("button", { name: "Animate" }).click();
  await button("New timeline").click();
  const ruler = await page.locator(".ruler .inner").boundingBox();
  await page.mouse.click(ruler.x + ruler.width / 2, ruler.y + 10);
  assert.match(await page.locator(".time").innerText(), /0\.50/);
  await drag(110, 280, 410, 180);
  d = await saved();
  const tracks = named(d, "Rectangle 1").tracks;
  assert.deepEqual(tracks.map((t) => t.property), ["x", "y"]);
  near(tracks[0].keys[1].v, 300, 2, "key value"); assert.equal(tracks[0].keys[0].v, 0, "and one at the start");
  assert.equal(named(d, "Rectangle 1").look.x, 110, "the design itself stays");
  await shot("3-animate");
  const middle = async () => (await page.locator("[data-id] rect").last().boundingBox()).x;
  const there = await middle();
  await page.mouse.click(ruler.x + ruler.width / 4, ruler.y + 10);
  assert.ok((await middle()) < there - 60, "scrubbing moves it");
  await page.keyboard.press("Control+z");
  assert.equal(named(await saved(), "Rectangle 1").tracks, undefined, "a whole drag is one undo");
  await page.keyboard.press("Control+Shift+z");
  await page.getByRole("button", { name: "Animate" }).click();

  await layer("Rectangle 1");
  await tab("Behave");
  await page.getByRole("button", { name: /Bouncy button/ }).click();
  await page.getByLabel("Action", { exact: true }).last().selectOption({ label: "set its state to…" });
  await button("Add state").click(); // "active" exists already, so this makes another
  await button("active").click();
  await page.getByLabel("State scale").fill("1.5"); await page.keyboard.press("Tab");
  await button("Add fill").click();
  await shot("4-state");
  d = await saved();
  assert.deepEqual(named(d, "Rectangle 1").states.active, { scale: 1.5, fill: "#BC2229" });
  const reactions = named(d, "Rectangle 1").behavior.rules.length;
  await button("Add reaction").click();
  await page.getByRole("button", { name: "Add condition" }).last().click();
  assert.equal(named(await saved(), "Rectangle 1").behavior.rules[reactions].if.length, 1);
  await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z");
  await page.getByLabel("Fill hex code").fill("#00AA55"); await page.keyboard.press("Tab");
  await button("Play").click();
  await page.waitForFunction(() => document.querySelector("teqli-player")?.scene);
  const live = () => page.evaluate(() => { const s = document.querySelector("teqli-player").scene; const n = s.node(0); return { x: n.x, scale: n.scaleX, fill: [...n.fill] }; });
  await page.waitForTimeout(900);
  near((await live()).x, 410, 3, "the timeline played");
  const box = await page.locator("teqli-player").boundingBox(), k = box.width / 800;
  await page.mouse.click(box.x + 410 * k, box.y + 180 * k);
  await page.waitForTimeout(900);
  const after = await live();
  near(after.scale, 1.5, 0.1, "pressing changed its state"); near(after.fill[1], 0xaa / 255, 0.02, "and colour");
  await shot("5-play");
  // ---- effects, masks and shared values
  await button("Back to editing").click();
  await fresh();
  await tab("Design");
  await page.keyboard.press("r"); await drag(200, 100, 400, 220);
  await button("Add shadow").click();
  await page.getByLabel("Shadow down").fill("12"); await page.keyboard.press("Tab");
  await page.getByLabel("Blend mode").selectOption("multiply");
  await button("Add outline").click();
  await page.getByLabel("Line style").selectOption("dashes");
  await page.keyboard.press("o"); await drag(260, 120, 380, 240);
  await layer("Rectangle 1"); await layer("Ellipse 1", { modifiers: ["Shift"] });
  await button("Mask with front").click();
  d = await saved();
  const rect = named(d, "Rectangle 1"), oval = named(d, "Ellipse 1");
  assert.equal(rect.look.shadow.y, 12); assert.equal(rect.look.blend, "multiply"); assert.deepEqual(rect.look.dash, [6, 4]);
  assert.equal(rect.mask, oval.id);
  assert.equal(await page.locator(`[data-id="${oval.id}"] ellipse`).count(), 0, "a mask isn't drawn");
  await shot("6-mask");
  await button("Remove mask").click();
  assert.equal(named(await saved(), "Rectangle 1").mask, undefined);
  await page.keyboard.press("t"); await click(300, 320);
  await page.locator("#node-text").fill("Round and round");
  const flat = (await saved()).nodes.at(-1).look.height;
  await page.getByLabel("Curve").fill("120");
  assert.ok((await saved()).nodes.at(-1).look.height > flat + 10, "bent text is taller");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await button("Add a colour").click();
  await page.getByLabel("Name of Colour 1").fill("Brand"); await page.keyboard.press("Tab");
  await layer("Ellipse 1"); await page.getByLabel("Fill follows").selectOption("Brand");
  assert.equal(named(await saved(), "Ellipse 1").look.fill, "#BC2229");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.getByLabel("Light hex code").fill("#00AA55"); await page.keyboard.press("Tab");
  await button("Add dark").click();
  await page.getByLabel("Dark hex code").fill("#112233"); await page.keyboard.press("Tab");
  await page.getByLabel("Show the dark colours").check();
  d = await saved();
  assert.equal(named(d, "Ellipse 1").look.fill, "#00AA55", "what follows a shared colour changes with it");
  await page.locator(`[data-id="${named(d, "Ellipse 1").id}"] ellipse[fill="#112233"]`).waitFor({ state: "attached" });
  await shot("7-shared");

  // ---- simple mode: template, words, brand, life, another size
  await page.getByRole("radio", { name: "Simple" }).click();
  await page.locator("summary").first().click(); await button("New from a template…").click();
  await page.getByRole("dialog", { name: "Templates" }).waitFor();
  await page.waitForTimeout(900); await shot("8-templates");
  await page.getByLabel("Search templates").fill("wedding");
  await page.getByRole("button", { name: /^Wedding invitation/ }).click();
  const couple = page.getByText(/Tobi and/).first(); // a wide system font breaks the names over two lines
  await couple.waitFor();
  assert.equal(await page.getByRole("complementary").count(), 1, "no layers list in Simple");
  await shot("9-simple");
  await couple.click();
  await page.locator("#node-text").fill("Ngozi and Sam");
  await tab("Alive"); await page.getByRole("button", { name: /^Bounce in/ }).click();
  d = await saved();
  const title = d.nodes.find((n) => n.look.text === "Ngozi and Sam");
  assert.ok(title.tracks.length && d.timelines[0].autoplay);
  await page.keyboard.press("Escape");
  await tab("Brand"); await page.getByLabel("Main hex code").fill("#5B2A86"); await page.keyboard.press("Tab");
  await button("Put my brand on this design").click();
  d = await saved();
  assert.equal(d.nodes.find((n) => n.id === title.id).look.textColor, "#5B2A86");
  await tab("Design"); await page.getByLabel("Fit the design to").selectOption("story");
  d = await saved();
  assert.deepEqual([d.board.width, d.board.height], [1080, 1920]);
  await shot("10-story");
  await button("Play").click(); await page.waitForTimeout(1200); await shot("11-story-live");
  await button("Back to editing").click();
  await page.getByRole("radio", { name: "Pro" }).click();
  assert.equal((await saved()).nodes.length, d.nodes.length, "switching modes changes nothing");


  // ---- films and code
  const exportItem = async (name) => { await page.locator("summary", { hasText: "Export" }).click(); await button(name).click(); };
  for (const [kind, head] of [["mp4", "ftyp"], ["webm", "webm"], ["gif", "GIF89a"]]) {
    await exportItem("Video, GIF or Lottie…");
    await page.getByLabel("Video kind").selectOption(kind);
    await page.getByLabel("Seconds").fill("1.5"); await page.getByLabel("Video width").selectOption("480");
    const [file] = await Promise.all([page.waitForEvent("download", { timeout: 90_000 }), button("Make the video").click()]);
    const path = join(shots, `film.${kind}`);
    await file.saveAs(path);
    assert.ok(readFileSync(path).subarray(0, 64).toString("latin1").includes(head), `${kind} starts as it should`);
    await page.getByRole("dialog").waitFor({ state: "detached" });
  }
  await page.locator(`[data-id="${title.id}"]`).first().click();
  await exportItem("Code for developers…");
  assert.match(await page.locator("pre").innerText(), /teqli-player/);
  await page.getByRole("radio", { name: /Only how/ }).check();
  assert.match(await page.locator("pre").innerText(), /@keyframes/);
  await button("iOS, SwiftUI").click();
  assert.match(await page.locator("pre").innerText(), /keyframeAnimator/);
  await shot("12-code");
  await button("Close").click();

  // ---- print
  await page.keyboard.press("Escape");
  await tab("Design"); await page.getByLabel("Fit the design to").selectOption("card");
  d = await saved();
  assert.deepEqual([d.board.type, d.board.print], ["print", { width: 90 }]);
  await shot("13-print-guides");
  await exportItem("PDF for a print shop…");
  const cyan = page.getByLabel("Cyan in #5B2A86");
  await page.waitForFunction(() => document.querySelector('[aria-label="Cyan in #5B2A86"]')?.value !== "");
  assert.ok(+(await cyan.inputValue()) > 40, "purple needs cyan");
  await cyan.fill("80"); await page.keyboard.press("Tab");
  await page.getByLabel("Ready-mixed ink for #5B2A86").fill("PANTONE 2617 C"); await page.keyboard.press("Tab");
  await shot("14-print");
  const [pdf] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), button("Save the print file").click()]);
  await pdf.saveAs(join(shots, "print.pdf"));
  assert.match(readFileSync(join(shots, "print.pdf"), "latin1"), /(?=[^]*TrimBox)(?=[^]*GTS_PDFX)/);
  d = await saved();
  assert.deepEqual([d.inks[0].cmyk[0], d.inks[0].spot], [80, "PANTONE 2617 C"]);

  // ---- one for each row of a list
  await exportItem("One for each row of a list…");
  await page.getByLabel("The list").fill("Couple\tPlace\nAda and Uche\tLagos\nTobi and Ife\tIbadan");
  await page.getByLabel("Filled from, for Ngozi and Sam").selectOption("Couple");
  await page.getByAltText("Row 1 filled in").waitFor();
  await shot("15-merge");
  const [copies] = await Promise.all([page.waitForEvent("download"), button("Make 2 files").click()]);
  await copies.saveAs(join(shots, "copies.zip"));
  const zipped = readFileSync(join(shots, "copies.zip"), "latin1");
  assert.ok(zipped.includes("Ada-and-Uche.pdf") && zipped.includes("Tobi-and-Ife.pdf"));
  assert.equal((await saved()).nodes.find((n) => n.id === title.id).look.text, "Ngozi and Sam", "the design itself is unchanged");

  // ---- Lottie, both ways
  await exportItem("Video, GIF or Lottie…");
  await page.getByLabel("Video kind").selectOption("lottie"); await page.getByLabel("Seconds").fill("1");
  const [lottie] = await Promise.all([page.waitForEvent("download"), button("Make the file").click()]);
  await lottie.saveAs(join(shots, "card.lottie"));
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.locator("summary", { hasText: "teqli" }).click();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button("Open a Lottie file…").click()]);
  await chooser.setFiles(join(shots, "card.lottie"));
  await page.getByText(/^Opened/).waitFor();
  d = await saved();
  assert.ok(d.timelines[0].id === "lottie" && d.nodes.length > 10 && d.board.width === 1063);
  await shot("16-lottie-back");

  // ---- soft colours, blends, cut-outs
  await page.locator("summary", { hasText: "teqli" }).click(); await button("New").first().click();
  await page.getByText("Nothing here yet").waitFor();
  const drawn = async (tool, x, y) => { await page.keyboard.press(tool); const [a, b] = await at(x, y), [c, e] = await at(x + 100, y + 100); await page.mouse.move(a, b); await page.mouse.down(); await page.mouse.move(c, e, { steps: 4 }); await page.mouse.up(); };
  await drawn("r", 40, 60); await button("Soft colours").click();
  d = await saved();
  assert.ok(d.nodes[0].type === "image" && d.nodes[0].look.mesh.points.length === 5);
  await page.getByLabel("Colour 2, drag to move").focus(); await page.keyboard.press("ArrowDown");
  assert.notDeepEqual((await saved()).nodes[0].look.mesh.points[1], d.nodes[0].look.mesh.points[1]);
  assert.equal(Object.keys((await saved()).assets).length, 1, "old paintings aren't kept");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await drawn("o", 180, 60); await button("Soft colours").click();
  assert.ok((await saved()).nodes.some((n) => n.mask), "seen through the circle");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await drawn("r", 40, 220); await page.keyboard.press("Escape"); await drawn("o", 400, 220);
  const ends = (await saved()).nodes.filter((n) => !n.mask && n.type !== "image" && n.type !== "group").slice(-2);
  await page.locator(`[data-id="${ends[0].id}"]`).first().click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: /^Blend, 6 steps/ }).click();
  assert.equal((await saved()).nodes.filter((n) => /^Step/.test(n.name)).length, 6);
  await shot("17-colours-blend");
  const photo = Buffer.from(await page.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 80; const p = c.getContext("2d"); p.fillStyle = "#fff"; p.fillRect(0, 0, 80, 80); p.fillStyle = "#0a5"; p.beginPath(); p.arc(40, 40, 25, 0, 7); p.fill(); return c.toDataURL().split(",")[1]; }), "base64");
  writeFileSync(join(shots, "photo.png"), photo);
  await page.keyboard.press("Escape"); await tab("Insert");
  const [pick] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Add image or SVG/ }).click()]);
  await pick.setFiles(join(shots, "photo.png"));
  await tab("Design"); await button("Cut out plain background").click();
  await page.getByText("Background taken away").waitFor();

  // ---- moods
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.locator(`[data-id="${ends[0].id}"]`).first().click(); await tab("Behave");
  if (await page.getByText("Bring it to life").isVisible()) await page.locator(".recipe").first().click();
  await page.getByLabel("Can get bored").fill("1");
  await button("Add reaction").click();
  await page.getByLabel("When", { exact: true }).last().selectOption({ label: "it gets bored" });
  assert.ok((await saved()).nodes.some((n) => n.behavior?.moods?.bored === 1 && n.behavior.rules.some((r) => r.when.mood === "bored")));
  await shot("18-moods");

  // ---- plugins: they run in a box and only get what they may have
  const runPlugin = async (name) => { await page.locator("summary", { hasText: "teqli" }).click(); await button("Plugins…").click(); await button(`Run ${name}`).click(); return page.frameLocator(`iframe[title="${name}"]`); };
  const sly = join(shots, "sly.html");
  writeFileSync(sly, `<meta name="teqli-plugin" content="Sly"><p id="out"></p><script>(async () => { const r = [];
    try { parent.document.title = "taken"; r.push("page"); } catch { r.push("no page"); }
    try { localStorage.length; r.push("storage"); } catch { r.push("no storage"); }
    try { await fetch("https://example.com/"); r.push("network"); } catch { r.push("no network"); }
    try { await teqli.add({ type: "image", look: {} }); r.push("image"); } catch { r.push("no image"); }
    try { await teqli.add({ type: "rect", look: { x: "a" } }); r.push("bad"); } catch { r.push("no bad"); }
    document.getElementById("out").textContent = r.join(", "); })()</script>`);
  await page.locator("summary", { hasText: "teqli" }).click(); await button("Plugins…").click();
  const [plug] = await Promise.all([page.waitForEvent("filechooser"), button("Add a plugin file…").click()]);
  await plug.setFiles(sly); await button("Run Sly").click();
  await page.frameLocator('iframe[title="Sly"]').getByText("no page, no storage, no network, no image, no bad").waitFor({ timeout: 5000 });
  for (let i = errors.length; i--; ) if (/Content Security Policy|example\.com/.test(errors[i])) errors.splice(i, 1); // the one above, refused on purpose
  await page.locator(".box").getByRole("button", { name: "Close" }).click();
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await drawn("o", 600, 220);
  const ring = await runPlugin("Repeat in a circle");
  const had = (await saved()).nodes.length;
  await ring.getByRole("button", { name: "Make the circle" }).click();
  await page.waitForTimeout(300);
  assert.equal((await saved()).nodes.length, had + 7, "eight copies in place of one");
  await shot("19-plugin");
  await page.locator(".box").getByRole("button", { name: "Close" }).click();

  // ---- a library for other designs
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await drawn("r", 600, 380); await tab("Design"); await button("Make component").click(); await tab("Insert");
  await button("Use these in other designs").click();
  await page.getByText(/^Saved "/).waitFor();
  const lib = (await saved()).library;
  await page.locator("summary", { hasText: "teqli" }).click(); await button("New").first().click();
  await page.getByText("Nothing here yet").waitFor(); await tab("Insert");
  await page.locator(".lib summary").click(); await page.locator(".lib .wide").first().click();
  d = await saved();
  assert.ok(d.nodes[0].component && d.nodes[0].from.library === lib);
  await page.locator(".lib .wide").first().click();
  assert.ok((await saved()).nodes.some((n) => n.instance), "the second one is a copy of the first");
  await shot("20-library");

  // ---- a link with the design in it
  await exportItem("Share a link…");
  const link = await page.getByLabel("Link", { exact: true }).inputValue().then(async (v) => { for (let i = 0; !v && i < 20; i++) { await page.waitForTimeout(50); v = await page.getByLabel("Link", { exact: true }).inputValue(); } return v; });
  assert.match(link, /^https:\/\/teqli\.teqpace\.com\/play\/#[\w-]{40,}$/);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.locator("summary", { hasText: "teqli" }).click(); await button("New").first().click();
  await page.getByText("Nothing here yet").waitFor();
  await page.goto(`${page.url().split("#")[0]}#${link.split("#")[1]}`); await page.reload();
  await page.getByText("Opened your copy").waitFor();
  assert.equal((await saved()).nodes.length, 4);

  assert.equal(await page.title(), "Teqli editor");
  assert.deepEqual(errors, [], "errors on the page");
  console.log("ok: shapes, SVG, pictures, icons, layout, components, timelines, states, effects, masks, shared values, simple mode, films, code, print, lists, Lottie, soft colours, blends, cut-outs, moods, plugins, libraries and links");
} catch (e) {
  failed = true;
  await page.screenshot({ path: join(shots, "failed.png") }).catch(() => {});
  console.error(e, errors);
} finally {
  await browser.close();
  server.close();
  console.log("files in", shots);
}
process.exitCode = failed ? 1 : 0;
