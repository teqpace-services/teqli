#!/usr/bin/env node
// The teqli command. MIT OR Apache-2.0.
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

  teqli render <file> -o <out.png | .jpg | .pdf | .svg>
      --scale 2           pixels per board unit, for PNG and JPG (default 2)
      --quality 90        for JPG
      --at 0.8            how it looks after this many seconds (default: as designed)
      --timeline intro    show that timeline at --at, with nothing else moving it along
      --input name=value  set an app input first; repeat for more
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
  if (!["png", "jpg", "pdf", "svg"].includes(kind)) throw new Wrong(`Can't make a "${kind}" file. Use .png, .jpg, .pdf or .svg`);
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
  const svg = documentSvg(scene.doc, moving ? scene : undefined);
  if (kind === "svg") writeFileSync(o.output, svg);
  else {
    const { createRenderer, documentFonts, FALLBACK_FONTS } = await import(new URL("render/render.js", base));
    const r = await createRenderer(bytes("render/render.wasm"), [...FALLBACK_FONTS.map((f) => bytes(`render/${f}`)), ...documentFonts(scene.doc)]);
    writeFileSync(o.output, r.render(svg, kind, { scale: number(o.scale ?? "2", "--scale"), quality: number(o.quality ?? "90", "--quality") }));
  }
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
        at: { type: "string" }, timeline: { type: "string" }, input: { type: "string", multiple: true }, help: { type: "boolean", short: "h" },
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
