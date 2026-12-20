// Turns docs/guide/*.md, the format guide and the examples into pages in _site/.
// Run by scripts/build-site.sh, with marked from the editor's packages.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

process.chdir(new URL("..", import.meta.url).pathname);
const { Marked } = await import(pathToFileURL(createRequire(new URL("../editor/package.json", import.meta.url)).resolve("marked")));
const REPO = "https://github.com/teqpace-services/teqli/blob/main/";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const slug = (s) => s.toLowerCase().replace(/<[^>]+>|&#?\w+;/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

const GUIDE = [["index", "Your first living design"], ["draw", "Drawing"], ["alive", "Bringing it to life"], ["motion", "States and timelines"], ["projects", "Projects and screens"], ["history", "History"], ["share", "Sharing and importing"], ["print", "Print"], ["web", "Web"], ["flutter", "Flutter"], ["android", "Android"], ["ios", "iPhone and Mac"], ["react-native", "React Native"], ["cli", "Command line"], ["plugins", "Plugins"], ["format", "File format"]];

// The living q, inside the page so its eyes can move.
const LOGO = readFileSync("brand/teqli-logo-on-dark.svg", "utf8").trim().replace('role="img" aria-label="Teqli"', 'aria-hidden="true"');
writeFileSync("_site/index.html", readFileSync("site/index.html", "utf8").replace("<!-- logo -->", () => LOGO));

const page = (title, about, body, here, top = "../") => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} · Teqli</title>
  <meta name="description" content="${esc(about)}">
  <link rel="icon" href="${top}favicon.png" sizes="48x48"><link rel="icon" href="${top}favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="${top}apple-touch-icon.png">
  <link rel="stylesheet" href="${top}site.css">
</head>
<body>
  <a class="skip" href="#main">Skip to the page</a>
  <header class="bar">
    <a class="logo" href="${top}" aria-label="Teqli, home">${LOGO}</a>
    <nav aria-label="Site">
      <a href="${top}docs/"${here === "docs" ? ' aria-current="true"' : ""}>Guide</a>
      <a href="${top}examples/"${here === "examples" ? ' aria-current="page"' : ""}>Examples</a>
      <a href="https://github.com/teqpace-services/teqli">GitHub</a>
      <a class="go" href="${top}editor/">Open the editor</a>
    </nav>
  </header>
${body}
</body>
</html>
`;

function render(md, from) {
  const heads = [];
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens), id = slug(html);
        if (depth === 2) heads.push([id, html]);
        return `<h${depth} id="${id}">${html}</h${depth}>\n`;
      },
      table(t) {
        const cell = (c, tag) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`;
        return `<div class="table"><table><thead><tr>${t.header.map((c) => cell(c, "th")).join("")}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((c) => cell(c, "td")).join("")}</tr>`).join("")}</tbody></table></div>\n`;
      },
      link({ href, tokens }) {
        // Links between files in the repository go to GitHub.
        const to = from && !/^(https?:|#)/.test(href) ? new URL(href, `${REPO}${from}`).href : href;
        return `<a href="${esc(to)}">${this.parser.parseInline(tokens)}</a>`;
      },
    },
  });
  return { html: marked.parse(md), heads };
}

mkdirSync("_site/docs", { recursive: true });
mkdirSync("_site/examples", { recursive: true });
GUIDE.forEach(([id, name], i) => {
  const from = id === "format" ? "spec/README.md" : "";
  const md = readFileSync(from || `docs/guide/${id}.md`, "utf8"), { html, heads } = render(md, from);
  const about = md.split("\n\n").find((p) => !/^[#|\-\d`]/.test(p.trim()))?.replace(/\s+/g, " ").replace(/[`*]|\]\([^)]*\)|\[/g, "") ?? name;
  const link = ([to, label], rel, word) => `<a rel="${rel}" href="${to === "index" ? "./" : `${to}.html`}"><small>${word}</small>${esc(label)}</a>`;
  writeFileSync(`_site/docs/${id}.html`, page(name, about.slice(0, 180), `  <div class="docs">
    <nav class="side" aria-label="Guide">${GUIDE.map(([to, label]) => `<a href="${to === "index" ? "./" : `${to}.html`}"${to === id ? ' aria-current="page"' : ""}>${esc(label)}</a>`).join("")}</nav>
    <main id="main" class="prose">
${html}
      <nav class="next" aria-label="Next and previous">${i ? link(GUIDE[i - 1], "prev", "Before") : "<span></span>"}${GUIDE[i + 1] ? link(GUIDE[i + 1], "next", "Next") : ""}</nav>
    </main>
    ${heads.length > 2 ? `<nav class="toc" aria-label="On this page"><b>On this page</b>${heads.map(([h, t]) => `<a href="#${h}">${t}</a>`).join("")}</nav>` : ""}
  </div>`, "docs"));
});

// ---- examples -------------------------------------------------------------------------
const rows = [...readFileSync("examples/README.md", "utf8").matchAll(/^\| `([\w-]+)` \| (.+) \|$/gm)].map(([, id, about]) => ({ id, about }));
const files = readdirSync("examples").filter((f) => f.endsWith(".teq.json")).map((f) => f.replace(".teq.json", ""));
for (const f of files) if (!rows.some((r) => r.id === f)) throw new Error(`examples/README.md doesn't mention ${f}`);
const control = (i) => (i.type === "boolean"
  ? `<label><input type="checkbox" data-input="${esc(i.id)}"${i.default ? " checked" : ""}> ${esc(i.id)}</label>`
  : i.type === "trigger" ? `<button data-trigger="${esc(i.id)}">${esc(i.id)}</button>` : "");
writeFileSync("_site/examples/index.html", page("Examples", "Living designs to try, open in the editor and take apart.", `  <main id="main" class="gallery">
    <h1>Examples</h1>
    <p class="lead">These are all live. Move your pointer, press things, then open one in the editor to see how it's made.</p>
    <div class="grid">
${rows.map(({ id, about }) => {
    const doc = JSON.parse(readFileSync(`examples/${id}.teq.json`, "utf8")), { width, height } = doc.board;
    return `      <section id="${id}">
        <div class="play" style="background:${esc(doc.board.background ?? "#fff")}"><teqli-player src="${id}.teq.json" style="aspect-ratio:${width}/${height};width:min(100%,${Math.round((300 * width) / height)}px)"></teqli-player></div>
        <h2>${esc(doc.name)}</h2>
        <p>${esc(about)}</p>
        <p class="row">${(doc.inputs ?? []).map(control).join("")}<a href="../editor/?example=${id}">Open in the editor</a><a href="${id}.teq.json" download>Download</a></p>
      </section>`;
  }).join("\n")}
    </div>
  </main>
  <script type="module" src="../bindings/web/player.js"></script>
  <script type="module">
    document.addEventListener("input", (e) => {
      const id = e.target.dataset?.input;
      if (id) e.target.closest("section").querySelector("teqli-player").setInput(id, e.target.checked);
    });
    document.addEventListener("click", (e) => {
      const id = e.target.dataset?.trigger;
      if (id) e.target.closest("section").querySelector("teqli-player").setInput(id, true);
    });
  </script>`, "examples"));
console.log(`${GUIDE.length} guide pages, ${rows.length} examples`);
