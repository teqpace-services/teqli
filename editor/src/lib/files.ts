import INTER_400 from "../../../bindings/render/fonts/Inter-400.ttf?url";
import INTER_500 from "../../../bindings/render/fonts/Inter-500.ttf?url";
import INTER_600 from "../../../bindings/render/fonts/Inter-600.ttf?url";
import INTER_700 from "../../../bindings/render/fonts/Inter-700.ttf?url";
import INTER_900 from "../../../bindings/render/fonts/Inter-900.ttf?url";
import type { Renderer } from "../../../bindings/render/render.js";
import WASM from "../../../bindings/render/render.wasm?url";
import { documentSvg } from "../../../bindings/web/player.js";
import { clone, type Doc } from "./model";

const slug = (doc: Doc) =>
  (doc.name ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "design";

function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** The document without pictures nothing uses any more. */
export function tidy(doc: Doc): Doc {
  const out = clone(doc), used = new Set(out.nodes?.map((n) => n.look.image));
  for (const id of Object.keys(out.assets ?? {})) if (!used.has(id)) delete out.assets![id];
  if (!Object.keys(out.assets ?? {}).length) delete out.assets;
  if (!out.fonts?.length) delete out.fonts;
  if (!out.timelines?.length) delete out.timelines;
  return out;
}

export const saveTeq = (doc: Doc) =>
  download(`${slug(doc)}.teq.json`, new Blob([JSON.stringify(tidy(doc), null, 2) + "\n"], { type: "application/json" }));

export const saveSvg = (doc: Doc) =>
  download(`${slug(doc)}.svg`, new Blob([documentSvg(doc)], { type: "image/svg+xml" }));

export async function savePicture(doc: Doc, type: "png" | "jpg", scale = 2) {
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
  download(`${slug(doc)}@${scale}x.${type}`, blob);
}

/** The exporter and its fonts are 2 MB, so they load the first time a PDF is made. */
let renderer: Promise<Renderer> | null = null;
export async function savePdf(doc: Doc) {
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
  download(`${slug(doc)}.pdf`, new Blob([r.render(documentSvg(doc), "pdf") as BlobPart], { type: "application/pdf" }));
}

export function embedCode(doc: Doc) {
  const player = new URL("../bindings/web/player.js", location.href.startsWith("https:") ? location.href : "https://teqli.teqpace.com/editor/");
  return `<script type="module" src="${player}"></script>
<teqli-player src="${slug(doc)}.teq.json" style="max-width: ${doc.board.width}px"></teqli-player>`;
}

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
export const openFile = async () => (await pickFiles(".json,.teq,application/json"))[0]?.text() ?? null;
