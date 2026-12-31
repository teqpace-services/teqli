#!/usr/bin/env node
// The Teqli connector for Claude on this computer: an MCP server that makes and changes .teq designs in a folder here,
// shows Claude what they look like, and exports them. It talks MCP over stdin and stdout and needs only Node 20.
// The tools themselves are in tools.js. MPL-2.0, as it carries the editor's code (kit.js, built from editor/src/lib/agent.ts).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { deflateRawSync } from "node:zlib";
import * as panel from "./panel.js";
import { bytes, instructions, jobs, load, Moved, run, slug, text, toolList, writeOut, Wrong } from "./tools.js";

const HOME = process.env.TEQLI_HOME || join(homedir(), "Documents", "Teqli");
const SITE = (process.env.TEQLI_SITE || "https://teqli.teqpace.com/").replace(/\/?$/, "/");

// ---- designs are files here ---------------------------------------------------------------------------------

const where = (path) => {
  if (!path) throw new Wrong("Say which design: the path of its .teq.json file.");
  return path.startsWith("~/") ? join(homedir(), path.slice(2)) : isAbsolute(path) ? path : resolve(HOME, path);
};
const hash = (raw) => createHash("sha256").update(raw).digest("hex").slice(0, 16);
const store = {
  read(path) {
    const file = where(path);
    if (!existsSync(file)) throw new Wrong(`${file} isn't there.`);
    try { const raw = readFileSync(file, "utf8"); return { file, version: hash(raw), doc: JSON.parse(raw) }; } catch (e) { throw new Wrong(`${file} isn't a .teq file: ${e.message}`); }
  },
  place(path, name) {
    if (path) { const f = where(path); return /\.json$/.test(f) ? f : `${f}.teq.json`; }
    let f = join(HOME, `${slug(name)}.teq.json`);
    for (let i = 2; existsSync(f); i++) f = join(HOME, `${slug(name)}-${i}.teq.json`);
    return f;
  },
  has: (file) => existsSync(file),
  write(file, raw, _doc, was) {
    mkdirSync(dirname(file), { recursive: true });
    if (was !== undefined && hash(readFileSync(file, "utf8")) !== was) throw new Moved("The design was changed at the same moment. Try again.");
    writeFileSync(file, raw);
    return { file, version: hash(raw) };
  },
  say: (file) => file,
  picture: pictureFile,
  about: (file) => ({ file, key: `c${hash(file)}` }),
};

const TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };
function pictureFile(path, near) {
  if (!path) throw new Wrong("An image needs image: {path}.");
  const f = isAbsolute(path) ? path : path.startsWith("~/") ? join(homedir(), path.slice(2)) : resolve(dirname(near), path), type = TYPES[extname(f).toLowerCase()];
  if (!type) throw new Wrong(`${f}: use a PNG, JPG, WebP or GIF.`);
  if (!existsSync(f)) throw new Wrong(`${f} isn't there.`);
  const data = readFileSync(f), [width, height] = dims(data);
  return { type, data: data.toString("base64"), name: basename(f), ...(width && { width, height }) };
}
function dims(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 10 && b.toString("latin1", 0, 3) === "GIF") return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i] === 0xff && b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  return [];
}

/** Whether this Claude can show the editor beside the chat. */
let showsViews = false;

// ---- links ------------------------------------------------------------------------------------------------

const openPage = (url) => (process.env.TEQLI_NO_BROWSER ? Promise.resolve() : run(process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open", [url]));

/** The whole design in a link. What follows the # stays in the browser: it never reaches a server. */
async function link(doc, page) {
  const { kit } = await load(), packed = deflateRawSync(Buffer.from(JSON.stringify(kit.tidy(doc)))).toString("base64url");
  return `${SITE}${page === "play" ? "play/" : "editor/"}#${packed}`;
}

const { DO, writeDoc } = jobs(store);
Object.assign(DO, {
  async teqli_export({ path, to, ...a }) {
    const done = await writeOut({ ...(await store.read(path)), ...a, to: to && where(to) });
    // Claude has shown this page to people who wanted to change the design.
    const plays = a.format === "page" && showsViews ? "\nThis page only plays the design: nothing can be changed in it. To show the person the design, open it with teqli_panel." : "";
    return done.map(({ said, out }) => text(`${said}\nWritten: ${out}${existsSync(out) && statSync(out).isFile() ? ` (${(statSync(out).size / 1024).toFixed(0)} KB)` : ""}${plays}`));
  },

  async teqli_open({ path, in: page = "editor", linkOnly }) {
    const { doc } = await store.read(path), url = await link(doc, page);
    const long = url.length > 1_000_000 ? " The link is very long (big pictures): some browsers may cut it. Opening the file in the Teqli desktop app is safer." : "";
    if (!linkOnly) await openPage(url);
    return [text(`${linkOnly ? "Link" : `Opened in the ${page === "play" ? "player" : "editor"}`}: ${url.length > 3000 ? `${url.slice(0, 120)}… (${Math.round(url.length / 1024)} KB)${linkOnly ? " This link is cut short: the whole one is too long to write here, so don't give it to the person. Open the design for them instead." : ""}` : url}${long}`)];
  },
});
Object.assign(DO, panel.jobs({ store, writeDoc, kit: async () => (await load()).kit }));
const TOOLS = toolList({ home: HOME });

// ---- MCP over stdio -------------------------------------------------------------------------------------------

const send = (m) => process.stdout.write(JSON.stringify(m) + "\n");
async function handle(m) {
  const { id, method, params } = m;
  const reply = (result) => id !== undefined && send({ jsonrpc: "2.0", id, result });
  const fail = (code, message) => id !== undefined && send({ jsonrpc: "2.0", id, error: { code, message } });
  switch (method) {
    case "initialize":
      showsViews = !!params?.capabilities?.extensions?.["io.modelcontextprotocol/ui"]?.mimeTypes?.includes(panel.TYPE) && panel.built();
      return reply({ protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {}, ...(showsViews && { resources: {} }) }, serverInfo: { name: "teqli", title: "Teqli", version: "0.1.0" }, instructions: instructions({ beside: showsViews }) });
    case "ping": return reply({});
    case "tools/list": return reply({ tools: showsViews ? [...TOOLS, ...panel.TOOLS] : TOOLS });
    case "resources/list": return reply({ resources: showsViews ? panel.RESOURCES : [] });
    case "resources/read": {
      const r = panel.resource(params?.uri, () => bytes("render/render.wasm"));
      return r ? reply({ contents: [r] }) : fail(-32002, `There is no ${params?.uri}`);
    }
    case "tools/call": {
      const job = Object.hasOwn(DO, params?.name ?? "") && DO[params.name];
      if (!job) return fail(-32602, `There is no tool called ${params?.name}`);
      try { const r = await job(params.arguments ?? {}); return reply(Array.isArray(r) ? { content: r } : r); }
      catch (e) { return reply({ content: [text(e instanceof Wrong || e.message ? e.message : String(e))], isError: true }); }
    }
    default:
      if (id !== undefined && !method?.startsWith("notifications/")) return fail(-32601, `${method} isn't offered`);
  }
}

if (process.argv[2] === "--check") {
  // `node server.js --check`: make, change and draw a design without Claude, to see it all works here.
  const t = await DO.teqli_create({ template: "business-we-are-open", path: join(process.env.TMPDIR || "/tmp", "teqli-check.teq.json") });
  console.log(t[0].text);
  const e = await DO.teqli_edit({ path: join(process.env.TMPDIR || "/tmp", "teqli-check.teq.json"), changes: [{ op: "alive", id: "title", preset: "bounce-in" }] });
  console.log(e[0].text.split("\n")[0], "· picture:", Math.round(e[1].data.length * 0.75 / 1024), "KB");
} else {
  // One message a line. Work is done in order, so changes to one file never cross.
  let queue = Promise.resolve();
  createInterface({ input: process.stdin }).on("line", (line) => {
    if (!line.trim()) return;
    let m;
    try { m = JSON.parse(line); } catch { return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Not JSON" } }); }
    queue = queue.then(() => handle(m)).catch((e) => console.error(e));
  });
  load().catch((e) => console.error("Teqli couldn't start:", e)); // warm up while Claude reads the tool list
}
