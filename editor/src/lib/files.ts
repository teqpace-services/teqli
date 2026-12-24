import INTER_400 from "../../../bindings/render/fonts/Inter-400.ttf?url";
import INTER_500 from "../../../bindings/render/fonts/Inter-500.ttf?url";
import INTER_600 from "../../../bindings/render/fonts/Inter-600.ttf?url";
import INTER_700 from "../../../bindings/render/fonts/Inter-700.ttf?url";
import INTER_900 from "../../../bindings/render/fonts/Inter-900.ttf?url";
import type { Renderer } from "../../../bindings/render/render.js";
import WASM from "../../../bindings/render/render.wasm?url";
import { documentSvg } from "../../../bindings/web/player.js";
import { claude, give } from "./claude";
import { clone, type Doc } from "./model";

const slug = (doc: Doc) =>
  (doc.name ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "design";

type Invoke = <T>(command: string, args?: unknown, options?: { headers: Record<string, string> }) => Promise<T>;
/** Set when running as the desktop app. Its commands are in desktop/src-tauri/src/main.rs. */
export const desktop: Invoke | null = (globalThis as any).__TAURI__?.core.invoke ?? null;
let path = ""; // the file being worked on, in the desktop app
/** Set once a file has really opened, so saving never goes over one that didn't. */
export const workingOn = (file: string) => { path = file; };

async function download(name: string, blob: Blob, to = ""): Promise<string | null> {
  if (desktop) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return desktop<string | null>("save_file", bytes, { headers: { name: encodeURIComponent(name), path: encodeURIComponent(to) } });
  }
  if (claude) return give(name, blob);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return name;
}

/** The document without pictures nothing uses any more. */
export function tidy(doc: Doc): Doc {
  const out = clone(doc), used = new Set([out, ...(out.screens ?? [])].flatMap((p) => (p.nodes ?? []).map((n) => n.look.image)));
  for (const id of Object.keys(out.assets ?? {})) if (!used.has(id)) delete out.assets![id];
  if (!Object.keys(out.assets ?? {}).length) delete out.assets;
  if (!out.fonts?.length) delete out.fonts;
  for (const p of [out, ...(out.screens ?? [])]) if (!p.timelines?.length) delete p.timelines;
  return out;
}

const asFile = (doc: Doc) => new Blob([JSON.stringify(tidy(doc), null, 2) + "\n"], { type: "application/json" });
/** In the desktop app, saving again goes to the same file. Returns where it went, or null if cancelled. */
export async function saveTeq(doc: Doc, as = false) {
  const to = await download(`${slug(doc)}.teq.json`, asFile(doc), as ? "" : path);
  if (to) path = to;
  return to;
}
export const exportTeq = (doc: Doc) => download(`${slug(doc)}.teq.json`, asFile(doc));

export const saveSvg = (doc: Doc) =>
  download(`${slug(doc)}.svg`, new Blob([documentSvg(doc)], { type: "image/svg+xml" }));

export async function pictureBlob(doc: Doc, type: "png" | "jpg", scale = 2): Promise<Blob> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(documentSvg(doc))}`;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(doc.board.width * scale);
  canvas.height = Math.round(doc.board.height * scale);
  const pen = canvas.getContext("2d")!;
  if (type === "jpg") { pen.fillStyle = "#FFFFFF"; pen.fillRect(0, 0, canvas.width, canvas.height); } // JPG can't be see-through
  pen.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type === "png" ? "image/png" : "image/jpeg", 0.92));
  if (!blob) throw new Error("This board is too large to save as a picture.");
  return blob;
}
export const savePicture = async (doc: Doc, type: "png" | "jpg", scale = 2) => download(`${slug(doc)}@${scale}x.${type}`, await pictureBlob(doc, type, scale));

/** The exporter and its fonts are 2 MB, so they load the first time a PDF is made. */
let renderer: Promise<Renderer> | null = null;
export async function theRenderer(doc: Doc): Promise<Renderer> {
  renderer ??= (async () => {
    const [{ createRenderer }, wasm, ...fonts] = await Promise.all([import("../../../bindings/render/render.js"), ...[WASM, INTER_400, INTER_500, INTER_600, INTER_700, INTER_900].map(async (u) => {
      const r = await fetch(u);
      if (!r.ok) throw new Error("The PDF maker couldn't be loaded. Check your connection.");
      return new Uint8Array(await r.arrayBuffer());
    })]);
    return createRenderer(wasm, fonts);
  })();
  renderer.catch(() => (renderer = null));
  const { documentFonts } = await import("../../../bindings/render/render.js"), r = await renderer;
  documentFonts(doc).forEach((f) => r.addFont(f));
  return r;
}
export async function savePdf(doc: Doc) {
  const r = await theRenderer(doc);
  await download(`${slug(doc)}.pdf`, new Blob([r.render(documentSvg(doc), "pdf") as BlobPart], { type: "application/pdf" }));
}

export const fileName = (doc: Doc) => `${slug(doc)}.teq.json`;
export const playerUrl = () => String(new URL("../bindings/web/player.js", location.href.startsWith("https:") ? location.href : "https://teqli.teqpace.com/editor/"));
export const keepFile = (doc: Doc, kind: string, blob: Blob) => download(`${slug(doc)}.${kind}`, blob);
/** Saves anything under a name of its own, such as a style's tokens file. */
export const saveAs = (name: string, blob: Blob) => download(name, blob);

export function pickFiles(accept: string, many = false): Promise<File[]> {
  return new Promise((done) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = many;
    input.onchange = () => done([...(input.files ?? [])]);
    input.oncancel = () => done([]);
    input.click();
  });
}
export async function openFile(): Promise<{ path: string; text: string } | null> {
  if (!desktop) {
    const [f] = await pickFiles(".json,.teq,application/json");
    return f ? { path: "", text: await f.text() } : null;
  }
  return desktop("open_teq");
}
