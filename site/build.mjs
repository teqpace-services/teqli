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

const GUIDE = [["index", "Your first living design"], ["draw", "Drawing"], ["alive", "Bringing it to life"], ["motion", "States and timelines"], ["projects", "Projects and screens"], ["style", "Style"], ["library", "The Library"], ["history", "History"], ["share", "Sharing and importing"], ["print", "Print"], ["claude", "Teqli in Claude"], ["web", "Web"], ["flutter", "Flutter"], ["android", "Android"], ["ios", "iPhone and Mac"], ["react-native", "React Native"], ["cli", "Command line"], ["plugins", "Plugins"], ["format", "File format"]];

// The living q, inside the page so its eyes can move.
const LOGO = readFileSync("brand/teqli-logo-on-dark.svg", "utf8").trim().replace('role="img" aria-label="Teqli"', 'aria-hidden="true"');
const GITHUB = "https://github.com/teqpace-services/teqli", HOME = "https://teqli.teqpace.com/";

/** `at` is the page's address under the site, such as "features/". */
const page = (title, about, body, here, at, top = "../") => {
  const link = (to, name) => `<a href="${top}${to}/"${here === to ? ` aria-current="${at === `${to}/` ? "page" : "true"}"` : ""}>${name}</a>`;
  const links = `${link("features", "Features")}${link("examples", "Examples")}${link("developers", "Developers")}${link("docs", "Guide")}<a href="${GITHUB}">GitHub</a>`;
  const whole = /Teqli/.test(title) ? title : `${title} · Teqli`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(whole)}</title>
  <meta name="description" content="${esc(about)}">
  <link rel="canonical" href="${HOME}${at}">
  <meta property="og:type" content="website"><meta property="og:site_name" content="Teqli">
  <meta property="og:title" content="${esc(whole)}"><meta property="og:description" content="${esc(about)}">
  <meta property="og:url" content="${HOME}${at}"><meta property="og:image" content="${HOME}media/share-card.jpg">
  <meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Teqli: design that comes alive"><meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#1c1524">
  <link rel="icon" href="${top}favicon.png" sizes="48x48"><link rel="icon" href="${top}favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="${top}apple-touch-icon.png">
  <link rel="preload" href="${top}fonts/Bricolage-700.ttf" as="font" type="font/ttf" crossorigin>
  <link rel="stylesheet" href="${top}site.css">
</head>
<body>
  <a class="skip" href="#main">Skip to the page</a>
  <header class="bar">
    <a class="logo" href="${top}" aria-label="Teqli, home">${LOGO}</a>
    <nav class="links" aria-label="Site">${links}</nav>
    <a class="go" href="${top}editor/">Open the editor</a>
    <details class="menu"><summary aria-label="Menu"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></summary><nav aria-label="Site menu">${links}</nav></details>
  </header>
${body}
  <footer class="foot">
    <div class="by"><a class="logo" href="${top}" aria-label="Teqli, home">${LOGO}</a><p>Design that comes alive.<br>Made by <a href="https://teqpace.com">Teqpace</a>.</p></div>
    <nav aria-label="Teqli"><b>Teqli</b><a href="${top}editor/">Editor</a><a href="${top}features/">Features</a><a href="${top}examples/">Examples</a><a href="${top}new/">What's new</a><a href="${top}privacy/">Privacy</a><a href="${top}terms/">Terms</a></nav>
    <nav aria-label="Learn"><b>Learn</b><a href="${top}docs/">Guide</a><a href="${top}developers/">Developers</a><a href="${top}docs/format.html">File format</a><a href="${top}docs/plugins.html">Plugins</a></nav>
    <nav aria-label="Open source"><b>Open source</b><a href="${GITHUB}">GitHub</a><a href="${GITHUB}#readme">Licences</a><a href="${GITHUB}/issues">Ask, or report a problem</a><a href="https://teqpace.com">Contact Teqpace</a></nav>
  </footer>
  <script type="module" src="${top}site.js"></script>
</body>
</html>
`;
};

// ---- the pages of site/pages, and the same code samples on two of them
const CODE = [
  ["Web", "web", `<script type="module"
  src="https://teqli.teqpace.com/bindings/web/player.js"></script>

<teqli-player src="button.teq.json"></teqli-player>

<script type="module">
  const design = document.querySelector("teqli-player");
  design.setInput("confirmed", true);
  design.addEventListener("teqli", (e) => {
    console.log(e.detail.node, e.detail.event); // "button", "pressed"
  });
</script>`],
  ["Flutter", "flutter", `import 'package:teqli/teqli.dart';

final controller = TeqliController();

TeqliView.asset(
  'assets/button.teq.json',
  controller: controller,
  onEvent: (event) => print(event), // "button:pressed"
);

controller.setInput('confirmed', true);`],
  ["Android", "android", `val controller = rememberTeqliController()

TeqliView(
    asset = "button.teq.json",
    controller = controller,
    onEvent = { event -> println(event) }, // "button:pressed"
)

controller.setInput("confirmed", true)`],
  ["iPhone", "ios", `import SwiftUI
import Teqli

struct Design: View {
    @StateObject private var teqli = TeqliController()
    var body: some View {
        TeqliView("button.teq", controller: teqli) { event in
            print(event) // "button:pressed"
        }
        Button("Confirm") { teqli.setInput("confirmed", true) }
    }
}`],
  ["React Native", "react-native", `import { TeqliView } from "@teqpace/teqli-react-native";
import design from "./button.teq.json";

const teqli = useRef(null);

<TeqliView
  ref={teqli}
  document={design}
  style={{ width: "100%", aspectRatio: 4 / 3 }}
  onEvent={({ node, event }) => console.log(node, event)}
/>

teqli.current.setInput("confirmed", true);`],
];
const code = (top) => `<div class="code" data-tabs>
      <div role="tablist" aria-label="Pick a platform">${CODE.map(([name, id], i) => `<button type="button" role="tab" id="t-${id}" aria-controls="c-${id}" aria-selected="${!i}"${i ? ' tabindex="-1"' : ""}>${name}</button>`).join("")}</div>
      ${CODE.map(([name, id, text], i) => `<div role="tabpanel" id="c-${id}" aria-labelledby="t-${id}"${i ? " hidden" : ""}><pre tabindex="0"><code>${esc(text)}</code></pre><p><a href="${top}docs/${id}.html">Set it up: ${name}</a></p></div>`).join("\n      ")}
    </div>`;
// [[...]] is something only people can fill in, such as a date in the terms. The site isn't put online with one left.
for (const f of readdirSync("site/pages")) {
  const left = readFileSync(`site/pages/${f}`, "utf8").match(/\[\[[^\]]+\]\]/g);
  if (!left) continue;
  console.warn(`${f} still needs: ${[...new Set(left)].join(", ")}`);
  if (process.env.CI || process.env.TEQLI_LIVE) process.exit(1);
}

for (const file of readdirSync("site/pages")) {
  const name = file.replace(".html", ""), home = name === "index", text = readFileSync(`site/pages/${file}`, "utf8"), top = home ? "" : "../";
  const told = (k) => text.match(new RegExp(`<!-- ${k}: (.+) -->`))[1];
  const body = text.replace(/<!-- (title|about): .+ -->\n/g, "").replace("<!-- code -->", () => code(top));
  if (!home) mkdirSync(`_site/${name}`, { recursive: true });
  writeFileSync(home ? "_site/index.html" : `_site/${name}/index.html`, page(told("title"), told("about"), body, name, home ? "" : `${name}/`, home ? "./" : "../"));
}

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

// GitHub Pages shows this for any address it has no file for. A project's short link is one of those: it goes to the editor.
writeFileSync("_site/404.html", page("Page not found", "There is no page at this address.", `  <script>{ const p = /^\\/p\\/([\\w-]{20,80})\\/?$/.exec(location.pathname); if (p) { document.documentElement.style.visibility = "hidden"; location.replace("/editor/#p=" + p[1]); } }</script>
  <main id="main" class="prose"><h1>There is no page here</h1><p>The address may be old, or have a letter missing. Go to <a href="/">the home page</a> or <a href="/editor/">open the editor</a>.</p></main>`, "", "404.html", "/"));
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
  </div>`, "docs", id === "index" ? "docs/" : `docs/${id}.html`));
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
        <div class="play" style="background:${esc(doc.board.background ?? "#fff")}"><teqli-player data-src="${id}.teq.json" style="aspect-ratio:${width}/${height};width:min(100%,${Math.round((300 * width) / height)}px)"></teqli-player></div>
        <h2>${esc(doc.name)}</h2>
        <p>${esc(about)}</p>
        <p class="row">${(doc.inputs ?? []).map(control).join("")}<a href="../editor/?example=${id}">Open in the editor</a><a href="${id}.teq.json" download>Download</a></p>
      </section>`;
  }).join("\n")}
    </div>
  </main>`, "examples", "examples/"));
console.log(`${readdirSync("site/pages").length} pages, ${GUIDE.length} guide pages, ${rows.length} examples`);
