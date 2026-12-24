// The pictures for Claude's directory: only the editor, as Claude shows it. node tests/listing.mjs FOLDER (needs build:agent and build:chat)
import { spawn } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PORT = 4399, to = process.argv[2], url = `http://localhost:${PORT}`;
const host = spawn(process.execPath, [new URL("../../mcp/test/host.mjs", import.meta.url).pathname, String(PORT), "online"], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => host.stdout.once("data", r));
const ASKS = [
  ["1-invitation", { template: "events-wedding-invitation", name: "Zuri and Kofi", words: { title: "Zuri and Kofi", rows: [["calendar", "Saturday 13 March, 1 pm"], ["location", "The Garden, Ibadan"]], foot: "Kindly reply by 20 February" } }, [{ op: "alive", id: "title", preset: "bounce-in" }], true],
  ["2-harvest-flyer", { template: "church-harvest-thanksgiving", name: "Harvest flyer", words: { rows: [["calendar", "Sunday 14 March, 9 am"], ["location", "12 Unity Road"], ["gift", "Bring a gift to share"]] } }],
  ["3-price-list", { template: "business-price-list", name: "Salon prices", palette: "berry", words: { title: "Salon prices", icon: "tag", rows: [["Wash and set", "$20"], ["Braids", "$45"], ["Colour", "$60"], ["Nails", "$18"]], foot: "Walk in, or call ahead" } }],
  ["4-conference", { template: "events-conference", name: "Makers conference" }],
];
const browser = await chromium.launch({ channel: "chrome", headless: true });
const call = (name, args) => fetch(`${url}/rpc`, { method: "POST", body: JSON.stringify({ method: "tools/call", params: { name, arguments: args } }) }).then((r) => r.json()).then(({ result }) => { if (result.isError) throw new Error(result.content[0].text); return result; });
try {
  for (const [file, make, changes, pick] of ASKS) {
    const id = /\/p\/(\w+)/.exec((await call("teqli_create", make)).content[0].text)[1];
    if (changes) await call("teqli_edit", { path: id, changes });
    const page = await browser.newPage({ viewport: { width: 2200, height: 820 }, deviceScaleFactor: 1.5 });
    await page.goto(`${url}/?wide&path=${id}`);
    const title = page.frameLocator("#view").locator('.stage [data-id="title"]').first(); await title.waitFor({ timeout: 20_000 });
    if (pick) { const b = await title.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }
    await page.waitForTimeout(1500);
    // The page, cropped: a picture of the frame alone replays the panels' arrival, and catches them half faded.
    await page.screenshot({ path: join(to, `${file}.png`), clip: { x: 991, y: 0, width: 1209, height: 820 } });
    await page.close();
  }
} finally { await browser.close(); host.kill(); }
