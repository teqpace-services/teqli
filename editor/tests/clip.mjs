// Renders the 20-second demo clip frame by frame (so it never stutters) in
// headless Chrome, then encodes it with ffmpeg. Run `pnpm build && node tests/clip.mjs`.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";

const root = new URL("../..", import.meta.url).pathname;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".ttf": "font/ttf" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
  try {
    const body = readFileSync(path.startsWith("/fonts/") ? join(root, "editor/src", path) : join(root, path)); // the site keeps them at the top
    res.setHeader("content-type", TYPES[extname(path)] ?? "text/html");
    res.end(body);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}`;

const FPS = 30, SIZE = { width: 1280, height: 720 };
const out = join(root, "site/media");
mkdirSync(out, { recursive: true });
const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
  "-c:v", "libx264", "-crf", "20", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", join(out, "teqli-demo.mp4")], { stdio: ["pipe", "inherit", "inherit"] });
const browser = await chromium.launch({ channel: "chrome", headless: true });
let total = 0;

async function open(path) {
  const page = await browser.newPage({ viewport: SIZE, colorScheme: "dark" });
  await page.clock.install({ time: new Date("2026-12-18T12:00:00") });
  await page.goto(url + path);
  await page.addStyleTag({ content: "*{caret-color:transparent}" });
  await page.evaluate(() => {
    const c = document.createElement("div");
    c.innerHTML = `<svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 2l14 11-6.3.9L9.6 20z" fill="#011B33" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    c.style.cssText = "position:fixed;left:0;top:0;pointer-events:none;z-index:99999;margin:-3px 0 0 -6px";
    document.body.append(c);
    addEventListener("pointermove", (e) => (c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`), true);
  });
  return page;
}
async function frame(page) {
  await page.clock.runFor(total % 3 === 2 ? 34 : 33);
  ff.stdin.write(await page.screenshot({ type: "jpeg", quality: 95 }));
  total++;
}
let mx = 1180, my = 640;
const ease = (t) => t * t * (3 - 2 * t);
async function glide(page, x, y, seconds) {
  const n = Math.round(seconds * FPS), x0 = mx, y0 = my;
  for (let i = 1; i <= n; i++) {
    const k = ease(i / n);
    mx = x0 + (x - x0) * k; my = y0 + (y - y0) * k;
    await page.mouse.move(mx, my);
    await frame(page);
  }
}
const hold = (page, s) => glide(page, mx, my, s);
async function press(page) { await page.mouse.down(); await page.mouse.up(); }

try {
  // 1. The Delete button that won't be pressed until you mean it.
  let page = await open("/demos/web/shy-delete.html");
  await page.waitForFunction(() => window.teqli?.scene);
  const canvas = await page.locator("canvas").boundingBox();
  const at = (x, y) => [canvas.x + (x / 800) * canvas.width, canvas.y + (y / 560) * canvas.height];
  const button = async () => at(...(await page.evaluate(() => { const s = window.teqli.scene, n = s.node(s.nodeIndex("n_delete")); return [n.x, n.y]; })));
  await page.mouse.move(mx, my);
  await hold(page, 1);
  for (const s of [0.9, 0.7, 0.6, 0.6]) { await glide(page, ...(await button()), s); await hold(page, 0.25); }
  const field = await page.locator("input[type=text], input:not([type])").first().boundingBox();
  await glide(page, field.x + 120, field.y + field.height / 2, 0.7);
  await page.mouse.click(mx, my);
  for (const c of "DELETE") { await page.keyboard.type(c); await hold(page, 0.14); }
  await hold(page, 0.5);
  await glide(page, ...(await button()), 0.8);
  await hold(page, 0.3);
  await press(page);
  await hold(page, 1);
  await page.close();

  // 2. The editor, then the same mascot playing.
  page = await open("/editor/dist/index.html");
  await page.getByRole("button", { name: "Back to the design" }).click();
  await page.getByRole("button", { name: /^Body/ }).first().click();
  await page.getByRole("tab", { name: "Life" }).click();
  mx = 900; my = 560;
  await page.mouse.move(mx, my);
  await hold(page, 0.5);
  const to = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await glide(page, ...(await to(page.getByRole("button", { name: /^Playful/ }))), 0.7);
  await press(page);
  await hold(page, 0.5);
  await glide(page, ...(await to(page.getByRole("button", { name: "Play", exact: true }))), 0.7);
  await press(page);
  await page.waitForFunction(() => document.querySelector("teqli-player")?.scene);
  await glide(page, 1000, 300, 0.7);
  await glide(page, 900, 520, 0.8);
  await glide(page, 330, 470, 1);
  await glide(page, 330, 230, 0.8);
  const left = 20 * FPS - total - FPS * 1.9;
  const body = () => page.evaluate(() => { const p = document.querySelector("teqli-player"), r = p.getBoundingClientRect(), n = p.scene.node(0); return [r.x + (n.x / 800) * r.width, r.y + (n.y / 560) * r.height]; });
  await glide(page, ...(await body()), 0.5);
  await press(page);
  await hold(page, Math.max(0.3, left / FPS - 0.5));
  await page.close();

  // 3. The name.
  page = await browser.newPage({ viewport: SIZE, colorScheme: "dark" });
  await page.goto(url + "/demos/web/style.css"); // for the fonts' address
  await page.setContent(`<link rel="stylesheet" href="${url}/demos/web/style.css"><body style="margin:0;height:100vh;display:grid;place-content:center;justify-items:center;text-align:center;background:radial-gradient(60% 60% at 50% 45%,rgb(255 122 92 / .18),transparent),#1c1524;color:#f7f0f4"><svg width="150" height="150" viewBox="0 0 100 100"><path fill="#ff7a5c" d="M50 6C76 4 95 22 94 50 93 78 74 95 48 94 22 93 5 76 6 49 7 23 25 8 50 6z"/><ellipse cx="34" cy="44" rx="12" ry="14" fill="#fff"/><ellipse cx="66" cy="44" rx="12" ry="14" fill="#fff"/><circle cx="36" cy="47" r="6" fill="#1c1524"/><circle cx="68" cy="47" r="6" fill="#1c1524"/></svg><div style="font:700 84px Bricolage;letter-spacing:-.04em">teqli</div><div style="font-size:30px;margin-top:6px">Design that comes alive.</div><div style="font-size:22px;margin-top:22px;color:#ff9a82">teqli.teqpace.com</div></body>`);
  await page.evaluate(() => document.fonts.ready);
  const card = await page.screenshot({ type: "jpeg", quality: 95 });
  while (total < 20 * FPS) { ff.stdin.write(card); total++; }
} finally {
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  await browser.close();
  server.close();
}
console.log(`${(total / FPS).toFixed(1)} s`);
