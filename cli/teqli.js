#!/usr/bin/env node
// The teqli command. MIT OR Apache-2.0.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

// Published packages carry their own copy of the runtimes; in the repository they're next door.
const base = new URL(existsSync(new URL("lib/web/teqli.js", import.meta.url)) ? "lib/" : "../bindings/", import.meta.url);
const bytes = (path) => new Uint8Array(readFileSync(new URL(path, base)));

const HELP = `teqli: check, build and render .teq files

  teqli validate <file…>
      Check files with the engine that plays them.

  teqli build <file> [-o out.teq.json] [--page folder]
      Make a smaller file for apps: editor-only data and unused pictures are left out.
      --page makes a folder with a web page that plays it.

  teqli render <file> -o <out.png | .jpg | .pdf | .svg | .mp4 | .webm | .gif | .lottie | .json>
      --scale 2           pixels per board unit, for PNG and JPG (default 2)
      --quality 90        for JPG
      --at 0.8            how it looks after this many seconds (default: as designed)
      --timeline intro    show that timeline at --at, with nothing else moving it along
      --input name=value  set an app input first; repeat for more
      --print             with .pdf: a file for a print shop, in CMYK inks, at the design's real size
                          --width 148 sets that in mm, --bleed 3 the bleed, --no-marks leaves out crop marks,
                          --flat makes PDF/X-1a, --profile shop.icc uses the shop's own colours
      --seconds 4         how long a film is, and --fps 30 how smooth. Films need ffmpeg installed.
                          .lottie and .json (Lottie) are films too, and need nothing

  teqli merge <file> <table.csv> -o folder [--kind png]
      One picture for each row of the table. Text like {{Name}} is filled in from the column called Name,
      and a picture layer named {{Photo}} shows the file that column names.
      --kind png, jpg, pdf, svg or teq; --scale, --quality and --print work as they do for render
`;

class Wrong extends Error {}
const read = (file) => {
  try { return readFileSync(file, "utf8"); } catch { throw new Wrong(`${file}: can't be read`); }
};
const engine = async () => {
  const { loadTeqli } = await import(new URL("web/teqli.js", base));
  return loadTeqli(bytes("web/teqli.wasm"));
};
const open = (teqli, file) => {
  try { return teqli.load(read(file)); } catch (e) { throw e instanceof Wrong ? e : new Wrong(`${file}: ${e.message}`); }
};

const EDITOR_ONLY = ["layout", "pin", "component", "instance", "from", "element"];
/** A document with only what players use. */
export function strip(source) {
  const doc = structuredClone(source), used = new Set();
  for (const n of doc.nodes ?? []) {
    for (const k of EDITOR_ONLY) delete n[k];
    const k = n.look;
    delete k.wrap;
    if (n.type === "image") { delete k.icon; delete k.mesh; } // how the editor made the picture
    if (n.type !== "path") delete k.path;
    if (!k.text) for (const x of ["text", "lines", "fontSize", "fontWeight", "font", "align", "lineHeight", "textStroke", "textStrokeWidth", "letterSpacing", "curve", "textPath"]) delete k[x];
    if (k.image) used.add(k.image);
    if (k.icon) k.icon = { name: k.icon.name, box: k.icon.box, layers: k.icon.layers };
  }
  for (const id of Object.keys(doc.assets ?? {})) if (!used.has(id)) delete doc.assets[id];
  // Only dark values are still needed: the light ones are already in the looks.
  delete doc.madeFrom;
  delete doc.library;
  delete doc.inks;
  delete doc.board.print;
  delete doc.style;
  doc.tokens = (doc.tokens ?? []).filter((t) => t.dark !== undefined).map(({ of: _, ofDark: __, own: ___, renamed: ____, ...t }) => t);
  const live = new Set(doc.tokens.map((t) => t.id));
  for (const o of [doc.board, ...(doc.nodes ?? [])]) if (o.tokens) {
    o.tokens = Object.fromEntries(Object.entries(o.tokens).filter(([, id]) => live.has(id)));
    if (!Object.keys(o.tokens).length) delete o.tokens;
  }
  const fonts = new Set((doc.nodes ?? []).map((n) => n.look.font));
  if (doc.fonts) doc.fonts = doc.fonts.filter((f) => fonts.has(f.family));
  for (const k of ["assets", "fonts", "timelines", "inputs", "tokens"]) if (doc[k] && !Object.keys(doc[k]).length) delete doc[k];
  return doc;
}

async function validate(files) {
  if (!files.length) throw new Wrong("Which file? Try: teqli validate button.teq.json");
  const teqli = await engine();
  let bad = 0;
  for (const f of files) {
    try {
      const s = open(teqli, f);
      console.log(`${f}: ok, ${s.doc.nodes?.length ?? 0} layers`);
      s.free();
    } catch (e) { bad++; console.error(e.message); }
  }
  return bad ? 1 : 0;
}

async function build([file], o) {
  if (!file) throw new Wrong("Which file? Try: teqli build button.teq.json -o out.teq.json");
  const teqli = await engine(), scene = open(teqli, file), small = JSON.stringify(strip(scene.doc));
  teqli.load(small).free(); // never hand out a file that doesn't play
  const name = basename(file).replace(/(\.teq)?(\.json)?$/, "");
  if (o.page) {
    mkdirSync(o.page, { recursive: true });
    for (const f of ["teqli.js", "teqli.wasm", "player.js"]) writeFileSync(join(o.page, f), bytes(`web/${f}`));
    const title = (scene.doc.name ?? name).replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`), { width, height } = scene.doc.board;
    writeFileSync(join(o.page, "design.teq.json"), small);
    writeFileSync(join(o.page, "index.html"), `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>body { margin: 0; min-height: 100vh; display: grid; place-items: center; } teqli-player { width: min(100vw, ${+width}px); aspect-ratio: ${+width} / ${+height}; }</style>
<teqli-player src="design.teq.json"></teqli-player>
<script type="module" src="player.js"></script>
</html>
`);
    console.log(`${join(o.page, "index.html")}: serve this folder to play it`);
  }
  if (o.output || !o.page) {
    const out = o.output ?? `${name}.min.teq.json`;
    writeFileSync(out, small);
    console.log(`${out}: ${(small.length / 1024).toFixed(1)} KB, was ${(read(file).length / 1024).toFixed(1)} KB`);
  }
  return 0;
}

const number = (v, what) => {
  const n = Number(v);
  if (v === "" || !Number.isFinite(n) || n < 0) throw new Wrong(`${what} should be a number, not "${v}"`);
  return n;
};

async function render([file], o) {
  if (!file || !o.output) throw new Wrong("Say which file and where to. Try: teqli render button.teq.json -o button.png");
  const kind = extname(o.output).slice(1).toLowerCase().replace("jpeg", "jpg");
  const isFilm = ["mp4", "webm", "gif"].includes(kind), isLottie = kind === "lottie" || kind === "json";
  if (!isFilm && !isLottie && !["png", "jpg", "pdf", "svg"].includes(kind)) throw new Wrong(`Can't make a "${kind}" file. Use .png, .jpg, .pdf, .svg, .mp4, .webm, .gif, .lottie or .json`);
  const { documentSvg } = await import(new URL("web/player.js", base));
  const scene = open(await engine(), file), moving = o.at !== undefined || o.input || o.timeline;
  for (const pair of o.input ?? []) {
    const [id, v = "true"] = pair.split(/=(.*)/s);
    if (!scene.setInput(id, v === "true" ? true : v === "false" ? false : number(v, id))) throw new Wrong(`${file} has no input called "${id}"`);
  }
  const at = number(o.at ?? "0", "--at");
  if (o.timeline) {
    if (!scene.seek(o.timeline, at)) throw new Wrong(`${file} has no timeline called "${o.timeline}"`);
  } else if (moving) scene.advance(Math.round(at * 120));
  if (isFilm) return film(scene, kind, o, at, documentSvg);
  if (isLottie) {
    const { toLottie, dotLottie } = await import(new URL("render/lottie.js", base));
    const { animation, lost } = toLottie(scene.doc, scene, await rendererFor(scene.doc), { seconds: number(o.seconds ?? "4", "--seconds"), fps: number(o.fps ?? "30", "--fps"), timeline: o.timeline });
    writeFileSync(o.output, kind === "json" ? JSON.stringify(animation) : dotLottie(animation));
    console.log(o.output);
    if (lost.length) console.error(`  left out: ${lost.join("; ")}`);
    return 0;
  }
  if (o.print) return forPrint(scene, kind, o, moving);
  const svg = documentSvg(scene.doc, moving ? scene : undefined);
  if (kind === "svg") writeFileSync(o.output, svg);
  else {
    const r = await rendererFor(scene.doc);
    writeFileSync(o.output, r.render(svg, kind, { scale: number(o.scale ?? "2", "--scale"), quality: number(o.quality ?? "90", "--quality") }));
  }
  console.log(o.output);
  return 0;
}

async function merge([file, table], o) {
  if (!file || !table || !o.output) throw new Wrong("Say the design, the table and the folder. Try: teqli merge badge.teq.json people.csv -o badges");
  const { parseTable, fieldsOf, fillIn, nameRows, fontMeasure } = await import(new URL("render/merge.js", base));
  const kind = (o.kind ?? (o.print ? "pdf" : "png")).toLowerCase().replace("jpeg", "jpg");
  if (!["png", "jpg", "pdf", "svg", "teq"].includes(kind)) throw new Wrong(`Can't make "${kind}" files. Use png, jpg, pdf, svg or teq`);
  const { doc } = open(await engine(), file), fields = fieldsOf(doc);
  if (!fields.length) throw new Wrong(`${file} has nothing to fill in. Put a column's name in a text, like {{Name}}`);
  let data;
  try { data = parseTable(read(table)); } catch (e) { throw e instanceof Wrong ? e : new Wrong(`${table}: ${e.message}`); }
  const has = new Set(data.columns.map((c) => c.toLowerCase())), missing = fields.filter((f) => !has.has(f.toLowerCase()));
  if (missing.length) throw new Wrong(`${table} has no column called ${missing.map((m) => `"${m}"`).join(" or ")}. It has: ${data.columns.join(", ")}`);
  const { documentFonts, FALLBACK_FONTS } = await import(new URL("render/render.js", base)), own = documentFonts(doc);
  const measure = fontMeasure([...FALLBACK_FONTS.map((f) => ({ family: "Inter", weight: +f.match(/\d+/)[0], bytes: bytes(`render/${f}`) })), ...(doc.fonts ?? []).map((f, i) => ({ family: f.family, weight: f.weight ?? 400, bytes: own[i] }))]);
  const TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" }, lost = new Set(), folder = resolve(dirname(table));
  const picture = (name) => {
    const path = resolve(folder, name), type = TYPES[extname(name).toLowerCase()];
    if (!type || !existsSync(path)) { if (name) lost.add(name); return null; }
    const data = readFileSync(path), [width, height] = sizeOf(data);
    return { type, data: data.toString("base64"), name, ...(width && { width, height }) };
  };
  const { documentSvg } = await import(new URL("web/player.js", base)), { printSheet } = await import(new URL("render/print.js", base));
  const r = ["png", "jpg", "pdf"].includes(kind) ? await rendererFor(doc) : null, names = nameRows(data);
  mkdirSync(o.output, { recursive: true });
  data.rows.forEach((row, i) => {
    const one = fillIn(doc, row, { measure, picture }), to = join(o.output, `${names[i]}.${kind === "teq" ? "teq.json" : kind}`);
    if (o.print && kind === "pdf") writeFileSync(to, r.print(printSheet(one, { marks: !o["no-marks"], flat: o.flat })).file);
    else if (r) writeFileSync(to, r.render(documentSvg(one), kind, { scale: number(o.scale ?? "2", "--scale"), quality: number(o.quality ?? "90", "--quality") }));
    else writeFileSync(to, kind === "teq" ? JSON.stringify(one, null, 2) : documentSvg(one));
  });
  console.log(`${o.output}: ${data.rows.length} files`);
  for (const name of lost) console.error(`  not found: ${name}`);
  return 0;
}

/** Width and height from the start of a PNG, GIF or JPG. Players show others fine without it. */
function sizeOf(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 10 && b.toString("latin1", 0, 3) === "GIF") return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i] === 0xff && b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  return [];
}

async function forPrint(scene, kind, o, moving) {
  if (kind !== "pdf") throw new Wrong("--print makes a .pdf file");
  if (moving) throw new Wrong("--print shows a design as it was drawn, so it can't be used with --at, --timeline or --input");
  const { printSheet, checkPrint, pageMm } = await import(new URL("render/print.js", base)), doc = structuredClone(scene.doc);
  doc.board.print = { ...doc.board.print, ...(o.width && { width: number(o.width, "--width") }), ...(o.bleed && { bleed: number(o.bleed, "--bleed") }) };
  const r = await rendererFor(doc);
  if (o.profile) {
    if (!existsSync(o.profile)) throw new Wrong(`${o.profile}: can't be read`);
    r.setProfile(new Uint8Array(readFileSync(o.profile)));
  }
  const { file, dots } = r.print(printSheet(doc, { marks: !o["no-marks"], flat: o.flat }));
  writeFileSync(o.output, file);
  console.log(`${o.output}: ${pageMm(doc).map((v) => +v.toFixed(1)).join(" × ")} mm, ${o.flat ? "PDF/X-1a" : "PDF/X-4"}${dots ? `, one picture at ${dots} dots an inch` : ""}`);
  for (const n of checkPrint(doc)) console.error(`  check: ${n.text}`);
  return 0;
}

async function rendererFor(doc) {
  const { createRenderer, documentFonts, FALLBACK_FONTS } = await import(new URL("render/render.js", base));
  return createRenderer(bytes("render/render.wasm"), [...FALLBACK_FONTS.map((f) => bytes(`render/${f}`)), ...documentFonts(doc)]);
}

/** Every frame is drawn here and handed to ffmpeg. */
async function film(scene, kind, o, from, documentSvg) {
  const seconds = number(o.seconds ?? "4", "--seconds"), fps = number(o.fps ?? (kind === "gif" ? "20" : "30"), "--fps"), total = Math.round(seconds * fps);
  if (total < 1 || fps > 120 || seconds > 600) throw new Wrong("A film is up to 600 seconds, at 1 to 120 frames a second");
  const r = await rendererFor(scene.doc), scale = number(o.scale ?? "1", "--scale");
  const how = {
    mp4: ["-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2:color=white,format=yuv420p", "-c:v", "libx264", "-crf", "18", "-movflags", "+faststart"],
    webm: ["-c:v", "libvpx-vp9", "-crf", "24", "-b:v", "0", "-pix_fmt", "yuva420p"],
    gif: ["-filter_complex", "split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a"],
  }[kind];
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "png", "-framerate", String(fps), "-i", "-", ...how, o.output], { stdio: ["pipe", "inherit", "inherit"] });
  let failed = "";
  ff.on("error", () => (failed = "Films need ffmpeg. Install it (on a Mac: brew install ffmpeg), or use Export, Video in the editor"));
  ff.stdin.on("error", () => (failed ||= "ffmpeg stopped early"));
  const ended = once(ff, "close").catch(() => [1]);
  let steps = 0;
  for (let i = 0; i < total && !failed; i++) {
    if (o.timeline) scene.seek(o.timeline, from + i / fps);
    else { const until = Math.round((i / fps) * 120); scene.advance(until - steps); steps = until; }
    if (!ff.stdin.write(r.render(documentSvg(scene.doc, scene), "png", { scale }))) await Promise.race([once(ff.stdin, "drain").catch(() => {}), ended]);
  }
  ff.stdin.end();
  const [code] = await ended;
  if (failed || code) throw new Wrong(failed || `ffmpeg couldn't write ${o.output}`);
  console.log(o.output);
  return 0;
}

async function main(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv, allowPositionals: true,
      options: {
        output: { type: "string", short: "o" }, page: { type: "string" }, kind: { type: "string" }, scale: { type: "string" }, quality: { type: "string" },
        at: { type: "string" }, timeline: { type: "string" }, print: { type: "boolean" }, width: { type: "string" }, bleed: { type: "string" }, "no-marks": { type: "boolean" }, flat: { type: "boolean" }, profile: { type: "string" }, seconds: { type: "string" }, fps: { type: "string" }, input: { type: "string", multiple: true }, help: { type: "boolean", short: "h" },
      },
    });
  } catch (e) { throw new Wrong(e.message); }
  const { values, positionals: [command, ...files] } = parsed;
  if (values.help || !command || command === "help") { console.log(HELP); return 0; }
  const job = { validate, build, render, merge }[command];
  if (!job) throw new Wrong(`There is no "${command}" command. Use validate, build, render or merge.`);
  return job(files, values);
}

main(process.argv.slice(2)).then((code) => (process.exitCode = code), (e) => {
  console.error(e instanceof Wrong ? e.message : e);
  process.exitCode = 1;
});
