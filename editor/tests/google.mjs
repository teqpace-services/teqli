// A pretend Google and a site to use it from, for the checks of signing in, sharing and working together.
// Nothing here reaches Google. SHOTS=<folder> keeps pictures.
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
const PEOPLE = { ada: "Ada", tobi: "Tobi" }, files = new Map(), passes = new Map(), calls = [], mails = [];
let n = 0, before = null; // `before` runs once, just before a save is taken
const google = {
  pass(who) { const t = `pass-${who}-${++n}`; passes.set(t, who); return t; },
  end() { passes.clear(); },
  text: (id) => files.get(id).revisions.at(-1).text,
  put(f, text) { f.revisions.push({ id: `r${++n}`, text }); f.modifiedTime = new Date().toISOString(); f.revisions.at(-1).modifiedTime = f.modifiedTime; f.revisions.at(-1).who = f.by; },
  /** They chose it in Google's window, so Teqli may see it. */
  choose(id, who) { files.get(id).chosen.add(who); },
};
const no = (status, reason) => ({ status, json: { error: { errors: [{ reason }] } } });
const roleOf = (f, who) => (f.owner === who ? "owner" : (f.chosen.has(who) && f.permissions.find((p) => p.who === who)?.role) || (f.permissions.some((p) => p.type === "anyone") ? "reader" : ""));
const show = (f, who) => { const role = roleOf(f, who); return { id: f.id, name: f.name, modifiedTime: f.modifiedTime, trashed: f.trashed, ownedByMe: role === "owner", appProperties: f.appProperties, owners: [{ displayName: who === "nobody" ? f.owner : PEOPLE[f.owner] }], capabilities: { canEdit: role === "owner" || role === "writer", canComment: role !== "reader" && who !== "nobody", canCopy: who !== "nobody", canShare: role === "owner" }, ...(role !== "reader" && { shared: f.permissions.length > 0, headRevisionId: f.revisions.at(-1)?.id, permissions: f.permissions.map(({ id, type, role: r }) => ({ id, type, role: r })) }), ...(f.revisions.length && { md5Checksum: `m${f.revisions.at(-1).id}` }) }; };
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
  if (path === "/files" && m === "POST") { const f = { id: `f${++n}_-${"Ab3".repeat(10)}`.slice(0, 33), owner: who, trashed: false, appProperties: {}, permissions: [], revisions: [], comments: [], chosen: new Set(), by: who }; apply(f, body()); files.set(f.id, f); return { json: show(f, who) }; }
  if (path === "/files") {
    const s = q.get("q"), props = [...s.matchAll(/key='(\w+)' and value='([^']*)'/g)];
    return { json: { files: [...files.values()].filter((f) => ["owner", "writer"].includes(roleOf(f, who)) && props.every(([, k, v]) => f.appProperties[k] === v) && (!/trashed = false/.test(s) || !f.trashed) && (!/'me' in owners/.test(s) || f.owner === who)).map((f) => show(f, who)) } };
  }
  const [, , id, part, sub] = path.split("/"), f = files.get(id), role = f && roleOf(f, who);
  if (!f || !role) return no(404, "notFound");
  if (part === "comments") {
    if (role === "reader" && m !== "GET" || who === "nobody") return no(403, "insufficientFilePermissions");
    const [, , , , cid, , rid] = path.split("/"), c = f.comments.find((x) => x.id === cid), one = (x) => ({ ...x, author: { displayName: PEOPLE[x.who], me: x.who === who }, replies: x.replies?.map(one) }), now = new Date().toISOString(), b = m === "POST" || m === "PATCH" ? body().about : {};
    if (m === "GET") return { json: { comments: f.comments.map(one) } };
    const replies = path.includes("/replies");
    if (m === "POST" && !c) { const x = { id: `c${++n}`, who, createdTime: now, modifiedTime: now, replies: [], ...b }; f.comments.push(x); return { json: { id: x.id } }; }
    if (m === "POST") { const x = { id: `a${++n}`, who, createdTime: now, modifiedTime: now, ...b }; c.replies.push(x); if (b.action) c.resolved = b.action === "resolve"; return { json: { id: x.id } }; }
    const it = replies ? c.replies.find((x) => x.id === rid) : c; if (it.who !== who) return no(403, "forbidden");
    if (m === "PATCH") { Object.assign(it, b); return { json: { id: it.id } }; }
    if (replies) c.replies = c.replies.filter((x) => x !== it); else f.comments = f.comments.filter((x) => x !== it); return { status: 204, body: "" };
  }
  if (part === "revisions" && m === "PATCH") { Object.assign(f.revisions.find((r) => r.id === sub), body().about); return { json: { id: sub } }; }
  if (part === "revisions") return role === "reader" ? no(403, "insufficientFilePermissions") : sub ? { body: f.revisions.find((r) => r.id === sub).text, contentType: "application/json" } : { json: { revisions: f.revisions.map(({ id, modifiedTime, who: w }) => ({ id, modifiedTime, lastModifyingUser: { displayName: PEOPLE[w], me: w === who } })) } };
  if (part === "permissions") {
    if (role !== "owner") return no(403, "insufficientFilePermissions");
    if (m === "GET") return { json: { permissions: [{ id: `id-${f.owner}`, type: "user", role: "owner", displayName: PEOPLE[f.owner], emailAddress: `${f.owner}@example.com` }, ...f.permissions] } };
    if (m === "PATCH") { Object.assign(f.permissions.find((p) => p.id === sub), body().about); return { json: { id: sub } }; }
    if (m === "POST") { const about = body().about, w = about.emailAddress?.split("@")[0], p = { id: "anyoneWithLink", ...about, ...(w && { id: `id-${w}`, who: w, displayName: PEOPLE[w] }) }; if (w) mails.push({ to: w, words: q.get("emailMessage") }); f.permissions.push(p); return { json: p }; }
    f.permissions = f.permissions.filter((p) => p.id !== sub); return { status: 204, body: "" };
  }
  if (m === "PATCH") { if (role === "reader") return no(403, "insufficientFilePermissions"); const b = body(); f.by = who; if (b.text !== undefined && before) { const go = before; before = null; go(f); } apply(f, b); return { json: show(f, who) }; }
  if (m === "DELETE") { files.delete(id); return { status: 204, body: "" }; }
  if (q.get("alt") === "media") return { body: google.text(id), contentType: "application/json" };
  const all = show(f, who); if (!/owners/.test(q.get("fields"))) delete all.owners;
  return { json: all };
}
// Google's sign-in script: its window opens at a press, and closes by itself.
const GSI = `window.google = { accounts: { oauth2: { hasGrantedAllScopes: () => window.__tick !== false, initTokenClient: (o) => ({ requestAccessToken: async () => { window.__asked = (window.__asked ?? 0) + 1; if (window.__block) return o.error_callback({ type: "popup_failed_to_open" }); o.callback({ access_token: await window.__pass(), expires_in: window.__hour ?? 3600 }); } }) } } };`;


// Google's window for choosing one file.
const PICKER = `window.gapi = { load: (_, o) => { const B = class { addView(v) { this.id = v.id; return this; } setOAuthToken() { return this; } setDeveloperKey() { return this; } setAppId() { return this; } setTitle() { return this; } setCallback(f) { this.f = f; return this; } build() { return { setVisible: async () => { if (window.__cancel) return this.f({ action: "cancel" }); await window.__choose(this.id); this.f({ action: "picked", docs: [{ id: this.id }] }); } }; } }; window.google.picker = { PickerBuilder: B, DocsView: class { setFileIds(id) { this.id = id; return this; } } }; o.callback(); } };`;

export function build(to) {
  execFileSync("pnpm", ["exec", "vite", "build", "--outDir", to, "--emptyOutDir", "--logLevel", "error"], { cwd: join(root, "editor"), env: { ...process.env, VITE_GOOGLE_ID: "test", VITE_GOOGLE_KEY: "test-key", VITE_LIVE: "ws://localhost:8299/live" }, stdio: "inherit" });
}
if (process.env.BUILD) build(process.env.BUILD);

export async function pretend(name, job) {
  let app, browser; const now = { step: "building" };
  try {
  // BUILT=<folder> is an editor built before with BUILD=1, so several checks can run at once.
  if (process.env.BUILT) cpSync(process.env.BUILT, join(T, "editor"), { recursive: true }); else build(join(T, "editor"));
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
    await c.exposeFunction("__choose", (id) => google.choose(id, who));
    await c.route("https://apis.google.com/js/api.js", (r) => r.fulfill({ contentType: "text/javascript", body: PICKER }));
    await c.route("https://accounts.google.com/gsi/client", (r) => r.fulfill({ contentType: "text/javascript", body: GSI }));
    await c.route("https://www.googleapis.com/**", async (r) => { if (page.away) return r.abort(); await sleep(40); const a = page.busy ? no(429, "rateLimitExceeded") : answer(r.request()); await r.fulfill({ headers: { "access-control-allow-origin": "*" }, ...a }).catch(() => {}); });
    page.setDefaultTimeout(15_000);
    page.on("pageerror", (e) => errors.push(`${name}: ${e.stack}`));
    page.on("console", (m) => m.type() === "error" && !/Failed to load resource|ERR_|WebSocket connection to .*:8299/.test(m.text()) && errors.push(`${name}: ${m.text()}`));
    page.who = name; page.google = who;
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

  await job({ now, person, shot, doc, count, inDrive, status, rect, fileMenu, share, shut, signIn, errors, google, files, passes, calls, mails, sleep, until, URL_, holdBefore: (f) => (before = f) });
  assert.deepEqual(errors, []);
  console.log(`${name}: everything works`);
} catch (e) {
  console.error(`FAILED while ${now.step}\n`, e);
  if (browser) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: join(shots, `fail-${p.who}.png`) }).catch(() => {});
  console.error(calls.slice(-14).join("\n"), "\n", [...files.values()].map((f) => `${f.id} ${f.name} ${f.revisions.length} saves, trail ${f.appProperties.trail}`).join("\n"));
  process.exitCode = 1;
} finally {
  await browser?.close(); app?.kill();
  rmSync(T, { recursive: true, force: true });
}
  process.exit();
}
