// Signing in: Claude asks this server (OAuth 2.1 with PKCE), and this server asks Google. Claude gets sealed notes with
// Google's permission in them, and this server keeps none. The person always sees a page of ours first: Google asks only
// once, so without it anybody's link could connect a Claude that isn't theirs without a word.
import { randomBytes } from "node:crypto";
import { drive } from "./drive.js";
import { page } from "./page.js";
import { sha } from "./seal.js";

const SCOPE = "https://www.googleapis.com/auth/drive.file", COOKIE = "__Host-teqli";
const HOSTED = new Set(["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"]);
/** Claude itself, or Claude Code on the person's own computer, whose port changes each time. */
function home(uri) {
  if (HOSTED.has(uri)) return uri;
  try { const u = new URL(uri); if (u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) && !u.username && !u.hash) return `loopback${u.pathname}`; } catch { /* no */ }
  return "";
}

export function signIn({ base, resource, seal, google }) {
  const AUTH = google.auth ?? "https://accounts.google.com/o/oauth2/v2/auth", TOKEN = google.token ?? "https://oauth2.googleapis.com/token", back = `${base}/google/callback`;
  /** Codes wait here for a minute at most, and work once. */
  const codes = new Map();
  setInterval(() => { for (const [k, c] of codes) if (c.till < Date.now()) codes.delete(k); }, 30_000).unref();

  const ask = async (body) => {
    const r = await fetch(TOKEN, { method: "POST", redirect: "error", signal: AbortSignal.timeout(9000), headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: google.id, client_secret: google.secret, ...body }) });
    return { ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  const wrong = (error, about, status = 400) => ({ status, json: { error, error_description: about } });
  const sorry = (title, words, status = 400) => ({ status, html: page({ title, words }) });
  const same = (r) => !r || r === resource || r === base || r === `${base}/`;
  const notes = (g, cid, u) => ({
    access_token: seal.seal("access", { g: g.access_token, u, aud: resource }, Math.max(60, (g.expires_in ?? 3600) - 60)), token_type: "Bearer", expires_in: Math.max(60, (g.expires_in ?? 3600) - 60), scope: "designs",
    refresh_token: seal.seal("refresh", { g: g.refresh_token, u, cid }),
  });

  return {
    about: { resource, authorization_servers: [base], scopes_supported: ["designs"], bearer_methods_supported: ["header"], resource_name: "Teqli" },
    server: {
      issuer: base, authorization_endpoint: `${base}/authorize`, token_endpoint: `${base}/token`, registration_endpoint: `${base}/register`, response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"], scopes_supported: ["designs"], authorization_response_iss_parameter_supported: true, service_documentation: "https://teqli.teqpace.com/docs/",
    },
    /** Who a call is from, or null. */
    who(header) { const t = seal.open("access", /^Bearer (\S+)$/i.exec(header ?? "")?.[1]); return t?.aud === resource ? t : null; },

    register(b) {
      const uris = b?.redirect_uris;
      if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every((u) => typeof u === "string" && u.length < 300 && home(u))) return wrong("invalid_redirect_uri", "This connector is for Claude.");
      if (b.token_endpoint_auth_method && b.token_endpoint_auth_method !== "none") return wrong("invalid_client_metadata", "Use token_endpoint_auth_method none, with PKCE.");
      return { status: 201, json: { client_id: seal.seal("client", { uris }), client_id_issued_at: Math.floor(Date.now() / 1000), redirect_uris: uris, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], ...(typeof b.client_name === "string" && { client_name: b.client_name.slice(0, 100) }) } };
    },

    authorize(q) {
      const client = seal.open("client", q.get("client_id")), to = q.get("redirect_uri") ?? "", place = home(to);
      if (!client) return sorry("This link is not complete", "Go back to Claude and connect Teqli again.");
      if (!place || !client.uris.some((u) => home(u) === place)) return sorry("This link doesn't lead back to Claude", "Go back to Claude and connect Teqli again.");
      const no = (error) => { const u = new URL(to); u.searchParams.set("error", error); if (q.get("state")) u.searchParams.set("state", q.get("state")); u.searchParams.set("iss", base); return { status: 302, to: String(u) }; };
      if (q.get("response_type") !== "code") return no("unsupported_response_type");
      if (q.get("code_challenge_method") !== "S256" || !/^[\w-]{43}$/.test(q.get("code_challenge") ?? "")) return no("invalid_request");
      if (!same(q.get("resource"))) return no("invalid_target");
      const nonce = randomBytes(18).toString("base64url"), req = seal.seal("ask", { to, state: (q.get("state") ?? "").slice(0, 2000), pkce: q.get("code_challenge"), cid: sha(q.get("client_id")), n: sha(nonce) }, 900);
      return { status: 200, cookie: `${COOKIE}=${nonce}; Path=/; Max-Age=900; HttpOnly; Secure; SameSite=Lax`, html: page({ title: "Use Teqli in Claude", ask: req, code: place.startsWith("loopback") }) };
    },
    /** The person said yes on our page: on to Google. */
    go(form, cookie) {
      const req = seal.open("ask", form.get("ask"));
      if (!req || sha(cookie ?? "") !== req.n) return sorry("This page has been open too long", "Go back to Claude and connect Teqli again.");
      const u = new URL(AUTH);
      for (const [k, v] of Object.entries({ client_id: google.id, redirect_uri: back, response_type: "code", scope: SCOPE, access_type: "offline", prompt: "consent", state: form.get("ask") })) u.searchParams.set(k, v);
      return { status: 303, to: String(u) };
    },
    async callback(q, cookie) {
      const req = seal.open("ask", q.get("state"));
      if (!req || sha(cookie ?? "") !== req.n) return sorry("This sign-in took too long", "Go back to Claude and connect Teqli again.");
      const u = new URL(req.to), done = () => { if (req.state) u.searchParams.set("state", req.state); u.searchParams.set("iss", base); return { status: 302, to: String(u), cookie: `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` }; };
      if (q.get("error") || !q.get("code")) { u.searchParams.set("error", "access_denied"); return done(); }
      const g = await ask({ grant_type: "authorization_code", code: q.get("code"), redirect_uri: back }).catch(() => ({}));
      if (!g.access_token || !g.refresh_token) return sorry("Google didn't answer as it should", "Go back to Claude and connect Teqli again.", 502);
      if (!(g.scope ?? "").split(" ").includes(SCOPE)) return sorry("Teqli needs one box ticked", "Your designs are kept in your Google Drive, so Google has to let Teqli see the files it makes there. It can't see anything else. Go back to Claude, connect again, and leave that box ticked.");
      const u8 = sha(await drive(g.access_token).who()).slice(0, 16), code = randomBytes(32).toString("base64url");
      if (codes.size > 5000) return sorry("Teqli is busy", "Try again in a minute.", 503);
      codes.set(sha(code), { g, u: u8, cid: req.cid, to: req.to, pkce: req.pkce, till: Date.now() + 60_000 });
      u.searchParams.set("code", code);
      return done();
    },
    async token(f) {
      if (!same(f.get("resource"))) return wrong("invalid_target", "That is another server.");
      const cid = sha(f.get("client_id") ?? "");
      if (f.get("grant_type") === "authorization_code") {
        const key = sha(f.get("code") ?? ""), c = codes.get(key);
        codes.delete(key);
        if (!c || c.till < Date.now() || c.cid !== cid || c.to !== f.get("redirect_uri") || sha(f.get("code_verifier") ?? "") !== c.pkce) return wrong("invalid_grant", "Connect Teqli again.");
        return { status: 200, json: notes(c.g, cid, c.u) };
      }
      if (f.get("grant_type") === "refresh_token") {
        const t = seal.open("refresh", f.get("refresh_token"));
        if (!t || t.cid !== cid) return wrong("invalid_grant", "Connect Teqli again.");
        const g = await ask({ grant_type: "refresh_token", refresh_token: t.g }).catch(() => ({ status: 503 }));
        if (g.access_token) return { status: 200, json: notes({ refresh_token: t.g, ...g }, cid, t.u) };
        return g.error === "invalid_grant" ? wrong("invalid_grant", "Connect Teqli again.") : wrong("temporarily_unavailable", "Google can't be reached right now.", 503);
      }
      return wrong("unsupported_grant_type", "Use authorization_code or refresh_token.");
    },
  };
}
