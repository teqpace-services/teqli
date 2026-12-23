#!/usr/bin/env node
// The Teqli connector for Claude: an MCP server on this computer that makes and changes .teq designs,
// shows Claude what they look like, and exports them. It talks MCP over stdin and stdout and needs only Node 20.
// MPL-2.0, as it carries the editor's code (kit.js, built from editor/src/lib/agent.ts).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { deflateRawSync } from "node:zlib";

const here = new URL(".", import.meta.url);
const bindings = new URL("../bindings/", here);
const CLI = new URL("../cli/teqli.js", here);
const HOME = process.env.TEQLI_HOME || join(homedir(), "Documents", "Teqli");
const SITE = (process.env.TEQLI_SITE || "https://teqli.teqpace.com/").replace(/\/?$/, "/");
const bytes = (path) => new Uint8Array(readFileSync(new URL(path, bindings)));

// ---- the engine, the drawing and the editor's own code, loaded once --------------------------------

let ready;
function load() {
  return (ready ??= (async () => {
    const kit = await import(new URL("kit.js", here));
    const { loadTeqli } = await import(new URL("web/teqli.js", bindings));
    const { documentSvg } = await import(new URL("web/player.js", bindings));
    const render = await import(new URL("render/render.js", bindings));
    const { fontMeasure } = await import(new URL("render/merge.js", bindings));
    // Text is fitted with the same font the pictures are drawn in.
    kit.setMeasure(fontMeasure(render.FALLBACK_FONTS.map((f) => ({ family: "Inter", weight: +f.match(/\d+/)[0], bytes: bytes(`render/${f}`) }))));
    const engine = await loadTeqli(bytes("web/teqli.wasm"));
    return { kit, engine, documentSvg, render };
  })());
}

class Wrong extends Error {}

// ---- files --------------------------------------------------------------------------------------------

const slug = (s) => (s || "design").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "design";
const where = (path) => {
  if (!path) throw new Wrong("Say which design: the path of its .teq.json file.");
  const full = isAbsolute(path) ? path : resolve(HOME, path.replace(/^~\//, `${homedir()}/`));
  return path.startsWith("~/") ? join(homedir(), path.slice(2)) : full;
};
function readDoc(path) {
  const file = where(path);
  if (!existsSync(file)) throw new Wrong(`${file} isn't there.`);
  try { return { file, doc: JSON.parse(readFileSync(file, "utf8")) }; } catch (e) { throw new Wrong(`${file} isn't a .teq file: ${e.message}`); }
}
/** Checked by the engine that plays it before it is written, so a broken design never replaces a good one. */
async function writeDoc(file, doc) {
  const { kit, engine } = await load(), tidy = kit.tidy(doc), text = JSON.stringify(tidy, null, 2) + "\n";
  for (const id of kit.screens(tidy).flatMap((p) => p.screens.map((s) => s.id))) {
    const one = tidy.screens?.length ? kit.screen(tidy, id) : tidy;
    try { engine.load(JSON.stringify(one)).free(); } catch (e) { throw new Wrong(`${tidy.screens?.length ? `The screen "${one.board.name}"` : "The design"} would not play, so it wasn't saved: ${e.message}`); }
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
function newFile(path, name) {
  if (path) { const f = where(path); return /\.json$/.test(f) ? f : `${f}.teq.json`; }
  let f = join(HOME, `${slug(name)}.teq.json`);
  for (let i = 2; existsSync(f); i++) f = join(HOME, `${slug(name)}-${i}.teq.json`);
  return f;
}

// ---- pictures ------------------------------------------------------------------------------------------

/** A PNG of the design, as it is drawn or at a moment, no bigger than `most` pixels across. */
async function picture(doc, o = {}) {
  const { engine, documentSvg, render } = await load(), scene = engine.load(JSON.stringify(doc));
  try {
    for (const [id, v] of Object.entries(o.inputs ?? {})) if (!scene.setInput(id, v)) throw new Wrong(`There is no input called "${id}".`);
    const moving = o.at !== undefined || o.inputs || o.timeline;
    if (o.timeline) { if (!scene.seek(o.timeline, o.at ?? 0)) throw new Wrong(`There is no timeline called "${o.timeline}".`); }
    else if (moving) scene.advance(Math.round((o.at ?? 0) * 120));
    const svg = documentSvg(scene.doc, moving ? scene : undefined), { width, height } = doc.board;
    const r = await render.createRenderer(bytes("render/render.wasm"), [...render.FALLBACK_FONTS.map((f) => bytes(`render/${f}`)), ...render.documentFonts(doc)]);
    const scale = Math.min(2, (o.most ?? 900) / Math.max(width, height));
    return Buffer.from(r.render(svg, "png", { scale })).toString("base64");
  } finally { scene.free(); }
}
const image = (data) => ({ type: "image", data, mimeType: "image/png" });

/** Every screen of a page in one picture, where they stand in the editor, with their names. */
async function overview(doc, page, most = 1400) {
  const { kit, render } = await load(), { screens } = page, x0 = Math.min(...screens.map((s) => s.x)), y0 = Math.min(...screens.map((s) => s.y));
  const width = Math.max(...screens.map((s) => s.x + s.width)) - x0, height = Math.max(...screens.map((s) => s.y + s.height)) - y0;
  const k = most / Math.max(width, height), top = 22, esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  let inside = "";
  for (const s of screens) {
    const png = await picture(kit.screen(doc, s.id), { most: Math.max(s.width, s.height) * k }), x = (s.x - x0) * k + 12, y = (s.y - y0) * k + top;
    inside += `<text x="${x}" y="${y - 5}" font-family="Inter" font-size="12" fill="#444444">${esc(s.name)}</text><image x="${x}" y="${y}" width="${s.width * k}" height="${s.height * k}" href="data:image/png;base64,${png}"/>`;
  }
  const w = Math.ceil(width * k) + 24, h = Math.ceil(height * k) + top + 12;
  const r = await render.createRenderer(bytes("render/render.wasm"), render.FALLBACK_FONTS.map((f) => bytes(`render/${f}`)));
  return Buffer.from(r.render(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#E6E6EA"/>${inside}</svg>`, "png", { scale: 1 })).toString("base64");
}
const overviews = async (doc) => { const { kit } = await load(), out = []; for (const p of kit.screens(doc)) out.push(text(p.name), image(await overview(doc, p))); return out; };

/** A short film of the design's first seconds, for the view in the chat: it can't run the engine itself. */
async function film(doc, seconds = 2.5, fps = 8) {
  const { engine, documentSvg, render } = await load(), scene = engine.load(JSON.stringify(doc));
  try {
    const r = await render.createRenderer(bytes("render/render.wasm"), [...render.FALLBACK_FONTS.map((f) => bytes(`render/${f}`)), ...render.documentFonts(doc)]);
    const scale = Math.min(1, 420 / Math.max(doc.board.width, doc.board.height)), frames = [];
    for (let i = 0; i < seconds * fps; i++) {
      if (i) scene.advance(Math.round(120 / fps));
      frames.push(Buffer.from(r.render(documentSvg(scene.doc, scene), "jpg", { scale, quality: 72 })).toString("base64"));
    }
    // A design that never changes needs only one.
    return frames.every((f) => f === frames[0]) ? frames.slice(0, 1) : frames;
  } finally { scene.free(); }
}
const moves = (doc) => !!(doc.timelines?.length || doc.nodes?.some((n) => n.behavior || n.tracks));

// ---- the view in the chat (MCP Apps), for hosts that show one ------------------------------------------------

const VIEW_URI = "ui://teqli/design.html", VIEW_TYPE = "text/html;profile=mcp-app";
let showsViews = false;
/** What the view needs, besides what Claude is told. Only sent where a view will show it. */
async function forView(all, file, screen) {
  if (!showsViews) return undefined;
  const { kit } = await load(), doc = kit.screen(all, screen);
  return { name: doc.name ?? basename(file), file, width: doc.board.width, height: doc.board.height, fps: 8, frames: await film(doc, moves(doc) ? 3 : 0.1), play: await link(all, "play"), editor: await link(all, "editor") };
}
const VIEW = readFileSync(new URL("view.html", here), "utf8");

// ---- links ------------------------------------------------------------------------------------------------

const openPage = (url) => (process.env.TEQLI_NO_BROWSER ? Promise.resolve() : run(process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open", [url]));

/** The whole design in a link. What follows the # stays in the browser: it never reaches a server. */
async function link(doc, page) {
  const { kit } = await load(), packed = deflateRawSync(Buffer.from(JSON.stringify(kit.tidy(doc)))).toString("base64url");
  return `${SITE}${page === "play" ? "play/" : "editor/"}#${packed}`;
}

// ---- what Claude can do -----------------------------------------------------------------------------------

const LOOK = "Look fields: left, top, width, height (board units; left/top place the top-left corner, or give x/y for the centre), rotation, opacity 0-1, fill, stroke, strokeWidth, cornerRadius, gradient {type: linear|radial|angular, angle, stops: [{at 0-1, color}]}, shadow {x, y, blur, color}, blur. Text: text, textColor, fontSize, fontWeight, align left|center|right, lineHeight, letterSpacing. Colours are #RRGGBB or #RRGGBBAA. Set a field to null to remove it.";
const PATH = { type: "string", description: `The design's .teq.json file. A bare name is looked for in ${HOME}.` };
const SCREEN = { type: "string", description: "In a project of many screens: which one, by name or id. Default: the one it opens on." };
const TOOLS = [
  {
    name: "teqli_catalog",
    title: "What Teqli has",
    description: "Look up what designs can be made from: templates (ready designs for posts, flyers, cards, invitations, price lists...), sizes, palettes, life presets (ways for a layer to move and react), personalities, library elements (buttons, forms, cards, charts... for app screens) and Teqon icons (986). Search before making a design or adding an icon or element.",
    inputSchema: { type: "object", properties: {
      what: { type: "string", enum: ["templates", "sizes", "palettes", "presets", "personalities", "elements", "icons"] },
      search: { type: "string", description: "Words to look for, like \"wedding\" or \"heart\". Empty lists everything (icons: the first 60)." },
      category: { type: "string", description: "Templates only: Church, Business, Events, Birthdays, Social, Food, School, Health, Property, Jobs, Shop or Print." },
    }, required: ["what"] },
    annotations: { readOnlyHint: true },
  },
  {
    name: "teqli_create",
    title: "Make a design",
    description: `Make a new Teqli design and save it as a .teq.json file (in ${HOME} unless a path is given). From a template, Teqli lays the words out to fit and keeps colours shared, so palette and size changes work later. Or start blank at any size. Returns the file, its layers and a picture.`,
    inputSchema: { type: "object", properties: {
      template: { type: "string", description: "A template id from teqli_catalog, like \"church-sunday-service\". Leave out for a blank board." },
      words: { type: "object", description: "Templates only: words in place of the template's. Fields: over (small line above the title), title, sub, button, foot, by, big, unit, icon (a Teqon name), rows ([[icon, text], ...] or for prices [[name, price], ...]). An empty string removes one.", additionalProperties: true },
      palette: { type: "string", description: "Templates only: teqpace, navy, forest, sun, berry, ocean, royal, clay, night, mint, sky or gold." },
      size: { type: "string", description: "square, portrait, story, wide, flyer, card, badge, certificate or rollup. Templates: draws it again at that size. Blank: sets the board." },
      kind: { type: "string", enum: ["graphic", "print", "app", "component", "animated"], description: "Blank only. app is a phone screen (390 × 844)." },
      width: { type: "number" }, height: { type: "number" },
      background: { type: "string", description: "Blank only: the board colour." },
      name: { type: "string", description: "The design's name, also used for the file name." },
      path: { type: "string", description: "Where to save it. Optional." },
    } },
  },
  {
    name: "teqli_read",
    title: "Read a design",
    description: "The layers of a design (in a project of many screens, its pages, screens and one screen's layers) with their ids, places, sizes, words and colours, its shared colours (follows: shows which a layer uses), its timelines and inputs. Read before changing a design you haven't seen. Set picture to see it too.",
    inputSchema: { type: "object", properties: { path: PATH, screen: SCREEN, picture: { type: "boolean" } }, required: ["path"] },
    annotations: { readOnlyHint: true },
  },
  {
    name: "teqli_edit",
    title: "Change a design",
    description: `Make changes to a design, in order, and save it. All or nothing: if one change can't be made, the file is left as it was. Returns what changed and a picture: look at it and fix what is off. Changes ({op: ...}):
- set {id, look, name}: change a layer. ${LOOK} Changing a colour by hand stops that layer following a shared colour.
- add {type: rect|ellipse|text|path|icon|image|frame|group, id, name, look, icon (with type icon: a Teqon name), iconStyle (line, mono, solid, duo, default duo; fill is the main colour, stroke the second), image (with type image: {path} of a PNG, JPG, WebP or GIF), inside (a frame or group id)}. New layers go in front.
- element {kind, props, x, y, width, inside}: a ready element from the library (button, text field, card, tabs, chart...), with its looks and states. x, y is its centre. See teqli_catalog elements for kinds and props.
- element_props {id, props}: change what an element says or is set to.
- remove {ids}, order {ids, to: up|down|top|bottom}.
- alive {id, preset}: bring a layer to life with a preset: bounce-in, slide-up, writes itself, breathing, floating, shy, playful, icon presets... See teqli_catalog presets.
- still {id}: take its life away. personality {id, preset, sliders {energy, curiosity, shyness, playfulness, calm 0-1}}.
- colour {id, value}: change a shared colour everywhere it is used (ids are in teqli_read's colours). palette {palette}: all of a template's colours at once.
- board {size | width, height, background, name}: resize (layers move and scale to fit), or recolour the board.
Screens: keep an app, a game or a set of designs that belong together in ONE project, so the person gets one link to all of it. Any change can say screen (a name or id); without it, changes go to the screen last added or named.
- screen_add {name, page, size | width, height, background, copy (a screen to copy)}: a new screen, as big as the current one unless told. page is a page's name, made if it isn't there. The changes after it go on it.
- screen_set {screen, name, page, x, y, opensFirst}, screen_remove {screen}.
- link {id, to (a screen) | back: true, how: slide|rise|fade|grow|none, none: true to unlink}: pressing that layer goes there on the play page.`,
    inputSchema: { type: "object", properties: {
      path: PATH, screen: SCREEN,
      changes: { type: "array", items: { type: "object", properties: { op: { type: "string", enum: ["set", "add", "element", "element_props", "remove", "order", "alive", "still", "personality", "colour", "palette", "board", "screen_add", "screen_set", "screen_remove", "link"] }, screen: SCREEN }, required: ["op"], additionalProperties: true } },
      saveAs: { type: "string", description: "Save to a new file and leave the old one as it was." },
    }, required: ["path", "changes"] },
  },
  {
    name: "teqli_join",
    title: "Join designs into one project",
    description: "Put several designs into one Teqli project, each as a screen, so they open together from one link. Fonts and pictures they share are kept once. The files they came from are left as they were. To add to a project, give it first in designs and as path too. Returns the project's screens and a picture of them all.",
    inputSchema: { type: "object", properties: {
      designs: { type: "array", minItems: 1, items: { type: "object", properties: { path: PATH, name: { type: "string", description: "The screen's name. Default: the design's name." }, page: { type: "string", description: "The page to put it on, by name. Default: the first." } }, required: ["path"] } },
      name: { type: "string", description: "The project's name." },
      path: { type: "string", description: "Where to save it. Optional." },
    }, required: ["designs", "name"] },
  },
  {
    name: "teqli_look",
    title: "See a design",
    description: "A picture of a design: as drawn, or at a moment of its life (after `at` seconds, or at `at` on one timeline), with app inputs set. Use it to check motion: look at 0, 0.3 and 1 seconds. A project of many screens shows them all, unless you name one.",
    inputSchema: { type: "object", properties: {
      path: PATH, screen: SCREEN, at: { type: "number" }, timeline: { type: "string" },
      inputs: { type: "object", additionalProperties: { type: ["boolean", "number"] }, description: "App inputs to set first, like {\"stage\": 2}." },
      big: { type: "boolean", description: "A larger picture, for small details." },
    }, required: ["path"] },
    annotations: { readOnlyHint: true },
  },
  {
    name: "teqli_export",
    title: "Export a design",
    description: "Write a design out as png, jpg, svg, pdf, print (a PDF for a print shop: CMYK, bleed and crop marks, at its real size), mp4, webm, gif (films need ffmpeg), lottie, lottie-json, a small app file (teq), or a web page that plays it (page, a folder). Saved beside the design unless `to` is given. In a project, teq and page hold every screen; the others are of one screen, or of each with screen: \"all\".",
    inputSchema: { type: "object", properties: {
      path: PATH, screen: { type: "string", description: "In a project: a screen's name or id, or \"all\" for a file each (then `to` is a folder). Default: the one it opens on." }, format: { type: "string", enum: ["png", "jpg", "svg", "pdf", "print", "mp4", "webm", "gif", "lottie", "lottie-json", "teq", "page"] },
      to: { type: "string" }, scale: { type: "number", description: "Pixels per board unit for png and jpg (default 2)." },
      seconds: { type: "number", description: "Films: how long (default 4)." }, timeline: { type: "string" },
    }, required: ["path", "format"] },
  },
  {
    name: "teqli_open",
    title: "Open in Teqli",
    description: "Open a design for the person: in the Teqli editor to change it by hand, or on a page that plays it, alive, to try and to share. A project opens with all its pages and screens from the one link; the player starts at the first and follows its links. The whole design travels in the address after the #, which never reaches a server, so that address is very long: it is for this person's own browser. For a short link to keep or send, open it in the editor: when the person uses Google Drive there, the design is saved to their own Drive and the page's address becomes its short link (teqli.teqpace.com/p/...), private until they choose Share.",
    inputSchema: { type: "object", properties: { path: PATH, in: { type: "string", enum: ["editor", "play"], description: "Default editor." }, linkOnly: { type: "boolean", description: "Only give the link, don't open a browser." } }, required: ["path"] },
  },
];

const withView = (content, view) => (view ? { content, structuredContent: view } : content);
const text = (t) => ({ type: "text", text: typeof t === "string" ? t : JSON.stringify(t) });

const DO = {
  async teqli_catalog({ what, search = "", category = "" }) {
    const { kit } = await load();
    switch (what) {
      case "templates": return [text(kit.templates(search, category))];
      case "sizes": return [text(kit.sizes())];
      case "palettes": return [text(kit.palettes())];
      case "presets": return [text(kit.presets())];
      case "personalities": return [text(kit.personalities())];
      case "elements": return [text(kit.elements(search))];
      case "icons": return [text(await kit.icons(search, search ? 120 : 60))];
    }
    throw new Wrong(`Ask for templates, sizes, palettes, presets, personalities, elements or icons.`);
  },

  async teqli_create(a) {
    const { kit } = await load();
    const doc = a.template ? await kit.fromTemplate({ template: a.template, words: a.words, palette: a.palette, size: a.size, name: a.name })
      : kit.blank({ name: a.name, kind: a.kind, background: a.background, ...(a.size ? sizeOf(kit, a.size) : { width: a.width, height: a.height }) });
    const file = newFile(a.path, doc.name);
    await writeDoc(file, doc);
    return withView([text(`Saved ${file}`), text(kit.outline(doc)), image(await picture(doc))], await forView(doc, file));
  },

  async teqli_read({ path, screen, picture: show }) {
    const { kit } = await load(), { file, doc } = readDoc(path);
    return [text(file), text(kit.outline(doc, screen)), ...(show ? [image(await picture(kit.screen(doc, screen)))] : [])];
  },

  async teqli_edit({ path, screen, changes, saveAs }) {
    const { kit } = await load(), { file, doc } = readDoc(path), before = kit.copy(doc);
    if (!Array.isArray(changes) || !changes.length) throw new Wrong("Give a list of changes.");
    for (const c of changes) if (c.op === "add" && c.type === "image") c.image = pictureFile(c.image?.path ?? c.path, file);
    const hadStyle = !!doc.style, { done, screen: at } = await kit.editProject(doc, changes, screen);
    const to = saveAs ? newFile(saveAs) : file;
    await writeDoc(to, doc);
    const notes = [...done], shown = kit.screen(doc, at);
    if (!hadStyle && doc.style) notes.push("Adding an element gave the design a full style: its colours now have style names (see colours in teqli_read), and palette no longer applies. Use colour with the new ids.");
    return withView([text(`Saved ${to}\n- ${notes.join("\n- ")}\n\nWhat a person would see changed:\n${kit.diffLines(before, doc).join("\n") || "nothing"}${doc.screens?.length ? `\n\nThe picture shows the screen "${shown.board.name}".` : ""}`), image(await picture(shown))], await forView(doc, to, at));
  },

  async teqli_join({ designs, name, path }) {
    const { kit } = await load();
    if (!Array.isArray(designs) || !designs.length) throw new Wrong("Give a list of designs, each with its path.");
    const items = designs.map((d) => { const { file, doc } = readDoc(d.path); return { file, doc, name: d.name || doc.name || basename(file).replace(/(\.teq)?\.json$/, ""), page: d.page }; });
    const to = newFile(path, name);
    if (existsSync(to) && to !== items[0].file) throw new Wrong(`${to} is already there. Give another path, or put it first in designs to add to it.`);
    const { doc, notes } = kit.joinDesigns(items, name);
    await writeDoc(to, doc);
    const pages = kit.screens(doc), count = pages.reduce((n, p) => n + p.screens.length, 0);
    return withView([text(`Saved ${to}\n${count} screens on ${pages.length} ${pages.length === 1 ? "page" : "pages"}. The files they came from are unchanged.${notes.map((n) => `\n- ${n}`).join("")}`), text(pages), ...(await overviews(doc))], await forView(doc, to));
  },

  async teqli_look({ path, screen, at, timeline, inputs, big }) {
    const { kit } = await load(), { doc, file } = readDoc(path), still = at === undefined && !timeline && !inputs;
    const pic = still && !screen && doc.screens?.length ? await overviews(doc) : [image(await picture(kit.screen(doc, screen), { at, timeline, inputs, most: big ? 1600 : 900 }))];
    return still ? withView(pic, await forView(doc, file, screen)) : pic;
  },

  async teqli_export({ path, screen, format, to, scale, seconds, timeline }) {
    const { kit } = await load(), { file, doc } = readDoc(path), stem = file.replace(/(\.teq)?\.json$/, ""), whole = format === "teq" || format === "page";
    if (screen && !whole) {
      // The CLI draws the first screen of a file, so each one goes to it as a file of its own.
      const all = screen === "all", tmp = mkdtempSync(join(tmpdir(), "teqli-")), out = [], used = new Set();
      try {
        for (const id of all ? kit.screens(doc).flatMap((p) => p.screens.map((s) => s.id)) : [screen]) {
          const one = kit.screen(doc, id), from = join(tmp, "screen.teq.json"), ext = { print: "pdf", "lottie-json": "json" }[format] ?? format;
          let base = slug(one.board.name);
          for (let i = 2; used.has(base); i++) base = `${slug(one.board.name)}-${i}`;
          used.add(base);
          writeFileSync(from, JSON.stringify(one));
          const dest = all ? join(to ? where(to) : `${stem}-${format}`, `${base}.${ext}`) : to ? where(to) : `${stem}-${base}.${ext}`;
          mkdirSync(dirname(dest), { recursive: true });
          out.push(...(await DO.teqli_export({ path: from, format, to: dest, scale, seconds, timeline })));
        }
      } finally { rmSync(tmp, { recursive: true, force: true }); }
      return out;
    }
    const ext = { print: "pdf", "lottie-json": "json", teq: "min.teq.json", page: "" }[format] ?? format;
    const out = to ? where(to) : format === "page" ? `${stem}-page` : `${stem}${format === "print" ? "-print" : ""}.${ext}`;
    const args = format === "teq" ? ["build", file, "-o", out] : format === "page" ? ["build", file, "--page", out]
      : ["render", file, "-o", out, ...(format === "print" ? ["--print"] : []), ...(scale ? ["--scale", String(scale)] : []), ...(seconds ? ["--seconds", String(seconds)] : []), ...(timeline ? ["--timeline", timeline] : [])];
    const { code, said } = await run(process.execPath, [CLI.pathname, ...args]);
    if (code) throw new Wrong(said.trim() || "The export failed.");
    const size = existsSync(out) && statSync(out).isFile() ? ` (${(statSync(out).size / 1024).toFixed(0)} KB)` : "";
    return [text(`${said.trim()}\nWritten: ${out}${size}`)];
  },

  async teqli_open({ path, in: page = "editor", linkOnly }) {
    const { doc } = readDoc(path), url = await link(doc, page);
    const long = url.length > 1_000_000 ? " The link is very long (big pictures): some browsers may cut it. Opening the file in the Teqli desktop app is safer." : "";
    if (!linkOnly) await openPage(url);
    return [text(`${linkOnly ? "Link" : `Opened in the ${page === "play" ? "player" : "editor"}`}: ${url.length > 3000 ? `${url.slice(0, 120)}… (${Math.round(url.length / 1024)} KB)` : url}${long}`)];
  },
};

function sizeOf(kit, size) {
  const s = kit.sizes().find((x) => x.id === size);
  if (!s) throw new Wrong(`There is no size "${size}". There are: ${kit.sizes().map((x) => x.id).join(", ")}`);
  return { width: s.width, height: s.height, kind: s.kind };
}

const TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };
function pictureFile(path, near) {
  if (!path) throw new Wrong("An image needs image: {path}.");
  const f = isAbsolute(path) ? path : path.startsWith("~/") ? join(homedir(), path.slice(2)) : resolve(dirname(near), path), type = TYPES[extname(f).toLowerCase()];
  if (!type) throw new Wrong(`${f}: use a PNG, JPG, WebP or GIF.`);
  if (!existsSync(f)) throw new Wrong(`${f} isn't there.`);
  const data = readFileSync(f), [width, height] = dims(data);
  return { type, data: data.toString("base64"), name: basename(f), ...(width && { width, height }) };
}
function dims(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 10 && b.toString("latin1", 0, 3) === "GIF") return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i] === 0xff && b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  return [];
}
function run(cmd, args) {
  return new Promise((done) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let said = "";
    p.stdout.on("data", (d) => (said += d)); p.stderr.on("data", (d) => (said += d));
    p.on("error", (e) => done({ code: 1, said: e.message }));
    p.on("close", (code) => done({ code, said }));
  });
}

// ---- MCP over stdio -------------------------------------------------------------------------------------------

const INSTRUCTIONS = `Teqli is a design tool whose designs can move and react. Use these tools when the person wants a graphic, poster, flyer, social post, invitation, business card, app screen, animated icon or button made or changed in Teqli, or a .teq / .teq.json file.
Usual way: teqli_catalog (templates) → teqli_create → look at the picture → teqli_edit to adjust → teqli_export or teqli_open. Always look at the returned picture and fix overlaps or words that don't fit before saying it's done. When there is more than one design for the same thing (an app, a game, a campaign), make them screens of one project (screen_add in teqli_edit, or teqli_join for files that exist) and give the person its one link; don't hand over a list of separate files or build a page of links. Give the person the file path. Write the person's real words into templates rather than leaving the made-up ones.`;

const send = (m) => process.stdout.write(JSON.stringify(m) + "\n");
async function handle(m) {
  const { id, method, params } = m;
  const reply = (result) => id !== undefined && send({ jsonrpc: "2.0", id, result });
  const fail = (code, message) => id !== undefined && send({ jsonrpc: "2.0", id, error: { code, message } });
  switch (method) {
    case "initialize":
      showsViews = !!params?.capabilities?.extensions?.["io.modelcontextprotocol/ui"]?.mimeTypes?.includes(VIEW_TYPE);
      return reply({ protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {}, ...(showsViews && { resources: {} }) }, serverInfo: { name: "teqli", title: "Teqli", version: "0.1.0" }, instructions: INSTRUCTIONS });
    case "ping": return reply({});
    case "tools/list": return reply({ tools: showsViews ? TOOLS.map((t) => (["teqli_create", "teqli_edit", "teqli_look"].includes(t.name) ? { ...t, _meta: { ui: { resourceUri: VIEW_URI } } } : t)) : TOOLS });
    case "resources/list": return reply({ resources: showsViews ? [{ uri: VIEW_URI, name: "Teqli design", mimeType: VIEW_TYPE }] : [] });
    case "resources/read":
      if (params?.uri !== VIEW_URI) return fail(-32002, `There is no ${params?.uri}`);
      return reply({ contents: [{ uri: VIEW_URI, mimeType: VIEW_TYPE, text: VIEW, _meta: { ui: { prefersBorder: true } } }] });
    case "tools/call": {
      const job = DO[params?.name];
      if (!job) return fail(-32602, `There is no tool called ${params?.name}`);
      try { const r = await job(params.arguments ?? {}); return reply(Array.isArray(r) ? { content: r } : r); }
      catch (e) { return reply({ content: [text(e instanceof Wrong || e.message ? e.message : String(e))], isError: true }); }
    }
    default:
      if (id !== undefined && !method?.startsWith("notifications/")) return fail(-32601, `${method} isn't offered`);
  }
}

if (process.argv[2] === "--check") {
  // `node server.js --check`: make, change and draw a design without Claude, to see it all works here.
  const t = await DO.teqli_create({ template: "business-we-are-open", path: join(process.env.TMPDIR || "/tmp", "teqli-check.teq.json") });
  console.log(t[0].text);
  const e = await DO.teqli_edit({ path: join(process.env.TMPDIR || "/tmp", "teqli-check.teq.json"), changes: [{ op: "alive", id: "title", preset: "bounce-in" }] });
  console.log(e[0].text.split("\n")[0], "· picture:", Math.round(e[1].data.length * 0.75 / 1024), "KB");
} else {
  // One message a line. Work is done in order, so changes to one file never cross.
  let queue = Promise.resolve();
  createInterface({ input: process.stdin }).on("line", (line) => {
    if (!line.trim()) return;
    let m;
    try { m = JSON.parse(line); } catch { return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Not JSON" } }); }
    queue = queue.then(() => handle(m)).catch((e) => console.error(e));
  });
  load().catch((e) => console.error("Teqli couldn't start:", e)); // warm up while Claude reads the tool list
}
