// What a developer needs from one layer: its values, the code that draws it, and the gaps around it.
import { boxOf, type Doc, type Fill, find, holderOf, type Layout, type MoreShadow, type Rect, type TeqNode } from "./model";
import { cased } from "./rich";

export const WAYS = [["css", "CSS"], ["swiftui", "SwiftUI"], ["compose", "Compose"], ["flutter", "Flutter"]] as const;
export type Way = (typeof WAYS)[number][0];
export type Unit = "px" | "rem";

const n2 = (v = 0) => { const r = Math.round(v * 100) / 100; return Object.is(r, -0) ? 0 : r; };
const FONT = "system-ui, sans-serif";
const slug = (s: string) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "value";
const camel = (s: string) => slug(s).replace(/-(\p{L}|\p{N})/gu, (_, c) => c.toUpperCase());
const clear = (c?: string) => !c || c === "none" || (c.length === 9 && c.endsWith("00"));
const channels = (c: string) => [1, 3, 5, 7].map((i) => (c.length > i ? parseInt(c.slice(i, i + 2), 16) : 255));

/** The shared value a property follows, if it does. */
export const tokenOf = (doc: Doc, n: TeqNode, prop: string) => { const id = n.tokens?.[prop]; return id ? doc.tokens?.find((t) => t.id === id) : undefined; };

/** Where it is inside what holds it, or on the screen. */
export function placeOf(doc: Doc, n: TeqNode) {
  const h = holderOf(doc, n), x = n.look.x - n.look.width / 2, y = n.look.y - n.look.height / 2;
  return h ? { x: n2(x - h.look.x + h.look.width / 2), y: n2(y - h.look.y + h.look.height / 2), in: h.name ?? "" } : { x: n2(x), y: n2(y), in: "" };
}

/** A colour with a fill's own see-through folded in. */
const faded = (c: string, by = 1) => { if (by >= 1) return c; const [r, g, b, a] = channels(c); return `#${[r, g, b, Math.round(a * by)].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`; };
/** Every shadow it has: the first one, then the others. */
const shades = (n: TeqNode): MoreShadow[] => [...(n.look.shadow ? [n.look.shadow] : []), ...(n.look.shadows ?? [])];
/** Left, top, right, bottom. */
const pads = (l: Layout) => [l.padding[0], l.padding[1], l.right ?? l.padding[0], l.bottom ?? l.padding[1]].map(n2);
const said = (n: TeqNode) => cased(n.look.text ?? "", n.look.case).join("");
const SIDE = { inside: "inside", outside: "outside" };

export interface Value { label: string; value: string; prop?: string; color?: string; token?: string }
export function valuesOf(doc: Doc, n: TeqNode): { title: string; list: Value[] }[] {
  const k = n.look, at = placeOf(doc, n), out: { title: string; list: Value[] }[] = [];
  const v = (label: string, value: string | number | undefined | false, prop?: string, color?: string): Value[] => (value === undefined || value === false || value === "" ? [] : [{ label, value: String(value), prop, color, token: prop && tokenOf(doc, n, prop)?.name }]);
  const add = (title: string, ...list: Value[][]) => { const l = list.flat(); if (l.length) out.push({ title, list: l }); };
  add("Size and place", v("Width", n2(k.width), "width"), v("Height", n2(k.height), "height"), v(at.in ? "Left in " + at.in : "Left", at.x), v(at.in ? "Top in " + at.in : "Top", at.y), v("Turned", !!k.rotation && `${n2(k.rotation)}°`));
  const l = n.layout;
  if (l) add("Layout", v("Direction", l.direction), v("Gap", l.gap, "gap"), v("Padding", l.right === undefined && l.bottom === undefined ? `${l.padding[1]} ${l.padding[0]}` : [1, 2, 3, 0].map((i) => pads(l)[i]).join(" ")), v("Align", l.align), v("Spread", l.justify));
  add("Look",
    v("Fill", !k.gradient && !clear(k.fill) && k.fill, "fill", k.fill), ...(k.gradient?.stops ?? []).map((s) => v(`At ${Math.round(s.at * 100)}%`, s.color, undefined, s.color)),
    ...(k.fills ?? []).map((f) => (f.gradient ? v("Fill on top", `${f.gradient.type}, ${f.gradient.stops.map((s) => faded(s.color, f.opacity)).join(" to ")}`) : v("Fill on top", faded(f.color ?? "#000000", f.opacity), undefined, faded(f.color ?? "#000000", f.opacity)))),
    v("Line", !clear(k.stroke) && !!k.strokeWidth && k.stroke, "stroke", k.stroke), v("Line width", !clear(k.stroke) && !!k.strokeWidth && k.strokeWidth, "strokeWidth"), v("Line sits", !clear(k.stroke) && !!k.strokeWidth && k.strokeAlign && SIDE[k.strokeAlign]), ...(k.strokes ?? []).map((s) => v("Line on top", `${n2(s.width)} ${s.color}${s.align ? " " + s.align : ""}`, undefined, s.color)),
    v("Corners", k.corners ? k.corners.map(n2).join(" ") : !!k.cornerRadius && k.cornerRadius, "cornerRadius"), v("See-through", k.opacity !== undefined && k.opacity < 1 && `${Math.round(k.opacity * 100)}%`, "opacity"),
    v("Shadow", k.shadow && `${k.shadow.x} ${k.shadow.y} ${n2(k.shadow.blur * 2)} ${k.shadow.color}`, "shadow", k.shadow?.color), ...(k.shadows ?? []).map((s) => v(s.inner ? "Inner shadow" : "Another shadow", `${s.x} ${s.y} ${n2(s.blur * 2)}${s.spread ? " " + n2(s.spread) : ""} ${s.color}`, undefined, s.color)), v("Blur", !!k.blur && k.blur), v("Blur behind", !!k.backBlur && k.backBlur));
  if (k.text) add("Words", v("Font", k.font ?? "The device's own", "font"), v("Size", k.fontSize ?? 16, "fontSize"), v("Weight", k.fontWeight ?? 400, "fontWeight"), v("Line height", n2((k.fontSize ?? 16) * (k.lineHeight ?? 1.25)), "lineHeight"), v("Letter spacing", !!k.letterSpacing && k.letterSpacing, "letterSpacing"), v("Colour", k.textColor ?? "#1D1B29", "textColor", k.textColor ?? "#1D1B29"), v("Drawn", [k.underline && "underlined", k.strike && "crossed out", k.case && { upper: "capitals", lower: "small letters", title: "Capital Each Word" }[k.case], k.list, k.maxLines && k.wrap && `${k.maxLines} lines at most`].filter(Boolean).join(", ")), v("Words", k.text),
    ...(k.runs ?? []).map((r) => v(`“${k.text!.slice(r.from, r.to).slice(0, 24)}”`, [r.font, r.fontSize, r.fontWeight, r.textColor, r.underline && "underlined", r.strike && "crossed out"].filter(Boolean).join(" "), undefined, r.textColor)));
  return out;
}

const drawn = (n: TeqNode) => n.type === "path" || n.type === "teqon";
/** The code for one layer. Shapes it can't say in words, like icons and drawn outlines, are left to be exported as SVG. */
export function layerCode(doc: Doc, n: TeqNode, way: Way, unit: Unit = "px"): string {
  const lines = { css, swiftui, compose, flutter }[way](doc, n, unit);
  const k = n.look, left = way === "css" ? [k.strokes?.length && "outlines on top of the first", n.type === "text" && k.shadows?.some((s) => s.inner) && "inner shadows"] : [(way === "flutter" || k.text || n.layout) && k.fills?.length && "fills on top of the first", k.strokes?.length && way !== "compose" && "outlines on top of the first", (way === "flutter" || k.text || n.layout) && k.shadows?.some((s) => s.inner) && "inner shadows"];
  left.push(k.runs?.length && "words with a look of their own", k.list && "the list's marks");
  const out = left.filter(Boolean).join(", ");
  const note = drawn(n) ? "This one is a drawing: copy it as SVG for its shape." : k.curve || k.textPath ? "The words run along a curve, which this leaves out." : out ? `Not in this code: ${out}.` : "";
  return (note ? (way === "css" ? `/* ${note} */\n` : `// ${note}\n`) : "") + lines.join("\n");
}

function css(doc: Doc, n: TeqNode, unit: Unit): string[] {
  const k = n.look, at = placeOf(doc, n), u = (v: number) => (!v ? "0" : unit === "rem" ? `${Math.round((v / 16) * 10000) / 10000}rem` : `${n2(v)}px`), out: string[] = [];
  const say = (prop: string, value: string, from?: string) => { const t = from && tokenOf(doc, n, from); out.push(`${prop}: ${t ? `var(--${slug(t.name)}, ${value})` : value};`); };
  const l = n.layout, flow = !!holderOf(doc, n)?.layout;
  if (!flow) { say("position", "absolute"); say("left", u(at.x)); say("top", u(at.y)); }
  if (!(l?.hug) ) say("width", u(k.width), "width");
  if (!(l?.hug)) say("height", u(k.height), "height");
  if (k.rotation) say("rotate", `${n2(k.rotation)}deg`);
  if (l) {
    const way = { start: "flex-start", center: "center", end: "flex-end", between: "space-between" };
    say("display", "flex"); say("flex-direction", l.direction); if (l.wrap) say("flex-wrap", "wrap");
    say("gap", u(l.gap), "gap"); say("padding", l.right === undefined && l.bottom === undefined ? `${u(l.padding[1])} ${u(l.padding[0])}` : [1, 2, 3, 0].map((i) => u(pads(l)[i])).join(" ")); say("align-items", way[l.align]); say("justify-content", way[l.justify]);
  }
  if (n.type === "image") say("object-fit", k.fit ?? "cover");
  const g = k.gradient, run = (g: NonNullable<Fill["gradient"]>, by = 1) => { const s = [...g.stops].sort((a, b) => a.at - b.at).map((x) => `${faded(x.color, by)} ${Math.round(x.at * 100)}%`).join(", "), a = n2((g.angle ?? 0) + 90); return g.type === "radial" ? `radial-gradient(closest-side, ${s})` : g.type === "angular" ? `conic-gradient(from ${a}deg, ${s})` : `linear-gradient(${a}deg, ${s})`; };
  const more = drawn(n) || n.type === "text" ? [] : [...(k.fills ?? [])].reverse().map((f) => { const c = faded(f.color ?? "#000000", f.opacity); return f.gradient ? run(f.gradient, f.opacity) : `linear-gradient(${c}, ${c})`; });
  const under = tokenOf(doc, n, "fill") ? `var(--${slug(tokenOf(doc, n, "fill")!.name)}, ${k.fill})` : k.fill;
  if (more.length) say("background", [...more, ...(g ? [run(g)] : clear(k.fill) || n.type === "image" ? [] : [under])].join(", "));
  else if (g && n.type !== "text") say("background", run(g));
  else if (!clear(k.fill) && n.type !== "image") say(drawn(n) ? "fill" : "background", k.fill!, "fill");
  if (!clear(k.stroke) && k.strokeWidth) { // the line sits half in and half out, like it is drawn here
    if (n.type === "path" || n.type === "teqon") { say("stroke", k.stroke!, "stroke"); say("stroke-width", u(k.strokeWidth)); }
    else { say("outline", `${u(k.strokeWidth)} ${k.dash?.some((d) => d > 0) ? "dashed" : "solid"} ${tokenOf(doc, n, "stroke") ? `var(--${slug(tokenOf(doc, n, "stroke")!.name)}, ${k.stroke})` : k.stroke}`); say("outline-offset", u(k.strokeAlign === "outside" ? 0 : k.strokeAlign === "inside" ? -k.strokeWidth : -k.strokeWidth / 2)); }
  }
  if (n.type === "ellipse") say("border-radius", "50%"); else if (k.corners) say("border-radius", k.corners.map(u).join(" ")); else if (k.cornerRadius) say("border-radius", u(k.cornerRadius), "cornerRadius");
  if (n.clip) say("overflow", "hidden");
  if (k.opacity !== undefined && k.opacity < 1) say("opacity", String(n2(k.opacity)), "opacity");
  const falls = shades(n);
  if (falls.length) {
    const one = (s: MoreShadow, soft = 2) => `${u(s.x)} ${u(s.y)} ${u(s.blur * soft)}`, list = [...falls].reverse(), from = falls.length === 1 && k.shadow ? "shadow" : undefined;
    if (n.type === "text") { const l = list.filter((s) => !s.inner); if (l.length) say("text-shadow", l.map((s) => `${one(s)} ${s.color}`).join(", "), from); }
    else if (["path", "teqon", "image"].includes(n.type)) { const l = falls.filter((s) => !s.inner); if (l.length) say("filter", l.map((s) => `drop-shadow(${one(s, 1)} ${s.color})`).join(" ")); }
    else say("box-shadow", list.map((s) => `${s.inner ? "inset " : ""}${one(s)}${s.spread ? ` ${u(s.spread)}` : ""} ${s.color}`).join(", "), from);
  }
  if (k.blur) say("filter", `blur(${u(k.blur)})`);
  if (k.backBlur) say("backdrop-filter", `blur(${u(k.backBlur)})`);
  if (k.blend && k.blend !== "normal") say("mix-blend-mode", k.blend);
  if (k.text) {
    say("color", k.textColor ?? "#1D1B29", "textColor"); say("font-family", k.font ? `"${k.font}", ${FONT}` : FONT, "font"); say("font-size", u(k.fontSize ?? 16), "fontSize"); say("font-weight", String(k.fontWeight ?? 400), "fontWeight");
    say("line-height", String(k.lineHeight ?? 1.25), "lineHeight"); if (k.letterSpacing) say("letter-spacing", u(k.letterSpacing), "letterSpacing"); say("text-align", k.align ?? "center");
    if (k.underline || k.strike) say("text-decoration", [k.underline && "underline", k.strike && "line-through"].filter(Boolean).join(" "));
    if (k.case) say("text-transform", { upper: "uppercase", lower: "lowercase", title: "capitalize" }[k.case]);
    if (k.maxLines && k.wrap) { say("display", "-webkit-box"); say("-webkit-box-orient", "vertical"); say("-webkit-line-clamp", String(k.maxLines)); say("overflow", "hidden"); }
  }
  return out;
}

const swiftColor = (c: string) => { const [r, g, b, a] = channels(c), f = (v: number) => String(Math.round((v / 255) * 1000) / 1000); return `Color(red: ${f(r)}, green: ${f(g)}, blue: ${f(b)}${a < 255 ? `, opacity: ${f(a)}` : ""})`; };
const hexColor = (c: string) => { const [r, g, b, a] = channels(c); return `Color(0x${[a, r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()})`; };
/** A shared colour by its name, with what it is now beside it. */
const named = (doc: Doc, n: TeqNode, prop: string, c: string, make: (c: string) => string) => { const t = tokenOf(doc, n, prop); return t ? `${make(c)} /* ${camel(t.name)} */` : make(c); };
const WEIGHTS = ["ultraLight", "thin", "light", "regular", "medium", "semibold", "bold", "heavy", "black"];
const quote = (s: string) => JSON.stringify(s);
/** Both ends of a gradient, 0 to 1 across the box. */
function ends(n: TeqNode, g = n.look.gradient!) {
  const { width: w, height: h } = n.look, a = ((g.angle ?? 0) * Math.PI) / 180, r = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2, x = (Math.cos(a) * r) / (w || 1), y = (Math.sin(a) * r) / (h || 1);
  return [n2(0.5 - x), n2(0.5 - y), n2(0.5 + x), n2(0.5 + y)];
}
const stopsOf = (g: NonNullable<Fill["gradient"]>) => [...g.stops].sort((a, b) => a.at - b.at);

function swiftRun(n: TeqNode, g: NonNullable<Fill["gradient"]>, by = 1) {
  const [x, y, a, b] = ends(n, g), s = `stops: [${stopsOf(g).map((x) => `.init(color: ${swiftColor(faded(x.color, by))}, location: ${n2(x.at)})`).join(", ")}]`;
  return g.type === "linear" ? `LinearGradient(${s}, startPoint: UnitPoint(x: ${x}, y: ${y}), endPoint: UnitPoint(x: ${a}, y: ${b}))` : g.type === "radial" ? `EllipticalGradient(${s}, center: .center)` : `AngularGradient(${s}, center: .center, angle: .degrees(${n2(g.angle)}))`;
}
function swiftui(doc: Doc, n: TeqNode): string[] {
  const k = n.look, out: string[] = [], shape = n.type === "ellipse" ? "Ellipse()" : k.corners ? `UnevenRoundedRectangle(topLeadingRadius: ${n2(k.corners[0])}, bottomLeadingRadius: ${n2(k.corners[3])}, bottomTrailingRadius: ${n2(k.corners[2])}, topTrailingRadius: ${n2(k.corners[1])})` : k.cornerRadius ? `RoundedRectangle(cornerRadius: ${n2(k.cornerRadius)})` : "Rectangle()";
  let fill = !clear(k.fill) ? named(doc, n, "fill", k.fill!, swiftColor) : "";
  if (k.gradient) fill = swiftRun(n, k.gradient);
  const size = n.layout?.hug ? "" : `    .frame(width: ${n2(k.width)}, height: ${n2(k.height)}${k.text ? `, alignment: .${{ left: "leading", center: "center", right: "trailing" }[k.align ?? "center"]}` : ""})`;
  if (n.layout) {
    const l = n.layout, row = l.direction === "row", a = { start: row ? "top" : "leading", center: "center", end: row ? "bottom" : "trailing" }[l.align];
    out.push(`${row ? "HStack" : "VStack"}(alignment: .${a}, spacing: ${n2(l.gap)}) {`, "    // what is inside", "}", ...(l.right === undefined && l.bottom === undefined ? [`    .padding(.horizontal, ${n2(l.padding[0])})`, `    .padding(.vertical, ${n2(l.padding[1])})`] : [`    .padding(EdgeInsets(top: ${pads(l)[1]}, leading: ${pads(l)[0]}, bottom: ${pads(l)[3]}, trailing: ${pads(l)[2]}))`]));
    if (size) out.push(size);
    if (fill) out.push(`    .background(${fill}, in: ${shape})`);
  } else if (k.text) {
    const px = k.fontSize ?? 16, w = `.${WEIGHTS[Math.round((k.fontWeight ?? 400) / 100) - 1] ?? "regular"}`;
    out.push(`Text(${quote(said(n))})`, `    .font(${k.font ? `.custom(${quote(k.font)}, size: ${n2(px)}).weight(${w})` : `.system(size: ${n2(px)}, weight: ${w})`})`);
    if (k.letterSpacing) out.push(`    .tracking(${n2(k.letterSpacing)})`);
    if (k.underline) out.push("    .underline()");
    if (k.strike) out.push("    .strikethrough()");
    if (k.maxLines && k.wrap) out.push(`    .lineLimit(${k.maxLines})`);
    out.push(`    .lineSpacing(${n2(Math.max(0, px * ((k.lineHeight ?? 1.25) - 1.2)))})`, `    .multilineTextAlignment(.${{ left: "leading", center: "center", right: "trailing" }[k.align ?? "center"]})`, `    .foregroundStyle(${named(doc, n, "textColor", k.textColor ?? "#1D1B29", swiftColor)})`, size);
    if (fill) out.push(`    .background(${fill}, in: ${shape})`);
  } else if (n.type === "image") out.push(`Image(${quote(n.name ?? "picture")})`, "    .resizable()", `    .aspectRatio(contentMode: .${k.fit === "contain" ? "fit" : "fill"})`, size, `    .clipShape(${shape})`);
  else {
    const inner = shades(n).filter((s) => s.inner).map((s) => `.shadow(.inner(color: ${swiftColor(s.color)}, radius: ${n2(s.blur)}, x: ${n2(s.x)}, y: ${n2(s.y)}))`).join("");
    out.push(shape, `    .fill(${fill || "Color.clear"}${inner})`);
    for (const f of k.fills ?? []) out.push(`    .overlay(${shape}.fill(${f.gradient ? swiftRun(n, f.gradient, f.opacity) : swiftColor(faded(f.color ?? "#000000", f.opacity))}))`);
    out.push(size);
  }
  if (!clear(k.stroke) && k.strokeWidth) out.push(`    .overlay(${shape}${k.strokeAlign === "inside" ? ".strokeBorder" : k.strokeAlign ? `.inset(by: ${n2(-k.strokeWidth / 2)}).stroke` : ".stroke"}(${named(doc, n, "stroke", k.stroke!, swiftColor)}, lineWidth: ${n2(k.strokeWidth)}))`);
  if (k.rotation) out.push(`    .rotationEffect(.degrees(${n2(k.rotation)}))`);
  if (k.blur) out.push(`    .blur(radius: ${n2(k.blur)})`);
  for (const f of shades(n)) if (!f.inner) out.push(`    .shadow(color: ${swiftColor(f.color)}, radius: ${n2(f.blur)}, x: ${n2(f.x)}, y: ${n2(f.y)})`);
  if (k.opacity !== undefined && k.opacity < 1) out.push(`    .opacity(${n2(k.opacity)})`);
  return out.filter(Boolean);
}

function compose(doc: Doc, n: TeqNode): string[] {
  const k = n.look, at = placeOf(doc, n), shape = n.type === "ellipse" ? "CircleShape" : k.corners ? `RoundedCornerShape(topStart = ${n2(k.corners[0])}.dp, topEnd = ${n2(k.corners[1])}.dp, bottomEnd = ${n2(k.corners[2])}.dp, bottomStart = ${n2(k.corners[3])}.dp)` : k.cornerRadius ? `RoundedCornerShape(${n2(k.cornerRadius)}.dp)` : "RectangleShape", m = ["Modifier"], g = k.gradient;
  if (!holderOf(doc, n)?.layout) m.push(`.offset(${at.x}.dp, ${at.y}.dp)`);
  if (!n.layout?.hug) m.push(`.size(${n2(k.width)}.dp, ${n2(k.height)}.dp)`);
  if (k.rotation) m.push(`.rotate(${n2(k.rotation)}f)`);
  if (k.opacity !== undefined && k.opacity < 1) m.push(`.alpha(${n2(k.opacity)}f)`);
  if (k.blur) m.push(`.blur(${n2(k.blur)}.dp)`);
  const cast = (f: MoreShadow) => `Shadow(radius = ${n2(f.blur * 2)}.dp${f.spread ? `, spread = ${n2(f.spread)}.dp` : ""}, color = ${hexColor(f.color)}, offset = DpOffset(${n2(f.x)}.dp, ${n2(f.y)}.dp))`;
  if (!k.text) for (const f of shades(n)) if (!f.inner) m.push(`.dropShadow(${shape}, ${cast(f)})`);
  const run = (g: NonNullable<Fill["gradient"]>, by = 1) => { const s = stopsOf(g).map((x) => `${n2(x.at)}f to ${hexColor(faded(x.color, by))}`).join(", "); return `Brush.${{ linear: Math.abs((g.angle ?? 0) % 180) === 90 ? "verticalGradient" : (g.angle ?? 0) % 180 === 0 ? "horizontalGradient" : "linearGradient", radial: "radialGradient", angular: "sweepGradient" }[g.type]}(${s})`; };
  if (g && n.type !== "text") m.push(`.background(${run(g)}, ${shape})`);
  else if (!clear(k.fill) && n.type !== "image") m.push(`.background(${named(doc, n, "fill", k.fill!, hexColor)}, ${shape})`);
  if (n.type !== "text") for (const f of k.fills ?? []) m.push(`.background(${f.gradient ? run(f.gradient, f.opacity) : hexColor(faded(f.color ?? "#000000", f.opacity))}, ${shape})`);
  if (!k.text) for (const f of shades(n)) if (f.inner) m.push(`.innerShadow(${shape}, ${cast(f)})`);
  if (!clear(k.stroke) && k.strokeWidth) m.push(`.border(${n2(k.strokeWidth)}.dp, ${named(doc, n, "stroke", k.stroke!, hexColor)}, ${shape})`);
  for (const f of k.strokes ?? []) m.push(`.border(${n2(f.width)}.dp, ${hexColor(f.color)}, ${shape})`);
  if (n.type === "image" || n.clip) m.push(`.clip(${shape})`);
  const l = n.layout;
  if (l) m.push(l.right === undefined && l.bottom === undefined ? `.padding(horizontal = ${n2(l.padding[0])}.dp, vertical = ${n2(l.padding[1])}.dp)` : `.padding(start = ${pads(l)[0]}.dp, top = ${pads(l)[1]}.dp, end = ${pads(l)[2]}.dp, bottom = ${pads(l)[3]}.dp)`);
  const mod = (pad: string) => [`${pad}modifier = ${m[0]}`, ...m.slice(1).map((x) => `${pad}    ${x}`)].join("\n") + ",";
  if (l) {
    const row = l.direction === "row", a = { start: row ? "Top" : "Start", center: row ? "CenterVertically" : "CenterHorizontally", end: row ? "Bottom" : "End" }[l.align];
    return [`${row ? "Row" : "Column"}(`, mod("    "), `    ${row ? "horizontalArrangement" : "verticalArrangement"} = ${l.justify === "between" ? "Arrangement.SpaceBetween" : `Arrangement.spacedBy(${n2(l.gap)}.dp)`},`, `    ${row ? "verticalAlignment" : "horizontalAlignment"} = Alignment.${a},`, ") {", "    // what is inside", "}"];
  }
  if (k.text) {
    const px = k.fontSize ?? 16;
    return ["Text(", `    text = ${quote(said(n)).replace(/\$/g, "\\$")},`, mod("    "), `    color = ${named(doc, n, "textColor", k.textColor ?? "#1D1B29", hexColor)},`, ...(k.font ? [`    // Add the font ${k.font}`] : []), `    fontSize = ${n2(px)}.sp,`, `    fontWeight = FontWeight(${k.fontWeight ?? 400}),`, `    lineHeight = ${n2(px * (k.lineHeight ?? 1.25))}.sp,`, ...(k.letterSpacing ? [`    letterSpacing = ${n2(k.letterSpacing)}.sp,`] : []), `    textAlign = TextAlign.${{ left: "Left", center: "Center", right: "Right" }[k.align ?? "center"]},`, ")"];
  }
  if (n.type === "image") return ["Image(", `    painter = painterResource(R.drawable.${slug(n.name ?? "picture").replace(/-/g, "_")}),`, "    contentDescription = null,", mod("    "), `    contentScale = ContentScale.${{ cover: "Crop", contain: "Fit", fill: "FillBounds" }[k.fit ?? "cover"]},`, ")"];
  return ["Box(", mod("    "), ")"];
}

function flutter(doc: Doc, n: TeqNode): string[] {
  const k = n.look, l = n.layout, g = k.gradient, deco: string[] = [], put = (s: string, by: string) => s.split("\n").map((x) => by + x).join("\n");
  if (g && n.type !== "text") {
    const s = stopsOf(g), c = `colors: [${s.map((x) => hexColor(x.color)).join(", ")}], stops: [${s.map((x) => n2(x.at)).join(", ")}]`, [x, y, a, b] = ends(n).map((v) => n2(v * 2 - 1));
    deco.push(g.type === "linear" ? `gradient: LinearGradient(begin: Alignment(${x}, ${y}), end: Alignment(${a}, ${b}), ${c}),` : g.type === "radial" ? `gradient: RadialGradient(${c}),` : `gradient: SweepGradient(${c}, transform: GradientRotation(${n2(((g.angle ?? 0) * Math.PI) / 180)})),`);
  } else if (!clear(k.fill) && n.type !== "image") deco.push(`color: ${named(doc, n, "fill", k.fill!, hexColor)},`);
  if (n.type === "image") deco.push(`image: DecorationImage(image: AssetImage('assets/${slug(n.name ?? "picture")}.png'), fit: BoxFit.${k.fit ?? "cover"}),`);
  if (n.type === "ellipse") deco.push(k.width === k.height ? "shape: BoxShape.circle," : `borderRadius: BorderRadius.all(Radius.elliptical(${n2(k.width / 2)}, ${n2(k.height / 2)})),`);
  else if (k.corners) deco.push(`borderRadius: BorderRadius.only(${["topLeft", "topRight", "bottomRight", "bottomLeft"].map((c, i) => `${c}: Radius.circular(${n2(k.corners![i])})`).join(", ")}),`);
  else if (k.cornerRadius) deco.push(`borderRadius: BorderRadius.circular(${n2(k.cornerRadius)}),`);
  if (!clear(k.stroke) && k.strokeWidth) deco.push(`border: Border.all(color: ${named(doc, n, "stroke", k.stroke!, hexColor)}, width: ${n2(k.strokeWidth)}, strokeAlign: BorderSide.strokeAlign${k.strokeAlign === "inside" ? "Inside" : k.strokeAlign ? "Outside" : "Center"}),`);
  // Flutter's radius for the same softness: its own sum is sigma = radius * 0.57735 + 0.5.
  const shade = shades(n).filter((f) => !f.inner).map((f) => `Shadow(color: ${hexColor(f.color)}, offset: Offset(${n2(f.x)}, ${n2(f.y)}), blurRadius: ${n2(Math.max(0, (f.blur - 0.5) / 0.57735))}${f.spread && !k.text ? `, spreadRadius: ${n2(f.spread)}` : ""})`);
  if (shade.length && !k.text) deco.push(`boxShadow: [${shade.map((f) => "Box" + f).join(", ")}],`);
  let child = "";
  if (k.text) {
    const s = quote(said(n)).replace(/\$/g, "\\$");
    child = ["Text(", `  ${s},`, `  textAlign: TextAlign.${k.align ?? "center"},`, ...(k.maxLines && k.wrap ? [`  maxLines: ${k.maxLines},`, "  overflow: TextOverflow.ellipsis,"] : []), "  style: TextStyle(", ...(k.font ? [`    fontFamily: ${quote(k.font)},`] : []), `    fontSize: ${n2(k.fontSize ?? 16)},`, `    fontWeight: FontWeight.w${Math.min(900, Math.max(100, Math.round((k.fontWeight ?? 400) / 100) * 100))},`, `    height: ${n2(k.lineHeight ?? 1.25)},`, ...(k.letterSpacing ? [`    letterSpacing: ${n2(k.letterSpacing)},`] : []), `    color: ${named(doc, n, "textColor", k.textColor ?? "#1D1B29", hexColor)},`, ...(k.underline || k.strike ? [`    decoration: ${k.underline && k.strike ? "TextDecoration.combine([TextDecoration.underline, TextDecoration.lineThrough])" : k.underline ? "TextDecoration.underline" : "TextDecoration.lineThrough"},`] : []), ...(shade.length ? [`    shadows: [${shade.join(", ")}],`] : []), "  ),", ")"].join("\n");
  } else if (l) child = [`${l.direction === "row" ? "Row" : "Column"}(`, `  spacing: ${n2(l.gap)},`, `  mainAxisAlignment: MainAxisAlignment.${l.justify === "between" ? "spaceBetween" : l.justify},`, `  crossAxisAlignment: CrossAxisAlignment.${l.align},`, "  children: [],", ")"].join("\n");
  let out = ["Container(", ...(l?.hug ? [] : [`  width: ${n2(k.width)},`, `  height: ${n2(k.height)},`]), ...(l ? [l.right === undefined && l.bottom === undefined ? `  padding: EdgeInsets.symmetric(horizontal: ${n2(l.padding[0])}, vertical: ${n2(l.padding[1])}),` : `  padding: EdgeInsets.fromLTRB(${pads(l).join(", ")}),`] : []), ...(deco.length ? ["  decoration: BoxDecoration(", ...deco.map((d) => `    ${d}`), "  ),"] : []), ...(child ? [`  child: ${put(child, "  ").trimStart()},`] : []), ")"].join("\n");
  if (k.rotation) out = `Transform.rotate(\n  angle: ${n2((k.rotation * Math.PI) / 180)},\n  child: ${put(out, "  ").trimStart()},\n)`;
  if (k.opacity !== undefined && k.opacity < 1) out = `Opacity(\n  opacity: ${n2(k.opacity)},\n  child: ${put(out, "  ").trimStart()},\n)`;
  return out.split("\n");
}

export interface Gap { x1: number; y1: number; x2: number; y2: number; by: number }
/** The gaps between two boxes: beside or above each other, or on all four sides when one is inside the other. */
export function gaps(a: Rect, b: Rect): Gap[] {
  const inside = (p: Rect, q: Rect) => p.x >= q.x - 0.01 && p.y >= q.y - 0.01 && p.x + p.width <= q.x + q.width + 0.01 && p.y + p.height <= q.y + q.height + 0.01;
  const out: Gap[] = [], line = (x1: number, y1: number, x2: number, y2: number) => { const by = n2(Math.hypot(x2 - x1, y2 - y1)); if (by >= 0.5) out.push({ x1, y1, x2, y2, by }); };
  const [p, q] = inside(b, a) && !inside(a, b) ? [b, a] : [a, b], cx = p.x + p.width / 2, cy = p.y + p.height / 2, pr = p.x + p.width, pb = p.y + p.height, qr = q.x + q.width, qb = q.y + q.height;
  if (inside(p, q)) { line(q.x, cy, p.x, cy); line(pr, cy, qr, cy); line(cx, q.y, cx, p.y); line(cx, pb, cx, qb); return out; }
  // Across from the middle of the stretch they share, or of the first one.
  const mid = (lo: number, hi: number, own: number) => (lo < hi ? (lo + hi) / 2 : own), y = mid(Math.max(p.y, q.y), Math.min(pb, qb), cy), x = mid(Math.max(p.x, q.x), Math.min(pr, qr), cx);
  if (pr <= q.x) line(pr, y, q.x, y); else if (qr <= p.x) line(qr, y, p.x, y);
  if (pb <= q.y) line(x, pb, x, q.y); else if (qb <= p.y) line(x, qb, x, p.y);
  if (!out.length) { line(Math.min(p.x, q.x), cy, Math.max(p.x, q.x), cy); line(Math.min(pr, qr), cy, Math.max(pr, qr), cy); line(cx, Math.min(p.y, q.y), cx, Math.max(p.y, q.y)); line(cx, Math.min(pb, qb), cx, Math.max(pb, qb)); }
  return out;
}
/** What to measure to: the layer under the pointer, or else what holds the picked one, or the screen. */
export function measured(doc: Doc, n: TeqNode, over: string): Gap[] {
  const to = find(doc, over), h = holderOf(doc, n);
  return gaps(boxOf(n), to && to.id !== n.id ? boxOf(to) : h ? boxOf(h) : { x: 0, y: 0, width: doc.board.width, height: doc.board.height });
}
