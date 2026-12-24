// A pretend Google: signing in, and a Drive for each person. Only what Teqli uses, answered the way the real one does.
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";

export async function pretendGoogle() {
  const files = new Map(), codes = new Map(), passes = new Map(), refresh = new Map(), g = { files, person: "ada", tick: true, onSave: null, asked: [], passes, refresh };
  const id = () => randomBytes(16).toString("hex"), show = (f) => ({ id: f.id, name: f.name, modifiedTime: new Date(f.at).toISOString(), trashed: !!f.trashed, headRevisionId: f.revs.at(-1)?.id, size: String(f.revs.at(-1)?.data.length ?? 0), appProperties: f.props, webViewLink: `https://drive.google.com/file/d/${f.id}/view`, capabilities: { canEdit: true } });
  g.save = (f, data) => { f.revs.push({ id: id(), data: Buffer.from(data) }); f.at = Date.now(); return f; };
  const server = createServer(async (req, res) => {
    const u = new URL(req.url, "http://x"), chunks = []; for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks), json = (o, s = 200) => { res.writeHead(s, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); }, no = (s, reason = "") => json({ error: { errors: [{ reason }] } }, s);
    if (u.pathname === "/auth") {
      g.asked.push(Object.fromEntries(u.searchParams));
      const code = id(); codes.set(code, { who: g.person, scope: g.tick ? u.searchParams.get("scope") : "openid", back: u.searchParams.get("redirect_uri") });
      const to = new URL(u.searchParams.get("redirect_uri")); to.searchParams.set("code", code); to.searchParams.set("state", u.searchParams.get("state")); res.writeHead(302, { Location: String(to) }); return res.end();
    }
    if (u.pathname === "/token") {
      const f = new URLSearchParams(body.toString()), give = (who, scope) => { const a = id(); passes.set(a, who); return { access_token: a, expires_in: 3600, scope, token_type: "Bearer" }; };
      if (f.get("client_id") !== "gid" || f.get("client_secret") !== "gsecret") return json({ error: "invalid_client" }, 401);
      if (f.get("grant_type") === "refresh_token") { const r = refresh.get(f.get("refresh_token")); return r ? json(give(r.who, r.scope)) : json({ error: "invalid_grant" }, 400); }
      const c = codes.get(f.get("code")); codes.delete(f.get("code"));
      if (!c || c.back !== f.get("redirect_uri")) return json({ error: "invalid_grant" }, 400);
      const r = id(); refresh.set(r, c); return json({ ...give(c.who, c.scope), refresh_token: r });
    }
    const who = passes.get((req.headers.authorization ?? "").slice(7));
    if (!who) return no(401, "authError");
    if (u.pathname === "/drive/v3/about") return json({ user: { permissionId: `p-${who}` } });
    const up = u.pathname.startsWith("/upload/"), m = /\/drive\/v3\/files(?:\/([^/]+))?(\/revisions)?(?:\/([^/]+))?$/.exec(u.pathname);
    if (!m) return no(404);
    const f = m[1] && files.get(m[1]);
    if (m[1] && f?.who !== who) return no(404, "notFound"); // Google doesn't say that it exists
    if (req.method === "GET") {
      if (!m[1]) { const q = u.searchParams.get("q"), v = /value='(\w+)'/.exec(q)?.[1], n = /name contains '([^']*)'/.exec(q)?.[1]?.toLowerCase(); return json({ files: [...files.values()].filter((x) => x.who === who && !x.trashed && x.props.teqli === v && (!n || x.name.toLowerCase().includes(n))).sort((a, b) => b.at - a.at).map(show) }); }
      if (m[2] && !m[3]) return json({ revisions: f.revs.map((r) => ({ id: r.id })) });
      if (u.searchParams.get("alt") === "media") { const r = m[3] ? f.revs.find((x) => x.id === m[3]) : f.revs.at(-1); return r ? res.end(r.data) : no(404); }
      return json(show(f));
    }
    let meta, data;
    if (up) { const cut = Buffer.from(`--${/boundary=(.+)$/.exec(req.headers["content-type"])[1]}`), a = body.indexOf(cut), b = body.indexOf(cut, a + 5), c = body.lastIndexOf(cut), part = (x) => x.subarray(x.indexOf("\r\n\r\n") + 4, x.length - 2); meta = JSON.parse(part(body.subarray(a, b))); data = part(body.subarray(b, c)); }
    else meta = JSON.parse(body);
    const x = f ?? { id: id(), who, props: {}, revs: [] };
    if (data && f && g.onSave) { const h = g.onSave; g.onSave = null; h(f); }
    x.name = meta.name ?? x.name; Object.assign(x.props, meta.appProperties); x.at = Date.now(); files.set(x.id, x);
    if (data) g.save(x, data);
    json(show(x));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  g.url = `http://127.0.0.1:${server.address().port}`; g.close = () => server.close();
  return g;
}
