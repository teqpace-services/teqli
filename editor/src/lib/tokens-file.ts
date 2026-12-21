// Design token files: the W3C Design Tokens format that Figma, Tokens Studio and Style Dictionary read and write.
// Names come in and go out as groups ("Palette/Primary/500" is palette → primary → 500). Dark values travel in
// `$extensions["com.teqli"].dark`, and a file with a Light and a Dark side is read as one style.
import type { Letters, Shadow, Token, TokenValue } from "./model";
import { resolved, type Sheet } from "./style";
import { uid } from "./model";

/** A name brought in, before it has an id. `to` names what it points to, in light and in dark. */
export interface Brought { name: string; type: Token["type"]; value: TokenValue; dark?: TokenValue; to?: string; toDark?: string }
export interface Reading { tokens: Brought[]; left: string[] }

const MS = (name: string) => /^movement\b|duration|time/i.test(name);
const clean = (s: string) => s.replace(/[{}.$]/g, "").trim();
const path = (name: string) => name.split("/").map(clean).filter(Boolean);
const key = (name: string) => path(name).join("/").toLowerCase().replace(/\s+/g, " ");

// ---- out -------------------------------------------------------------------------

function written(t: Token, v: TokenValue): unknown {
  if (t.type === "color") return String(v).toUpperCase();
  if (t.type === "number") return MS(t.name) ? `${v}ms` : `${v}px`;
  if (t.type === "words") {
    const w = v as Letters;
    return { ...(w.font && { fontFamily: w.font }), fontSize: `${w.fontSize}px`, fontWeight: w.fontWeight, lineHeight: w.lineHeight, ...(w.letterSpacing && { letterSpacing: `${w.letterSpacing}px` }) };
  }
  const s = v as Shadow;
  return { color: s.color, offsetX: `${s.x}px`, offsetY: `${s.y}px`, blur: `${s.blur}px`, spread: "0px" };
}
const TYPES: Record<Token["type"], (t: Token) => string> = { color: () => "color", number: (t) => (MS(t.name) ? "duration" : "dimension"), words: () => "typography", shadow: () => "shadow" };

/** The style as a tokens file. What points elsewhere stays pointing, as `{group.name}`. */
export function toTokensFile(tokens: Token[], name = "Teqli style"): Record<string, unknown> {
  const out: Record<string, unknown> = { $description: `${name}, from Teqli` }, by = new Map(tokens.map((t) => [t.id, t]));
  const ref = (id: string | undefined) => { const t = id ? by.get(id) : undefined; return t ? `{${path(t.name).join(".")}}` : undefined; };
  for (const t of tokens) {
    const parts = path(t.name);
    if (!parts.length) continue;
    let at = out;
    for (const p of parts.slice(0, -1)) at = (at[p] ??= {}) as Record<string, unknown>;
    const dark = ref(t.ofDark) ?? (t.dark !== undefined ? written(t, t.dark) : undefined);
    at[parts.at(-1)!] = { $type: TYPES[t.type](t), $value: ref(t.of) ?? written(t, t.value), ...(dark !== undefined && { $extensions: { "com.teqli": { dark } } }) };
  }
  return out;
}

// ---- in --------------------------------------------------------------------------

const hex2 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 255).toString(16).padStart(2, "0");
/** #RGB, #RRGGBB, #RRGGBBAA, rgb() and rgba(), or the colour objects of the 2025 format. */
export function readColor(v: unknown): string | null {
  if (v && typeof v === "object") {
    const o = v as { hex?: string; components?: number[]; alpha?: number; colorSpace?: string };
    if (typeof o.hex === "string") return readColor(o.alpha !== undefined && o.alpha < 1 ? o.hex.slice(0, 7) + hex2(o.alpha) : o.hex);
    if (Array.isArray(o.components) && o.components.length >= 3 && (!o.colorSpace || o.colorSpace === "srgb")) return `#${o.components.slice(0, 3).map(hex2).join("")}${o.alpha !== undefined && o.alpha < 1 ? hex2(o.alpha) : ""}`.toUpperCase();
    return null;
  }
  if (typeof v !== "string") return null;
  const s = v.trim();
  let m = s.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (m) { const h = m[1].length <= 4 ? [...m[1]].map((c) => c + c).join("") : m[1]; return `#${h.toUpperCase()}`.replace(/^(#[0-9A-F]{6})FF$/, "$1"); }
  m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i);
  if (m) { const a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : +m[4]; return `#${[m[1], m[2], m[3]].map((x) => hex2(+x / 255)).join("")}${a < 1 ? hex2(a) : ""}`.toUpperCase(); }
  return null;
}
/** Pixels from "16px", "1.5rem", 16, or { value, unit }. */
function readSize(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (v && typeof v === "object" && "value" in v) { const o = v as { value: number; unit?: string }; return readSize(`${o.value}${o.unit ?? "px"}`); }
  const m = typeof v === "string" ? v.trim().match(/^(-?[\d.]+)\s*(px|rem|em|pt|ms|s)?$/i) : null;
  if (!m) return null;
  const n = +m[1], unit = (m[2] ?? "px").toLowerCase();
  return +(unit === "rem" || unit === "em" ? n * 16 : unit === "pt" ? (n * 4) / 3 : unit === "s" ? n * 1000 : n).toFixed(3);
}
const WEIGHTS: Record<string, number> = { thin: 100, hairline: 100, extralight: 200, ultralight: 200, light: 300, regular: 400, normal: 400, book: 400, medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, black: 900, heavy: 900 };
const readWeight = (v: unknown) => (typeof v === "number" ? v : WEIGHTS[String(v).toLowerCase().replace(/[\s-]/g, "")] ?? (Number(v) || 400));
function readWords(v: unknown): Letters | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>, fontSize = readSize(o.fontSize);
  if (!fontSize) return null;
  const family = Array.isArray(o.fontFamily) ? o.fontFamily[0] : o.fontFamily;
  const lh = o.lineHeight, line = typeof lh === "number" ? lh : typeof lh === "string" && lh.trim().endsWith("%") ? parseFloat(lh) / 100 : (readSize(lh) ?? fontSize * 1.4) / fontSize;
  const ls = readSize(o.letterSpacing);
  return { ...(typeof family === "string" && family && { font: family }), fontSize, lineHeight: +line.toFixed(3), fontWeight: readWeight(o.fontWeight), ...(ls && { letterSpacing: ls }) };
}
function readShadow(v: unknown): Shadow | null {
  const o = (Array.isArray(v) ? v[0] : v) as Record<string, unknown> | undefined;
  if (!o || typeof o !== "object") return null;
  const color = readColor(o.color) ?? "#00000040";
  return { x: readSize(o.offsetX ?? o.x) ?? 0, y: readSize(o.offsetY ?? o.y) ?? 0, blur: Math.max(0, readSize(o.blur) ?? 0), color };
}
const KINDS: Record<string, Token["type"]> = {
  color: "color", dimension: "number", number: "number", duration: "number", spacing: "number", sizing: "number", borderRadius: "number", borderWidth: "number", fontSizes: "number", opacity: "number",
  typography: "words", shadow: "shadow", boxShadow: "shadow",
};
function readValue(type: Token["type"], v: unknown): TokenValue | null {
  if (type === "color") return readColor(v);
  if (type === "number") return readSize(v);
  if (type === "words") return readWords(v);
  return readShadow(v);
}
const isRef = (v: unknown): v is string => typeof v === "string" && /^\{[^{}]+\}$/.test(v.trim());
const refName = (v: string) => v.trim().slice(1, -1).split(".").join("/");

interface Leaf { name: string; type?: string; value: unknown; dark?: unknown }
/** Every token in a tokens file, with its group's type when it hasn't its own. */
function leaves(tree: unknown, at: string[] = [], type?: string, out: Leaf[] = []): Leaf[] {
  if (!tree || typeof tree !== "object" || Array.isArray(tree)) return out;
  const o = tree as Record<string, unknown>, here = typeof o.$type === "string" ? o.$type : typeof o.type === "string" && !("value" in o) ? o.type : type;
  if ("$value" in o || ("value" in o && typeof o.type === "string")) {
    const ext = (o.$extensions ?? {}) as Record<string, Record<string, unknown> | undefined>;
    const modes = ext["com.figma"]?.modes as Record<string, unknown> | undefined, darkMode = modes && Object.keys(modes).find((m) => /dark/i.test(m));
    out.push({ name: at.join("/"), type: here, value: "$value" in o ? o.$value : o.value, dark: ext["com.teqli"]?.dark ?? (darkMode ? modes![darkMode] : undefined) });
    return out;
  }
  for (const [k, v] of Object.entries(o)) if (!k.startsWith("$")) leaves(v, [...at, k], here, out);
  return out;
}

/** Reads a tokens file. What Teqli has no kind for yet is left out, and named in `left`. */
export function fromTokensFile(text: string): Reading {
  let tree: unknown;
  try { tree = JSON.parse(text); } catch { throw new Error("That isn't a tokens file: it isn't JSON."); }
  if (!tree || typeof tree !== "object") throw new Error("That isn't a tokens file.");
  // One file with a light side and a dark side, as Figma's modes come out.
  const sides = Object.keys(tree as object).filter((k) => !k.startsWith("$"));
  const light = sides.find((k) => /^light$/i.test(k)), dark = sides.find((k) => /^dark$/i.test(k));
  let all: Leaf[];
  if (light && dark && sides.length === 2) {
    const darks = new Map(leaves((tree as Record<string, unknown>)[dark]).map((l) => [key(l.name), l.value]));
    all = leaves((tree as Record<string, unknown>)[light]).map((l) => ({ ...l, dark: l.dark ?? darks.get(key(l.name)) }));
  } else all = leaves(tree);
  if (!all.length) throw new Error("No names were found in that file.");
  const raw = new Map(all.map((l) => [key(l.name), l]));
  // A reference is followed to what it comes to, through other references.
  const follow = (v: unknown, depth = 0): unknown => { if (!isRef(v) || depth > 20) return v; const to = raw.get(key(refName(v))); return to ? follow(to.value, depth + 1) : v; };
  const typeOf = (l: Leaf, depth = 0): string | undefined => { if (l.type) return l.type; const to = isRef(l.value) ? raw.get(key(refName(l.value))) : undefined; return to && depth < 20 ? typeOf(to, depth + 1) : undefined; };
  // With no dark look of its own, one that points elsewhere has the dark look of what it points to.
  const darkOf = (l: Leaf, depth = 0): unknown => { if (l.dark !== undefined || depth > 20) return l.dark; const to = isRef(l.value) ? raw.get(key(refName(l.value))) : undefined; return to ? darkOf(to, depth + 1) : undefined; };
  const tokens: Brought[] = [], left = new Set<string>();
  for (const l of all) {
    const t = typeOf(l), type = t ? KINDS[t] : readColor(follow(l.value)) ? "color" : readSize(follow(l.value)) !== null ? "number" : undefined;
    const value = type && readValue(type, follow(l.value));
    if (!type || value === null || value === undefined) { left.add(t ?? "values of unknown kinds"); continue; }
    const dark = darkOf(l), darkValue = dark === undefined ? undefined : readValue(type, follow(dark));
    tokens.push({
      name: l.name, type, value, ...(darkValue !== null && darkValue !== undefined && { dark: darkValue }),
      ...(isRef(l.value) && { to: refName(l.value) }), ...(isRef(l.dark) && { toDark: refName(l.dark as string) }),
    });
  }
  return { tokens, left: [...left] };
}

/**
 * Puts what was read into a style. A name the style has already takes the new value, and is marked as changed by
 * hand, so the style's own choices leave it alone. Others are added. Returns the new sheet and how many of each.
 */
export function bringIn(sheet: Sheet, reading: Reading): { sheet: Sheet; added: number; changed: number } {
  const tokens = sheet.tokens.map((t) => ({ ...t })), at = new Map(tokens.map((t) => [key(t.name), t]));
  const same = (a: TokenValue | undefined, b: TokenValue | undefined) => JSON.stringify(a ?? null).toLowerCase() === JSON.stringify(b ?? null).toLowerCase();
  const points = (t: Token, to: string | undefined, of: string | undefined) => (to ? at.get(key(to))?.id === of : !of);
  const kept = new Set<Brought>();
  let added = 0, changed = 0;
  for (const b of reading.tokens) {
    const had = at.get(key(b.name));
    if (had && had.type !== b.type) continue;
    // Just as it was: left alone, so the style's own choices still reach it.
    if (had && same(had.value, b.value) && same(had.dark, b.dark) && points(had, b.to, had.of) && points(had, b.toDark, had.ofDark)) { kept.add(b); continue; }
    const t: Token = had ?? { id: uid("t"), name: path(b.name).join("/"), type: b.type, value: b.value };
    Object.assign(t, { value: b.value, own: true });
    delete t.of; delete t.ofDark;
    if (b.dark !== undefined) t.dark = b.dark; else delete t.dark;
    if (!had) { tokens.push(t); at.set(key(b.name), t); added++; } else changed++;
  }
  // Now every name has an id, what points elsewhere can point.
  for (const b of reading.tokens) {
    if (kept.has(b)) continue;
    const t = at.get(key(b.name)), to = b.to && at.get(key(b.to)), toDark = b.toDark && at.get(key(b.toDark));
    if (t && to && to !== t && to.type === t.type) t.of = to.id;
    if (t && toDark && toDark !== t && toDark.type === t.type) t.ofDark = toDark.id;
  }
  return { sheet: { ...sheet, tokens: resolved(sheet.style, tokens) }, added, changed };
}
