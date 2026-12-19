// Just enough of the ZIP format to put files in one, as they are. MIT OR Apache-2.0.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

export function zip(files) {
  const parts = [], list = [];
  let at = 0;
  for (const { name, bytes } of files) {
    const n = new TextEncoder().encode(name), sum = crc(bytes);
    const head = (local) => {
      const b = new Uint8Array((local ? 30 : 46) + n.length), v = new DataView(b.buffer), o = local ? 4 : 6;
      v.setUint32(0, local ? 0x04034b50 : 0x02014b50, true);
      if (!local) v.setUint16(4, 20, true);
      v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); // names are UTF-8
      v.setUint16(o + 8, 0x21, true); // 1 January 1980: the same files always make the same zip
      v.setUint32(o + 10, sum, true); v.setUint32(o + 14, bytes.length, true); v.setUint32(o + 18, bytes.length, true);
      v.setUint16(o + 22, n.length, true);
      if (!local) v.setUint32(42, at, true);
      b.set(n, b.length - n.length);
      return b;
    };
    list.push(head(false));
    const h = head(true);
    parts.push(h, bytes);
    at += h.length + bytes.length;
  }
  const end = new Uint8Array(22), v = new DataView(end.buffer), size = list.reduce((s, b) => s + b.length, 0);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true);
  v.setUint32(12, size, true); v.setUint32(16, at, true);
  const out = new Uint8Array(at + size + 22);
  let p = 0;
  for (const b of [...parts, ...list, end]) { out.set(b, p); p += b.length; }
  return out;
}
