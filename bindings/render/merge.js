// One design, many copies: each row of a table fills in the {{Names}} in its text and pictures.
// MIT OR Apache-2.0.

const num = (v, or = 0) => (Number.isFinite(+v) && v !== null ? +v : or);
const FIELD = /\{\{\s*([^{}]+?)\s*\}\}/g;

/** Reads a table saved from Excel or Google Sheets: commas, semicolons or tabs, with quotes. */
export function parseTable(text) {
  text = text.replace(/^\ufeff/, "");
  const first = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, "");
  const by = ["\t", ";", ","].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = "", quoted = false;
  const end = () => { row.push(cell.trim()); cell = ""; };
  const line = () => { end(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += c; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === by) end();
    else if (c === "\n") line();
    else if (c !== "\r") cell += c;
  }
  line();
  const columns = (rows.shift() ?? []).map((c, i) => c || `Column ${i + 1}`);
  if (!rows.length) throw new Error("That table has no rows under its headings.");
  return { columns, rows: rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? ""]))) };
}

/** The {{Names}} a design asks for: in its text, and in the names of its pictures. */
export function fieldsOf(doc) {
  const out = new Set();
  for (const n of doc.nodes ?? []) for (const s of [n.look.text, n.type === "image" ? n.name : ""]) for (const [, f] of String(s ?? "").matchAll(FIELD)) out.add(f);
  return [...out];
}

/**
 * A copy with one row filled in. `measure(text, look)` gives a width. Words that no longer fit the board are made
 * smaller, and wrapped ones are broken again. `picture(name)` gives an asset, or nothing to leave it as it is.
 */
export function fillIn(doc, row, { measure, picture } = {}) {
  const out = structuredClone(doc), by = new Map(Object.entries(row).map(([k, v]) => [k.trim().toLowerCase(), v]));
  const put = (s) => s.replace(FIELD, (all, f) => by.get(f.toLowerCase()) ?? all);
  for (const n of out.nodes ?? []) {
    const k = n.look;
    if (n.type === "image" && typeof n.name === "string") {
      const name = put(n.name), asset = name !== n.name && picture?.(name);
      if (asset) { out.assets = { ...out.assets, [`row-${n.id}`]: asset }; k.image = `row-${n.id}`; delete k.focus; delete k.imageZoom; }
    }
    if (typeof k.text !== "string") continue;
    const text = put(k.text);
    if (text === k.text) continue;
    k.text = text;
    if (measure) refit(n, out.board, measure); else delete k.lines;
  }
  return out;
}

function refit(n, board, measure) {
  const k = n.look, side = k.align ?? "center", size = num(k.fontSize, 16), left = num(k.x) - num(k.width) / 2, right = board.width - left - num(k.width);
  if (k.wrap || Array.isArray(k.lines)) {
    const was = k.lines?.length ?? 1, lines = [];
    for (const para of k.text.split("\n")) {
      let line = "";
      for (const word of para.split(/ +/)) {
        const next = line ? `${line} ${word}` : word;
        if (line && measure(next, k) > k.width + 0.01) { lines.push(line); line = word; } else line = next;
      }
      lines.push(line);
    }
    k.lines = lines;
    if (n.type === "text" && !num(k.rotation)) { const more = (lines.length - was) * size * num(k.lineHeight, 1.25); k.y = num(k.y) + more / 2; k.height = num(k.height) + more; }
    return;
  }
  delete k.lines;
  if (k.curve || k.textPath || num(k.rotation)) return;
  const wide = Math.max(...k.text.split("\n").map((l) => measure(l, k))), edge = board.width * 0.04;
  const room = n.type !== "text" ? k.width * 0.92
    : side === "left" ? board.width - left - Math.max(edge, Math.min(left, board.width * 0.1))
    : side === "right" ? board.width - right - Math.max(edge, Math.min(right, board.width * 0.1))
    : 2 * (Math.min(k.x, board.width - k.x) - edge);
  const s = room > 0 && wide > room ? room / wide : 1;
  if (s < 1) { k.fontSize = +(size * s).toFixed(2); if (k.letterSpacing) k.letterSpacing *= s; }
  if (n.type !== "text") return;
  const width = Math.max(1, wide * s);
  if (side === "left") k.x = left + width / 2; else if (side === "right") k.x = board.width - right - width / 2;
  k.width = +width.toFixed(2);
}

/** File names for the copies: the first column that tells them apart, or numbers. */
export function nameRows({ columns, rows }) {
  const clean = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "-").replace(/^[-.]+|-+$/g, "").slice(0, 60);
  const tell = columns.find((c) => { const all = rows.map((r) => clean(r[c])); return all.every(Boolean) && new Set(all.map((s) => s.toLowerCase())).size === all.length; });
  const digits = String(rows.length).length;
  return rows.map((r, i) => (tell ? clean(r[tell]) : String(i + 1).padStart(digits, "0")));
}

/** How wide text is in some TrueType fonts, for when there's no browser to ask. `fonts` is [{ family, weight, bytes }]. */
export function fontMeasure(fonts) {
  const faces = fonts.map((f) => ({ ...f, read: widths(f.bytes) }));
  return (text, look) => {
    const own = faces.filter((f) => f.family === look.font), list = own.length ? own : faces.filter((f) => f.family === "Inter"), w = num(look.fontWeight, 400);
    const f = list.reduce((a, b) => (Math.abs(b.weight - w) < Math.abs(a.weight - w) ? b : a));
    return [...text].reduce((sum, c) => sum + f.read(c.codePointAt(0)) * num(look.fontSize, 16) + num(look.letterSpacing), 0);
  };
}

function widths(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), at = {};
  for (let i = 0; i < v.getUint16(4); i++) { const p = 12 + i * 16; at[String.fromCharCode(...bytes.subarray(p, p + 4))] = v.getUint32(p + 8); }
  const em = v.getUint16(at.head + 18), many = v.getUint16(at.hhea + 34), cache = new Map();
  const tables = Array.from({ length: v.getUint16(at.cmap + 2) }, (_, i) => at.cmap + v.getUint32(at.cmap + 4 + i * 8 + 4));
  const full = tables.find((t) => v.getUint16(t) === 12), basic = tables.find((t) => v.getUint16(t) === 4);
  const glyph = (c) => {
    if (full) {
      for (let i = 0, n = v.getUint32(full + 12); i < n; i++) { const g = full + 16 + i * 12, a = v.getUint32(g); if (c >= a && c <= v.getUint32(g + 4)) return v.getUint32(g + 8) + c - a; }
      return 0;
    }
    if (!basic || c > 0xffff) return 0;
    const seg = v.getUint16(basic + 6) / 2, ends = basic + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, offs = deltas + seg * 2;
    for (let i = 0; i < seg; i++) if (c <= v.getUint16(ends + i * 2)) {
      const s = v.getUint16(starts + i * 2), o = v.getUint16(offs + i * 2), d = v.getUint16(deltas + i * 2);
      if (c < s) return 0;
      const g = o ? v.getUint16(offs + i * 2 + o + (c - s) * 2) : c;
      return g || !o ? (g + d) & 0xffff : 0;
    }
    return 0;
  };
  return (c) => {
    if (!cache.has(c)) cache.set(c, v.getUint16(at.hmtx + Math.min(glyph(c), many - 1) * 4) / em);
    return cache.get(c);
  };
}
