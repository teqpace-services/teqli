// A pretend Claude that shows the editor beside a chat. node mcp/test/host.mjs [port], then open / .
// ?wide: beside the chat from the start. ?strict: the hardest page rules that still run the engine. ?path=: another design.
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const port = Number(process.argv[2] ?? 4191), home = mkdtempSync(join(tmpdir(), "teqli-host-"));
// `node host.mjs PORT online`: the online connector, with a pretend Google.
let ask, close, drive;
if (process.argv[3] === "online") {
  const s = await (await import("../online/test/start.mjs")).start(port + 1), ada = await s.signIn("ada");
  ask = ada.ask; close = s.close; drive = s.google.files;
} else {
  const server = spawn(process.execPath, [new URL("../server.js", import.meta.url).pathname], { env: { ...process.env, TEQLI_HOME: home, TEQLI_NO_BROWSER: "1" }, stdio: ["pipe", "pipe", "inherit"] });
  let next = 1, buffer = "";
  const waiting = new Map();
  server.stdout.on("data", (d) => { buffer += d; for (let i; (i = buffer.indexOf("\n")) >= 0; buffer = buffer.slice(i + 1)) { const m = JSON.parse(buffer.slice(0, i)); waiting.get(m.id)?.(m); waiting.delete(m.id); } });
  ask = (method, params) => new Promise((done) => { const id = next++; waiting.set(id, done); server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
  close = () => server.kill();
}
await ask("initialize", { protocolVersion: "2025-06-18", clientInfo: { name: "pretend", version: "1" }, capabilities: { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } } });
const made = await ask("tools/call", { name: "teqli_create", arguments: { template: "events-wedding-invitation", name: "Trial" } }), first = drive ? made.result.content[0].text.split("/p/")[1] : "trial.teq.json";
await ask("tools/call", { name: "teqli_edit", arguments: { path: first, changes: [{ op: "alive", id: "title", preset: "bounce-in" }] } });

const rules = (strict) => `${strict ? "sandbox allow-scripts" : "sandbox allow-scripts allow-same-origin allow-forms"}; default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data:${strict ? "" : " blob:"}; media-src data:; font-src data:; connect-src 'none'`;
const PAGE = `<!doctype html><meta charset="utf-8"><title>Pretend Claude</title>
<style>body{margin:0;font:14px sans-serif;display:flex;height:100vh}#chat{flex:1;padding:16px;overflow:auto}#side{width:0}#side.on{width:55%;border-left:1px solid #ccc}iframe{width:100%;border:1px solid #ccc;border-radius:12px;display:block}iframe.wide{position:fixed;right:0;top:0;width:55%;height:100vh!important;border-radius:0}</style>
<div id="chat"><p>Here is the design.</p><iframe id="view" sandbox="allow-scripts allow-same-origin allow-forms"></iframe></div><div id="side"></div>
<script type="module">
const q = new URLSearchParams(location.search), uri = "ui://teqli/editor.html", frame = document.getElementById("view");
let mode = "inline", clicked = false; window.log = [];
const rpc = window.rpc = (method, params) => fetch("/rpc", { method: "POST", body: JSON.stringify({ method, params }) }).then((r) => r.json());
const to = (m) => frame.contentWindow.postMessage({ jsonrpc: "2.0", ...m }, "*");
const set = (m) => { mode = m; frame.classList.toggle("wide", m === "fullscreen"); document.getElementById("side").classList.toggle("on", m === "fullscreen"); };
const context = () => ({ theme: q.get("theme") ?? "light", displayMode: mode, availableDisplayModes: ["inline", "fullscreen"], platform: "desktop" });
const given = rpc("tools/call", { name: "teqli_panel", arguments: { path: q.get("path") ?? "${first}" } });
addEventListener("message", async (e) => {
  const m = e.data; if (e.source !== frame.contentWindow) return;
  log.push(m.method + " " + JSON.stringify(m.params ?? {}).slice(0, 200));
  if (m.method === "ui/initialize") return m.params.appInfo && m.params.appCapabilities ? to({ id: m.id, result: { protocolVersion: "2026-01-26", hostInfo: { name: "pretend", version: "1" }, hostCapabilities: { serverTools: {}, serverResources: {}, openLinks: {}, downloadFile: {}, updateModelContext: { text: {} } }, hostContext: context() } }) : to({ id: m.id, error: { code: -32602, message: "appInfo is missing" } });
  if (m.method === "ui/notifications/initialized") { to({ method: "ui/notifications/tool-result", params: (await given).result }); if (q.has("wide")) { set("fullscreen"); to({ method: "ui/notifications/host-context-changed", params: context() }); } return; }
  if (m.method === "ui/notifications/size-changed" && mode === "inline") frame.style.height = m.params.height + "px";
  if (m.method === "ui/request-display-mode") { set(m.params.mode); return to({ id: m.id, result: { mode } }); }
  if (m.method === "ui/update-model-context") { window.told = m.params.content[0].text; to({ id: m.id, result: {} }); }
  if (m.method === "ui/message") { if (q.has("mute")) return to({ id: m.id, error: { code: -32601, message: "not here" } }); window.said = [...(window.said ?? []), m.params]; to({ id: m.id, result: {} }); }
  if (m.method === "ui/download-file") { window.gave = m.params.contents[0].resource; to({ id: m.id, result: {} }); }
  if (m.method === "ui/open-link") { window.went = m.params.url; to({ id: m.id, result: {} }); }
  if (m.method === "resources/read") { const r = await rpc(m.method, m.params); to({ id: m.id, result: r.result, error: r.error }); }
  if (m.method === "tools/call") { const r = await rpc(m.method, m.params); to({ id: m.id, ...(r.error ? { error: r.error } : { result: r.result }) }); }
});
frame.src = "/view?uri=" + encodeURIComponent(uri) + (q.has("strict") ? "&strict=1" : "");
</script>`;
createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/rpc") { let b = ""; for await (const c of req) b += c; const { method, params } = JSON.parse(b); return void res.end(JSON.stringify(await ask(method, params))); }
  if (url.pathname === "/view") { const r = await ask("resources/read", { uri: url.searchParams.get("uri") }); res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": rules(url.searchParams.has("strict")) }); return void res.end(r.result?.contents[0].text ?? r.error.message); }
  if (url.pathname === "/drive") return void res.end(drive.get(url.searchParams.get("id")).revs.at(-1).data);
  res.writeHead(url.pathname === "/" ? 200 : 404, { "Content-Type": "text/html; charset=utf-8" }); res.end(url.pathname === "/" ? PAGE : "");
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}/ · designs in ${home}`));
process.on("exit", close);
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit());
