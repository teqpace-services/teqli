// Google sign-in, saving to Google Drive, short links and two people's changes, with a pretend Google and several
// people in headless Chrome. Nothing here reaches Google. Run with `node tests/drive.mjs`. SHOTS=<folder> keeps pictures.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const root = new URL("../..", import.meta.url).pathname, T = mkdtempSync(join(tmpdir(), "teqli-drive-")), shots = process.env.SHOTS ?? join(tmpdir(), "teqli-drive-shots");
mkdirSync(shots, { recursive: true });
const PORT = 8300 + (process.pid % 500), URL_ = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 15_000) => { const end = Date.now() + ms; let last; while (Date.now() < end) { try { last = await f(); if (last) return last; } catch (e) { last = e.message; } await sleep(80); } throw new Error(`never: ${what} (${last})`); };

// ---- a pretend Google Drive, with the ways of the real one that matter here
const PEOPLE = { ada: "Ada", tobi: "Tobi" }, files = new Map(), passes = new Map(), calls = [];
let n = 0, before = null; // `before` runs once, just before a save is taken
const google = {
  pass(who) { const t = `pass-${who}-${++n}`; passes.set(t, who); return t; },
  end() { passes.clear(); },
  text: (id) => files.get(id).revisions.at(-1).text,
  put(f, text) { f.revisions.push({ id: `r${++n}`, text }); f.modifiedTime = new Date().toISOString(); },
};
const no = (status, reason) => ({ status, json: { error: { errors: [{ reason }] } } });
const roleOf = (f, who) => (f.owner === who ? "owner" : f.permissions.find((p) => p.who === who)?.role ?? (f.permissions.some((p) => p.type === "anyone") ? "reader" : ""));
const show = (f, who) => { const role = roleOf(f, who); return { id: f.id, name: f.name, modifiedTime: f.modifiedTime, trashed: f.trashed, ownedByMe: role === "owner", appProperties: f.appProperties, owners: [{ displayName: who === "nobody" ? f.owner : PEOPLE[f.owner] }], capabilities: { canEdit: role === "owner" || role === "writer", canComment: role !== "reader", canCopy: who !== "nobody", canShare: role === "owner" }, ...(role !== "reader" && { shared: f.permissions.length > 0, headRevisionId: f.revisions.at(-1)?.id, permissions: f.permissions.map(({ id, type, role: r }) => ({ id, type, role: r })) }), ...(f.revisions.length && { md5Checksum: `m${f.revisions.at(-1).id}` }) }; };
function answer(req) {
  const u = new URL(req.url()), path = u.pathname.replace("/upload", "").replace("/drive/v3", ""), m = req.method(), auth = req.headers().authorization?.slice(7), q = u.searchParams;
  calls.push(`${m} ${path}`);
  if (!auth && q.get("key") !== "test-key") return no(403, "forbidden");
  const who = auth ? passes.get(auth) : "nobody";
  if (!who) return no(401, "authError");
  if (path === "/about") return { json: { user: { displayName: PEOPLE[who], emailAddress: `${who}@example.com`, permissionId: `id-${who}` } } };
  const body = () => {
    const raw = req.postDataBuffer()?.toString("utf8") ?? "", cut = /boundary=(\S+)/.exec(req.headers()["content-type"] ?? "")?.[1];
    if (!cut) return { about: raw ? JSON.parse(raw) : {} };
    const [a, b] = raw.split(`--${cut}`).slice(1, 3).map((p) => p.slice(p.indexOf("\r\n\r\n") + 4, -2));
    return { about: JSON.parse(a), text: b };
  };
  const apply = (f, { about, text }) => { const { appProperties, ...rest } = about; Object.assign(f, rest); Object.assign(f.appProperties, appProperties); if (text !== undefined) google.put(f, text); };
  if (path === "/files" && m === "POST") { const f = { id: `f${++n}_-${"Ab3".repeat(10)}`.slice(0, 33), owner: who, trashed: false, appProperties: {}, permissions: [], revisions: [] }; apply(f, body()); files.set(f.id, f); return { json: show(f, who) }; }
  if (path === "/files") {
    const s = q.get("q"), props = [...s.matchAll(/key='(\w+)' and value='([^']*)'/g)];
    return { json: { files: [...files.values()].filter((f) => ["owner", "writer"].includes(roleOf(f, who)) && props.every(([, k, v]) => f.appProperties[k] === v) && (!/trashed = false/.test(s) || !f.trashed) && (!/'me' in owners/.test(s) || f.owner === who)).map((f) => show(f, who)) } };
  }
  const [, , id, part, sub] = path.split("/"), f = files.get(id), role = f && roleOf(f, who);
  if (!f || !role) return no(404, "notFound");
  if (part === "revisions") return role === "reader" ? no(403, "insufficientFilePermissions") : sub ? { body: f.revisions.find((r) => r.id === sub).text, contentType: "application/json" } : { json: { revisions: f.revisions.map(({ id }) => ({ id })) } };
  if (part === "permissions") {
    if (role !== "owner") return no(403, "insufficientFilePermissions");
    if (m === "POST") { const p = { id: "anyoneWithLink", ...body().about }; f.permissions.push(p); return { json: p }; }
    f.permissions = f.permissions.filter((p) => p.id !== sub); return { status: 204, body: "" };
  }
  if (m === "PATCH") { if (role === "reader") return no(403, "insufficientFilePermissions"); const b = body(); if (b.text !== undefined && before) { const go = before; before = null; go(f); } apply(f, b); return { json: show(f, who) }; }
  if (m === "DELETE") { files.delete(id); return { status: 204, body: "" }; }
  if (q.get("alt") === "media") return { body: google.text(id), contentType: "application/json" };
  const all = show(f, who); if (!/owners/.test(q.get("fields"))) delete all.owners;
  return { json: all };
}
// Google's sign-in script: its window opens at a press, and closes by itself.
const GSI = `window.google = { accounts: { oauth2: { hasGrantedAllScopes: () => window.__tick !== false, initTokenClient: (o) => ({ requestAccessToken: async () => { window.__asked = (window.__asked ?? 0) + 1; if (window.__block) return o.error_callback({ type: "popup_failed_to_open" }); o.callback({ access_token: await window.__pass(), expires_in: window.__hour ?? 3600 }); } }) } } };`;

let app, browser, step = "building";
try {
  execFileSync("pnpm", ["exec", "vite", "build", "--outDir", join(T, "editor"), "--emptyOutDir", "--logLevel", "error"], { cwd: join(root, "editor"), env: { ...process.env, VITE_GOOGLE_ID: "test", VITE_GOOGLE_KEY: "test-key" }, stdio: "inherit" });
  if (!existsSync(join(root, "_site/404.html"))) throw new Error("Run scripts/build-site.sh first.");
  cpSync(join(root, "_site/404.html"), join(T, "404.html"));
  app = spawn(process.execPath, [join(root, "scripts/serve-site.mjs"), String(PORT), T], { stdio: "inherit" });
  await until("the site answers", async () => (await fetch(`${URL_}/editor/`)).ok);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const errors = [];
  const person = async (name, o = {}) => {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o }), who = name.toLowerCase().split(" ")[0];
    await c.grantPermissions(["clipboard-read", "clipboard-write"], { origin: URL_ });
    await c.exposeFunction("__pass", () => google.pass(who));
    const page = await c.newPage();
    page.away = false;
    await c.route("https://accounts.google.com/gsi/client", (r) => r.fulfill({ contentType: "text/javascript", body: GSI }));
    await c.route("https://www.googleapis.com/**", async (r) => { if (page.away) return r.abort(); await sleep(40); const a = page.busy ? no(429, "rateLimitExceeded") : answer(r.request()); await r.fulfill({ headers: { "access-control-allow-origin": "*" }, ...a }).catch(() => {}); });
    page.setDefaultTimeout(15_000);
    page.on("pageerror", (e) => errors.push(`${name}: ${e.stack}`));
    page.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_/.test(m.text()) && errors.push(`${name}: ${m.text()}`));
    page.who = name;
    return page;
  };
  const shot = (p, name) => p.screenshot({ path: join(shots, `${name}.png`) });
  const doc = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("teqli.editor.doc")));
  const count = async (p) => (await doc(p)).nodes?.length ?? 0;
  const inDrive = (id) => JSON.parse(google.text(id));
  const status = (p, text) => p.locator(".isle.left .name", { hasText: new RegExp(text) }).waitFor();
  const rect = async (p, x, y) => { await p.keyboard.press("r"); const b = await p.locator(".paper").boundingBox(); await p.mouse.move(b.x + x, b.y + y); await p.mouse.down(); await p.mouse.move(b.x + x + 60, b.y + y + 40, { steps: 3 }); await p.mouse.up(); await p.keyboard.press("Escape"); };
  const fileMenu = async (p, item) => { await p.locator("summary[aria-label='File menu']").click(); await p.getByRole("button", { name: item }).click(); };
  const share = async (p) => { await p.getByText("Share", { exact: true }).click(); await p.getByRole("button", { name: "Share a link…" }).click(); };
  const shut = (p) => p.getByRole("button", { name: "Close", exact: true }).click();
  const signIn = async (p) => { await p.getByRole("button", { name: "Continue with Google" }).click(); };

  step = "working without signing in";
  const [ada, tobi, passer] = await Promise.all(["Ada", "Tobi", "Passer"].map((x) => person(x)));
  await ada.goto(`${URL_}/editor/`); await ada.getByRole("dialog", { name: "Start" }).waitFor(); await shot(ada, "home");
  await ada.getByRole("button", { name: "New project" }).click();
  await ada.getByRole("button", { name: "Skip" }).click();
  await rect(ada, 40, 40); await status(ada, "Saved on this device");
  assert.equal(calls.length, 0, "nothing goes to Google before signing in");
  assert.equal(await ada.evaluate(() => typeof window.google), "undefined", "not even Google's script");
  await ada.getByLabel("Design name").fill("Fern"); await ada.keyboard.press("Enter");

  step = "signing in from Share";
  await share(ada); await sleep(400); await shot(ada, "share-out"); await ada.getByRole("button", { name: "Get a short link" }).click();
  await ada.getByRole("heading", { name: "Keep your designs in Google Drive" }).waitFor(); await sleep(300); await shot(ada, "signin");
  await ada.evaluate(() => { window.__block = true; }); await signIn(ada); await ada.getByText(/stopped Google's window/).waitFor();
  await ada.evaluate(() => { window.__block = false; window.__tick = false; }); await signIn(ada); await ada.getByText(/box ticked/).waitFor();
  await ada.evaluate(() => { window.__tick = true; }); await signIn(ada);
  await status(ada, "Saved$");
  const link = await until("the address is the link", () => ada.url().match(/\/p\/([\w-]+)$/)?.[1]);
  assert.equal(files.get(link).name, "Fern.teq.json"); assert.equal(inDrive(link).nodes.length, 1);
  assert.deepEqual(files.get(link).permissions, [], "private to begin with");
  assert.equal([...files.values()].find((f) => f.id === files.get(link).parents[0]).name, "Teqli");

  step = "a stranger can't open it, and then can";
  await passer.goto(`${URL_}/p/${link}`); await passer.getByRole("heading", { name: "This one is private" }).waitFor(); await shot(passer, "private");
  await share(ada); assert.ok(await ada.getByRole("radio", { name: /Only you/ }).isChecked()); await sleep(400); await shot(ada, "share");
  await ada.getByRole("radio", { name: /Anyone with the link/ }).check({ force: true });
  await until("it is open", () => files.get(link).permissions.length === 1); await until("it says so", () => ada.getByRole("radio", { name: /Anyone with the link/ }).isChecked());
  await ada.getByRole("button", { name: "Copy link" }).click(); await until("it's copied", async () => (await ada.evaluate(() => navigator.clipboard.readText())) === `${URL_}/p/${link}`);
  await shut(ada);
  await passer.goto(`${URL_}/p/${link}`); await passer.locator(".whose b", { hasText: "Fern" }).waitFor(); await sleep(300); await shot(passer, "look");
  await passer.getByRole("button", { name: "Make a copy" }).waitFor(); assert.doesNotMatch(await passer.locator(".whose").innerText(), /ada/, "not the owner's address");
  const fits = await passer.locator(".visiting").evaluate((e) => e.scrollWidth <= e.clientWidth); assert.ok(fits, "the label is inside its box");
  assert.ok(passer.url().endsWith(`/p/${link}`)); assert.equal(await passer.evaluate(() => typeof window.google === "undefined" || !localStorage.getItem("teqli.google")), true);

  step = "opening changes nothing";
  const saves = files.get(link).revisions.length;
  await ada.reload(); await status(ada, "Saved$"); assert.ok(ada.url().endsWith(`/p/${link}`)); await sleep(2500);
  assert.equal(files.get(link).revisions.length, saves, "a reload saves nothing"); assert.equal(await ada.evaluate(() => window.__asked), undefined, "and needs no window");

  step = "two people at the same moment";
  files.get(link).permissions.push({ id: "id-tobi", type: "user", role: "writer", who: "tobi" });
  await tobi.goto(`${URL_}/editor/`); await tobi.getByRole("button", { name: "Use Google Drive" }).click(); await signIn(tobi);
  await tobi.getByRole("heading", { name: "Keep your designs" }).waitFor({ state: "detached" });
  await tobi.goto(`${URL_}/p/${link}`); await until("Tobi has the shape", async () => (await count(tobi)) === 1); await status(tobi, "Saved$");
  await Promise.all([rect(ada, 200, 60), rect(tobi, 320, 200)]);
  await until("both have all three", async () => (await count(ada)) === 3 && (await count(tobi)) === 3, 30_000);
  assert.equal(inDrive(link).nodes.length, 3);
  await until("the stranger's page follows", async () => (await passer.locator(".stage [data-id]").evaluateAll((e) => new Set(e.map((x) => x.dataset.id)).size)) === 3, 30_000);

  step = "a save that lands between looking and saving";
  before = (f) => { const d = JSON.parse(google.text(f.id)); const c = structuredClone(d.nodes[0]); c.look.y += 500; d.nodes.push({ ...c, id: "sneaked", name: "Sneaked" }); f.appProperties.trail += " other1"; google.put(f, JSON.stringify(d)); };
  await rect(ada, 60, 260);
  await until("nothing is lost, anywhere", async () => inDrive(link).nodes.length === 5 && (await count(ada)) === 5 && (await count(tobi)) === 5, 30_000);
  assert.ok(inDrive(link).nodes.some((x) => x.id === "sneaked"));

  step = "undo leaves the other's work";
  await ada.keyboard.press("Meta+z"); await until("only Ada's last is gone", async () => inDrive(link).nodes.length === 4 && (await count(tobi)) === 4 && inDrive(link).nodes.some((x) => x.id === "sneaked"), 30_000);
  await status(ada, "Saved$"); const quietly = files.get(link).revisions.length; await sleep(8000); assert.equal(files.get(link).revisions.length, quietly, "they don't keep answering each other");

  step = "Google's hour ends";
  google.end(); await rect(ada, 200, 260); await status(ada, "Reconnect Drive"); await sleep(200); await shot(ada, "connect");
  assert.equal(inDrive(link).nodes.length, 4);
  await ada.reload(); await status(ada, "Reconnect Drive"); assert.equal(await count(ada), 5, "it is safe on this device");
  await ada.getByRole("button", { name: "Reconnect Drive" }).click(); await until("it goes on", () => inDrive(link).nodes.length === 5); await status(ada, "Saved$");
  await tobi.getByRole("button", { name: "Reconnect Drive" }).click(); await until("Tobi too", async () => (await count(tobi)) === 5);
  // Near its end, a press that is made anyway asks for the next hour.
  await ada.evaluate(() => { const k = JSON.parse(localStorage.getItem("teqli.google")); localStorage.setItem("teqli.google", JSON.stringify({ ...k, until: Date.now() + 60_000 })); });
  const asked = await ada.evaluate(() => window.__asked); await ada.getByRole("button", { name: "Undo", exact: true }).hover(); await share(ada);
  await until("asked again", async () => (await ada.evaluate(() => window.__asked)) > asked && (await ada.evaluate(() => JSON.parse(localStorage.getItem("teqli.google")).until - Date.now())) > 3_000_000); await shut(ada);

  step = "offline, and busy";
  ada.away = true; await rect(ada, 320, 40); await status(ada, "Offline"); await rect(tobi, 100, 330); await until("Tobi's is there", () => inDrive(link).nodes.length === 6);
  ada.away = false; await until("both, once back", async () => inDrive(link).nodes.length === 7 && (await count(ada)) === 7, 60_000);
  tobi.busy = true; await rect(tobi, 180, 330); await sleep(1500); tobi.busy = false; await until("a busy Drive is tried again", () => inDrive(link).nodes.length === 8, 60_000); await until("Ada has it", async () => (await count(ada)) === 8);

  step = "the same thing changed twice while apart";
  const first = (await doc(ada)).nodes[0].id, xOf = async (p) => (await doc(p)).nodes.find((o) => o.id === first)?.look.x;
  for (const p of [ada, tobi]) if (await p.getByRole("radio", { name: "Pro" }).count()) await p.getByRole("radio", { name: "Pro" }).click();
  const setX = async (p, v) => { await p.locator(`.stage [data-id="${first}"]`).first().click({ force: true }); const f = p.getByLabel("Centre X", { exact: true }); await f.fill(String(v)); await f.press("Enter"); await p.keyboard.press("Escape"); };
  tobi.away = true; await setX(tobi, 20); await status(tobi, "Offline"); const gone = Date.now();
  await setX(ada, 120); await until("Ada's is saved", () => inDrive(link).nodes.find((o) => o.id === first).look.x === 120);
  await sleep(Math.max(0, 21_000 - (Date.now() - gone))); tobi.away = false;
  await tobi.getByRole("heading", { name: "You both changed the same thing" }).waitFor({ timeout: 70_000 }); await sleep(300); await shot(tobi, "clash");
  await tobi.getByRole("radio", { name: "Theirs" }).check({ force: true }); await tobi.getByRole("button", { name: "Use this one" }).click();
  await until("the same for both", async () => (await xOf(ada)) === 120 && (await xOf(tobi)) === 120 && inDrive(link).nodes.find((o) => o.id === first).look.x === 120, 30_000);

  step = "taking it back";
  await share(ada); await ada.getByRole("radio", { name: /Only you/ }).check({ force: true });
  await passer.getByRole("heading", { name: /private|Private/ }).waitFor({ timeout: 30_000 }); await until("off", () => !files.get(link).permissions.some((p) => p.type === "anyone")); await shut(ada);
  files.get(link).permissions = []; await tobi.getByText(/stopped sharing this with you/).waitFor({ timeout: 30_000 }); assert.doesNotMatch(tobi.url(), /\/p\//); assert.equal(await count(tobi), 8, "what he had stays");

  step = "another device";
  const phone = await person("Ada phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await phone.goto(`${URL_}/p/${link}`); await phone.getByRole("heading", { name: "This one is private" }).waitFor(); await signIn(phone);
  await until("her project, from its link", async () => (await count(phone)) === 8); await sleep(500); await shot(phone, "phone"); assert.ok(phone.url().endsWith(`/p/${link}`));

  step = "the bin";
  await share(ada); await ada.getByRole("radio", { name: /Anyone with the link/ }).check({ force: true }); await until("open again", () => files.get(link).permissions.length === 1); await until("done", () => ada.getByRole("radio", { name: /Anyone with the link/ }).isEnabled()); await shut(ada);
  await fileMenu(ada, "Your projects"); await sleep(400); await shot(ada, "projects");
  await ada.getByRole("button", { name: "More for Fern" }).click(); await ada.getByRole("menuitem", { name: "Put in the bin" }).click(); await sleep(200); await shot(ada, "bin");
  await ada.getByRole("button", { name: "Put in the bin" }).click(); await ada.getByText("Fern is in the bin.").waitFor(); await until("in Drive's bin too", () => files.get(link).trashed);
  assert.deepEqual(files.get(link).permissions, [], "nobody can get it from Google either"); await sleep(1500);
  await ada.getByRole("button", { name: /^Bin/ }).click(); assert.equal(await ada.getByRole("button", { name: "Put back", exact: true }).and(ada.locator(".card *")).count(), 1, "it is there once");
  await ada.locator(".card").getByRole("button", { name: "Put back" }).click(); await until("back, and open as before", () => !files.get(link).trashed && files.get(link).permissions.length === 1);

  step = "signing out";
  await fileMenu(tobi, "Google Drive…"); await sleep(400); await shot(tobi, "account"); await tobi.getByRole("button", { name: "Sign out" }).click(); await tobi.getByRole("dialog", { name: "Google Drive" }).waitFor({ state: "detached" });
  assert.equal(await tobi.evaluate(() => localStorage.getItem("teqli.google") ?? localStorage.getItem("teqli.me")), null);
  assert.deepEqual(errors, []);
  console.log("drive: everything works");
} catch (e) {
  console.error(`FAILED while ${step}\n`, e);
  if (browser) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: join(shots, `fail-${p.who}.png`) }).catch(() => {});
  console.error(calls.slice(-14).join("\n"), "\n", [...files.values()].map((f) => `${f.id} ${f.name} ${f.revisions.length} saves, trail ${f.appProperties.trail}`).join("\n"));
  process.exitCode = 1;
} finally {
  await browser?.close(); app?.kill();
  rmSync(T, { recursive: true, force: true });
}
