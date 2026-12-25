// Saving and copying pictures of what is picked, of one screen, or of many things at once.
import { zip } from "../../../bindings/render/zip.js";
import { atRest, documentSvg } from "../../../bindings/web/player.js";
import { saveAs, theRenderer } from "./files";
import { boxOf, clone, type Doc, type Out, type OutKind, type Rect, type TeqNode, withParts } from "./model";

export const KINDS: [OutKind, string][] = [["png", "PNG"], ["jpg", "JPG"], ["webp", "WebP"], ["svg", "SVG"], ["pdf", "PDF"]];
export const TIMES = [0.5, 1, 1.5, 2, 3, 4];
const TYPE: Record<OutKind, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml", pdf: "application/pdf" };
/** Browsers give up, or give back an empty picture, past this many dots. */
const MOST = 16_000;
const DOTS = 120_000_000;

export const isPicture = (kind: OutKind) => kind === "png" || kind === "jpg" || kind === "webp";
/** The next one to add: bigger than those there are, with the usual ending. */
export function another(have: Out[] = []): Out {
  const used = have.map((o) => (typeof o.size === "number" ? o.size : 0)), size = [1, 2, 3, 4, 1.5, 0.5].find((v) => !used.includes(v)) ?? 1;
  return { kind: have.at(-1)?.kind ?? "png", size, ...(size !== 1 && { end: `@${size}x` }) };
}
export function timesOf(o: Out, box: { width: number; height: number }): number {
  const s = o.size ?? 1;
  return typeof s === "number" ? s : "width" in s ? s.width / box.width : s.height / box.height;
}

/** How far a layer reaches, with its outline, shadow and blur, however it is turned. */
export function reach(n: TeqNode): Rect {
  const k = n.look, line = k.stroke && k.stroke !== "none" ? (k.strokeWidth ?? 0) / 2 : 0, ink = (k.textStrokeWidth ?? 0) / 2, more = Math.max(line, ink) + (k.blur ?? 0) * 3;
  const turned = boxOf(n), out = { left: turned.x - more, top: turned.y - more, right: turned.x + turned.width + more, bottom: turned.y + turned.height + more };
  const s = k.shadow;
  if (s) {
    const soft = more + s.blur * 1.5;
    out.left = Math.min(out.left, turned.x + s.x - soft); out.top = Math.min(out.top, turned.y + s.y - soft);
    out.right = Math.max(out.right, turned.x + turned.width + s.x + soft); out.bottom = Math.max(out.bottom, turned.y + turned.height + s.y + soft);
  }
  return { x: out.left, y: out.top, width: out.right - out.left, height: out.bottom - out.top };
}

/** Only these layers, with nothing behind them, on a board as big as they are. */
export function only(doc: Doc, ids: string[]): Doc {
  const out = clone(doc), keep = withParts(out, ids), has = new Set(keep.map((n) => n.id));
  // What cuts a layer comes along, though it isn't drawn.
  for (const n of keep) if (n.mask && !has.has(n.mask)) { const m = out.nodes?.find((x) => x.id === n.mask); if (m) has.add(m.id); }
  out.nodes = (out.nodes ?? []).filter((n) => has.has(n.id));
  const byId = new Map(out.nodes.map((n) => [n.id, n])), masks = new Set(out.nodes.map((n) => n.mask).filter(Boolean));
  for (const n of out.nodes) if (n.rig && !has.has(n.rig.parent)) delete n.rig;
  /** Cut off by the frame it is in, or not to be seen. */
  const unseen = (n: TeqNode) => {
    if (masks.has(n.id) || (n.part ? atRest(n, doc.inputs)?.opacity : n.look.opacity) === 0) return true;
    for (let p = n.rig && byId.get(n.rig.parent), i = 0; p && i < 100; p = p.rig && byId.get(p.rig.parent), i++) if (p.clip || p.look.opacity === 0) return true;
    return false;
  };
  const boxes = out.nodes.filter((n) => n.type !== "group" && !unseen(n)).map(reach);
  if (!boxes.length) throw new Error("There is nothing to see in that layer.");
  const x = Math.floor(Math.min(...boxes.map((b) => b.x)) + 0.01), y = Math.floor(Math.min(...boxes.map((b) => b.y)) + 0.01);
  const width = Math.ceil(Math.max(...boxes.map((b) => b.x + b.width)) - 0.01) - x, height = Math.ceil(Math.max(...boxes.map((b) => b.y + b.height)) - 0.01) - y;
  for (const n of out.nodes) { n.look.x -= x; n.look.y -= y; }
  const { background: _, tokens: __, print: ___, scroll: ____, ...board } = out.board;
  out.board = { ...board, width: Math.max(1, width), height: Math.max(1, height) };
  return out;
}
/** The screen without its background. */
export const clear = (doc: Doc): Doc => { const { background: _, tokens: __, ...board } = doc.board; return { ...doc, board }; };

export async function picture(doc: Doc, o: Out, quality = 0.92): Promise<Blob> {
  if (o.kind === "svg") return new Blob([documentSvg(doc)], { type: TYPE.svg });
  if (o.kind === "pdf") return new Blob([(await theRenderer(doc)).render(documentSvg(doc), "pdf") as BlobPart], { type: TYPE.pdf });
  const by = timesOf(o, doc.board), width = Math.max(1, Math.round(doc.board.width * by)), height = Math.max(1, Math.round(doc.board.height * by));
  if (!Number.isFinite(by) || width > MOST || height > MOST || width * height > DOTS) throw new Error(`${width.toLocaleString()} × ${height.toLocaleString()} is too large for a picture. Choose a smaller size.`);
  // Drawn at the size it is saved at, so it stays sharp however big.
  const svg = documentSvg(doc).replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, `<svg$1 width="${width}" height="${height}"`), img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement("canvas"), pen = canvas.getContext("2d")!;
  canvas.width = width; canvas.height = height;
  if (o.kind === "jpg") { pen.fillStyle = "#FFFFFF"; pen.fillRect(0, 0, width, height); }
  pen.drawImage(img, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, TYPE[o.kind], quality));
  if (!blob) throw new Error("That is too large to save as a picture.");
  if (blob.type !== TYPE[o.kind]) throw new Error("This browser can't make WebP pictures. Choose PNG, or use Chrome, Edge or Firefox.");
  return blob;
}

/** A name safe for a file. A "/" in a layer's name makes a folder. */
export const nameOf = (name: string) => name.split("/").map((p) => p.trim().normalize("NFC").replace(/[\\:*?"<>|\u0000-\u001f]+/g, "-").replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 80)).filter(Boolean).join("/") || "design";
export interface Piece { name: string; doc: Doc; out: Out }
/** Files in one zip, or by itself when there is one. The same name twice gets a number. */
export async function savePieces(pieces: Piece[], zipName: string, quality?: number, step?: (done: number) => void): Promise<number> {
  const files: { name: string; blob: Blob }[] = [], taken = new Set<string>();
  for (const [i, p] of pieces.entries()) {
    step?.(i / pieces.length);
    const whole = nameOf(p.name) + (p.out.end ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-");
    let name = `${whole}.${p.out.kind}`;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${whole} ${n}.${p.out.kind}`;
    taken.add(name.toLowerCase());
    files.push({ name, blob: await picture(p.doc, p.out, quality) });
  }
  if (files.length === 1) await saveAs(files[0].name.split("/").at(-1)!, files[0].blob);
  else if (files.length) await saveAs(`${nameOf(zipName).replaceAll("/", "-")}.zip`, new Blob([zip(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.blob.arrayBuffer()) })))) as BlobPart], { type: "application/zip" }));
  return files.length;
}
/** Every screen as a page of one PDF. */
export async function saveBook(docs: Doc[], name: string) {
  let r = await theRenderer(docs[0]);
  for (const d of docs.slice(1)) r = await theRenderer(d);
  await saveAs(`${nameOf(name).replaceAll("/", "-")}.pdf`, new Blob([r.pages(docs.map((d) => documentSvg(d))) as BlobPart], { type: TYPE.pdf }));
}

/** Onto the computer's clipboard, to paste in a chat, a mail or a document. The picture is promised at the press, as Safari wants. */
export async function copyPicture(make: () => Promise<Blob>) {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) throw new Error("This browser can't copy pictures. Export it instead.");
  try { await navigator.clipboard.write([new ClipboardItem({ "image/png": make() })]); }
  catch (e) { throw (e as Error).name === "NotAllowedError" ? new Error("Your browser didn't allow copying. Export it instead.") : e; }
}
export async function copyWords(text: string) {
  try { await navigator.clipboard.writeText(text); } catch { throw new Error("Your browser didn't allow copying."); }
}
