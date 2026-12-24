// Starts the online connector with a pretend Google, and signs people in the way Claude does.
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { pretendGoogle } from "./google.mjs";

export async function start(port, more = {}) {
  const google = await pretendGoogle(), base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [process.env.TEQLI_SERVER || new URL("../server.js", import.meta.url).pathname], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, PORT: String(port), TEQLI_MCP_URL: base, TEQLI_SECRET: "s".repeat(40), GOOGLE_CLIENT_ID: "gid", GOOGLE_CLIENT_SECRET: "gsecret", TEQLI_GOOGLE_API: google.url, TEQLI_GOOGLE_AUTH: `${google.url}/auth`, TEQLI_GOOGLE_TOKEN: `${google.url}/token`, ...more } });
  for (let i = 0; ; i++) { try { if ((await fetch(`${base}/healthz`)).ok) break; } catch { /* not yet */ } if (i > 150) throw new Error("the server didn't start"); await new Promise((r) => setTimeout(r, 100)); }
  const s = { google, base, back: "https://claude.ai/api/mcp/auth_callback", close: () => { server.kill(); google.close(); } };
  const form = (path, o, headers = {}) => fetch(base + path, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(o) });
  s.form = form;
  s.register = async (uris = [s.back]) => { const r = await fetch(`${base}/register`, { method: "POST", body: JSON.stringify({ redirect_uris: uris, client_name: "Claude" }) }); return { status: r.status, ...(await r.json()) }; };
  /** Up to our own page. */
  s.page = async (client_id, o = {}) => {
    const verifier = randomBytes(32).toString("base64url"), q = new URLSearchParams({ client_id, redirect_uri: s.back, response_type: "code", state: "st&1", code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", resource: `${base}/mcp`, ...o });
    const r = await fetch(`${base}/authorize?${q}`, { redirect: "manual" }), html = await r.text();
    return { verifier, status: r.status, to: r.headers.get("location"), html, cookie: (r.headers.get("set-cookie") ?? "").split(";")[0], ask: /name="ask" value="([^"]+)"/.exec(html)?.[1] };
  };
  /** From our page, through Google, to the address Claude is sent back to. */
  s.yes = async (p, cookie = p.cookie) => {
    const a = await form("/authorize", { ask: p.ask }, { Cookie: cookie }); if (a.status !== 303) return a;
    const b = await fetch(a.headers.get("location"), { redirect: "manual" });
    return fetch(b.headers.get("location"), { redirect: "manual", headers: { Cookie: cookie } });
  };
  s.signIn = async (who) => {
    google.person = who;
    const { client_id } = await s.register(), p = await s.page(client_id), done = new URL((await s.yes(p)).headers.get("location"));
    const t = await (await form("/token", { grant_type: "authorization_code", code: done.searchParams.get("code"), redirect_uri: s.back, client_id, code_verifier: p.verifier, resource: `${base}/mcp` })).json();
    let n = 0;
    const raw = (method, params, token = t.access_token) => fetch(`${base}/mcp`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }) });
    const ask = async (method, params) => (await raw(method, params)).json();
    return { ...t, client_id, done, raw, ask, call: async (name, args) => (await ask("tools/call", { name, arguments: args })).result };
  };
  return s;
}
