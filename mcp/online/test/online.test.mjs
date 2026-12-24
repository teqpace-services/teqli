// `node --test mcp/online/test/online.test.mjs`: the online connector with a pretend Google.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { diff, toCells } from "../../kit.js";
import { start } from "./start.mjs";

let s, ada, bo;
const words = (r) => r.content.filter((c) => c.type === "text").map((c) => c.text).join("\n"), ok = (r) => { assert.ok(r && !r.isError, r && words(r)); return r; };
const linkIn = (r) => /https:\/\/teqli\.teqpace\.com\/p\/(\w+)/.exec(words(r))[0], idIn = (l) => l.split("/").at(-1);
const inDrive = (id) => JSON.parse(s.google.files.get(id).revs.at(-1).data), title = (id) => inDrive(id).nodes.find((n) => n.id === "title").look;
const make = async (who, name) => idIn(linkIn(ok(await who.call("teqli_create", { template: "events-wedding-invitation", name }))));
before(async () => { s = await start(4391); ada = await s.signIn("ada"); bo = await s.signIn("bo"); });
after(() => s.close());

test("without signing in, it says where to", async () => {
  const r = await fetch(`${s.base}/mcp`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }) });
  assert.equal(r.status, 401);
  const about = await (await fetch(/resource_metadata="([^"]+)"/.exec(r.headers.get("www-authenticate"))[1])).json();
  assert.equal(about.resource, `${s.base}/mcp`);
  const server = await (await fetch(`${about.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json();
  assert.deepEqual(server.code_challenge_methods_supported, ["S256"]);
  assert.equal(server.issuer, s.base);
});

test("signing in leads back to Claude, and asks Google only for the files Teqli makes", () => {
  assert.equal(ada.done.origin + ada.done.pathname, s.back);
  assert.equal(ada.done.searchParams.get("state"), "st&1");
  assert.equal(ada.done.searchParams.get("iss"), s.base);
  assert.equal(s.google.asked[0].scope, "https://www.googleapis.com/auth/drive.file");
  for (const t of [ada.access_token, ada.refresh_token]) for (const secret of [...s.google.passes.keys(), ...s.google.refresh.keys()]) assert.ok(!t.includes(secret) && !Buffer.from(t, "base64url").includes(secret), "Google's permission can't be read in it");
});

test("nobody but Claude can be sent the code", async () => {
  assert.equal((await s.register(["https://evil.example/cb"])).status, 400);
  assert.equal((await s.register(["http://localhost.evil.example/cb"])).status, 400);
  assert.equal((await s.register(["https://claude.ai.evil.example/api/mcp/auth_callback"])).status, 400);
  const { client_id } = await s.register();
  for (const redirect_uri of ["https://evil.example/cb", "http://localhost:99/callback"]) { const p = await s.page(client_id, { redirect_uri }); assert.equal(p.status, 400); assert.equal(p.to, null); }
  assert.equal((await s.page("made-up")).status, 400);
  assert.match((await s.page(client_id, { code_challenge_method: "plain" })).to, /error=invalid_request/);
  assert.match((await s.page(client_id, { resource: "https://other.example/mcp" })).to, /error=invalid_target/);
  const code = await s.register(["http://localhost:1234/callback"]);
  assert.equal((await s.page(code.client_id, { redirect_uri: "http://localhost:5678/callback" })).status, 200, "Claude Code's port changes");
});

test("a sign-in works only in the browser that began it, and its code only once, with its secret", async () => {
  const { client_id } = await s.register(), p = await s.page(client_id);
  assert.equal((await s.yes(p, "__Host-teqli=somebodyelse")).status, 400);
  assert.equal((await s.yes(p, "")).status, 400);
  const get = async () => new URL((await s.yes(p)).headers.get("location")).searchParams.get("code"), swap = (o) => s.form("/token", { grant_type: "authorization_code", redirect_uri: s.back, client_id, code_verifier: p.verifier, ...o });
  assert.equal((await swap({ code: await get(), code_verifier: "wrong" })).status, 400);
  assert.equal((await swap({ code: await get(), client_id: (await s.register()).client_id })).status, 400);
  const code = await get();
  assert.equal((await swap({ code })).status, 200);
  assert.equal((await swap({ code })).status, 400);
});

test("without the Drive box ticked, it says so", async () => {
  s.google.tick = false;
  try { const p = await s.page((await s.register()).client_id), r = await s.yes(p); assert.equal(r.status, 400); assert.match(await r.text(), /one box ticked/); } finally { s.google.tick = true; }
});

test("signing in is renewed, and ends when Google says so", async () => {
  const again = (o = {}) => s.form("/token", { grant_type: "refresh_token", refresh_token: bo.refresh_token, client_id: bo.client_id, ...o });
  const t = await (await again()).json();
  assert.equal((await bo.raw("ping", {}, t.access_token)).status, 200);
  assert.equal((await again({ client_id: ada.client_id })).status, 400);
  assert.equal((await bo.raw("ping", {}, bo.refresh_token)).status, 401, "a renewal isn't a pass");
  const x = await s.signIn("cy");
  s.google.refresh.clear();
  assert.equal((await (await s.form("/token", { grant_type: "refresh_token", refresh_token: x.refresh_token, client_id: x.client_id })).json()).error, "invalid_grant");
  s.google.passes.forEach((who, k) => { if (who === "cy") s.google.passes.delete(k); });
  assert.equal((await x.raw("tools/call", { name: "teqli_list", arguments: {} })).status, 401, "so Claude renews it");
});

test("it offers its tools, each saying whether it changes things", async () => {
  const { tools } = (await ada.ask("tools/list")).result;
  assert.deepEqual(tools.map((t) => t.name).sort(), ["teqli_catalog", "teqli_create", "teqli_edit", "teqli_export", "teqli_join", "teqli_list", "teqli_look", "teqli_open", "teqli_panel", "teqli_panel_read", "teqli_panel_save", "teqli_read"]);
  for (const t of tools) { assert.ok(t.title, t.name); assert.ok(t.annotations.readOnlyHint === true || typeof t.annotations.destructiveHint === "boolean", t.name); assert.doesNotMatch(JSON.stringify(t), /Users|Documents\/|ffmpeg|undefined/); }
  const init = (await ada.ask("initialize", { protocolVersion: "2025-06-18" })).result;
  assert.equal(init.serverInfo.name, "teqli"); assert.match(init.instructions, /Google Drive/);
  assert.match((await ada.ask("resources/read", { uri: "ui://teqli/editor.html" })).result.contents[0].text, /ui\/initialize/);
  assert.ok((await ada.call("writeDoc", {})) === undefined); assert.ok((await ada.call("constructor", {})) === undefined);
});

// Claude's directory asks for this: a description says what its own tool does. How to use them together is in the instructions.
test("no description talks about another tool", async () => {
  const { tools } = (await ada.ask("tools/list")).result;
  for (const { name, ...rest } of tools) assert.doesNotMatch(JSON.stringify(rest), /teqli_[a-z]/, name);
});

test("a design is made in the person's Drive, changed, drawn and found", async () => {
  const id = await make(ada, "Zuri wedding"), f = s.google.files.get(id);
  assert.equal(f.who, "ada"); assert.equal(f.name, "Zuri wedding.teq.json"); assert.equal(f.props.teqli, "project");
  assert.equal([...s.google.files.values()].find((x) => x.name === "Teqli" && x.who === "ada").props.teqli, "folder");
  const r = ok(await ada.call("teqli_edit", { path: `https://teqli.teqpace.com/p/${id}`, changes: [{ op: "set", id: "title", look: { text: "Zuri and Kofi" } }] }));
  assert.ok(r.content.some((c) => c.type === "image" && c.data.length > 1000)); assert.equal(title(id).text, "Zuri and Kofi");
  assert.equal(f.props.trail.split(" ").length, 2);
  assert.match(words(ok(await ada.call("teqli_list", { search: "zuri" }))), new RegExp(id));
  assert.ok((await ada.call("teqli_edit", { path: id, changes: [{ op: "add", type: "image", image: { path: "/etc/passwd" } }] })).isError);
  for (const path of ["/etc/passwd", "../../secret", "file:///etc/hosts"]) assert.ok((await ada.call("teqli_read", { path })).isError);
});

test("nobody reaches another person's designs", async () => {
  const id = await make(ada, "Private");
  for (const [tool, more] of [["teqli_read"], ["teqli_open"], ["teqli_panel"], ["teqli_look"], ["teqli_panel_read", { part: 0 }], ["teqli_edit", { changes: [{ op: "remove", ids: ["title"] }] }], ["teqli_export", { format: "png" }]]) { const r = await bo.call(tool, { path: id, ...more }); assert.ok(r.isError, tool); assert.doesNotMatch(words(r), /Private/); }
  ok(await ada.call("teqli_panel_read", { path: id, part: 0 })); assert.ok((await bo.call("teqli_panel_read", { path: id, part: 1 })).isError, "not even while it is held for its owner");
  assert.doesNotMatch(words(await bo.call("teqli_list", {})), /Private/);
});

test("the editor beside the chat reads and saves it, and never over somebody else's change", async () => {
  const id = await make(ada, "Panel"), got = async (n, a) => JSON.parse(words(ok(await ada.call(n, { path: id, ...a }))));
  assert.equal(ok(await ada.call("teqli_panel", { path: id })).structuredContent.link, `https://teqli.teqpace.com/p/${id}`);
  const first = await got("teqli_panel_read", { part: 0 }), before = JSON.parse(first.text), after = structuredClone(before);
  after.nodes.find((n) => n.id === "title").look.text = "By hand";
  const patch = JSON.stringify([...diff(toCells(before), toCells(after))]), save = (base) => got("teqli_panel_save", { base, id: "x", part: 0, parts: 1, text: patch });
  ok(await ada.call("teqli_edit", { path: id, changes: [{ op: "set", id: "title", look: { fontSize: 77 } }] }));
  assert.equal((await save(first.version)).version, undefined);
  const now = await got("teqli_panel_read", { part: -1 }), saved = await save(now.version);
  assert.equal(saved.version, (await got("teqli_panel_read", { part: -1 })).version);
  assert.equal(title(id).text, "By hand"); assert.equal(title(id).fontSize, 77);
});

test("when somebody saves in the browser at the very same moment, both changes stay", async () => {
  const id = await make(ada, "Same moment");
  s.google.onSave = (f) => { const d = JSON.parse(f.revs.at(-1).data); d.nodes.find((n) => n.id === "foot").look.text = "From the browser"; s.google.save(f, JSON.stringify(d)); };
  ok(await ada.call("teqli_edit", { path: id, changes: [{ op: "set", id: "title", look: { text: "From Claude" } }] }));
  assert.equal(title(id).text, "From Claude"); assert.equal(inDrive(id).nodes.find((n) => n.id === "foot").look.text, "From the browser");
});

test("many changes at once are all kept", async () => {
  const id = await make(ada, "Rush"), ids = ["title", "about", "foot", "detail"];
  await Promise.all(ids.map((n) => ada.call("teqli_edit", { path: id, changes: [{ op: "set", id: n, look: { text: `New ${n}` } }] }).then(ok)));
  for (const n of ids) assert.equal(inDrive(id).nodes.find((x) => x.id === n).look.text, `New ${n}`);
});

test("designs join, and exports go in the person's Drive", async () => {
  const a = await make(bo, "One"), b = await make(bo, "Two"), id = idIn(linkIn(ok(await bo.call("teqli_join", { name: "Both", designs: [{ path: a }, { path: b }] }))));
  assert.equal(inDrive(id).screens.length, 1);
  const kinds = { png: "89504e47", pdf: "25504446", print: "25504446", svg: "3c737667" };
  for (const [format, starts] of Object.entries(kinds)) { const link = /file\/d\/(\w+)/.exec(words(ok(await bo.call("teqli_export", { path: a, format }))))[1], f = s.google.files.get(link); assert.equal(f.who, "bo"); assert.equal(f.revs[0].data.subarray(0, 4).toString("hex"), starts, format); }
  assert.ok((await bo.call("teqli_export", { path: a, format: "mp4" })).isError); assert.ok((await bo.call("teqli_export", { path: a, format: "png", scale: 1e6 })).isError); assert.ok((await bo.call("teqli_export", { path: a, format: "png", scale: "--out" })).isError);
});

test("rubbish and floods are turned away", async () => {
  assert.equal((await ada.raw("nope")).status, 200);
  assert.equal((await fetch(`${s.base}/mcp`, { headers: { Authorization: `Bearer ${ada.access_token}` } })).status, 405);
  assert.equal((await fetch(`${s.base}/mcp`, { method: "POST", headers: { Authorization: `Bearer ${ada.access_token}` }, body: "{" })).status, 400);
  const all = await Promise.all(Array.from({ length: 90 }, () => fetch(`${s.base}/register`, { method: "POST", body: "{}" })));
  assert.ok(all.some((r) => r.status === 429));
});
