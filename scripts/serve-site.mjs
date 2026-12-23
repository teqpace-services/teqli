// Serves a built site the way GitHub Pages does: 404.html for an address with no file, so short links can be tried.
// node scripts/serve-site.mjs [port] [folder]
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const port = Number(process.argv[2] ?? 4190), root = resolve(process.argv[3] ?? join(import.meta.dirname, "../_trial"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ttf": "font/ttf", ".woff2": "font/woff2" };
createServer((req, res) => {
  let path; try { path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)); } catch { path = "/"; }
  let file = join(root, path), code = 200;
  if (existsSync(file) && statSync(file).isDirectory()) { if (!path.endsWith("/")) return void res.writeHead(301, { Location: `${path}/` }).end(); file = join(file, "index.html"); }
  if (!existsSync(file)) { file = join(root, "404.html"); code = 404; }
  if (!existsSync(file)) return void res.writeHead(404).end();
  res.writeHead(code, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
  createReadStream(file).pipe(res);
}).listen(port, "localhost", () => console.log(`http://localhost:${port}/ from ${root}`));
