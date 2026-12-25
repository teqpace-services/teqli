// Turns the selected frame into a .teq design. MPL-2.0.
// To try it: in the Figma desktop app, Plugins, Development, Import plugin from manifest, and pick manifest.json.

const r = (v) => Math.round(v * 100) / 100;
const hex = (c, a = 1) => "#" + [c.r, c.g, c.b, ...(a < 1 ? [a] : [])].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
const seen = (list) => (Array.isArray(list) ? list.filter((p) => p.visible !== false) : []);

/** Figma's outlines are measured from the top left and may use Q; ours from the middle, with M, L, C and Z. */
function outline(data, w, h) {
  const out = [];
  let x = 0, y = 0;
  for (const [, c, rest] of data.matchAll(/([MLCQZ])([^MLCQZ]*)/gi)) {
    const n = (rest.match(/-?[\d.]+(?:e-?\d+)?/gi) || []).map(Number), p = (i) => `${r(n[i] - w / 2)} ${r(n[i + 1] - h / 2)}`, k = c.toUpperCase();
    if (k === "Z") { out.push("Z"); continue; }
    const step = k === "C" ? 6 : k === "Q" ? 4 : 2;
    for (let i = 0; i + step <= n.length; i += step) {
      if (k === "Q") {
        const [a, b, ex, ey] = n.slice(i, i + 4), at = (u, v) => `${r(u - w / 2)} ${r(v - h / 2)}`;
        out.push(`C${at(x + (2 / 3) * (a - x), y + (2 / 3) * (b - y))} ${at(ex + (2 / 3) * (a - ex), ey + (2 / 3) * (b - ey))} ${at(ex, ey)}`);
      } else out.push(k === "C" ? `C${p(i)} ${p(i + 2)} ${p(i + 4)}` : `${k === "M" && i === 0 ? "M" : "L"}${p(i)}`);
      x = n[i + step - 2]; y = n[i + step - 1];
    }
  }
  return out.join("");
}

function gradientOf(p, n) {
  const type = { GRADIENT_LINEAR: "linear", GRADIENT_RADIAL: "radial", GRADIENT_ANGULAR: "angular", GRADIENT_DIAMOND: "radial" }[p.type];
  if (!type) return null;
  const g = { type, stops: p.gradientStops.map((s) => ({ at: r(s.position), color: hex(s.color, (s.color.a === undefined ? 1 : s.color.a) * (p.opacity === undefined ? 1 : p.opacity)) })) };
  // The transform goes from the box to the gradient. Turned around, it says which way the gradient runs in the box.
  if (type !== "radial" && p.gradientTransform) { const [[a, c], [b, d]] = p.gradientTransform, det = a * d - b * c || 1; g.angle = Math.round((Math.atan2((-b * n.height) / det, (d * n.width) / det) * 180) / Math.PI); }
  return g;
}

const BLEND = { MULTIPLY: "multiply", SCREEN: "screen", OVERLAY: "overlay", DARKEN: "darken", LIGHTEN: "lighten", COLOR_DODGE: "color-dodge", COLOR_BURN: "color-burn", HARD_LIGHT: "hard-light", SOFT_LIGHT: "soft-light", DIFFERENCE: "difference", EXCLUSION: "exclusion", HUE: "hue", SATURATION: "saturation", COLOR: "color", LUMINOSITY: "luminosity" };
const WEIGHTS = [["thin", 100], ["extralight", 200], ["ultralight", 200], ["light", 300], ["medium", 500], ["semibold", 600], ["demibold", 600], ["extrabold", 800], ["ultrabold", 800], ["black", 900], ["heavy", 900], ["bold", 700]];
const weightOf = (style) => { const s = String(style).toLowerCase().replace(/[ -]/g, ""), w = WEIGHTS.find(([n]) => s.includes(n)); return w ? w[1] : 400; };
const HOLDS = ["FRAME", "COMPONENT", "COMPONENT_SET", "INSTANCE", "SECTION"];

async function convert(root) {
  const doc = { format: "teq", formatVersion: "0.0.8", name: root.name, board: { id: "board", width: r(root.width), height: r(root.height) }, inputs: [], nodes: [], assets: {} };
  const lost = new Set(), fonts = new Set(), [[a0, c0, e0], [b0, d0, f0]] = root.absoluteTransform, det = a0 * d0 - b0 * c0;
  const id = (n) => "f" + n.id.replace(/[^a-z0-9]/gi, "_");
  let spare = 0;

  /** Where a layer's middle is on the board, and how far it's turned. */
  function place(n) {
    const [[a, c, e], [b, d, f]] = n.absoluteTransform, w = n.width, h = n.height;
    const px = a * (w / 2) + c * (h / 2) + e - e0, py = b * (w / 2) + d * (h / 2) + f - f0;
    const look = { x: r((d0 * px - c0 * py) / det), y: r((a0 * py - b0 * px) / det), width: r(w), height: r(h) };
    const turn = r(((Math.atan2(b, a) - Math.atan2(b0, a0)) * 180) / Math.PI);
    if (turn) look.rotation = turn;
    if (a * d - b * c < 0) lost.add("flipped layers");
    return look;
  }
  function dress(n, look) {
    if (n.opacity !== undefined && n.opacity < 1) look.opacity = r(n.opacity);
    if (BLEND[n.blendMode]) look.blend = BLEND[n.blendMode];
    for (const e of seen(n.effects)) {
      // Figma's blur is twice a Gaussian's standard deviation.
      if ((e.type === "DROP_SHADOW" && (look.shadow || e.spread)) || e.type === "INNER_SHADOW") (look.shadows = look.shadows || []).push({ x: r(e.offset.x), y: r(e.offset.y), blur: r(e.radius / 2), color: hex(e.color, e.color.a), ...(e.spread && { spread: r(e.spread) }), ...(e.type === "INNER_SHADOW" && { inner: true }) });
      else if (e.type === "DROP_SHADOW") look.shadow = { x: r(e.offset.x), y: r(e.offset.y), blur: r(e.radius / 2), color: hex(e.color, e.color.a) };
      else if (e.type === "LAYER_BLUR") look.blur = r(e.radius / 2);
      else if (e.type === "BACKGROUND_BLUR") look.backBlur = r(e.radius / 2);
      else lost.add("textures and glass");
    }
  }
  function colour(n, look) {
    // The lowest one is the fill, and the others lie on top of it.
    const fills = seen(n.fills).filter((p) => p.type !== "IMAGE").map((p) => (p.type === "SOLID" ? { color: hex(p.color, p.opacity === undefined ? 1 : p.opacity) } : { gradient: gradientOf(p, n) })).filter((f) => f.color || f.gradient || void lost.add("pattern and video fills"));
    const [base, ...more] = fills;
    if (base && base.color) look.fill = base.color; else if (base) look.gradient = base.gradient;
    if (more.length) look.fills = more;
    const lines = seen(n.strokes), line = lines[0];
    if (line) {
      const width = typeof n.strokeWeight === "number" ? n.strokeWeight : n.strokeTopWeight || 1;
      look.stroke = line.type === "SOLID" ? hex(line.color, line.opacity === undefined ? 1 : line.opacity) : hex(line.gradientStops ? line.gradientStops[0].color : { r: 0, g: 0, b: 0 });
      look.strokeWidth = r(width);
      if (line.type !== "SOLID") lost.add("gradient outlines");
      if (n.dashPattern && n.dashPattern.length) look.dash = n.dashPattern.map(r);
      if (n.strokeCap === "ROUND" || n.strokeCap === "SQUARE") look.cap = n.strokeCap.toLowerCase();
      if (n.strokeJoin === "ROUND" || n.strokeJoin === "BEVEL") look.join = n.strokeJoin.toLowerCase();
      const side = n.type === "LINE" || (n.type === "VECTOR" && !(n.fillGeometry && n.fillGeometry.length)) ? "" : { INSIDE: "inside", OUTSIDE: "outside" }[n.strokeAlign];
      if (side) look.strokeAlign = side;
      const rest = lines.slice(1).filter((l) => l.type === "SOLID").map((l) => ({ color: hex(l.color, l.opacity === undefined ? 1 : l.opacity), width: r(width), ...(side && { align: side }) }));
      if (rest.length) look.strokes = rest;
    }
  }
  const corner = (n, look) => {
    if (typeof n.cornerRadius === "number") { if (n.cornerRadius) look.cornerRadius = r(Math.min(n.cornerRadius, n.width / 2, n.height / 2)); }
    else if (n.topLeftRadius !== undefined) { look.corners = [n.topLeftRadius, n.topRightRadius, n.bottomRightRadius, n.bottomLeftRadius].map(r); }
  };
  async function picture(n, parent) {
    const fills = seen(n.fills).filter((p) => p.type === "IMAGE" && p.imageHash), p = fills[fills.length - 1];
    if (!p) return false;
    if (!doc.assets[p.imageHash]) {
      const image = figma.getImageByHash(p.imageHash);
      if (!image) return false;
      const bytes = await image.getBytesAsync(), size = await image.getSizeAsync();
      const type = bytes[0] === 0x89 ? "image/png" : bytes[0] === 0xff ? "image/jpeg" : bytes[0] === 0x47 ? "image/gif" : "image/webp";
      doc.assets[p.imageHash] = { type, data: figma.base64Encode(bytes), name: n.name, width: size.width, height: size.height };
    }
    if (p.scaleMode === "TILE") lost.add("repeated pictures");
    const look = Object.assign(place(n), { image: p.imageHash, fit: p.scaleMode === "FIT" ? "contain" : "cover" });
    if (p.opacity !== undefined && p.opacity < 1) look.opacity = r(p.opacity);
    corner(n, look);
    doc.nodes.push({ id: `${id(n)}_pic${spare++}`, type: "image", name: n.name, look, ...(parent && { rig: { parent } }) });
    return doc.nodes[doc.nodes.length - 1];
  }
  function layout(n) {
    if (n.layoutMode !== "HORIZONTAL" && n.layoutMode !== "VERTICAL") return null;
    const kids = n.children.filter((c) => c.visible);
    if (kids.some((c) => c.layoutPositioning !== "ABSOLUTE" && (c.rotation || c.isMask))) return null;
    const along = { MIN: "start", CENTER: "center", MAX: "end", SPACE_BETWEEN: "between" };
    return { direction: n.layoutMode === "HORIZONTAL" ? "row" : "column", gap: r(n.itemSpacing), padding: [r(n.paddingLeft), r(n.paddingTop)], ...(n.paddingRight !== n.paddingLeft && { right: r(n.paddingRight) }), ...(n.paddingBottom !== n.paddingTop && { bottom: r(n.paddingBottom) }), align: along[n.counterAxisAlignItems] || "start", justify: along[n.primaryAxisAlignItems] || "start", ...(n.layoutWrap === "WRAP" && { wrap: true }), ...(n.primaryAxisSizingMode === "AUTO" && { hug: true }) };
  }
  function words(n, look) {
    const all = n.getStyledTextSegments(["fontName", "fontSize", "fills", "lineHeight", "letterSpacing", "textDecoration", "textCase", "listOptions"]);
    if (!all.length) return false;
    const dressed = (s) => { const p = seen(s.fills).filter((f) => f.type === "SOLID").pop(); if (s.fontName.family !== "Inter") fonts.add(s.fontName.family); return { fontWeight: weightOf(s.fontName.style), fontSize: r(s.fontSize), textColor: p ? hex(p.color, p.opacity === undefined ? 1 : p.opacity) : "#000000", font: s.fontName.family, underline: s.textDecoration === "UNDERLINE", strike: s.textDecoration === "STRIKETHROUGH" }; };
    // The look most of the words have is the text's own; the others are runs.
    const much = {}; for (const g of all) { const k = JSON.stringify(dressed(g)); much[k] = (much[k] || 0) + (g.end - g.start || 0); }
    const first = all.reduce((a, b) => (much[JSON.stringify(dressed(b))] > much[JSON.stringify(dressed(a))] ? b : a));
    const one = (key) => all.every((s) => JSON.stringify(s[key]) === JSON.stringify(first[key]));
    if (!one("lineHeight") || !one("letterSpacing")) lost.add("line heights and letter spacing that differ inside a text");
    const own = dressed(first), runs = [];
    for (const s of all) { const d = dressed(s), run = { from: s.start, to: s.end }; for (const p in d) if (d[p] !== own[p]) run[p] = d[p]; if (Object.keys(run).length > 2) runs.push(run); }
    if (runs.length) look.runs = runs;
    if (own.underline) look.underline = true;
    if (own.strike) look.strike = true;
    const how = { UPPER: "upper", LOWER: "lower", TITLE: "title" }[first.textCase], list = first.listOptions && { ORDERED: "numbers", UNORDERED: "bullets" }[first.listOptions.type];
    if (how && one("textCase")) look.case = how; else if (!one("textCase")) lost.add("capitals in part of a text");
    if (list && one("listOptions")) look.list = list; else if (!one("listOptions")) lost.add("lists in part of a text");
    if (n.textTruncation === "ENDING" && n.maxLines) look.maxLines = n.maxLines;
    const paint = seen(first.fills).filter((p) => p.type === "SOLID").pop(), size = first.fontSize;
    look.text = n.characters.replace(/[\u2028\u2029]/g, "\n");
    look.fontSize = r(size);
    look.fontWeight = weightOf(first.fontName.style);
    look.textColor = paint ? hex(paint.color, paint.opacity === undefined ? 1 : paint.opacity) : "#000000";
    look.align = { LEFT: "left", CENTER: "center", RIGHT: "right", JUSTIFIED: "left" }[n.textAlignHorizontal];
    if (first.fontName.family !== "Inter") { look.font = first.fontName.family; fonts.add(first.fontName.family); }
    if (first.lineHeight.unit !== "AUTO") look.lineHeight = r(first.lineHeight.unit === "PIXELS" ? first.lineHeight.value / size : first.lineHeight.value / 100);
    const gap = first.letterSpacing.unit === "PIXELS" ? first.letterSpacing.value : (first.letterSpacing.value / 100) * size;
    if (gap) look.letterSpacing = r(gap);
    if (n.textAutoResize !== "WIDTH_AND_HEIGHT") look.wrap = true;
    return true;
  }

  async function walk(n, parent, inLayout, mask) {
    if (!n.visible || !n.width && !n.height) return null;
    const node = { id: id(n), type: "rect", name: n.name, look: place(n), ...(parent && { rig: { parent } }) }, look = node.look;
    if (inLayout) { const pin = {}; if (n.layoutPositioning === "ABSOLUTE") pin.free = true; if (n.layoutGrow === 1) pin.grow = true; if (n.layoutAlign === "STRETCH") pin.stretch = true; if (pin.free || pin.grow || pin.stretch) node.pin = pin; }
    if (mask) node.mask = mask;
    dress(n, look);
    const holds = HOLDS.includes(n.type);
    if (holds || n.type === "GROUP") {
      node.type = holds ? "frame" : "group";
      const flow = holds ? layout(n) : null;
      if (holds) { corner(n, look); colour(n, look); if (n.clipsContent) node.clip = true; if (flow) node.layout = flow; }
      doc.nodes.push(node);
      if (holds && await picture(n, node.id)) { if (flow) delete node.layout; }
      let cut = "";
      for (const c of n.children) {
        const made = await walk(c, node.id, !!node.layout, cut);
        if (c.isMask && made) cut = made.id;
      }
      return node;
    }
    if (n.type === "TEXT") { node.type = "text"; if (!words(n, look)) return null; doc.nodes.push(node); return node; }
    if (n.type === "RECTANGLE" || n.type === "ELLIPSE") {
      const part = n.arcData && (n.arcData.innerRadius || Math.abs(n.arcData.endingAngle - n.arcData.startingAngle) < 6.28);
      if (n.type === "RECTANGLE") {
        const pic = await picture(n, parent);
        if (pic) { Object.assign(pic, { id: node.id }, node.pin && { pin: node.pin }, mask && { mask }); dress(n, pic.look); if (seen(n.strokes).length) lost.add("outlines on pictures"); return pic; }
        corner(n, look);
      } else if (seen(n.fills).some((p) => p.type === "IMAGE")) lost.add("pictures in round shapes");
      if (!part) { node.type = n.type === "ELLIPSE" ? "ellipse" : "rect"; colour(n, look); doc.nodes.push(node); return node; }
    }
    if (n.type === "LINE") { node.type = "path"; look.path = `M${r(-n.width / 2)} 0L${r(n.width / 2)} 0`; colour(n, look); delete look.fill; doc.nodes.push(node); return node; }
    // Everything else is drawn from its outline.
    const closed = n.fillGeometry && n.fillGeometry.length && seen(n.fills).length ? n.fillGeometry : null, shapes = closed || n.vectorPaths || n.fillGeometry;
    if (!shapes || !shapes.length) { lost.add(`${String(n.type).toLowerCase().replace(/_/g, " ")} layers`); return null; }
    node.type = "path";
    look.path = shapes.map((s) => outline(s.data, n.width, n.height)).join("");
    if (shapes.some((s) => s.windingRule === "EVENODD")) look.evenOdd = true;
    colour(n, look);
    if (!closed) { delete look.fill; delete look.gradient; }
    doc.nodes.push(node);
    return node;
  }

  const fills = seen(root.fills), solid = fills[fills.length - 1];
  if (solid && solid.type === "SOLID") doc.board.background = hex(solid.color, solid.opacity === undefined ? 1 : solid.opacity);
  if (HOLDS.includes(root.type) || root.type === "GROUP") {
    if (solid && solid.type !== "SOLID" && solid.type !== "IMAGE") { const look = place(root); colour(root, look); doc.nodes.push({ id: "background", type: "rect", name: "Background", look }); }
    if (HOLDS.includes(root.type)) await picture(root, "");
    let cut = "";
    for (const c of root.children) { const made = await walk(c, "", false, cut); if (c.isMask && made) cut = made.id; }
  } else { delete doc.board.background; await walk(root, "", false, ""); }
  if (!Object.keys(doc.assets).length) delete doc.assets;
  return { doc, lost: [...lost], fonts: [...fonts] };
}

/** The file's variables as a design tokens file, which Teqli's Style page brings in. A mode called Dark becomes the dark look. */
async function variablesFile(api) {
  const collections = await api.variables.getLocalVariableCollectionsAsync(), out = {}, skipped = new Set();
  const many = collections.length > 1, all = new Map();
  for (const c of collections) for (const id of c.variableIds) { const v = await api.variables.getVariableByIdAsync(id); if (v) all.set(id, { v, c }); }
  const pathOf = (v, c) => [...(many ? [c.name] : []), ...v.name.split("/")].map((p) => p.replace(/[{}.$]/g, "").trim()).filter(Boolean);
  const write = (v, value) => {
    if (value && value.type === "VARIABLE_ALIAS") { const to = all.get(value.id); return to ? `{${pathOf(to.v, to.c).join(".")}}` : undefined; }
    if (v.resolvedType === "COLOR") return hex(value, value.a === undefined ? 1 : value.a);
    if (v.resolvedType === "FLOAT") return `${r(value)}px`;
    return undefined;
  };
  for (const { v, c } of all.values()) {
    if (v.resolvedType !== "COLOR" && v.resolvedType !== "FLOAT") { skipped.add(v.resolvedType.toLowerCase()); continue; }
    const light = c.modes.find((m) => !/dark/i.test(m.name)) || c.modes[0], dark = c.modes.find((m) => m !== light && /dark/i.test(m.name));
    const value = write(v, v.valuesByMode[light.modeId]), darkValue = dark && write(v, v.valuesByMode[dark.modeId]);
    if (value === undefined) continue;
    const parts = pathOf(v, c);
    let at = out;
    for (const p of parts.slice(0, -1)) at = at[p] = at[p] || {};
    at[parts[parts.length - 1]] = { $type: v.resolvedType === "COLOR" ? "color" : "dimension", $value: value, ...(darkValue !== undefined && darkValue !== value && { $extensions: { "com.teqli": { dark: darkValue } } }) };
  }
  return { tokens: out, count: all.size - [...all.values()].filter(({ v }) => v.resolvedType !== "COLOR" && v.resolvedType !== "FLOAT").length, skipped: [...skipped] };
}

if (typeof figma !== "undefined") {
  figma.showUI(__html__, { width: 320, height: 380, themeColors: true });
  const look = async () => {
    const [root, ...others] = figma.currentPage.selection;
    if (!root || others.length) return figma.ui.postMessage({ pick: true });
    try { figma.ui.postMessage(await convert(root)); } catch (e) { figma.ui.postMessage({ error: String((e && e.message) || e) }); }
  };
  figma.on("selectionchange", look);
  figma.ui.onmessage = async (m) => {
    if (m === "ready") look();
    else if (m === "variables") { try { figma.ui.postMessage({ variables: await variablesFile(figma) }); } catch (e) { figma.ui.postMessage({ variables: { error: String((e && e.message) || e) } }); } }
    else if (m.open) figma.openExternal(m.open);
  };
}
