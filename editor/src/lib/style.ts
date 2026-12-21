// A style: a few choices that fill in every colour, letter, space, corner and shadow there is.
// Each of those is a token with a name, so a design follows the names and one choice changes everything.
import { hex2, toHsv, fromHsv } from "./colours";
import { contrast } from "./looks";
import { clone, type Doc, type Font, readableOn, type Style, type TeqNode, type Token, type TokenValue, uid } from "./model";
import { join, partOf, split } from "./project";
import { store } from "./store";

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
export const TEQLI: Style = {
  name: "Teqli's own", primary: "#2457F5", secondary: "#FFB020", background: "#FFFFFF", text: "#151A2D", fonts: { head: "Bricolage", body: "Public Sans" }, heads: "normal", look: "soft",
  header: "left", corners: "medium", space: "normal", icons: { style: "line", weight: "regular", corners: "round" }, moves: { way: "bouncy" },
};
/** Complete styles to start from. */
export const READY: [Style, string][] = [
  [TEQLI, "Friendly and clear"],
  [{ ...TEQLI, name: "Candlelight", primary: "#9A3412", secondary: "#C2570C", background: "#FDF6EC", text: "#2B1A12", look: "clean", corners: "sharp", moves: { way: "gentle" } }, "Warm, for food and events"],
  [{ ...TEQLI, name: "Garden", primary: "#1F6B4A", secondary: "#F08A5D", background: "#F1F6EA", text: "#16301F", corners: "round", moves: { way: "gentle" } }, "Calm and green"],
  [{ ...TEQLI, name: "After hours", primary: "#C6F24E", secondary: "#7B8CFF", background: "#10131C", text: "#F5F7FF", look: "clean", corners: "medium" }, "Dark first, for music and sport"],
];
export const PAIRS: [string, Style["fonts"]][] = [["Bricolage with Public Sans", { head: "Bricolage", body: "Public Sans" }], ["Public Sans throughout", { head: "Public Sans", body: "Public Sans" }], ["Inter throughout", { head: "Inter", body: "Inter" }]];

// ---- colours -----------------------------------------------------------------------

type Lab = [number, number, number];
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
function lab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7824317 * m - 0.808675766 * s];
}
function unlab([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return `#${[4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => hex2(gam(Math.max(0, v)) * 255)).join("")}`.toUpperCase();
}
/** Between two colours, the way eyes see it. */
export function mix(a: string, b: string, t: number): string {
  if (t <= 0) return a.toUpperCase().slice(0, 7);
  if (t >= 1) return b.toUpperCase().slice(0, 7);
  const x = lab(a), y = lab(b);
  return unlab(x.map((v, i) => v + (y[i] - v) * t) as Lab);
}
/** Ten shades of a colour, the colour itself at 500. */
export function ramp(hex: string): string[] {
  const white = [0.94, 0.86, 0.7, 0.5, 0.27], black = [0.16, 0.32, 0.48, 0.63];
  return [...white.map((t) => mix(hex, "#FFFFFF", t)), hex.toUpperCase().slice(0, 7), ...black.map((t) => mix(hex, "#05030A", t))];
}
const GREYS = [0, 0.045, 0.11, 0.22, 0.38, 0.55, 0.66, 0.78, 0.89, 1];
export const isDark = (hex: string) => contrast(hex, "#FFFFFF") > contrast(hex, "#000000");
/** A third colour that sits well with the main one. */
export function thirdOf(primary: string): string { const [h, s] = toHsv(primary); return fromHsv((h + 306) % 360, Math.max(0.55, s * 0.95), 0.65); }
/** The text colour a style really uses: the chosen one, or black or white when that can't be read. */
export const inkOf = (s: Pick<Style, "text" | "background">) => (contrast(s.text, s.background) >= 4.5 ? s.text : readableOn(s.background));

const RAMPS = ["Primary", "Secondary", "Accent", "Neutral", "Success", "Warning", "Error", "Info"] as const;
/** The second colour keeps the name older designs know it by. */
export const shade = (name: string, step: number) => (name === "Secondary" && step === 500 ? "accent" : `${name.toLowerCase()}-${step}`);

// ---- everything a style names ----------------------------------------------------------

export const WORDS: [string, string, number, number, number][] = [
  ["display", "Display", 56, 60, 700], ["h1", "Heading 1", 40, 46, 700], ["h2", "Heading 2", 32, 38, 700], ["h3", "Heading 3", 26, 32, 700], ["h4", "Heading 4", 22, 28, 700], ["h5", "Heading 5", 18, 24, 700], ["h6", "Heading 6", 16, 22, 700],
  ["body-large", "Body, Large", 18, 28, 400], ["body", "Body, Normal", 16, 24, 400], ["body-small", "Body, Small", 14, 20, 400], ["label", "Label", 14, 18, 600], ["button", "Button", 16, 20, 600], ["caption", "Caption", 12, 16, 400], ["code", "Code", 14, 22, 400],
];
const HEADS = { small: 0.85, normal: 1, large: 1.2 };
export const SPACES = { tight: [2, 4, 6, 10, 12, 18, 24, 36, 48], normal: [2, 4, 8, 12, 16, 24, 32, 48, 64], roomy: [2, 6, 10, 16, 20, 30, 40, 60, 80] };
export const CORNERS = { sharp: [0, 2, 4, 6], medium: [0, 6, 12, 20], round: [0, 10, 18, 28] };
export const TIMES = { still: [0, 0, 0], bouncy: [150, 250, 400], gentle: [200, 350, 600] };

/** Every name a style has, before anything changed by hand. What points elsewhere has no value yet. */
export function standard(s: Style): Token[] {
  const out: Token[] = [], value = new Map<string, string>(), ink = inkOf(s), night = isDark(s.background), both = !night && s.dark !== false;
  const colour = (id: string, name: string, v: string) => { value.set(id, v); out.push({ id, name, type: "color", value: v }); };
  const colours: Record<(typeof RAMPS)[number], string[]> = {
    Primary: ramp(s.primary), Secondary: ramp(s.secondary), Accent: ramp(s.accent ?? thirdOf(s.primary)),
    Neutral: GREYS.map((t) => (night ? mix(ink, s.background, t) : mix(s.background, ink, t))),
    Success: ramp("#1E8E5A"), Warning: ramp("#D98A00"), Error: ramp("#D6304A"), Info: ramp("#1C86C4"),
  };
  for (const r of RAMPS) STEPS.forEach((step, i) => colour(shade(r, step), `Palette/${r}/${step}`, colours[r][i]));
  colour("white", "Palette/White", "#FFFFFF"); colour("black", "Palette/Black", "#11101A");

  const N = (n: number) => shade("Neutral", n), P = (n: number) => shade("Primary", n);
  /** The first of these that stands out enough from what it is on, or the one that does best. */
  const pick = (on: string, need: number, ...ids: string[]) => { const c = (id: string) => contrast(value.get(id)!, value.get(on)!); return ids.find((id) => c(id) >= need) ?? ids.reduce((a, b) => (c(b) > c(a) ? b : a)); };
  // The second colour is drawn as it is, in icons too, so on dark it takes a lighter shade when it would vanish.
  const S = (n: number) => shade("Secondary", n), lit = both ? pick(N(800), 2.4, S(500), S(400), S(300), S(200)) : S(500);
  value.set("accent/dark", value.get(lit)!);
  if (lit !== S(500)) out.find((t) => t.id === S(500))!.ofDark = lit;
  /** A job points at one shade in light and another in dark. A style that is dark to begin with has only the dark one. */
  const job = (id: string, name: string, light: () => string, dark: () => string) => {
    const of = night ? dark() : light(), ofDark = both ? dark() : undefined;
    value.set(id, value.get(of)!); if (both) value.set(`${id}/dark`, value.get(ofDark!)!);
    out.push({ id, name, type: "color", value: "", of, ...(ofDark && ofDark !== of && { ofDark }) });
  };
  const words = (on: string) => () => pick(on, 4.5, "white", "black");
  const lightCard = () => (contrast(s.background, "#FFFFFF") < 1.02 ? N(50) : "white");
  job("paper", "Background/Page", () => N(50), () => N(900));
  job("card", "Background/Card", lightCard, () => N(800));
  job("raised", "Background/Raised", () => "white", () => N(700));
  out.push({ id: "overlay", name: "Background/Overlay", type: "color", value: "#0A0812A0" });
  job("soft", "Background/Tint", () => P(50), () => P(900));
  job("ink", "Text/Strong", () => N(900), () => N(50));
  job("text", "Text/Normal", () => N(800), () => N(100));
  job("quiet", "Text/Quiet", () => pick(N(100), 4.5, N(500), N(600), N(700), N(900)), () => pick(N(800), 4.5, N(400), N(300), N(200), N(50)));
  const mainLight = () => pick(N(50), 3, P(500), P(600), P(700)), mainDark = () => pick(N(900), 3.4, P(500), P(400), P(300), P(200));
  job("link", "Text/Link", () => pick(N(100), 4.5, P(500), P(600), P(700), P(800), N(900)), () => pick(N(800), 4.5, P(400), P(300), P(200), P(100)));
  job("text-off", "Text/Disabled", () => N(400), () => N(500));
  job("main", "Action/Normal", () => (contrast(s.primary, value.get(N(50))!) >= 1.15 ? P(500) : mainLight()), mainDark);
  const after = (by: number) => (mode: "" | "/dark") => { const v = value.get(`main${mode}`)!, at = STEPS.findIndex((n) => value.get(P(n)) === v); return P(STEPS[Math.min(9, Math.max(0, at + by))]); };
  // Pointed at or pressed, the words on it must still be easy to read.
  const still = (mode: "" | "/dark", ...by: number[]) => { const on = pick(`main${mode}`, 4.5, "white", "black"), of = by.map((n) => after(n)(mode)); return of.find((id) => contrast(value.get(id)!, value.get(on)!) >= 4.5) ?? of[0]; };
  job("main-hover", "Action/Hover", () => still("", 1, -1), () => still(both ? "/dark" : "", -1, 1));
  job("main-press", "Action/Pressed", () => still("", 2, -2, 1, -1), () => still(both ? "/dark" : "", 1, 2, -1, -2));
  job("main-off", "Action/Disabled", () => N(200), () => N(700));
  job("onMain", "Text/On primary", words("main"), words(both ? "main/dark" : "main"));
  job("onAccent", "Text/On second", words("accent"), words(both ? "accent/dark" : "accent"));
  job("edge", "Border/Normal", () => N(200), () => N(700));
  job("edge-strong", "Border/Strong", () => pick(N(50), 3, N(400), N(500), N(600)), () => pick(N(900), 3, N(600), N(500), N(400)));
  job("focus", "Border/Focus", () => pick(N(50), 3, P(500), P(600), P(700), P(800), N(900)), () => pick(N(900), 3, P(400), P(300), P(200), N(50)));
  for (const [id, r] of [["good", "Success"], ["warn", "Warning"], ["bad", "Error"], ["info", "Info"]] as const) {
    job(id, `Status/${r}/Fill`, () => shade(r, 100), () => shade(r, 900));
    job(`${id}-text`, `Status/${r}/Text`, () => pick(shade(r, 100), 4.5, shade(r, 600), shade(r, 700), shade(r, 800), shade(r, 900)), () => pick(shade(r, 900), 4.5, shade(r, 400), shade(r, 300), shade(r, 200), shade(r, 100)));
  }

  for (const [id, name, size, line, weight] of WORDS) {
    const head = /^(display|h\d)$/.test(id), k = head ? HEADS[s.heads] : 1, fontSize = Math.round(size * k), font = id === "code" ? "" : head ? s.fonts.head : s.fonts.body;
    out.push({ id: `words-${id}`, name: `Words/${name}`, type: "words", value: { ...(font && { font }), fontSize, lineHeight: +(line / size).toFixed(3), fontWeight: weight, ...(head && fontSize >= 26 && { letterSpacing: +(-fontSize * 0.018).toFixed(2) }) } });
  }
  const number = (id: string, name: string, v: number) => out.push({ id, name, type: "number", value: v });
  SPACES[s.space].forEach((v, i) => number(`space-${i + 1}`, `Space/${v}`, v));
  const corners = s.look === "round" ? "round" : s.look === "paper" && s.corners === "round" ? "medium" : s.corners;
  ["None", "Small", "Medium", "Large"].forEach((n, i) => number(`corner-${i}`, `Corners/${n}`, CORNERS[corners][i]));
  number("corner-round", "Corners/Round", 999);
  [["thin", 1], ["normal", 2], ["thick", 4]].forEach(([n, v]) => number(`line-${n}`, `Lines/${String(n)[0].toUpperCase()}${String(n).slice(1)}`, v as number));
  const tint = (a: number) => `${night ? "#000000" : ink.slice(0, 7)}${hex2(a * 255)}`, deep = (a: number) => `#000000${hex2(a * 255)}`;
  const shadow = (id: string, name: string, x: number, y: number, blur: number, light: string, dark = light) => out.push({ id, name, type: "shadow", value: { x, y, blur, color: light }, ...(both && dark !== light && { dark: { x, y, blur, color: dark } }) });
  // Each look lifts things off the page its own way.
  const SHADOWS: Partial<Record<Style["look"], number[][]>> = { playful: [[3, 3, 0], [4, 5, 0], [6, 8, 0]], bold: [[4, 4, 0], [6, 6, 0], [8, 9, 0]], paper: [[0, 1, 0], [0, 2, 0], [0, 4, 0]], soft: [[0, 2, 8], [0, 8, 22], [0, 20, 48]], round: [[0, 2, 8], [0, 8, 22], [0, 20, 48]], glass: [[0, 4, 16], [0, 10, 30], [0, 24, 56]], raised: [[0, 4, 12], [0, 14, 32], [0, 28, 64]], glow: [[0, 0, 12], [0, 0, 24], [0, 0, 44]] };
  const [low, middle, high] = SHADOWS[s.look] ?? [[0, 1, 2], [0, 3, 8], [0, 10, 28]];
  const hard = s.look === "playful", inked = s.look === "bold", glows = s.look === "glow", more = s.look === "raised" ? 1.5 : s.look === "paper" ? 1.3 : 1;
  const glowOf = (a: number, mode: "" | "/dark") => `${(value.get(`main${mode}`) ?? value.get("main")!).slice(0, 7)}${hex2(a * 2.4 * 255)}`;
  for (const [id, name, [x, y, b], a] of [["low", "Low", low, 0.1], ["middle", "Middle", middle, 0.15], ["high", "High", high, 0.22]] as const) {
    const light = hard ? value.get("accent")! : inked ? value.get("ink")!.slice(0, 7) : glows ? glowOf(a, "") : tint(a * more), dark = hard ? value.get("accent")! : inked ? (value.get("ink/dark") ?? value.get("ink")!).slice(0, 7) : glows ? glowOf(a, both ? "/dark" : "") : deep(a * 3 * more);
    shadow(`shadow-${id}`, `Shadows/${name}`, x, y, b, light, dark);
  }
  shadow("shadow-focus", "Shadows/Focus ring", 0, 0, 10, value.get("focus")!, value.get("focus/dark") ?? value.get("focus")!);
  ["Quick", "Normal", "Slow"].forEach((n, i) => number(`time-${i + 1}`, `Movement/${n}, in milliseconds`, TIMES[s.moves.way][i]));

  const follow = (id: string, name: string, of: string) => out.push({ id, name: `Elements/${name}`, type: out.find((t) => t.id === of)!.type, value: "", of });
  const big = s.corners === "round" || s.look === "round" ? "corner-round" : "corner-2";
  follow("button-fill", "Button/Fill", "main"); follow("button-text", "Button/Text", "onMain"); follow("button-corners", "Button/Corners", big);
  follow("button2-text", "Button/Second, text", "ink"); follow("button2-edge", "Button/Second, edge", "edge-strong");
  follow("field-fill", "Field/Fill", "raised"); follow("field-edge", "Field/Edge", "edge-strong"); follow("field-corners", "Field/Corners", "corner-2");
  // Glass lets what is behind show through, blurred.
  if (s.look === "glass") out.push({ id: "card-fill", name: "Elements/Card/Fill", type: "color", value: `${value.get("card")!.slice(0, 7)}C7`, ...(both && { dark: `${value.get("card/dark")!.slice(0, 7)}C7` }) });
  else follow("card-fill", "Card/Fill", "card"); follow("card-edge", "Card/Edge", "edge"); follow("card-corners", "Card/Corners", "corner-3");
  follow("on-fill", "Switch/On", "main"); follow("bar-fill", "Bar/Fill", "main"); follow("bar-track", "Bar/Track", "edge");
  return s.without?.length ? out.filter((t) => !s.without!.includes(t.id)) : out;
}

// ---- putting values in ------------------------------------------------------------------

let last: { key: string; out: Token[] } | null = null;
const made = (s: Style) => { const key = JSON.stringify(s); if (last?.key !== key) last = { key, out: standard(s) }; return last.out; };
/** Is this one of the names every style has? */
export const isStandard = (s: Style | undefined, id: string) => !!s && made(s).some((t) => t.id === id);

/** Work out what every token comes to. A style's own names are filled in, except where they were changed by hand. */
export function resolved(style: Style | undefined, have: Token[] = []): Token[] {
  const mine = new Map(have.map((t) => [t.id, t])), std = style ? made(style) : [];
  const named = new Set(std.map((t) => t.id)), list: Token[] = [...std.map((t) => {
    const m = mine.get(t.id);
    mine.delete(t.id);
    return m?.own ? { ...m, name: m.renamed ? m.name : t.name, type: t.type } : m?.renamed ? { ...t, name: m.name, renamed: true } : { ...t };
  }), ...have.filter((t) => mine.has(t.id)).map((t) => ({ ...t }))];
  const by = new Map(list.map((t) => [t.id, t])), done = new Map<string, TokenValue | undefined>();
  const val = (t: Token, dark: boolean, path: string[] = []): TokenValue | undefined => {
    const key = `${t.id}${dark ? "/dark" : ""}`;
    if (done.has(key)) return done.get(key);
    const to = by.get((dark ? t.ofDark ?? t.of : t.of) ?? ""), loop = path.includes(t.id);
    // What a palette colour is in the dark is the colour itself.
    const v = to && !loop && to.type === t.type ? (dark ? val(to, true, [...path, t.id]) ?? (t.ofDark ? val(to, false, [...path, t.id]) : undefined) : val(to, false, [...path, t.id])) : dark ? (t.of && !t.ofDark ? undefined : t.dark) : t.value;
    done.set(key, v);
    return v;
  };
  for (const t of list) {
    if (t.of && !by.has(t.of)) delete t.of;
    if (t.ofDark && !by.has(t.ofDark)) delete t.ofDark;
    const found = val(t, false), light = found === "" || found === undefined ? "#888888" : found, dark = val(t, true);
    t.value = light;
    if (dark === undefined || JSON.stringify(dark) === JSON.stringify(light)) { if (t.of || t.ofDark || (!t.own && named.has(t.id))) delete t.dark; } else t.dark = dark;
  }
  return list;
}
/** Bring a document's tokens up to date with its style. Does nothing to one that has neither. */
export function fillIn(doc: Doc) {
  if (!doc.style && !doc.tokens?.some((t) => t.of || t.ofDark)) return;
  const next = resolved(doc.style, doc.tokens);
  if (JSON.stringify(next) !== JSON.stringify(doc.tokens)) doc.tokens = next;
}

/** Would `from` pointing at `to` go round in a circle? */
export function circles(tokens: Token[], from: string, to: string): boolean {
  const by = new Map(tokens.map((t) => [t.id, t])), seen = new Set<string>(), look = (id?: string): boolean => {
    if (!id || seen.has(id)) return false;
    if (id === from) return true;
    seen.add(id);
    const t = by.get(id);
    return look(t?.of) || look(t?.ofDark);
  };
  return look(to);
}

const PARTS = (doc: Doc) => [doc, ...(doc.screens ?? [])];
/** The ids of every token something in the project follows. */
export function inUse(doc: Doc): Set<string> {
  const out = new Set<string>();
  for (const p of PARTS(doc)) for (const n of [p.board, ...(p.nodes ?? [])]) for (const id of Object.values(n.tokens ?? {})) out.add(id);
  return out;
}
/** For a file: the style's own names that nothing uses are left out. Opening it puts them back. */
export function slim(doc: Doc): Doc {
  if (!doc.style || !doc.tokens) return doc;
  const used = inUse(doc), tokens = doc.tokens.filter((t) => t.own || t.renamed || used.has(t.id) || !isStandard(doc.style, t.id));
  const { tokens: _, ...rest } = doc;
  return tokens.length ? { ...rest, tokens } : rest;
}

// ---- designs that have no style yet ---------------------------------------------------------

/** A style read from the colours a design already has. */
export function styleOf(doc: Doc, base: Style = TEQLI): Style {
  const t = (id: string) => { const v = doc.tokens?.find((x) => x.id === id && x.type === "color")?.value; return typeof v === "string" ? v.slice(0, 7).toUpperCase() : undefined; };
  const count = new Map<string, number>();
  for (const p of PARTS(doc)) for (const n of p.nodes ?? []) for (const c of [n.look.fill, n.look.textColor]) if (c && /^#[0-9a-f]{6}/i.test(c)) { const [, s, v] = toHsv(c); if (s > 0.35 && v > 0.3) count.set(c.slice(0, 7).toUpperCase(), (count.get(c.slice(0, 7).toUpperCase()) ?? 0) + 1); }
  const strong = [...count].sort((a, b) => b[1] - a[1]).map(([c]) => c), background = t("paper") ?? doc.board.background?.slice(0, 7).toUpperCase() ?? base.background;
  const primary = t("main") ?? strong[0] ?? base.primary, second = t("accent") ?? strong.find((c) => c !== primary && contrast(c, primary) > 1.3) ?? base.secondary, text = t("ink") ?? base.text;
  const font = PARTS(doc).flatMap((p) => p.nodes ?? []).find((n) => n.look.font)?.look.font;
  return { ...clone(base), name: doc.name || "My style", primary, secondary: second, background, text: contrast(text, background) >= 4.5 ? text : readableOn(background), ...(font && { fonts: { head: font, body: font } }), dark: !["graphic", "print"].includes(doc.board.type ?? ""), from: undefined };
}
const before = (t: Token): Token => (t.name.includes("/") ? t : { ...t, name: `From before/${t.name}` });
/** Give a design a style without changing how any of it looks: what it had stays exactly as it was, in light and dark. */
export function adopt(doc: Doc, base?: Style) {
  if (doc.style) return;
  const style = { ...styleOf(doc, base), dark: false }, std = new Set(standard(style).map((t) => t.id));
  doc.tokens = (doc.tokens ?? []).map((t) => (std.has(t.id) ? { ...t, own: true } : before(t)));
  doc.style = style;
  fillIn(doc);
}

/** A style with what was changed by hand: what the Style page works on, and what is saved for other designs. */
export interface Sheet { style: Style; tokens: Token[] }
const kept = (s: Sheet) => s.tokens.filter((t) => t.own || t.renamed || !isStandard(s.style, t.id));
export const bare = (s: Sheet): Sheet => ({ style: clone(s.style), tokens: clone(kept(s)) });
export const sheetOf = (doc: Doc, base?: Style): Sheet => {
  if (doc.style) return { style: clone(doc.style), tokens: resolved(clone(doc.style), clone(doc.tokens ?? [])) };
  const style = styleOf(doc, base), std = new Set(standard(style).map((t) => t.id));
  return { style, tokens: resolved(style, clone(doc.tokens ?? []).filter((t) => !std.has(t.id)).map(before)) };
};

const HEAD = 22;
/** Put a style on a document. Everything that follows its names changes, and words take on its letters. */
export function wear(doc: Doc, sheet: Sheet) {
  const was = doc.style?.fonts, now = sheet.style.fonts, have = new Set(sheet.tokens.map((t) => t.id));
  const own = (doc.tokens ?? []).filter((t) => !have.has(t.id) && !isStandard(sheet.style, t.id) && !isStandard(doc.style, t.id)).map(before);
  doc.style = clone(sheet.style);
  doc.tokens = [...clone(kept(sheet)), ...own];
  const { buzz, sound } = sheet.style.feel ?? {};
  if (buzz || sound) doc.feel = { ...(buzz && { buzz }), ...(sound && { sound }) }; else delete doc.feel;
  fillIn(doc);
  for (const n of doc.nodes ?? []) {
    const k = n.look;
    if (!k.text || n.tokens?.words) continue;
    const head = (k.fontSize ?? 16) >= HEAD, to = head ? now.head : now.body, old = was && (head ? was.head : was.body);
    if (was && k.font && k.font !== old) continue; // chosen by hand for this one
    if (to) k.font = to; else delete k.font;
  }
}

// ---- kept for other designs ---------------------------------------------------------------------

/** `made` goes up each time it is saved, so designs can tell that theirs is an older one. Each save is an edition, 1, 2, 3. */
export interface Saved extends Sheet { id: string; made: number; fonts?: Font[]; edition?: number; notes?: Edition[] }
/** What one edition changed: a note from the person, and whether names were taken out, which designs need to know. */
export interface Edition { edition: number; at: number; note?: string; big?: boolean; gone?: string[] }
/** Names an edition took out of the style that it had before. Designs keep their own copies of them. */
export const goneFrom = (was: Sheet | undefined, now: Sheet) => {
  if (!was) return [];
  const have = new Set(resolved(now.style, now.tokens).map((t) => t.id));
  return resolved(was.style, was.tokens).filter((t) => !have.has(t.id)).map((t) => shownName(t.name));
};
/** The editions after the one a design has, newest last. */
export const since = (s: Saved, made: number) => (s.notes ?? []).filter((n) => n.at > made);
const KEY = "teqli.styles", OLD = "teqli.brand";
export async function loadStyles(): Promise<Saved[]> {
  try {
    const list = await store.load(KEY);
    if (list) return JSON.parse(list);
    const brand = await store.load(OLD);
    return brand ? [fromBrand(JSON.parse(brand))] : [];
  } catch { return []; }
}
export const saveStyles = (list: Saved[]) => store.save(KEY, JSON.stringify(list));
export async function saveStyle(sheet: Sheet, fonts: Font[] = [], note = ""): Promise<Saved> {
  const list = await loadStyles(), id = sheet.style.from?.id ?? uid("s"), { from: _, ...style } = sheet.style, now = Date.now();
  const was = list.find((x) => x.id === id), edition = (was?.edition ?? (was ? 1 : 0)) + 1, s0 = bare({ ...sheet, style }), gone = goneFrom(was, s0);
  const told: Edition = { edition, at: now, ...(note.trim() && { note: note.trim() }), ...(gone.length && { big: true, gone }) };
  const s: Saved = { ...s0, id, made: now, edition, notes: [...(was?.notes ?? []), told].slice(-40), ...(fonts.length && { fonts }) };
  await saveStyles([s, ...list.filter((x) => x.id !== id)]);
  return s;
}
/** What the Brand page used to keep, as a style. */
export function fromBrand(b: { name?: string; main?: string; accent?: string; paper?: string; ink?: string; font?: Font[]; logos?: Style["logos"]; life?: string; enter?: string }): Saved {
  const family = b.font?.[0]?.family;
  const style: Style = { ...clone(TEQLI), name: b.name || "My style", primary: b.main ?? TEQLI.primary, secondary: b.accent ?? TEQLI.secondary, background: b.paper ?? TEQLI.background, text: b.ink ?? TEQLI.text, ...(family && { fonts: { head: family, body: family } }), ...(b.logos?.length && { logos: b.logos }), moves: { way: "bouncy", ...(b.enter && { arrive: b.enter }), ...(b.life && { rest: b.life }) } };
  return { id: "s_brand", made: 1, style, tokens: [], ...(b.font?.length && { fonts: b.font }) };
}
/** The style as it goes in a design, remembering where it came from. */
export const asSheet = (s: Saved): Sheet => ({ style: { ...clone(s.style), from: { id: s.id, made: s.made } }, tokens: resolved(s.style, clone(s.tokens)) });

/** What new things start from: the style last saved, when there is one. */
export const usual: { now?: Saved } = {};
/** Give a new project the usual style, or a complete one made from the colours it was drawn in. */
export function dress(doc: Doc): Doc {
  const { shared, pages, parts, home } = split(doc), first = { ...shared, ...parts[home] } as Doc, sheet = usual.now ? asSheet(usual.now) : { style: { ...(shared.style ?? styleOf(first)), name: "My style" }, tokens: [] };
  if (usual.now?.fonts?.length) shared.fonts = clone(usual.now.fonts);
  for (const [id, p] of Object.entries(parts)) { const d = { ...clone(shared), ...p } as Doc; wear(d, sheet); if (id === home) first.style = d.style, first.tokens = d.tokens; parts[id] = partOf(d); }
  return join({ shared: { ...shared, style: first.style, tokens: first.tokens }, pages, parts, home });
}

// ---- names, and finding them ------------------------------------------------------------------------

export const shownName = (name: string) => name.replace(/\s*\/\s*/g, " / ");
export const groupOf = (name: string) => (name.includes("/") ? name.slice(0, name.indexOf("/")) : "Others");
/** What each kind of field may follow. Names made by hand are offered wherever their kind fits. */
const FITS: Record<string, RegExp> = { cornerRadius: /^Corners|Corners$/, strokeWidth: /^Lines/, gap: /^Space/, sides: /^Space/, ends: /^Space/ };
export function fits(prop: string, t: Token, style?: Style): boolean {
  if (prop === "words" || prop === "shadow") return t.type === prop;
  if (/^(fill|stroke|textColor|background|textStroke)$/.test(prop)) return t.type === "color";
  return t.type === "number" && (!isStandard(style, t.id) || !!FITS[prop]?.test(t.name));
}
const JOBS = /^(Background|Text|Border|Action|Status)\//;
/** Names that fit a field and what was typed, the most useful first. */
export function findNames(tokens: Token[], prop: string, typed: string, style?: Style): [string, Token[]][] {
  const words = typed.replace(/^\//, "").toLowerCase().split(/[\s/]+/).filter(Boolean), by = new Map(tokens.map((t) => [t.id, t]));
  const hit = tokens.filter((t) => fits(prop, t, style) && words.every((w) => t.name.toLowerCase().includes(w) || by.get(t.of ?? "")?.name.toLowerCase().includes(w)));
  const groups: [string, Token[]][] = [["Jobs, best for most things", hit.filter((t) => JOBS.test(t.name))], ["Yours", hit.filter((t) => !isStandard(style, t.id))], ["Palette", hit.filter((t) => t.name.startsWith("Palette/"))], ["Elements", hit.filter((t) => t.name.startsWith("Elements/"))]];
  const taken = new Set(groups.flatMap(([, l]) => l.map((t) => t.id))), rest = hit.filter((t) => !taken.has(t.id));
  return [["Best here", rest] as [string, Token[]], ...groups].filter(([, l]) => l.length);
}
export function tell(t: Token): string {
  const v = t.value;
  return typeof v === "object" ? ("fontSize" in v ? `${v.fontSize} / ${Math.round(v.fontSize * v.lineHeight)}` : `${v.y} down, ${v.blur} soft`) : String(v);
}

/** Everything that follows a token: layers, and other tokens. */
export function whoFollows(doc: Doc, tokens: Token[], id: string) {
  let layers = 0;
  for (const p of PARTS(doc)) for (const n of [p.board, ...(p.nodes ?? [])] as Pick<TeqNode, "tokens">[]) if (Object.values(n.tokens ?? {}).includes(id)) layers++;
  return { layers, tokens: tokens.filter((t) => t.of === id || t.ofDark === id) };
}
/** Take a name out. What followed it follows `instead`, or keeps its value as its own. */
export function without(sheet: Sheet, id: string, instead = ""): Sheet {
  const gone = sheet.tokens.find((t) => t.id === id)!;
  const tokens = sheet.tokens.filter((t) => t.id !== id).map((t) => {
    if (t.of !== id && t.ofDark !== id) return t;
    const n = { ...t, own: true };
    if (n.of === id) { if (instead) n.of = instead; else { delete n.of; n.value = gone.value; } }
    if (n.ofDark === id) { if (instead) n.ofDark = instead; else { delete n.ofDark; n.dark = gone.dark ?? gone.value; } }
    return n;
  });
  const style = isStandard(sheet.style, id) ? { ...sheet.style, without: [...(sheet.style.without ?? []), id] } : sheet.style;
  return { style, tokens: resolved(style, tokens) };
}

// ---- for the people who build it ---------------------------------------------------------------------

export type Lang = "css" | "dart" | "kotlin" | "swift";
/** The names as code. What points elsewhere is written as what it comes to. */
export function asCode(tokens: Token[], lang: Lang): string {
  const simple = tokens.filter((t) => t.type === "color" || t.type === "number");
  const parts = (n: string) => n.split(/[^A-Za-z0-9]+/).filter(Boolean), kebab = (n: string) => parts(n).join("-").toLowerCase(), camel = (n: string) => parts(n).map((p, i) => (i ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p.toLowerCase())).join("");
  const argb = (v: TokenValue) => { const h = String(v).slice(1).toUpperCase(); return `0x${h.length > 6 ? h.slice(6, 8) : "FF"}${h.slice(0, 6)}`; };
  if (lang === "css") {
    const line = (t: Token, v: TokenValue) => `  --${kebab(t.name)}: ${v}${t.type === "number" ? (t.name.startsWith("Movement") ? "ms" : "px") : ""};`, dark = simple.filter((t) => t.dark !== undefined);
    const words = tokens.filter((t) => t.type === "words").map((t) => { const w = t.value as { font?: string; fontSize: number; lineHeight: number; fontWeight: number }; return `  --${kebab(t.name)}: ${w.fontWeight} ${w.fontSize}px/${w.lineHeight} ${w.font ? `"${w.font}", ` : ""}${t.id === "words-code" ? "monospace" : "sans-serif"};`; });
    return `:root {\n${[...simple.map((t) => line(t, t.value)), ...words].join("\n")}\n}\n${dark.length ? `@media (prefers-color-scheme: dark) {\n  :root {\n${dark.map((t) => "  " + line(t, t.dark!)).join("\n")}\n  }\n}\n` : ""}`;
  }
  const all = simple.flatMap((t) => [[camel(t.name), t, t.value] as const, ...(t.dark !== undefined ? [[`${camel(t.name)}Dark`, t, t.dark] as const] : [])]);
  if (lang === "dart") return `import 'dart:ui';\n\nabstract final class AppStyle {\n${all.map(([n, t, v]) => (t.type === "color" ? `  static const ${n} = Color(${argb(v)});` : `  static const ${n} = ${Number(v).toFixed(1)};`)).join("\n")}\n}\n`;
  if (lang === "kotlin") return `import androidx.compose.ui.graphics.Color\nimport androidx.compose.ui.unit.dp\n\nobject AppStyle {\n${all.map(([n, t, v]) => (t.type === "color" ? `    val ${n} = Color(${argb(v)})` : `    val ${n} = ${v}${t.name.startsWith("Movement") ? "" : ".dp"}`)).join("\n")}\n}\n`;
  const part = (v: TokenValue, i: number) => (parseInt(String(v).slice(i, i + 2) || "ff", 16) / 255).toFixed(3);
  return `import SwiftUI\n\nenum AppStyle {\n${all.map(([n, t, v]) => (t.type === "color" ? `    static let ${n} = Color(red: ${part(v, 1)}, green: ${part(v, 3)}, blue: ${part(v, 5)}, opacity: ${part(v, 7)})` : `    static let ${n}: CGFloat = ${v}`)).join("\n")}\n}\n`;
}
