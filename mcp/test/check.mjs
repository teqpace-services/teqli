// Talks to the connector the way Claude does, over stdin and stdout, and checks every tool.
// `node --test` from mcp/. The editor beside the chat needs `pnpm build:chat` first; editor/tests/chat.mjs tries it by hand.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { inflateRawSync } from "node:zlib";

const home = mkdtempSync(join(tmpdir(), "teqli-mcp-"));
// Stands in for the browser: keeps the address it was given.
mkdirSync(join(home, "bin")); for (const n of ["open", "xdg-open"]) writeFileSync(join(home, "bin", n), `#!/bin/sh\nprintf %s "$1" > "${home}/opened"\n`, { mode: 0o755 });
let server, hello, asked = 0, buffer = "";
const waiting = new Map();

function start(views) {
  server = spawn(process.execPath, [new URL("../server.js", import.meta.url).pathname], { env: { ...process.env, TEQLI_HOME: home, TEQLI_STATE: join(home, "state"), PATH: `${home}/bin:${process.env.PATH}`, TEQLI_SITE: "http://127.0.0.1:9/" }, stdio: ["pipe", "pipe", "inherit"] });
  server.stdout.on("data", (d) => {
    buffer += d;
    for (let i; (i = buffer.indexOf("\n")) >= 0; buffer = buffer.slice(i + 1)) { const m = JSON.parse(buffer.slice(0, i)); waiting.get(m.id)?.(m); }
  });
  return ask("initialize", { protocolVersion: "2025-06-18", clientInfo: { name: "check", version: "1" }, capabilities: views ? { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } } : {} });
}
const ask = (method, params) => new Promise((done) => { const id = ++asked; waiting.set(id, done); server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
const call = async (name, args) => (await ask("tools/call", { name, arguments: args })).result;
const words = (r) => r.content.filter((c) => c.type === "text").map((c) => c.text).join("\n");
const ok = (r) => { assert.ok(!r.isError, words(r)); return r; };

before(async () => { hello = (await start(true)).result; });
after(() => server.stdin.end());

test("it says what it offers", async () => {
  const tools = (await ask("tools/list", {})).result.tools;
  assert.deepEqual(tools.map((t) => t.name), ["teqli_catalog", "teqli_create", "teqli_read", "teqli_edit", "teqli_join", "teqli_look", "teqli_export", "teqli_open", "teqli_panel", "teqli_panel_read", "teqli_panel_save"]);
  assert.equal(tools.find((t) => t.name === "teqli_panel")._meta.ui.resourceUri, "ui://teqli/editor.html");
  const view = (await ask("resources/read", { uri: "ui://teqli/editor.html" })).result.contents[0];
  assert.equal(view.mimeType, "text/html;profile=mcp-app");
  assert.match(view.text, /ui\/initialize/);
});

// Claude's directory asks for this: a description says what its own tool does. How to use them together is in the instructions.
test("no description talks about another tool", async () => {
  const { tools } = (await ask("tools/list", {})).result;
  for (const { name, ...rest } of tools) assert.doesNotMatch(JSON.stringify(rest), /teqli_[a-z]/, name);
});

test("Claude is told to show designs in the editor, not on a page that only plays them", async () => {
  assert.match(hello.instructions, /look at the picture → teqli_edit to adjust → teqli_panel/);
  assert.match(hello.instructions, /To show a design, always use teqli_panel/);
  ok(await call("teqli_create", { kind: "app", name: "Played" }));
  assert.match(words(ok(await call("teqli_export", { path: "played.teq.json", format: "page" }))), /only plays the design.*teqli_panel/);
  assert.doesNotMatch(words(ok(await call("teqli_export", { path: "played.teq.json", format: "png" }))), /teqli_panel/);
});

test("it finds templates, elements, presets and icons", async () => {
  assert.ok(JSON.parse(words(ok(await call("teqli_catalog", { what: "templates", search: "wedding" })))).length >= 1);
  assert.ok(JSON.parse(words(ok(await call("teqli_catalog", { what: "elements", search: "button" })))).some((e) => e.id === "button"));
  assert.ok(JSON.parse(words(ok(await call("teqli_catalog", { what: "presets" })))).some((p) => p.id === "bounce-in"));
  assert.ok(JSON.parse(words(ok(await call("teqli_catalog", { what: "icons", search: "heart" })))).names.includes("heart"));
});

test("it makes a design from a template, with the person's words, and shows it", async () => {
  const r = ok(await call("teqli_create", { template: "events-wedding-invitation", words: { title: "Amara and Kelechi" }, name: "Amara wedding" }));
  assert.ok(existsSync(join(home, "amara-wedding.teq.json")));
  assert.match(words(r), /Amara and Kelechi/);
  assert.ok(r.content.some((c) => c.type === "image" && c.data.length > 1000));
});

test("it changes a design and brings it to life", async () => {
  const r = ok(await call("teqli_edit", { path: "amara-wedding.teq.json", changes: [{ op: "alive", id: "title", preset: "bounce-in" }, { op: "palette", palette: "royal" }, { op: "set", id: "title", look: { fontSize: 90 } }] }));
  assert.match(words(r), /Bounce in/);
});

test("the editor beside the chat saves in the same file, and never over what Claude just did", async () => {
  const path = "amara-wedding.teq.json", got = async (args) => JSON.parse(words(ok(await call(...args)))), { toCells, diff } = await import("../kit.js");
  const opened = ok(await call("teqli_panel", { path })).structuredContent;
  assert.equal(opened.file, join(home, path));
  const first = await got(["teqli_panel_read", { path }]), doc = JSON.parse(first.text), before = toCells(doc);
  doc.nodes.find((n) => n.id === "title").look.text = "By hand";
  const patch = JSON.stringify([...diff(before, toCells(doc))]), half = Math.ceil(patch.length / 2), send = (base, id) => [["teqli_panel_save", { path, base, id, part: 0, parts: 2, text: patch.slice(0, half) }], ["teqli_panel_save", { path, base, id, part: 1, parts: 2, text: patch.slice(half) }]];
  ok(await call("teqli_edit", { path, changes: [{ op: "set", id: "title", look: { fontSize: 77 } }] }));
  let r; for (const s of send(first.version, "a")) r = await got(s);
  assert.equal(r.version, undefined, "Claude was first, so the page has to look again");
  const { version } = await got(["teqli_panel_read", { path, part: -1 }]);
  for (const s of send(version, "b")) r = await got(s);
  assert.equal(r.version, (await got(["teqli_panel_read", { path, part: -1 }])).version);
  const title = JSON.parse(readFileSync(join(home, path), "utf8")).nodes.find((n) => n.id === "title").look;
  assert.equal(title.text, "By hand"); assert.equal(title.fontSize, 77);
});

test("a change it can't make leaves the file as it was", async () => {
  const r = await call("teqli_edit", { path: "amara-wedding.teq.json", changes: [{ op: "set", id: "title", look: { text: "Changed" } }, { op: "set", id: "nope", look: {} }] });
  assert.ok(r.isError);
  assert.match(words(r), /no layer "nope"/);
  assert.doesNotMatch(words(ok(await call("teqli_read", { path: "amara-wedding.teq.json" }))), /Changed/);
});

test("it makes an app screen with library elements and icons", async () => {
  ok(await call("teqli_create", { kind: "app", name: "Sign up" }));
  const r = ok(await call("teqli_edit", { path: "sign-up.teq.json", changes: [
    { op: "add", type: "text", look: { text: "Make your account", left: 24, top: 80, width: 342, fontSize: 30, fontWeight: 700 } },
    { op: "element", kind: "button", props: { text: "Continue", hug: false }, x: 195, y: 760, width: 342 },
    { op: "add", type: "icon", icon: "heart", look: { left: 167, top: 200, width: 56, height: 56 } },
    { op: "alive", id: "heart", preset: "icon-like" },
  ] }));
  assert.match(words(r), /Button element/);
  const read = JSON.parse(words(ok(await call("teqli_read", { path: "sign-up.teq.json" }))).split("\n")[1]);
  assert.deepEqual(read.layers.map((l) => l.id), ["text", "button", "heart"]);
});

test("it shows a moment and exports", async () => {
  ok(await call("teqli_look", { path: "amara-wedding.teq.json", at: 0.2 }));
  assert.match(words(ok(await call("teqli_export", { path: "amara-wedding.teq.json", format: "print" }))), /PDF\/X-4/);
  assert.match(words(ok(await call("teqli_export", { path: "sign-up.teq.json", format: "png" }))), /sign-up\.png/);
  assert.match(words(ok(await call("teqli_open", { path: "sign-up.teq.json", linkOnly: true }))), /127\.0\.0\.1:9\/editor\/#/);
});

test("it joins designs into one project with one link, and works on any screen of it", async () => {
  const r = ok(await call("teqli_join", { name: "Everything", designs: [{ path: "sign-up.teq.json" }, { path: "amara-wedding.teq.json", name: "Invitation" }] }));
  assert.match(words(r), /2 screens on 1 page/);
  assert.equal(r.content.filter((c) => c.type === "image").length, 1);
  assert.match(words(ok(await call("teqli_open", { path: "everything.teq.json", linkOnly: true }))), /\/editor\/#.*cut short/);
  ok(await call("teqli_open", { path: "everything.teq.json" }));
  const doc = JSON.parse(inflateRawSync(Buffer.from(readFileSync(join(home, "opened"), "utf8").split("/editor/#")[1], "base64url")));
  assert.equal(doc.screens.length, 1);
  assert.match(words(ok(await call("teqli_edit", { path: "everything.teq.json", screen: "Invitation", changes: [{ op: "set", id: "title", look: { text: "Joined" } }, { op: "screen_add", name: "Third", page: "More" }] }))), /shows the screen "Third"/);
  assert.match(words(ok(await call("teqli_read", { path: "everything.teq.json", screen: "Invitation" }))), /Joined/);
  assert.doesNotMatch(words(ok(await call("teqli_read", { path: "amara-wedding.teq.json" }))), /Joined/);
  assert.equal(ok(await call("teqli_look", { path: "everything.teq.json" })).content.filter((c) => c.type === "image").length, 2);
  ok(await call("teqli_export", { path: "everything.teq.json", format: "png", screen: "all" }));
  for (const f of ["sign-up", "invitation", "third"]) assert.ok(existsSync(join(home, "everything-png", `${f}.png`)), f);
  assert.ok((await call("teqli_join", { name: "x", path: "sign-up.teq.json", designs: [{ path: "amara-wedding.teq.json" }] })).isError, "it doesn't write over another design");
  assert.match(words(ok(await call("teqli_join", { name: "Everything", path: "everything.teq.json", designs: [{ path: "everything.teq.json" }, { path: "sign-up.teq.json" }] }))), /4 screens on 2 pages/);
});
