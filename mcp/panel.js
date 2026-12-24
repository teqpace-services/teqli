// The Teqli editor beside the chat (MCP Apps). The page is editor.html, made by `pnpm build:chat` in editor/. It and
// Claude change the same file: the page asks for it with teqli_panel_read and puts changes in it with teqli_panel_save.
import { existsSync, readFileSync } from "node:fs";
import { Moved } from "./tools.js";

const PAGE = new URL("editor.html", import.meta.url), URI = "ui://teqli/editor.html", RENDER = "ui://teqli/render.wasm";
export const TYPE = "text/html;profile=mcp-app";
/** Without the page, designs open in the browser as before. */
export const built = () => existsSync(PAGE);

const PART = 90_000; // characters in one answer: Claude may drop a longer one
const forPage = { ui: { visibility: ["app"] } };
export const TOOLS = [
  {
    name: "teqli_panel",
    title: "Open beside the chat",
    description: "Open a design in the full Teqli editor beside this chat, where the person can change it by hand: move things, type words, pick colours, play it. Use it once a design is ready to see, and when they ask to open, edit or see one. It stays open and shows what teqli_edit changes within seconds, so don't open it again after each change. The person's own changes go in the same design: read it with teqli_read before changing it again.",
    inputSchema: { type: "object", required: ["path"], properties: { path: { type: "string", description: "The design: its .teq.json file, or its link when designs are in Google Drive." } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: URI } },
  },
  { name: "teqli_panel_read", title: "Editor: read", description: "For the editor beside the chat: a part of the design's file.", inputSchema: { type: "object", required: ["path"], properties: { path: { type: "string" }, part: { type: "integer" } } }, annotations: { readOnlyHint: true }, _meta: forPage },
  { name: "teqli_panel_save", title: "Editor: save", description: "For the editor beside the chat: puts what the person changed in the design's file.", inputSchema: { type: "object", required: ["path", "base", "id", "part", "parts", "text"], properties: { path: { type: "string" }, base: { type: "string" }, id: { type: "string" }, part: { type: "integer" }, parts: { type: "integer" }, text: { type: "string" } } }, annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false }, _meta: forPage },
];
export const RESOURCES = [{ uri: URI, name: "Teqli editor", mimeType: TYPE }];
export function resource(uri, renderWasm) {
  if (uri === URI && built()) return { uri, mimeType: TYPE, text: readFileSync(PAGE, "utf8"), _meta: { ui: { prefersBorder: true, permissions: { clipboardWrite: {} }, availableDisplayModes: ["inline", "fullscreen"], preferredDisplayMode: "fullscreen" } } };
  if (uri === RENDER) return { uri, mimeType: "application/wasm", blob: Buffer.from(renderWasm()).toString("base64") };
  return null;
}

/** The page asks in parts, and saves in parts. Shared by both connectors: `store` is as in tools.js. */
export const inParts = (doc, version, part) => { const text = JSON.stringify(doc); return { version, parts: Math.ceil(text.length / PART), text: text.slice(part * PART, (part + 1) * PART) }; };
export const json = (v) => [{ type: "text", text: JSON.stringify(v) }];
export const opened = (about, name) => ({ content: [{ type: "text", text: `${name || "The design"} is open in the Teqli editor beside the chat. ${about.link ?? about.file}` }], structuredContent: about });
/** Puts the parts of a change together again. Gives nothing until the last one is here. */
export function gather(most = 20_000_000) {
  const coming = new Map();
  return (key, part, parts, text) => {
    const got = part ? coming.get(key) : { texts: [], size: 0 };
    if (!got || got.texts.length !== part) throw new Error("A part of the change went missing. It will be sent again.");
    got.texts.push(text); got.size += text.length; got.at = Date.now();
    coming.delete(key);
    for (const [k, g] of coming) if (g.at < got.at - 120_000) coming.delete(k); // never finished
    if (got.size > most) throw new Error("That change is too big. Use smaller pictures.");
    if (part + 1 < parts) { coming.set(key, got); return null; }
    return got.texts.join("");
  };
}
/** Puts a change in the design. No version comes back when somebody else was first: the page takes that in, then tries again. */
export async function change({ store, writeDoc, kit }, { path, base, patch }) {
  const { toCells, patched, docFrom } = await kit(), { file, doc, version } = await store.read(path);
  if (version !== base) return {};
  const next = docFrom(patched(toCells(doc), new Map(JSON.parse(patch))));
  if (!next) throw new Error("There would be no screen left in the design.");
  try { const r = await writeDoc(file, next, version); return r.joined ? {} : { version: r.version }; } catch (e) { if (e instanceof Moved) return {}; throw e; }
}
export function jobs(o) {
  const parts = gather();
  return {
    async teqli_panel({ path }) { const { file, doc } = await o.store.read(path); return opened(o.store.about(file), doc.name); },
    async teqli_panel_read({ path, part = 0 }) { const { doc, version } = await o.store.read(path); return json(part < 0 ? { version } : inParts(doc, version, part)); },
    async teqli_panel_save({ path, base, id, part, parts: all, text }) { const patch = parts(id, part, all, text); return json(patch === null ? {} : await change(o, { path, base, patch })); },
  };
}
