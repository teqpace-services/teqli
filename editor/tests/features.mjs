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
  page.on("console", (m) => m.type() === "error" && !/favicon|\/api\/me$/.test(m.location().url) && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/editor/dist/`);
  // The first visit asks what to make, over the mascot.
  await page.getByRole("dialog", { name: "Start" }).waitFor();
  await page.getByRole("button", { name: "Back to the design" }).click();
  await page.getByRole("button", { name: "Left pupil", exact: true }).waitFor();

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
  const empty = async () => { await tab("Layers"); await page.getByText("Nothing here yet").waitFor(); };
  const tab = async (name) => { const t = page.getByRole("tab", { name, exact: true }); if ((await t.getAttribute("aria-selected")) !== "true") await t.click(); };
  const fresh = async () => {
    await page.locator("summary").first().click(); await button("New").click();
    await empty();
  };
  const named = (d, name) => d.nodes.find((n) => n.name === name);
  const layer = async (name, o) => { await tab("Layers"); return page.getByRole("complementary").first().getByRole("button", { name: new RegExp(`^${name}( Alive)?$`) }).click(o); };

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
    const [c] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Add a picture" }).click()]);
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
  await tab("Look");
  await page.getByLabel("Width", { exact: true }).fill("120"); await page.keyboard.press("Tab");
  await page.getByLabel("Crop across").fill("1");
  await page.getByLabel("Corner radius").fill("24"); await page.keyboard.press("Tab");
  await page.getByLabel("Centre X").fill("660"); await page.keyboard.press("Tab");
  await page.getByLabel("Centre Y").fill("330"); await page.keyboard.press("Tab");

  // ---- icons in every style
  await tab("Insert");
  await page.getByLabel("Search the library").fill("bell");
  await button("How icons look").click();
  const styles = ["line", "mono", "solid", "duo", "aurora", "frost", "gel"];
  for (const [i, style] of styles.entries()) {
    await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); // nothing selected, so this adds instead of swapping
    await page.getByLabel("Icon style").selectOption(style);
    await page.locator(".icons").getByRole("button", { name: "bell", exact: true }).click();
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem("teqli.editor.doc")).nodes.filter((n) => n.look.icon).length === k, i + 1);
    await tab("Look");
    await page.getByLabel("Centre X").fill(String(80 + i * 100)); await page.keyboard.press("Tab");
    await page.getByLabel("Centre Y").fill("490"); await page.keyboard.press("Tab");
    await tab("Insert");
  }
  d = await saved();
  assert.deepEqual(d.nodes.filter((x) => x.look.icon).map((x) => x.type), ["teqon", "teqon", "teqon", "teqon", "image", "image", "image"]);
  await shot("1-shapes");
  const pictures = async () => {
    const save = async (name, file) => {
      await page.getByText("Share", { exact: true }).click();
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
  await page.getByRole("textbox", { name: "Words", exact: true }).fill("Save everything");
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
  await tab("Layers"); await page.getByRole("complementary").first().getByRole("button", { name: "Text 1" }).first().click();
  await page.getByRole("textbox", { name: "Words", exact: true }).fill("Delete");
  await layer("Frame 1", { position: { x: 60, y: 10 } }).catch(() => page.getByRole("complementary").first().getByRole("button", { name: "Frame 1", exact: true }).last().click());
  d = await saved();
  assert.equal(d.nodes.find((x) => x.id === label.id).look.text, "Delete", "the copy has its own text");
  assert.equal(named(d, "Text 1").look.text, "Save everything", "the main doesn't change");
  await shot("2-component");
  writeFileSync(join(shots, "component.teq.json"), JSON.stringify(d));

  // ---- keys, a state, and playing both
  await fresh();
  await page.keyboard.press("r"); await drag(60, 240, 160, 320);
  await page.getByRole("button", { name: "Timeline", exact: true }).click();
  await button("New movement").click();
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
  await page.getByRole("button", { name: "Timeline", exact: true }).click();

  await layer("Rectangle 1");
  await tab("Life");
  await page.getByRole("button", { name: /^Bouncy/ }).click();
  await page.getByLabel("Action", { exact: true }).last().selectOption({ label: "changes to" });
  await button("Add a look").click(); // "active" exists already, so this makes another
  await button("active").click();
  await page.getByLabel("State scale").fill("1.5"); await page.keyboard.press("Tab");
  await button("Add fill").click();
  await shot("4-state");
  d = await saved();
  assert.deepEqual(named(d, "Rectangle 1").states.active, { scale: 1.5, fill: "#BC2229" });
  const reactions = named(d, "Rectangle 1").behavior.rules.length;
  await button("Add a sentence").click();
  await page.getByRole("button", { name: "Only when" }).last().click();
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
  await tab("Look");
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
  const before7 = named(await saved(), "Ellipse 1").look.fill;
  // ---- Style: a colour is given a name, then changed in one place, light and dark
  await layer("Ellipse 1"); await button("Fill: follow a name").click();
  await button("Name this colour").click(); await page.getByLabel("Name", { exact: true }).fill("Brand / Leaf"); await button("Give it this name").click();
  await page.getByRole("button", { name: "Fill: follows Brand / Leaf" }).waitFor();
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await tab("Style"); await tab("Advanced"); await page.getByLabel("Find a name").fill("leaf"); await button("Brand / Leaf").click();
  await page.getByLabel("Colour code").fill("#00AA55"); await page.keyboard.press("Tab");
  await button("Give it a dark one").click(); await button("What it is in dark").click();
  await page.locator(".picker").getByLabel(/code/i).fill("#112233"); await page.keyboard.press("Tab"); await page.keyboard.press("Escape");
  await shot("7-style");
  // A design system's tokens come in, and the style goes out as a tokens file.
  const sky = JSON.stringify({ Brand: { $type: "color", Sky: { $value: "#3AA0FF", $extensions: { "com.teqli": { dark: "#9BD0FF" } } } }, Space: { Huge: { $type: "dimension", $value: "6rem" } } });
  await button("More about this style").click();
  const [tokensIn] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("menuitem", { name: "Bring in tokens…" }).click()]);
  await tokensIn.setFiles({ name: "figma.tokens.json", mimeType: "application/json", buffer: Buffer.from(sky) });
  await page.getByRole("status").getByText("2 names added.").waitFor();
  await page.getByLabel("Find a name").fill("sky"); await button("Brand / Sky").waitFor();
  await button("More about this style").click();
  const [tokensOut] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "Save as a tokens file" }).click()]);
  const sent = JSON.parse(readFileSync(await tokensOut.path(), "utf8"));
  assert.deepEqual(sent.Brand.Sky, { $type: "color", $value: "#3AA0FF", $extensions: { "com.teqli": { dark: "#9BD0FF" } } }, "what came in goes out again");
  assert.deepEqual([sent.Brand.Leaf.$value, sent.Space.Huge.$value], ["#00AA55", "96px"]);
  await button("Use in this design").click();
  d = await saved();
  assert.equal(named(d, "Ellipse 1").look.fill, "#00AA55", "what follows a shared colour changes with it");
  assert.equal(d.tokens.find((t) => t.name === "Brand/Leaf").dark, "#112233");
  await page.keyboard.press("Control+z");
  assert.equal(named(await saved(), "Ellipse 1").look.fill, before7, "one undo takes the whole style back");
  await page.keyboard.press("Control+Shift+z");
  await shot("7-shared");
  // A style saved again is its next edition. A design on the older one is told, with a note and pictures.
  await tab("Style");
  await button("Save for other designs").click();
  await page.getByText(/^Saved “/).waitFor();
  await page.getByLabel("Name of this style").fill("Leafy"); await page.keyboard.press("Tab");
  await button("Save for other designs").click();
  await page.getByLabel("What changed").fill("A greener main colour");
  await page.getByRole("button", { name: /^Save Leafy 2$/ }).click();
  const ready = page.locator(".newer.ready");
  await ready.getByText("“Leafy” 2 is ready").waitFor();
  await ready.getByText("2: A greener main colour").waitFor();
  assert.equal(await ready.getByRole("img").count(), 2, "this design now and updated");
  await shot("7-edition");
  await button("Stay on this one").click();
  assert.equal(await ready.count(), 0);
  await button("Use in this design").click();

  // ---- simple mode: template, words, brand, life, another size
  await page.getByRole("radio", { name: "Simple" }).click();
  await page.locator("summary").first().click(); await button("New from a template…").click();
  await page.getByRole("dialog", { name: "Start" }).waitFor();
  await page.waitForTimeout(900); await shot("8-templates");
  await page.getByLabel("Search templates").fill("wedding");
  await page.getByRole("button", { name: /^Wedding invitation/ }).click();
  const couple = page.getByText(/Tobi and/).first(); // a wide system font breaks the names over two lines
  await couple.waitFor();
  assert.equal(await page.getByRole("tab", { name: "Layers" }).count(), 0, "no layers list in Simple");
  await shot("9-simple");
  await couple.click();
  await button("Change the words").click(); // no panel in Simple: the words open beside them
  await page.locator("#node-text").fill("Ngozi and Sam");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Its life/ }).click();
  await button("Comes in").click(); await page.getByRole("button", { name: /^Bounce in/ }).click();
  d = await saved();
  const title = d.nodes.find((n) => n.look.text === "Ngozi and Sam");
  assert.ok(title.tracks.length && d.timelines[0].autoplay);
  await page.keyboard.press("Escape");
  await tab("Style"); await tab("Simple"); await button("Choose the main colour").click();
  await page.locator(".picker").getByLabel(/code/i).fill("#5B2A86"); await page.keyboard.press("Tab"); await page.keyboard.press("Escape");
  await page.getByRole("switch", { name: /Buzz when pressed/ }).check();
  await button("Use in this design").click();
  d = await saved();
  assert.equal(d.nodes.find((n) => n.id === title.id).look.textColor, "#5B2A86");
  assert.deepEqual(d.feel, { buzz: true }, "a buzz is part of the style, and reaches the players");
  await tab("Look"); await page.getByLabel("Fit the design to").selectOption("story");
  d = await saved();
  assert.deepEqual([d.board.width, d.board.height], [1080, 1920]);
  await shot("10-story");
  await button("Play").click(); await page.waitForTimeout(1200); await shot("11-story-live");
  await button("Back to editing").click();
  await page.getByRole("radio", { name: "Pro" }).click();
  assert.equal((await saved()).nodes.length, d.nodes.length, "switching modes changes nothing");


  // ---- films and code
  const exportItem = async (name) => { await page.locator("summary", { hasText: "Share" }).click(); await button(name).click(); };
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
  await tab("Look"); await page.getByLabel("Fit the design to").selectOption("card");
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
  await page.locator('summary[aria-label="File menu"]').click();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button("Open a Lottie file…").click()]);
  await chooser.setFiles(join(shots, "card.lottie"));
  await page.getByText(/^Opened/).waitFor();
  d = await saved();
  assert.ok(d.timelines[0].id === "lottie" && d.nodes.length > 10 && d.board.width === 1063);
  await shot("16-lottie-back");

  // ---- soft colours, blends, cut-outs
  await page.locator('summary[aria-label="File menu"]').click(); await button("New").first().click();
  await empty();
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
  const [pick] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Add a picture" }).click()]);
  await pick.setFiles(join(shots, "photo.png"));
  await tab("Look"); await button("Cut out plain background").click();
  await page.getByText("Background taken away").waitFor();

  // ---- moods
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.locator(`[data-id="${ends[0].id}"]`).first().click(); await tab("Life");
  await page.getByRole("button", { name: /^Bouncy/ }).click();
  await page.getByLabel("Can get bored").fill("1");
  await button("Add a sentence").click();
  await page.getByLabel("When", { exact: true }).last().selectOption({ label: "it gets bored" });
  assert.ok((await saved()).nodes.some((n) => n.behavior?.moods?.bored === 1 && n.behavior.rules.some((r) => r.when.mood === "bored")));
  await shot("18-moods");

  // ---- plugins: they run in a box and only get what they may have
  const runPlugin = async (name) => { await page.locator('summary[aria-label="File menu"]').click(); await button("Plugins…").click(); await button(`Run ${name}`).click(); return page.frameLocator(`iframe[title="${name}"]`); };
  const sly = join(shots, "sly.html");
  writeFileSync(sly, `<meta name="teqli-plugin" content="Sly"><p id="out"></p><script>(async () => { const r = [];
    try { parent.document.title = "taken"; r.push("page"); } catch { r.push("no page"); }
    try { localStorage.length; r.push("storage"); } catch { r.push("no storage"); }
    try { await fetch("https://example.com/"); r.push("network"); } catch { r.push("no network"); }
    try { await teqli.add({ type: "image", look: {} }); r.push("image"); } catch { r.push("no image"); }
    try { await teqli.add({ type: "rect", look: { x: "a" } }); r.push("bad"); } catch { r.push("no bad"); }
    document.getElementById("out").textContent = r.join(", "); })()</script>`);
  await page.locator('summary[aria-label="File menu"]').click(); await button("Plugins…").click();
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
  await drawn("r", 600, 380); await tab("Look"); await button("Make component").click(); await tab("Insert"); await tab("Yours");
  await button("Use these in other designs").click();
  await page.getByText(/^Saved "/).waitFor();
  const lib = (await saved()).library;
  await page.locator('summary[aria-label="File menu"]').click(); await button("New").first().click();
  await empty(); await tab("Insert"); await tab("Yours");
  await page.locator(".lib summary").click(); await page.locator(".lib .card").first().click();
  d = await saved();
  assert.ok(d.nodes[0].component && d.nodes[0].from.library === lib);
  await page.locator(".lib .card").first().click();
  assert.ok((await saved()).nodes.some((n) => n.instance), "the second one is a copy of the first");
  await shot("20-library");
  // Pieces from the community are added like any library.
  await page.getByRole("button", { name: "From the community" }).click();
  await button("Add to my libraries").first().click();
  await page.getByText(/^Added "Button set"/).waitFor();
  await button("In your libraries").first().waitFor();
  assert.ok(await page.locator(".lib summary", { hasText: "Button set" }).count(), "it is with the other libraries");

  // ---- finding, hiding, locking and moving layers
  await fresh();
  await page.keyboard.press("r"); await drag(60, 60, 180, 160);
  await page.keyboard.press("o"); await drag(260, 60, 360, 160);
  await page.keyboard.press("f"); await drag(60, 240, 360, 440);
  await tab("Look");
  const width = page.getByLabel("Width", { exact: true });
  await width.fill("100*2+50%"); await page.keyboard.press("Enter");
  near(named(await saved(), "Frame 1").look.width, 350, 1, "a field works out a sum");
  await width.press("ArrowUp");
  near(named(await saved(), "Frame 1").look.width, 351, 1, "and goes up with the arrow key");
  await tab("Layers");
  const row = (name) => page.locator("[data-layer]", { hasText: name });
  const carry = async (name, to, part) => {
    const a = await row(name).boundingBox(), b = await row(to).boundingBox();
    await page.mouse.move(a.x + 80, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(b.x + 80, b.y + b.height / 2 + 6); await page.mouse.move(b.x + 80, b.y + b.height * part, { steps: 3 }); await page.mouse.up();
  };
  await carry("Rectangle 1", "Frame 1", 0.5);
  d = await saved();
  assert.equal(named(d, "Rectangle 1").rig.parent, named(d, "Frame 1").id, "dropped into the frame");
  await carry("Ellipse 1", "Frame 1", 0.1);
  d = await saved();
  assert.equal(d.nodes.at(-1).name, "Ellipse 1", "dropped in front");
  await carry("Rectangle 1", "Ellipse 1", 0.1);
  d = await saved();
  assert.equal(named(d, "Rectangle 1").rig, undefined, "taken out of the frame");
  assert.equal(d.nodes.at(-1).name, "Rectangle 1");
  await row("Rectangle 1").hover(); await button("Hide Rectangle 1").click();
  assert.equal(named(await saved(), "Rectangle 1").look.opacity, 0);
  await button("Show Rectangle 1").click();
  assert.equal(named(await saved(), "Rectangle 1").look.opacity, undefined);
  await row("Rectangle 1").hover(); await button("Lock Rectangle 1").click();
  await page.keyboard.press("Escape"); await click(120, 110);
  assert.equal(await page.locator("[data-layer].on").count(), 0, "clicks go through a locked layer");
  await button("Unlock Rectangle 1").click();
  await page.getByLabel("Find a layer").fill("ellip");
  assert.equal(await page.locator("[data-layer]").count(), 1);
  await page.getByLabel("Find a layer").fill("");

  // ---- finding and doing anything
  await click(120, 110);
  const find = async (words) => { await page.keyboard.press("Meta+k"); await page.getByRole("combobox", { name: "Find anything" }).fill(words); await page.keyboard.press("Enter"); };
  await find("#00f");
  assert.equal(named(await saved(), "Rectangle 1").look.fill, "#0000FF");
  await find("shy");
  assert.ok(named(await saved(), "Rectangle 1").behavior, "made alive by name");
  await page.keyboard.press("Meta+Alt+c");
  await click(310, 110); await page.keyboard.press("Meta+Alt+v");
  assert.equal(named(await saved(), "Ellipse 1").look.fill, "#0000FF", "the style was copied");
  await page.keyboard.press("Escape");
  await button("#0000FF, used 2 times").click();
  await page.getByLabel("Hex code", { exact: true }).fill("#ff8800"); await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  d = await saved();
  assert.deepEqual([named(d, "Rectangle 1").look.fill, named(d, "Ellipse 1").look.fill], ["#FF8800", "#FF8800"], "a colour changes everywhere");
  await click(310, 110, { button: "right" });
  await page.getByRole("menuitem", { name: "Send to back" }).click();
  assert.equal((await saved()).nodes[0].name, "Ellipse 1");
  await click(310, 110, { button: "right" });
  await page.getByRole("menuitem", { name: "Delete" }).click();
  assert.equal(named(await saved(), "Ellipse 1"), undefined);
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  assert.ok(named(await saved(), "Ellipse 1"), "the message's Undo brings it back");
  await click(310, 110, { button: "right" });
  await page.getByRole("menuitem", { name: "Delete" }).click();
  assert.equal(named(await saved(), "Ellipse 1"), undefined);
  await page.keyboard.press("Meta+\\");
  assert.equal(await page.getByRole("complementary").count(), 0, "the panels hide");
  await button("Show panels").click();

  // ---- a link with the design in it
  await exportItem("Share a link…");
  const link = await page.getByLabel("Link", { exact: true }).inputValue().then(async (v) => { for (let i = 0; !v && i < 20; i++) { await page.waitForTimeout(50); v = await page.getByLabel("Link", { exact: true }).inputValue(); } return v; });
  assert.match(link, /^https:\/\/teqli\.teqpace\.com\/play\/#[\w-]{40,}$/);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.locator('summary[aria-label="File menu"]').click(); await button("New").first().click();
  await empty();
  await page.goto(`${page.url().split("#")[0]}#${link.split("#")[1]}`); await page.reload();
  await page.getByText("Opened your copy").waitFor();
  assert.equal((await saved()).nodes.length, 2);

  // ---- panels: move, size, fold; try a life on; our own menus; a phone
  const desk = await (await browser.newContext({ viewport: { width: 1400, height: 860 } })).newPage();
  desk.on("pageerror", (e) => errors.push(e.message));
  await desk.goto(page.url().split("#")[0]);
  await desk.getByRole("button", { name: "Back to the design" }).click();
  assert.ok(await desk.getByRole("button", { name: "Undo", exact: true }).isDisabled(), "nothing to undo on a first visit");
  await desk.getByRole("radio", { name: "Pro" }).click();
  const layers = desk.getByRole("complementary", { name: "Layers", exact: true });
  const pull = async (x, y, dx, dy) => { await desk.mouse.move(x, y); await desk.mouse.down(); await desk.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await desk.mouse.move(x + dx, y + dy, { steps: 3 }); await desk.mouse.up(); await desk.waitForTimeout(300); };
  const grip = await layers.locator("[data-grab] h2").boundingBox();
  let was = await layers.boundingBox();
  await pull(grip.x + 10, grip.y + 8, 380, 160);
  let is = await layers.boundingBox();
  near(is.x - was.x, 380, 12, "a panel goes where it's dragged"); near(is.y - was.y, 160, 12, "and down");
  const corner = await layers.locator(".corner").boundingBox(), edge = await layers.locator(".edge.across").boundingBox();
  was = is;
  await pull(edge.x + 5, edge.y + 60, 60, 0);
  near((await layers.boundingBox()).width - was.width, 60, 3, "its side makes it wider");
  await pull(corner.x + 10 + 60, corner.y + 12, 0, 70);
  near((await layers.boundingBox()).height - was.height, 70, 4, "its corner makes it taller");
  is = await layers.boundingBox();
  await desk.getByRole("button", { name: "Fold Layers away" }).click();
  assert.equal(await layers.count(), 0, "it folds");
  await desk.getByRole("button", { name: "Open Layers" }).click(); await desk.waitForTimeout(350);
  near((await layers.boundingBox()).height, is.height, 2, "and comes back as it was");
  await desk.reload(); await layers.waitFor(); await desk.waitForTimeout(350);
  near((await layers.boundingBox()).x, is.x, 2, "also after closing the page");
  await desk.getByRole("button", { name: /^Body/ }).first().click();
  await desk.getByRole("tab", { name: "Life" }).click();
  const kept = () => desk.evaluate(() => localStorage.getItem("teqli.editor.doc"));
  await desk.waitForTimeout(400);
  const before = await kept();
  await desk.getByRole("button", { name: /^Shy/ }).hover(); await desk.waitForTimeout(700);
  assert.equal(await kept(), before, "trying a life on changes nothing");
  await desk.getByRole("button", { name: /^Shy/ }).click(); await desk.waitForTimeout(500);
  assert.notEqual(await kept(), before, "clicking keeps it");
  // Nowhere shows the browser's own menu.
  for (const spot of [".paper", "nav", "aside", "textarea, input"]) {
    const ours = desk.evaluate(() => new Promise((r) => addEventListener("contextmenu", (e) => setTimeout(() => r(e.defaultPrevented)), { capture: true, once: true })));
    await desk.locator(spot).first().click({ button: "right", position: { x: 12, y: 12 } });
    assert.ok(await ours, `${spot} opens our menu`);
    await desk.getByRole("menu").first().waitFor();
    await desk.keyboard.press("Escape");
  }
  await desk.screenshot({ path: join(shots, "21-panels.png") });
  await desk.context().close();

  // ---- projects: home, pages, screens, links, and walking through them
  const walk = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  walk.on("pageerror", (e) => errors.push(e.message));
  await walk.goto(page.url().split("#")[0]);
  await walk.getByRole("button", { name: /^An app/ }).click();
  const file = async () => { await walk.waitForTimeout(450); return walk.evaluate(() => JSON.parse(localStorage.getItem("teqli.editor.doc"))); };
  const every = (d) => [d, ...(d.screens ?? [])], called = (d, name) => every(d).find((s) => s.board.name === name), tag = (name) => walk.locator(".stage [data-screen]", { hasText: name });
  /** A point on a screen, on the window. */
  const onto = async (name, x, y) => { const b = await tag(name).boundingBox(), z = (await walk.locator(".paper").boundingBox()).width / 390; return [b.x + x * z, b.y + 30 + y * z]; };
  const dragTo = async (from, to) => { await walk.mouse.move(...from); await walk.mouse.down(); await walk.mouse.move(to[0] - 5, to[1] - 5, { steps: 4 }); await walk.mouse.move(...to); await walk.mouse.up(); };
  await walk.waitForTimeout(500);
  let d2 = await file();
  assert.deepEqual(every(d2).map((s) => s.board.name), ["Welcome", "Sign up", "Code", "Home"], "an app starts with four screens");
  await walk.mouse.click(...await onto("Home", 195, 392));
  await walk.getByLabel("Name of this layer").waitFor();
  assert.equal(await walk.getByLabel("Name of this layer").inputValue(), "Say hello", "one press goes to a screen and picks what's there");
  const dot = await walk.locator("[data-link] circle").last().boundingBox();
  await dragTo([dot.x + dot.width / 2, dot.y + dot.height / 2], await onto("Code", 195, 600));
  d2 = await file();
  assert.equal(called(d2, "Home").nodes.find((n) => n.name === "Say hello").link.to, called(d2, "Code").board.id, "dragging the dot links them");
  await walk.mouse.click(...await onto("Code", 120, 182));
  await dragTo(await onto("Code", 120, 182), await onto("Home", 120, 700));
  d2 = await file();
  assert.ok(called(d2, "Home").nodes.some((n) => n.look.text === "Check your email") && !called(d2, "Code").nodes.some((n) => n.look.text === "Check your email"), "a layer moves to another screen");
  await walk.keyboard.press("ControlOrMeta+z"); d2 = await file();
  assert.ok(called(d2, "Code").nodes.some((n) => n.look.text === "Check your email") && !called(d2, "Home").nodes.some((n) => n.look.text === "Check your email"), "and undo puts it back");
  await walk.keyboard.press("Escape"); await walk.keyboard.press("Escape");
  const codeAt = await tag("Code").boundingBox();
  await dragTo([codeAt.x + 12, codeAt.y + 10], [codeAt.x + 12, codeAt.y + 90]);
  assert.ok(called(await file(), "Code").board.y > 50, "a screen moves by its name");
  await walk.getByRole("button", { name: "Screen Sign up" }).click();
  await walk.getByRole("tab", { name: "Look" }).click(); await walk.getByLabel("Fit the design to").selectOption("story"); await walk.waitForTimeout(600); d2 = await file();
  const [wide, next] = [called(d2, "Sign up").board, called(d2, "Home").board];
  assert.ok(wide.width === 1080 && next.x >= wide.x + wide.width && d2.nodes.some((n) => n.link?.to === wide.id), "a screen that grows keeps its links and moves its neighbours along");
  await walk.keyboard.press("ControlOrMeta+z");
  await walk.getByRole("button", { name: "Add a page" }).click(); d2 = await file();
  assert.deepEqual(d2.pages.map((p) => p.screens.length), [4, 1], "another page");
  await walk.getByRole("button", { name: "Page 1 4" }).click();
  await walk.getByRole("button", { name: "Screen Sign up" }).click({ button: "right" });
  await walk.getByRole("menuitem", { name: "Delete" }).click(); d2 = await file();
  assert.ok(!called(d2, "Sign up") && !d2.nodes.some((n) => n.link), "a screen that goes takes the links to it along");
  await walk.keyboard.press("ControlOrMeta+z");
  assert.ok((await file()).nodes.some((n) => n.link), "undo brings both back");
  await walk.reload(); await walk.getByRole("button", { name: "Screen Sign up" }).waitFor();
  await walk.getByRole("button", { name: "Screen Welcome" }).click();
  await walk.screenshot({ path: join(shots, "23-screens.png") });
  await walk.getByRole("button", { name: "Play" }).click();
  const press = async (on, x, y) => { const b = await on.locator("teqli-player").boundingBox(); await on.mouse.click(b.x + (x / 390) * b.width, b.y + (y / 844) * b.height); await on.waitForTimeout(700); };
  const way = async () => (await walk.locator(".way li span").allInnerTexts()).map((t) => t.split("\n")[0]);
  await walk.waitForTimeout(500); await press(walk, 195, 770); await press(walk, 195, 770);
  assert.deepEqual(await way(), ["Welcome", "Sign up"], "nothing filled in, so it stays");
  await walk.locator("teqli-player").getByLabel("Your name").fill("Ada"); await walk.locator("teqli-player").getByLabel("Email").first().fill("ada@me.com"); await press(walk, 195, 770);
  assert.deepEqual(await way(), ["Welcome", "Sign up", "Code"], "pressing walks through");
  await press(walk, 40, 72);
  assert.deepEqual(await way(), ["Welcome", "Sign up"], "and back");
  await walk.screenshot({ path: join(shots, "24-flow.png") });
  // The player on its own: links, tall screens, and going back.
  const told = await walk.evaluate(async () => {
    const doc = await (await fetch("/spec/compat/0.0.5-project.teq.json")).json(), p = document.createElement("teqli-player"), heard = [];
    p.style.cssText = "position:fixed;inset:0 auto auto 0;width:390px;height:844px;z-index:99"; document.body.append(p);
    p.addEventListener("screen", (e) => heard.push([e.detail.name, e.detail.height]));
    const until = async (n) => { for (let i = 0; i < 60 && heard.length < n; i++) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 600)); };
    const svg = p.shadowRoot.querySelector("svg"), tap = (x, y) => { for (const kind of ["pointerdown", "pointerup"]) svg.dispatchEvent(new PointerEvent(kind, { clientX: x, clientY: y, pointerType: "mouse", bubbles: true })); };
    await p.load(doc); tap(195, 780); await until(2);
    svg.dispatchEvent(new WheelEvent("wheel", { deltaY: 5000, cancelable: true, bubbles: true })); const top = p.size.top;
    tap(195, 1500 - top); await until(3); await p.back();
    const out = { heard, top, trail: p.trail.length }; p.remove(); return out;
  });
  assert.deepEqual(told, { heard: [["Hello", 844], ["List", 844], ["About", 844], ["List", 844]], top: 756, trail: 1 }, "a project plays anywhere");
  await walk.getByRole("button", { name: "Back to editing" }).click();
  await walk.getByLabel("File menu").click(); await walk.getByRole("button", { name: "Your projects" }).click();
  await walk.getByLabel("Find a project or screen").fill("sign"); await walk.getByText("Has the screen Sign up").waitFor();
  await walk.getByLabel("Find a project or screen").fill("");
  await walk.getByRole("button", { name: "More for My app" }).click(); await walk.getByRole("menuitem", { name: "Put in the bin" }).click();
  await walk.getByRole("status").getByRole("button", { name: "Put back" }).click(); await walk.getByRole("button", { name: "Open My app" }).waitFor();
  await walk.getByRole("button", { name: "More for My app" }).click(); await walk.getByRole("menuitem", { name: "Put in the bin" }).click();
  await walk.getByRole("button", { name: /^Bin/ }).click(); await walk.getByRole("dialog", { name: "Start" }).getByRole("button", { name: "Put back" }).click();
  await walk.getByRole("button", { name: /^Projects/ }).click(); await walk.getByRole("button", { name: "Open My app" }).click();
  await tag("Welcome").waitFor();
  assert.equal(every(await file()).length, 5, "back from the bin, whole");
  await walk.context().close();

  // History: versions kept by themselves and by name, looked at, compared, brought back, and a copy to try.
  const past = await (await browser.newContext({ viewport: { width: 1400, height: 860 }, acceptDownloads: true })).newPage();
  past.on("pageerror", (e) => errors.push(e.message));
  await past.clock.install();
  await past.goto(page.url().split("#")[0]);
  await past.getByRole("button", { name: /^An app/ }).click();
  await past.locator(".stage [data-screen]", { hasText: "Welcome" }).waitFor();
  const now = async () => { await past.clock.runFor(900); await past.waitForTimeout(60); await past.clock.runFor(900); return past.evaluate(() => JSON.parse(localStorage.getItem("teqli.editor.doc"))); };
  const pip = (d) => d.nodes.find((n) => n.name === "Pip"), panel = past.getByRole("complementary", { name: "History" }), start = await now();
  const layerOf = (id) => past.locator(`[data-id="${id}"]`).first(), openHistory = () => past.getByRole("button", { name: "History", exact: true }).click();
  const nudge = async (key, n) => { await layerOf(pip(start).id).click({ force: true }); for (let i = 0; i < n; i++) await past.keyboard.press(`Shift+${key}`); await past.keyboard.press("Escape"); return now(); };
  await nudge("ArrowDown", 3);
  await openHistory();
  await panel.getByText("Moved Pip").waitFor(); await panel.getByText("Kept when you pause").waitFor();
  await past.clock.runFor(26_000);
  await panel.getByText("Where this began").waitFor(); await panel.getByText("Kept when you pause").waitFor({ state: "detached" });
  await panel.getByRole("button", { name: "Name this" }).click(); await past.keyboard.type("Sent to client"); await past.keyboard.press("Enter");
  await panel.getByText("Sent to client").waitFor();
  await nudge("ArrowRight", 2); await past.clock.runFor(26_000);
  const versions = panel.locator(".version:not(.now)");
  // Closed straight after a change, while it may still be saving: it is kept on the way back in.
  await past.reload();
  await openHistory();
  await versions.nth(2).waitFor({ timeout: 8000 });
  assert.equal(await versions.count(), 3, "versions are still there after a reload");
  await panel.getByRole("button", { name: /Sent to client/ }).first().click();
  await past.getByText("Looking at “Sent to client”").waitFor();
  await past.locator(".past .sheet").click({ position: await past.locator(".past .sheet").evaluate((el, n) => ({ x: (n.x / 390) * el.clientWidth, y: ((n.y + n.height * 0.4) / 844) * el.clientHeight }), pip(await now()).look) });
  await past.screenshot({ path: join(shots, "23-history.png") });
  await past.getByRole("button", { name: "Bring back only this" }).click();
  assert.equal(pip(await now()).look.x, pip(start).look.x, "one layer comes back");
  assert.equal(pip(await now()).look.y, pip(start).look.y + 30);
  await past.keyboard.press("Meta+z");
  assert.equal(pip(await now()).look.x, pip(start).look.x + 20, "and undo takes that back");
  await panel.getByRole("button", { name: "More for Where this began" }).click(); await past.getByRole("menuitem", { name: "Compare with now" }).click();
  const beside = past.getByRole("region", { name: "Compare two versions" });
  await beside.getByText("Moved 20 right and 30 down").waitFor();
  await beside.getByRole("button", { name: /One over/ }).click(); await beside.getByRole("button", { name: /Play both/ }).click();
  assert.equal(await beside.locator("teqli-player").count(), 2);
  await beside.getByRole("button", { name: "Done" }).click();
  await panel.getByRole("button", { name: "More for Where this began" }).click(); await past.getByRole("menuitem", { name: "Bring it back" }).click();
  await panel.getByText("Back to Where this began").waitFor();
  assert.deepEqual((await now()).nodes, start.nodes, "the whole design as it was");
  await panel.getByRole("button", { name: "Try something" }).click(); await past.keyboard.type("Higher Pip"); await past.keyboard.press("Enter");
  await past.getByText("A copy of My app").waitFor();
  const high = await nudge("ArrowUp", 4);
  assert.equal(high.name, "Higher Pip");
  await openHistory();
  await panel.getByRole("button", { name: "Bring it in…" }).click();
  await past.getByRole("button", { name: "Bring in 1 change" }).click();
  await past.getByText("1 change brought in.").waitFor();
  const joined = await now();
  assert.deepEqual([joined.name, pip(joined).look.y], ["My app", pip(start).look.y - 40], "what was tried is in the real one");
  await openHistory(); await panel.getByRole("button", { name: "More for History" }).click();
  const [folder] = await Promise.all([past.waitForEvent("download"), past.getByRole("menuitem", { name: "Save as a Git folder" }).click()]);
  assert.match(folder.suggestedFilename(), /\.git\.zip$/);
  await past.context().close();

  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
  phone.on("pageerror", (e) => errors.push(e.message));
  await phone.goto(page.url().split("#")[0]);
  await phone.getByRole("button", { name: "Back to the design" }).tap();
  await phone.locator("[data-id]").first().tap();
  await phone.getByRole("button", { name: "Life", exact: true }).tap();
  await phone.getByRole("button", { name: /^Shy/ }).tap();
  await phone.getByRole("button", { name: "Done" }).tap();
  await phone.getByRole("toolbar", { name: "For what's selected" }).waitFor(); await phone.waitForTimeout(300);
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nothing sticks out on a phone");
  const small = await phone.evaluate(() => [...document.querySelectorAll("button, summary, [role=tab]")].filter((b) => b.checkVisibility({ visibilityProperty: true })).map((b) => [b.getAttribute("aria-label") || b.textContent.trim(), b.getBoundingClientRect()]).filter(([, r]) => r.width && (r.height < 40 || r.width < 30)).map(([n, r]) => `${n} ${r.width | 0}x${r.height | 0}`));
  assert.deepEqual(small, [], "big enough for a thumb");
  await phone.screenshot({ path: join(shots, "22-phone.png") });
  await phone.context().close();

  assert.equal(await page.title(), "Teqli editor");
  assert.deepEqual(errors, [], "errors on the page");
  console.log("ok: shapes, SVG, pictures, icons, layout, components, timelines, states, effects, masks, shared values, simple mode, films, code, print, lists, Lottie, soft colours, blends, cut-outs, moods, plugins, libraries, links, layers, finding anything, panels, trying on, menus, projects, history, and a phone");
} catch (e) {
  failed = true;
  await page?.screenshot({ path: join(shots, "failed.png") }).catch(() => {});
  await page.screenshot({ path: join(shots, "failed.png") }).catch(() => {});
  console.error(e, errors);
} finally {
  await browser.close();
  server.close();
  console.log("files in", shots);
}
process.exitCode = failed ? 1 : 0;
