#!/usr/bin/env node
// The teqli command. MIT OR Apache-2.0.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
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

  teqli render <file> -o <out.png | .jpg | .pdf | .svg | .mp4 | .webm | .gif>
      --scale 2           pixels per board unit, for PNG and JPG (default 2)
      --quality 90        for JPG
      --at 0.8            how it looks after this many seconds (default: as designed)
      --timeline intro    show that timeline at --at, with nothing else moving it along
      --input name=value  set an app input first; repeat for more
      --print             with .pdf: a file for a print shop, in CMYK inks, at the design's real size
                          --width 148 sets that in mm, --bleed 3 the bleed, --no-marks leaves out crop marks,
                          --flat makes PDF/X-1a, --profile shop.icc uses the shop's own colours
      --seconds 4         how long a film is, and --fps 30 how smooth. Films need ffmpeg installed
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

const EDITOR_ONLY = ["layout", "pin", "component", "instance"];
/** A document with only what players use. */
export function strip(source) {
  const doc = structuredClone(source), used = new Set();
  for (const n of doc.nodes ?? []) {
    for (const k of EDITOR_ONLY) delete n[k];
    const k = n.look;
    delete k.wrap;
    if (n.type === "image") delete k.icon; // how the editor made the picture
    if (n.type !== "path") delete k.path;
    if (!k.text) for (const x of ["text", "lines", "fontSize", "fontWeight", "font", "align", "lineHeight", "textStroke", "textStrokeWidth", "letterSpacing", "curve", "textPath"]) delete k[x];
    if (k.image) used.add(k.image);
    if (k.icon) k.icon = { name: k.icon.name, box: k.icon.box, layers: k.icon.layers };
  }
  for (const id of Object.keys(doc.assets ?? {})) if (!used.has(id)) delete doc.assets[id];
  // Only dark values are still needed: the light ones are already in the looks.
  delete doc.madeFrom;
  delete doc.inks;
  delete doc.board.print;
  doc.tokens = (doc.tokens ?? []).filter((t) => t.dark !== undefined);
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
  const isFilm = ["mp4", "webm", "gif"].includes(kind);
  if (!isFilm && !["png", "jpg", "pdf", "svg"].includes(kind)) throw new Wrong(`Can't make a "${kind}" file. Use .png, .jpg, .pdf, .svg, .mp4, .webm or .gif`);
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
        output: { type: "string", short: "o" }, page: { type: "string" }, scale: { type: "string" }, quality: { type: "string" },
        at: { type: "string" }, timeline: { type: "string" }, print: { type: "boolean" }, width: { type: "string" }, bleed: { type: "string" }, "no-marks": { type: "boolean" }, flat: { type: "boolean" }, profile: { type: "string" }, seconds: { type: "string" }, fps: { type: "string" }, input: { type: "string", multiple: true }, help: { type: "boolean", short: "h" },
      },
    });
  } catch (e) { throw new Wrong(e.message); }
  const { values, positionals: [command, ...files] } = parsed;
  if (values.help || !command || command === "help") { console.log(HELP); return 0; }
  const job = { validate, build, render }[command];
  if (!job) throw new Wrong(`There is no "${command}" command. Use validate, build or render.`);
  return job(files, values);
}

main(process.argv.slice(2)).then((code) => (process.exitCode = code), (e) => {
  console.error(e instanceof Wrong ? e.message : e);
  process.exitCode = 1;
});
