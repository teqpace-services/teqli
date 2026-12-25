// Pictures and fonts that go inside a document.
import { cutOut } from "./cutout";
import type { Asset, Font } from "./model";

const bytesToBase64 = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
const LONGEST = 2048, HEAVY = 1_500_000;

/** A picture ready to embed. Very large ones are made smaller first. */
export async function readImage(file: Blob, name = ""): Promise<Asset & { width: number; height: number }> {
  const kind = /^image\/(png|jpeg|webp|gif)$/.test(file.type);
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error("That picture couldn't be read. Use a PNG, JPG, WebP, GIF or SVG."); }
  const { width, height } = bitmap, k = Math.min(1, LONGEST / Math.max(width, height));
  if (kind && k === 1 && file.size <= HEAVY) {
    bitmap.close();
    return { type: file.type, data: bytesToBase64(new Uint8Array(await file.arrayBuffer())), name, width, height };
  }
  const c = document.createElement("canvas");
  c.width = Math.round(width * k); c.height = Math.round(height * k);
  c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  // Safari has no WebP encoder and hands back a PNG instead, so use the type it really is.
  const out = await new Promise<Blob | null>((done) => c.toBlob(done, "image/webp", 0.9));
  if (!out) throw new Error("That picture is too large.");
  return { type: out.type, data: bytesToBase64(new Uint8Array(await out.arrayBuffer())), name, width: c.width, height: c.height };
}

/** An SVG string as a PNG, `size` pixels across. */
export async function pictureOf(svg: string, size: number): Promise<Asset> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d")!.drawImage(img, 0, 0, size, size);
  return { type: "image/png", data: c.toDataURL("image/png").split(",")[1], width: size, height: size };
}

/** Name and weight from a TrueType or OpenType file's own tables. */
export async function readFont(file: File): Promise<Font> {
  const bytes = new Uint8Array(await file.arrayBuffer()), v = new DataView(bytes.buffer);
  const magic = bytes.length > 12 ? v.getUint32(0) : 0;
  if (magic !== 0x00010000 && magic !== 0x4f54544f && magic !== 0x74727565) throw new Error("Use a .ttf or .otf font file. Web fonts (.woff) don't work in phone apps.");
  const table = (tag: string) => {
    for (let i = 0; i < v.getUint16(4); i++) {
      const at = 12 + i * 16;
      if (String.fromCharCode(...bytes.subarray(at, at + 4)) === tag) return v.getUint32(at + 8);
    }
    return 0;
  };
  let family = "", weight = 400;
  const os2 = table("OS/2"), names = table("name");
  if (os2) weight = v.getUint16(os2 + 4) || 400;
  if (names) {
    const text = names + v.getUint16(names + 4);
    for (const want of [16, 1]) for (let i = 0; i < v.getUint16(names + 2) && !family; i++) {
      const at = names + 6 + i * 12;
      if (v.getUint16(at) !== 3 || v.getUint16(at + 6) !== want) continue;
      const from = text + v.getUint16(at + 10), size = v.getUint16(at + 8);
      for (let j = 0; j < size; j += 2) family += String.fromCharCode(v.getUint16(from + j));
    }
  }
  family = (family || file.name.replace(/\.\w+$/, "")).replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 80) || "My font";
  return { family, weight, type: magic === 0x4f54544f ? "font/otf" : "font/ttf", data: bytesToBase64(bytes) };
}

/** A picture to work on, dot by dot. */
export async function loadPicture(a: Asset): Promise<{ canvas: HTMLCanvasElement; name: string }> {
  const img = new Image();
  img.src = `data:${a.type};base64,${a.data}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth || a.width || 1; c.height = img.naturalHeight || a.height || 1;
  c.getContext("2d", { willReadFrequently: true })!.drawImage(img, 0, 0, c.width, c.height);
  return { canvas: c, name: a.name ?? "" };
}
/** And back, with what is see-through kept so. */
export function pictureFrom(c: HTMLCanvasElement, name?: string): Asset {
  let url = c.toDataURL("image/webp", 0.92);
  if (!url.startsWith("data:image/webp")) url = c.toDataURL("image/png"); // Safari
  return { type: url.slice(5, url.indexOf(";")), data: url.split(",")[1], name, width: c.width, height: c.height };
}

/** A picture with its plain background made see-through. */
export async function withoutBackground(a: Asset, reach: number): Promise<{ asset: Asset; part: number }> {
  const { canvas: c } = await loadPicture(a), pen = c.getContext("2d", { willReadFrequently: true })!;
  const pixels = pen.getImageData(0, 0, c.width, c.height), part = cutOut(pixels.data, c.width, c.height, reach);
  pen.putImageData(pixels, 0, 0);
  return { asset: pictureFrom(c, a.name), part };
}
