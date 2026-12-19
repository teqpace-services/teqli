// Reads ZIP files whose contents are stored or deflated. bindings/render/zip.js writes them.

const MOST = 200_000_000;
export async function unzip(data: Uint8Array): Promise<Map<string, Uint8Array>> {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength), out = new Map<string, Uint8Array>();
  let end = data.length - 22, total = 0;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("That file is damaged.");
  let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), name = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = data.subarray(start, start + size);
    const key = new TextDecoder().decode(data.subarray(p + 46, p + 46 + name));
    if ((total += v.getUint32(p + 24, true)) > MOST) throw new Error("That file is too large.");
    if (how === 0) out.set(key, raw);
    else if (how === 8) out.set(key, new Uint8Array(await new Response(new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()));
    p += 46 + name + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
