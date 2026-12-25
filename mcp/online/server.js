// Teqli for Claude, online: anybody can add its address in Claude. It keeps no accounts and no designs: a person's designs
// are in their own Google Drive, and the permission to reach them is in the sealed sign-in their Claude holds.
//   TEQLI_SECRET, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set. See deploy/.
import { createServer } from "node:http";
import { gzipSync } from "node:zlib";
import * as panel from "../panel.js";
import { bytes, instructions, text, toolList } from "../tools.js";
import { driveStore, idOf, SignedOut } from "./drive.js";
import { live } from "./live.js";
import { page } from "./page.js";
import { pool } from "./pool.js";
import { sealer } from "./seal.js";
import { signIn } from "./signin.js";

const env = process.env, base = (env.TEQLI_MCP_URL || "https://mcp.teqli.teqpace.com").replace(/\/$/, ""), resource = `${base}/mcp`, MOST = 24_000_000;
for (const k of ["TEQLI_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) if (!env[k]) { console.error(`Set ${k}.`); process.exit(1); }
if (!panel.built()) { console.error("editor.html is missing: pnpm build:chat in editor/."); process.exit(1); }
const auth = signIn({ base, resource, seal: sealer(env.TEQLI_SECRET), google: { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET, auth: env.TEQLI_GOOGLE_AUTH, token: env.TEQLI_GOOGLE_TOKEN } });
const workers = pool(+(env.TEQLI_WORKERS || 2)), TOOLS = [...toolList({ online: true }), ...panel.TOOLS], names = new Set(TOOLS.map((t) => t.name));

// ---- fair shares -------------------------------------------------------------------------------------------

const buckets = new Map();
/** At most `most` a minute, for each `key`. */
function allowed(key, most) {
  const now = Date.now(), b = buckets.get(key) ?? { left: most, at: now };
  b.left = Math.min(most, b.left + ((now - b.at) / 60_000) * most); b.at = now;
  buckets.set(key, b);
  if (b.left < 1) return false;
  b.left--; return true;
}
setInterval(() => { for (const [k, b] of buckets) if (Date.now() - b.at > 120_000) buckets.delete(k); }, 60_000).unref();
/** Work on one design is done in order, so changes to it never cross. */
const lines = new Map();
function inLine(id, job) {
  const mine = (lines.get(id) ?? Promise.resolve()).then(job, job), end = mine.catch(() => {}).finally(() => { if (lines.get(id) === end) lines.delete(id); });
  lines.set(id, end);
  return mine;
}

// ---- the tools ---------------------------------------------------------------------------------------------

/** A page asks for a design in parts, one after the other: it is held for that long. */
const held = new Map();
let weight = 0;
setInterval(() => { for (const [k, h] of held) if (h.till < Date.now()) { held.delete(k); weight -= h.size; } }, 5000).unref();
const parts = panel.gather();

async function tool(name, args, me) {
  if (!allowed(`light ${me.u}`, 240)) throw new Error("That is a lot at once. Wait a minute.");
  const store = driveStore(me.g), heavy = (work, id) => {
    if (!allowed(`heavy ${me.u}`, 40)) throw new Error("That is a lot at once. Wait a minute, then go on.");
    const job = () => workers.run({ ...work, token: me.g });
    return id ? inLine(id, job) : job();
  };
  switch (name) {
    case "teqli_list": {
      const all = await store.drive.list(args.search);
      return [text(all.length ? all.map((f) => ({ name: f.name, link: store.say(f.id), changed: f.updated })) : "No designs found. They are made with teqli_create.")];
    }
    case "teqli_open": { const f = await store.drive.look(idOf(args.path)); return [text(`${f.name}: ${store.say(f.id)}\nIt is private unless the person has shared it.`)]; }
    case "teqli_panel": { const f = await store.drive.look(idOf(args.path)); return panel.opened(store.about(f.id, f.name), f.name); }
    case "teqli_panel_read": {
      const id = idOf(args.path), part = args.part ?? 0, f = await store.drive.look(id); // Google says each time whether this person may
      if (part < 0) return panel.json({ version: f.rev });
      const key = `${me.u} ${id} ${f.rev}`;
      let h = held.get(key);
      if (!h) {
        h = { doc: await store.drive.doc(id), size: f.size, till: Date.now() + 20_000 };
        if (f.size > 90_000 && weight + f.size < 60_000_000 && !held.has(key)) { held.set(key, h); weight += f.size; }
      }
      return panel.json(panel.inParts(h.doc, f.rev, part));
    }
    case "teqli_panel_save": {
      const id = idOf(args.path), patch = parts(`${me.u} ${args.id}`, args.part, args.parts, String(args.text));
      return panel.json(patch === null ? {} : await heavy({ name: "save", args: { path: id, base: args.base, patch } }, id));
    }
    case "teqli_edit": return heavy({ name, args }, args.saveAs ? "" : idOf(args.path));
    case "teqli_join": return heavy({ name, args }, args.path ? idOf(args.path) : "");
    default: return heavy({ name, args });
  }
}

async function mcp(m, me) {
  const { id, method, params } = m, reply = (result) => ({ jsonrpc: "2.0", id, result }), fail = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
  switch (method) {
    case "initialize": return reply({ protocolVersion: ["2025-03-26", "2025-06-18", "2025-11-25"].includes(params?.protocolVersion) ? params.protocolVersion : "2025-06-18", capabilities: { tools: {}, resources: {} }, serverInfo: { name: "teqli", title: "Teqli", version: "0.1.0", websiteUrl: "https://teqli.teqpace.com" }, instructions: instructions({ online: true, beside: true }) });
    case "ping": return reply({});
    case "tools/list": return reply({ tools: TOOLS });
    case "resources/list": return reply({ resources: panel.RESOURCES });
    case "resources/templates/list": return reply({ resourceTemplates: [] });
    case "resources/read": { if (!allowed(`page ${me.u}`, 30)) return fail(-32000, "That is a lot at once. Wait a minute."); const r = panel.resource(params?.uri, () => bytes("render/render.wasm")); return r ? reply({ contents: [r] }) : fail(-32002, "There is no such page."); }
    case "tools/call": {
      if (!names.has(params?.name)) return fail(-32602, "There is no such tool.");
      try { const r = await tool(params.name, params.arguments ?? {}, me); return reply(Array.isArray(r) ? { content: r } : r); }
      catch (e) { if (e instanceof SignedOut || e.out) throw new SignedOut(); return reply({ content: [text(e.message || "That didn't work.")], isError: true }); }
    }
  }
  return fail(-32601, "That isn't offered.");
}

// ---- the web -----------------------------------------------------------------------------------------------

const SAFE = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" };
const HTML = { "Content-Type": "text/html; charset=utf-8", "X-Frame-Options": "DENY", "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'self' ${new URL(env.TEQLI_GOOGLE_AUTH || "https://accounts.google.com").origin}; frame-ancestors 'none'; base-uri 'none'` };
async function body(req, most) {
  const all = []; let size = 0;
  for await (const c of req) { if ((size += c.length) > most) throw Object.assign(new Error("too big"), { status: 413 }); all.push(c); }
  return Buffer.concat(all).toString();
}
const cookie = (req) => /(?:^|;\s*)__Host-teqli=([\w-]+)/.exec(req.headers.cookie ?? "")?.[1];
// The last address is the one our own front door (Caddy) saw. The others can be made up.
const from = (req) => env.TEQLI_PROXIED ? (req.headers["x-forwarded-for"] ?? "").split(",").at(-1).trim() : req.socket.remoteAddress;

async function answer(req, url) {
  const path = url.pathname, get = req.method === "GET" || req.method === "HEAD", post = req.method === "POST";
  if (path === "/healthz") return { status: workers.ready ? 200 : 503, json: { ok: workers.ready } };
  if (get && /^\/\.well-known\/oauth-protected-resource(\/mcp)?$/.test(path)) return { status: 200, json: auth.about };
  if (get && /^\/\.well-known\/oauth-authorization-server$/.test(path)) return { status: 200, json: auth.server };
  if (get && path === "/") return { status: 200, html: page({ title: "Teqli for Claude", words: `Make designs that move, in your chat with Claude. In Claude, open Settings, then Connectors, add a custom connector, and give it this address: ${resource}` }) };
  if (path === "/mcp") {
    if (!post) return { status: 405, json: { error: "Use POST." }, headers: { Allow: "POST" } };
    const out = () => ({ status: 401, json: { error: "invalid_token" }, headers: { "WWW-Authenticate": `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp", scope="designs"${req.headers.authorization ? ', error="invalid_token"' : ""}` } });
    const me = auth.who(req.headers.authorization);
    if (!me) return out();
    let m; const said = await body(req, MOST);
    try { m = JSON.parse(said); } catch { return { status: 400, json: { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Not JSON" } } }; }
    if (!m || Array.isArray(m) || typeof m.method !== "string") return { status: 400, json: { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Send one message at a time." } } };
    if (m.id === undefined) return { status: 202 };
    try { return { status: 200, json: await mcp(m, me) }; } catch (e) { if (e instanceof SignedOut) return out(); throw e; }
  }
  if (!allowed(`web ${from(req)}`, 60)) return { status: 429, json: { error: "slow_down" }, headers: { "Retry-After": "60" } };
  if (post && path === "/register") { let b; try { b = JSON.parse(await body(req, 20_000)); } catch (e) { if (e.status) throw e; return { status: 400, json: { error: "invalid_client_metadata" } }; } return auth.register(b); }
  if (get && path === "/authorize") return auth.authorize(url.searchParams);
  if (post && path === "/authorize") return auth.go(new URLSearchParams(await body(req, 20_000)), cookie(req));
  if (get && path === "/google/callback") return auth.callback(url.searchParams, cookie(req));
  if (post && path === "/token") return auth.token(new URLSearchParams(await body(req, 20_000)));
  return { status: 404, json: { error: "not_found" } };
}

const server = createServer(async (req, res) => {
  let r;
  try { r = await answer(req, new URL(req.url, base)); }
  catch (e) { if (!e.status) console.error(req.method, req.url.split("?")[0], e.message); r = { status: e.status ?? 500, json: { error: e.status ? e.message : "Something went wrong." } }; }
  if (res.destroyed) return;
  const h = { ...SAFE, ...r.headers, ...(r.cookie && { "Set-Cookie": r.cookie }), ...(r.to && { Location: r.to }), ...(r.html ? HTML : r.json ? { "Content-Type": "application/json" } : {}) };
  let out = r.html ?? (r.json ? JSON.stringify(r.json) : "");
  if (out.length > 20_000 && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "")) { out = gzipSync(out, { level: 4 }); h["Content-Encoding"] = "gzip"; }
  if (!req.complete) h.Connection = "close";
  res.writeHead(r.status, h).end(req.method === "HEAD" ? undefined : out);
});
// People with the same project open on the website, at the same time: see live.js.
const talk = live({ sites: (env.TEQLI_SITE || "https://teqli.teqpace.com").split(" "), from });
server.on("upgrade", (req, socket, head) => { if (req.url === "/live" && allowed(`live ${from(req)}`, 60)) talk.open(req, socket, head); else { socket.on("error", () => {}); socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n"); } });
server.requestTimeout = 60_000;
server.listen(+(env.PORT || 8080), env.HOST || "127.0.0.1", () => console.log(`Teqli for Claude at ${resource}`));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { talk.close(); server.close(() => process.exit()); server.closeIdleConnections(); setTimeout(() => process.exit(), 12_000).unref(); });
