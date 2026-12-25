// Two people in one project at the same moment, through the real relay, with a pretend Google.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { live } from "../../mcp/online/live.js";
import { pretend } from "./google.mjs";

await pretend("live", async ({ now, person, shot, doc, count, status, rect, share, shut, signIn, files, sleep, until, URL_, inDrive }) => {
  let seen = [], server, talk;
  const up = async () => {
    server = createServer(); talk = live({ sites: [URL_], from: () => "" });
    server.on("upgrade", (req, socket, head) => { socket.on("data", (d) => seen.push(d)); talk.open(req, socket, head); });
    await new Promise((r) => server.listen(8299, r));
  }, down = async () => { talk.close(); await new Promise((r) => { server.close(r); server.closeAllConnections(); }); };
  await up();
  const [ada, tobi] = await Promise.all(["Ada", "Tobi"].map((x) => person(x))), node = async (p, i) => (await doc(p)).nodes[i];
  now.step = "a shared project";
  await ada.goto(`${URL_}/editor/`); await ada.getByRole("dialog", { name: "Start" }).waitFor();
  await ada.getByRole("button", { name: "New project" }).click(); await ada.getByRole("button", { name: "Skip" }).click();
  await rect(ada, 40, 40); await status(ada, "Saved on this device"); await ada.getByLabel("Design name").fill("Fern"); await ada.keyboard.press("Enter");
  await share(ada); await ada.getByRole("button", { name: "Get a short link" }).click(); await signIn(ada); await status(ada, "Saved$");
  const link = await until("the link", () => ada.url().match(/\/p\/([\w-]+)$/)?.[1]);
  await sleep(500); assert.equal(talk.size, 0, "nobody to talk to yet, so no line");
  await share(ada); await ada.getByLabel("Their email address").fill("tobi@example.com"); await ada.getByLabel("What they can do", { exact: true }).selectOption("3"); await ada.getByRole("button", { name: "Invite" }).click(); await ada.getByLabel("What Tobi can do").waitFor(); await shut(ada);
  await tobi.goto(`${URL_}/p/${link}`); await tobi.getByRole("button", { name: "Continue with Google" }).click(); await tobi.getByRole("button", { name: /I was invited/ }).click(); await status(tobi, "Saved$");

  now.step = "seeing each other";
  await Promise.all([ada.getByRole("button", { name: "Follow Tobi" }).waitFor({ timeout: 30_000 }), tobi.getByRole("button", { name: "Follow Ada" }).waitFor({ timeout: 30_000 })]);
  { const f = files.get(link).appProperties; assert.ok(f.live && f["k.id-ada"] && f["k.id-tobi"], JSON.stringify(f)); for (const [k, v] of Object.entries(f)) assert.ok(k.length + v.length <= 124, `Google's limit: ${k}`); }
  const paper = async (p) => p.locator(".paper").boundingBox();
  { const b = await paper(ada); await ada.mouse.move(b.x + 200, b.y + 150); await tobi.locator(".pointer", { hasText: "Ada" }).waitFor(); }

  now.step = "a change arrives at once, and while it is being made";
  const saves = files.get(link).revisions.length, t = Date.now();
  await rect(tobi, 240, 200); await until("Ada has it", async () => (await ada.locator(".paper [data-n], .paper [data-id]").count()) >= 0 && (await count(ada)) === 2, 5000);
  const took = Date.now() - t; console.log(`a new box took ${took} ms, saving included`); assert.equal(files.get(link).revisions.length, saves, "before Google Drive had it");
  { const b = await paper(tobi); await tobi.keyboard.press("v"); await tobi.mouse.move(b.x + 270, b.y + 220); await tobi.mouse.down(); await tobi.mouse.move(b.x + 330, b.y + 260, { steps: 8 }); const x = (await node(ada, 1)).look.x; await until("it moves before Tobi lets go", async () => (await node(ada, 1)).look.x > x + 20 || (await node(ada, 1)).look.x > 300, 4000).catch(async (e) => { console.log(x, (await node(ada, 1)).look); throw e; }); await ada.locator(".picked").waitFor(); await shot(ada, "live-moving"); await tobi.mouse.up(); }

  now.step = "both at once";
  await Promise.all([rect(ada, 40, 260), rect(tobi, 440, 60)]);
  await until("both have four", async () => (await count(ada)) === 4 && (await count(tobi)) === 4, 8000);
  await until("Google Drive has four", () => inDrive(link).nodes.length === 4, 20_000); await sleep(1500);
  // The same names and values, whatever order they are written in. Layers have to be in the same order.
  const plain = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([m], [n]) => (m < n ? -1 : 1))) : x)), three = async () => [plain((await doc(ada)).nodes), plain((await doc(tobi)).nodes), plain(inDrive(link).nodes)], same = async () => new Set(await three()).size === 1;
  await until("the same everywhere", same, 15_000).catch(async (e) => { console.log((await three()).join("\n\n")); throw e; });
  now.step = "undo takes back only my own";
  await ada.keyboard.press("ControlOrMeta+z"); await until("three", async () => (await count(tobi)) === 3, 5000); assert.ok((await doc(ada)).nodes.some((n) => n.look.x > 440), "Tobi's stays");

  now.step = "following";
  await ada.getByRole("button", { name: "Follow Tobi" }).click(); await ada.getByText("Following Tobi").waitFor(); await tobi.getByTitle("Ada is following you").waitFor(); await sleep(400);
  { const b = await paper(tobi); await tobi.mouse.move(b.x + 300, b.y + 240); await tobi.keyboard.down("Control"); await tobi.mouse.wheel(0, -60); await tobi.keyboard.up("Control"); await tobi.mouse.wheel(60, 80); }
  await until("the same view", async () => { const [a, b] = await Promise.all([paper(ada), paper(tobi)]); return Math.abs(a.x - b.x) < 3 && Math.abs(a.y - b.y) < 3 && Math.abs(a.width - b.width) < 3; }, 5000);
  await shot(ada, "live-following"); await shot(tobi, "live-followed");
  await ada.mouse.move(700, 600); await ada.mouse.wheel(0, 200); await ada.getByText("Following Tobi").waitFor({ state: "detached" });
  await ada.getByRole("button", { name: "Follow Tobi" }).click(); await ada.getByText("Following Tobi").waitFor(); await ada.keyboard.press("Escape"); await ada.getByText("Following Tobi").waitFor({ state: "detached" });

  now.step = "nobody in between can read it";
  { const all = Buffer.concat(seen).toString("latin1"); for (const w of ["Tobi", "Fern", "look.x", "example.com", link]) assert.ok(!all.includes(w), w); }

  now.step = "somebody who leaves before Google Drive has it";
  await tobi.keyboard.press("Shift+Digit1"); await sleep(200); tobi.away = true; await rect(tobi, 240, 330); await until("Ada has it", async () => (await count(ada)) === 4, 5000); await tobi.close();
  await ada.getByRole("button", { name: "Follow Tobi" }).waitFor({ state: "detached" });
  await until("Ada saves it for them", () => inDrive(link).nodes.length === 4, 40_000);

  now.step = "without the relay, by Google Drive as before";
  const tobi2 = await person("Tobi"); await tobi2.goto(`${URL_}/p/${link}`); await tobi2.getByRole("button", { name: "Continue with Google" }).click(); await status(tobi2, "Saved$");
  await ada.getByRole("button", { name: "Follow Tobi" }).waitFor({ timeout: 30_000 }); await down(); await ada.getByRole("button", { name: "Follow Tobi" }).waitFor({ state: "detached" });
  await rect(tobi2, 100, 330); await until("it comes the slow way", async () => (await count(ada)) === 5, 30_000);
  await up(); await ada.getByRole("button", { name: "Follow Tobi" }).waitFor({ timeout: 30_000 });

  now.step = "somebody taken out can't listen";
  const key = files.get(link).appProperties.live;
  await share(ada); await ada.getByRole("button", { name: "Take Tobi out" }).click(); await ada.getByRole("button", { name: "Take out", exact: true }).click();
  await until("a new key", () => files.get(link).appProperties.live !== key && !files.get(link).appProperties["k.id-tobi"]); await tobi2.getByText(/stopped sharing this with you/).waitFor({ timeout: 30_000 });
  await until("only Ada, or nobody", () => talk.size <= 1); await down();
});
