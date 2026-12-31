// What Claude can do with Teqli, the same on this computer (server.js) and online (online/): the tools, the pictures, the
// checking. Where designs are kept is each one's own business. MPL-2.0, as it carries the editor's code (kit.js).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join } from "node:path";

const here = new URL(".", import.meta.url);
const bindings = new URL("../bindings/", here);
const CLI = new URL("../cli/teqli.js", here);
export const bytes = (path) => new Uint8Array(readFileSync(new URL(path, bindings)));

// ---- the engine, the drawing and the editor's own code, loaded once --------------------------------

let ready;
export function load() {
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

export class Wrong extends Error {}
/** Somebody else changed the file after it was read. */
export class Moved extends Error {}

export const slug = (s) => (s || "design").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "design";

async function tidied(doc) {
  const { kit, engine } = await load(), tidy = kit.tidy(doc);
  for (const id of kit.screens(tidy).flatMap((p) => p.screens.map((s) => s.id))) {
    const one = tidy.screens?.length ? kit.screen(tidy, id) : tidy;
    try { engine.load(JSON.stringify(one)).free(); } catch (e) { throw new Wrong(`${tidy.screens?.length ? `The screen "${one.board.name}"` : "The design"} would not play, so it wasn't saved: ${e.message}`); }
  }
  return tidy;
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
    if (o.exact) return png(r.render(svg, "png", { scale }));
    return small((kind, k) => r.render(svg, kind, { scale: scale * k, quality: 82 }));
  } finally { scene.free(); }
}
const png = (b) => Buffer.from(b).toString("base64");
/** Claude may drop an answer that is too long, so a busy picture goes as a JPG, and smaller if it must. */
const ROOM = 110_000;
function small(draw) {
  let data = png(draw("png", 1));
  if (data.length <= ROOM) return { type: "image", data, mimeType: "image/png" };
  for (let k = 1; ; k *= 0.8) { data = png(draw("jpg", k)); if (data.length <= ROOM || k < 0.3) return { type: "image", data, mimeType: "image/jpeg" }; }
}

/** Every screen of a page in one picture, where they stand in the editor, with their names. */
async function overview(doc, page, most = 1400) {
  const { kit, render } = await load(), { screens } = page, x0 = Math.min(...screens.map((s) => s.x)), y0 = Math.min(...screens.map((s) => s.y));
  const width = Math.max(...screens.map((s) => s.x + s.width)) - x0, height = Math.max(...screens.map((s) => s.y + s.height)) - y0;
  const k = most / Math.max(width, height), top = 22, esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  let inside = "";
  for (const s of screens) {
    const png = await picture(kit.screen(doc, s.id), { most: Math.max(s.width, s.height) * k, exact: true }), x = (s.x - x0) * k + 12, y = (s.y - y0) * k + top;
    inside += `<text x="${x}" y="${y - 5}" font-family="Inter" font-size="12" fill="#444444">${esc(s.name)}</text><image x="${x}" y="${y}" width="${s.width * k}" height="${s.height * k}" href="data:image/png;base64,${png}"/>`;
  }
  const w = Math.ceil(width * k) + 24, h = Math.ceil(height * k) + top + 12;
  const r = await render.createRenderer(bytes("render/render.wasm"), render.FALLBACK_FONTS.map((f) => bytes(`render/${f}`)));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#E6E6EA"/>${inside}</svg>`;
  return small((kind, scale) => r.render(svg, kind, { scale, quality: 82 }));
}
const overviews = async (doc) => { const { kit } = await load(), out = []; for (const p of kit.screens(doc)) out.push(text(p.name), await overview(doc, p)); return out; };

// ---- what Claude can do -----------------------------------------------------------------------------------

export const ONLINE_FORMATS = ["png", "jpg", "svg", "pdf", "print", "lottie", "lottie-json", "teq"];
const LOOK = "Look fields: left, top, width, height (board units; left/top place the top-left corner, or give x/y for the centre), rotation, opacity 0-1, fill, stroke, strokeWidth, strokeAlign inside|outside, cornerRadius, corners [top left, top right, bottom right, bottom left], gradient {type: linear|radial|angular, angle, stops: [{at 0-1, color}]}, shadow {x, y, blur, color}, blur. More of the same, drawn on top in order: fills [{color or gradient, opacity}], strokes [{color, width, align}], shadows [{x, y, blur, color, spread, inner}]. Text: text, textColor, fontSize, fontWeight, align left|center|right, lineHeight, letterSpacing, underline, strike, case upper|lower|title, list bullets|numbers, maxLines (with wrap), runs [{from, to, fontWeight, textColor, font, fontSize, underline, strike}] for part of the words, counted in characters. Colours are #RRGGBB or #RRGGBBAA. Set a field to null to remove it.";
const SCREEN = { type: "string", description: "In a project of many screens: which one, by name or id. Default: the one it opens on." };
/** `home` is the folder on this computer. Online there is none: designs are in the person's Google Drive. */
export function toolList({ home, online }) {
const PATH = { type: "string", description: online ? "The design: its link (teqli.teqpace.com/p/...) or the code at the end of it." : `The design's .teq.json file. A bare name is looked for in ${home}.` };
const MAKES = { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, LOOKS = { readOnlyHint: true, openWorldHint: false };
return [
  {
    name: "teqli_catalog",
    title: "What Teqli has",
    description: "Look up what designs can be made from: templates (ready designs for posts, flyers, cards, invitations, price lists...), sizes, palettes, life presets (ways for a layer to move and react), personalities, library elements (buttons, forms, cards, charts... for app screens) and Teqon icons (986).",
    inputSchema: { type: "object", properties: {
      what: { type: "string", enum: ["templates", "sizes", "palettes", "presets", "personalities", "elements", "icons"] },
      search: { type: "string", description: "Words to look for, like \"wedding\" or \"heart\". Empty lists everything (icons: the first 60)." },
      category: { type: "string", description: "Templates only: Church, Business, Events, Birthdays, Social, Food, School, Health, Property, Jobs, Shop or Print." },
    }, required: ["what"] },
    annotations: LOOKS,
  },
  {
    name: "teqli_create",
    title: "Make a design",
    description: `Make a new Teqli design and save it ${online ? "in the person's own Google Drive" : `as a .teq.json file (in ${home} unless a path is given)`}. From a template, Teqli lays the words out to fit and keeps colours shared, so palette and size changes work later. Or start blank at any size. Returns ${online ? "its link" : "the file"}, its layers and a picture.`,
    inputSchema: { type: "object", properties: {
      template: { type: "string", description: "A template id from the catalog, like \"church-sunday-service\". Leave out for a blank board." },
      words: { type: "object", description: "Templates only: words in place of the template's. Fields: over (small line above the title), title, sub, button, foot, by, big, unit, icon (a Teqon name), rows ([[icon, text], ...] or for prices [[name, price], ...]). An empty string removes one.", additionalProperties: true },
      palette: { type: "string", description: "Templates only: teqpace, navy, forest, sun, berry, ocean, royal, clay, night, mint, sky or gold." },
      size: { type: "string", description: "square, portrait, story, wide, flyer, card, badge, certificate or rollup. Templates: draws it again at that size. Blank: sets the board." },
      kind: { type: "string", enum: ["graphic", "print", "app", "component", "animated"], description: "Blank only. app is a phone screen (390 × 844)." },
      width: { type: "number" }, height: { type: "number" },
      background: { type: "string", description: "Blank only: the board colour." },
      name: { type: "string", description: "The design's name, also used for the file name." },
      ...(!online && { path: { type: "string", description: "Where to save it. Optional." } }),
    } },
    annotations: MAKES,
  },
  {
    name: "teqli_read",
    title: "Read a design",
    description: "The layers of a design (in a project of many screens, its pages, screens and one screen's layers) with their ids, places, sizes, words and colours, its shared colours (follows: shows which a layer uses), its timelines and inputs. Set picture to get a picture of it too.",
    inputSchema: { type: "object", properties: { path: PATH, screen: SCREEN, picture: { type: "boolean" } }, required: ["path"] },
    annotations: LOOKS,
  },
  {
    name: "teqli_edit",
    title: "Change a design",
    description: `Make changes to a design, in order, and save it. All or nothing: if one change can't be made, the file is left as it was. Returns what changed and a picture. Changes ({op: ...}):
- set {id, look, name}: change a layer. ${LOOK} Changing a colour by hand stops that layer following a shared colour.
- add {type: rect|ellipse|text|path|icon${online ? "" : "|image"}|frame|group, id, name, look, icon (with type icon: a Teqon name), iconStyle (line, mono, solid, duo, default duo; fill is the main colour, stroke the second), ${online ? "" : "image (with type image: {path} of a PNG, JPG, WebP or GIF), "}inside (a frame or group id)}. New layers go in front.${online ? " A picture from the person's computer is added by them, in the editor." : ""}
- element {kind, props, x, y, width, inside}: a ready element from the library (button, text field, card, tabs, chart...), with its looks and states. x, y is its centre. Kinds and props are in the catalog, under elements.
- element_props {id, props}: change what an element says or is set to.
- remove {ids}, order {ids, to: up|down|top|bottom}.
- alive {id, preset}: bring a layer to life with a preset: bounce-in, slide-up, writes itself, breathing, floating, shy, playful, icon presets... All are in the catalog, under presets.
- still {id}: take its life away. personality {id, preset, sliders {energy, curiosity, shyness, playfulness, calm 0-1}}.
- colour {id, value}: change a shared colour everywhere it is used (ids are in the design's list of colours). palette {palette}: all of a template's colours at once.
- board {size | width, height, background, name}: resize (layers move and scale to fit), or recolour the board.
Screens: one project can hold many, like those of an app, a game or a set of designs, all behind one link. Any change can say screen (a name or id); without it, changes go to the screen last added or named.
- screen_add {name, page, size | width, height, background, copy (a screen to copy)}: a new screen, as big as the current one unless told. page is a page's name, made if it isn't there. The changes after it go on it.
- screen_set {screen, name, page, x, y, opensFirst}, screen_remove {screen}.
- link {id, to (a screen) | back: true, how: slide|push|rise|fade|grow|move|none, over: middle|top|bottom|left|right, none: true to unlink}: pressing that layer goes there on the play page. move makes layers with the same name on both screens travel to their new place. over opens the screen on top of this one, like a sheet, menu or dialog; back closes it.`,
    inputSchema: { type: "object", properties: {
      path: PATH, screen: SCREEN,
      changes: { type: "array", items: { type: "object", properties: { op: { type: "string", enum: ["set", "add", "element", "element_props", "remove", "order", "alive", "still", "personality", "colour", "palette", "board", "screen_add", "screen_set", "screen_remove", "link"] }, screen: SCREEN }, required: ["op"], additionalProperties: true } },
      saveAs: { type: "string", description: online ? "A name: save as a new design and leave the old one as it was." : "Save to a new file and leave the old one as it was." },
    }, required: ["path", "changes"] },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  },
  {
    name: "teqli_join",
    title: "Join designs into one project",
    description: "Put several designs into one Teqli project, each as a screen, so they open together from one link. Fonts and pictures they share are kept once. The files they came from are left as they were. To add to a project, give it first in designs and as path too. Returns the project's screens and a picture of them all.",
    inputSchema: { type: "object", properties: {
      designs: { type: "array", minItems: 1, items: { type: "object", properties: { path: PATH, name: { type: "string", description: "The screen's name. Default: the design's name." }, page: { type: "string", description: "The page to put it on, by name. Default: the first." } }, required: ["path"] } },
      name: { type: "string", description: "The project's name." },
      path: { type: "string", description: online ? "Only to add to a project that is there: its link." : "Where to save it. Optional." },
    }, required: ["designs", "name"] },
    annotations: MAKES,
  },
  {
    name: "teqli_look",
    title: "See a design",
    description: "A picture of a design: as drawn, or at a moment of its life (after `at` seconds, or at `at` on one timeline), with app inputs set. Pictures at 0, 0.3 and 1 seconds show how it moves. A project of many screens shows them all, unless one is named.",
    inputSchema: { type: "object", properties: {
      path: PATH, screen: SCREEN, at: { type: "number" }, timeline: { type: "string" },
      inputs: { type: "object", additionalProperties: { type: ["boolean", "number"] }, description: "App inputs to set first, like {\"stage\": 2}." },
      big: { type: "boolean", description: "A larger picture, for small details." },
    }, required: ["path"] },
    annotations: LOOKS,
  },
  {
    name: "teqli_export",
    title: "Export a design",
    description: online ? "Write a design out as png, jpg, svg, pdf, print (a PDF for a print shop: CMYK, bleed and crop marks, at its real size), lottie, lottie-json or a small app file (teq). It is put in the Teqli folder in the person's Google Drive, and you get its link. For a video or GIF, the person uses Share in the editor." : "Write a design out as png, jpg, svg, pdf, print (a PDF for a print shop: CMYK, bleed and crop marks, at its real size), mp4, webm, gif (films need ffmpeg), lottie, lottie-json, a small app file (teq), or a web page that plays it (page, a folder). Saved beside the design unless `to` is given. In a project, teq and page hold every screen; the others are of one screen, or of each with screen: \"all\".",
    inputSchema: { type: "object", properties: {
      path: PATH, screen: { type: "string", description: "In a project: a screen's name or id, or \"all\" for a file each (then `to` is a folder). Default: the one it opens on." }, format: { type: "string", enum: online ? ONLINE_FORMATS : ["png", "jpg", "svg", "pdf", "print", "mp4", "webm", "gif", "lottie", "lottie-json", "teq", "page"] },
      ...(!online && { to: { type: "string" }, seconds: { type: "number", description: "Films: how long (default 4)." }, timeline: { type: "string" } }), scale: { type: "number", description: "Pixels per board unit for png and jpg (default 2)." },
    }, required: ["path", "format"] },
    annotations: MAKES,
  },
  online ? {
    name: "teqli_open",
    title: "Get a design's link",
    description: "The short link of a design, for the person to open it in their browser. It is private until they choose Share there.",
    inputSchema: { type: "object", properties: { path: PATH }, required: ["path"] },
    annotations: LOOKS,
  } : {
    name: "teqli_open",
    title: "Open in Teqli",
    description: "Open a design for the person: in the Teqli editor to change it by hand, or on a page that plays it, alive, to try and to share. A project opens with all its pages and screens from the one link; the player starts at the first and follows its links. The whole design travels in the address after the #, which never reaches a server, so that address is very long: it is for this person's own browser. For a short link to keep or send, open it in the editor: when the person uses Google Drive there, the design is saved to their own Drive and the page's address becomes its short link (teqli.teqpace.com/p/...), private until they choose Share.",
    inputSchema: { type: "object", properties: { path: PATH, in: { type: "string", enum: ["editor", "play"], description: "Default editor." }, linkOnly: { type: "boolean", description: "Only give the link, don't open a browser." } }, required: ["path"] },
    annotations: { ...LOOKS, openWorldHint: true },
  },
  ...(online ? [{
    name: "teqli_list",
    title: "Find designs",
    description: "The person's Teqli designs in their Google Drive, the last changed first, with their links.",
    inputSchema: { type: "object", properties: { search: { type: "string", description: "Words in the name. Empty lists them all." } } },
    annotations: LOOKS,
  }] : []),
];
}

export const text = (t) => ({ type: "text", text: typeof t === "string" ? t : JSON.stringify(t) });

/**
 * What the tools do. `store` is where designs are kept: read(path) gives { file, doc, version }, place(path, name) says where a
 * new one goes, write(file, text, doc, was) puts it there unless it is no longer `was`, say(file) names it for Claude.
 */
export function jobs(store, online) {
/**
 * Checked by the engine that plays it before it is written, so a broken design never replaces a good one.
 * With `was`, the version it was made from, it also never replaces what somebody did meanwhile.
 */
async function writeDoc(file, doc, was) {
  const tidy = await tidied(doc);
  return { ...(await store.write(file, JSON.stringify(tidy, null, online ? 0 : 2) + "\n", tidy, was)), doc: tidy };
}
async function edit({ path, screen, changes, saveAs }) {
  const { kit } = await load(), { file, doc, version } = await store.read(path), before = kit.copy(doc);
  if (!Array.isArray(changes) || !changes.length) throw new Wrong("Give a list of changes.");
  changes = changes.map((c) => (c.op === "add" && c.type === "image" ? { ...c, image: store.picture(c.image?.path ?? c.path, file) } : structuredClone(c)));
  const hadStyle = !!doc.style, { done, screen: at } = await kit.editProject(doc, changes, screen);
  const to = saveAs ? (await writeDoc(await store.place(saveAs, saveAs), online ? Object.assign(doc, { name: saveAs }) : doc)).file : (await writeDoc(file, doc, version)).file;
  const notes = [...done], shown = kit.screen(doc, at);
  if (!hadStyle && doc.style) notes.push("Adding an element gave the design a full style: its colours now have style names (see colours in teqli_read), and palette no longer applies. Use colour with the new ids.");
  return [text(`Saved ${store.say(to)}\n- ${notes.join("\n- ")}\n\nWhat a person would see changed:\n${kit.diffLines(before, doc).join("\n") || "nothing"}${doc.screens?.length ? `\n\nThe picture shows the screen "${shown.board.name}".` : ""}`), await picture(shown)];
}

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
    const { file } = await writeDoc(await store.place(a.path, doc.name), doc);
    return [text(`Saved ${store.say(file)}`), text(kit.outline(doc)), await picture(doc)];
  },

  async teqli_read({ path, screen, picture: show }) {
    const { kit } = await load(), { file, doc } = await store.read(path);
    return [text(store.say(file)), text(kit.outline(doc, screen)), ...(show ? [await picture(kit.screen(doc, screen))] : [])];
  },

  async teqli_edit(a) {
    // The person may save from the editor beside the chat at the same moment: then it is done again on top of theirs.
    for (let tries = 0; ; tries++) try { return await edit(a); } catch (e) { if (!(e instanceof Moved) || tries > 3) throw e; }
  },

  async teqli_join({ designs, name, path }) {
    const { kit } = await load();
    if (!Array.isArray(designs) || !designs.length) throw new Wrong("Give a list of designs, each with its path.");
    const items = [];
    for (const d of designs) { const { file, doc, version } = await store.read(d.path); items.push({ file, doc, version, name: d.name || doc.name || basename(file).replace(/(\.teq)?\.json$/, ""), page: d.page }); }
    let to = await store.place(path, name, true);
    const there = await store.has(to);
    if (there && to !== items[0].file) throw new Wrong(`${store.say(to)} is already there. Give another path, or put it first in designs to add to it.`);
    const { doc, notes } = kit.joinDesigns(items, name);
    to = (await writeDoc(to, doc, there ? items[0].version : undefined)).file;
    const pages = kit.screens(doc), count = pages.reduce((n, p) => n + p.screens.length, 0);
    return [text(`Saved ${store.say(to)}\n${count} screens on ${pages.length} ${pages.length === 1 ? "page" : "pages"}. The files they came from are unchanged.${notes.map((n) => `\n- ${n}`).join("")}`), text(pages), ...(await overviews(doc))];
  },

  async teqli_look({ path, screen, at, timeline, inputs, big }) {
    const { kit } = await load(), { doc } = await store.read(path), still = at === undefined && !timeline && !inputs;
    return still && !screen && doc.screens?.length ? await overviews(doc) : [await picture(kit.screen(doc, screen), { at, timeline, inputs, most: big ? 1600 : 900 })];
  },
  };
  return { DO, writeDoc };
}

function sizeOf(kit, size) {
  const s = kit.sizes().find((x) => x.id === size);
  if (!s) throw new Wrong(`There is no size "${size}". There are: ${kit.sizes().map((x) => x.id).join(", ")}`);
  return { width: s.width, height: s.height, kind: s.kind };
}


export function run(cmd, args, timeout) {
  return new Promise((done) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], timeout });
    let said = "";
    p.stdout.on("data", (d) => (said += d)); p.stderr.on("data", (d) => (said += d));
    p.on("error", (e) => done({ code: 1, said: e.message }));
    p.on("close", (code) => done({ code, said }));
  });
}

/** One file, or a file for each screen, written beside `stem` or to `dest`. Gives what was said about each, and where it is. */
export async function writeOut({ file, doc, screen, format, to, scale, seconds, timeline, timeout }) {
  const { kit } = await load(), stem = file.replace(/(\.teq)?\.json$/, ""), whole = format === "teq" || format === "page";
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
        const dest = all ? join(to ? to : `${stem}-${format}`, `${base}.${ext}`) : to ? to : `${stem}-${base}.${ext}`;
        mkdirSync(dirname(dest), { recursive: true });
        out.push(...(await writeOut({ file: from, doc: one, format, to: dest, scale, seconds, timeline, timeout })));
      }
    } finally { rmSync(tmp, { recursive: true, force: true }); }
    return out;
  }
  const ext = { print: "pdf", "lottie-json": "json", teq: "min.teq.json", page: "" }[format] ?? format;
  const out = to ? to : format === "page" ? `${stem}-page` : `${stem}${format === "print" ? "-print" : ""}.${ext}`;
  const args = format === "teq" ? ["build", file, "-o", out] : format === "page" ? ["build", file, "--page", out]
    : ["render", file, "-o", out, ...(format === "print" ? ["--print"] : []), ...(scale ? ["--scale", String(scale)] : []), ...(seconds ? ["--seconds", String(seconds)] : []), ...(timeline ? ["--timeline", timeline] : [])];
  const { code, said } = await run(process.execPath, [CLI.pathname, ...args], timeout);
  if (code) throw new Wrong(said.trim() || "The export failed.");
  return [{ said: said.trim(), out }];
}

const HOW = (online, beside) => `Teqli is a design tool whose designs can move and react. Use these tools when the person wants a graphic, poster, flyer, social post, invitation, business card, app screen, animated icon or button made or changed in Teqli, or a .teq / .teq.json file.${online ? " Designs are kept in the person's own Google Drive, and open at teqli.teqpace.com too: teqli_list finds one they ask for." : ""}
Usual way: teqli_catalog (templates) → teqli_create → look at the picture → teqli_edit to adjust → ${beside ? "teqli_panel, so the person can change it by hand, then teqli_export if they want a file" : "teqli_export or teqli_open"}. Search the catalog before making a design or adding an icon, element or preset, and read a design you haven't seen with teqli_read before changing it: the ids of its layers and shared colours are there. Always look at the returned picture and fix overlaps or words that don't fit before saying it's done; check motion with teqli_look at 0, 0.3 and 1 seconds. When there is more than one design for the same thing (an app, a game, a campaign), make them screens of one project (screen_add in teqli_edit, or teqli_join for files that exist) and give the person its one link; don't hand over a list of separate files or build a page of links. Give the person the ${online ? "design's link" : "file path"}. Write the person's real words into templates rather than leaving the made-up ones.`;

const BESIDE = "To show a design, always use teqli_panel, never a web page or an artifact made from an export: those only play it, and the person can't change anything there. Make such a page only when they ask for something to publish or share, and open the design with teqli_panel as well. When a design is ready, open it with teqli_panel, once: the person gets the whole editor beside this chat, on the same design, and sees your later changes there within seconds, so don't open it again after each change. What the person changes by hand goes in the same design: read it with teqli_read before changing it again. In the editor the person can press anything and send you a comment about it, which comes as a message naming the design, the layer and its id. Do just what each comment asks with teqli_edit on that design, look at the picture, and say in a line what you changed. Ask only when a comment could mean very different things. Prefer it to teqli_open, which leaves the chat for their browser.";

export const instructions = ({ online, beside }) => (beside ? `${HOW(online, true)}\n${BESIDE}` : HOW(online));
