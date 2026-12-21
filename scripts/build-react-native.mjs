// Puts the web player and its WebAssembly in one page, as a string, for bindings/react-native.
// Run scripts/build-web.sh first.
import { readFileSync, writeFileSync } from "node:fs";

process.chdir(new URL("..", import.meta.url).pathname);
const read = (f) => readFileSync(`bindings/web/${f}`, "utf8"), plain = (s) => s.replace(/^export (?=const|let|async|function|class)/gm, "");
const swap = (s, from, to) => { if (!s.includes(from)) throw new Error(`Not found in the player: ${from}`); return s.replace(from, () => to); };
const core = swap(plain(read("teqli.js")), 'new URL("./teqli.wasm", import.meta.url)', "WASM");
const player = swap(plain(read("player.js")), 'import { loadTeqli } from "./teqli.js";', "");
if (/^\s*(import|export)\b/m.test(core + player)) throw new Error("The player has an import or export this script doesn't know about.");

const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:transparent;overflow:hidden;-webkit-tap-highlight-color:transparent}teqli-player{height:100%}</style><teqli-player buzz-out></teqli-player>
<script type="module">
const loadTeqli = (() => { const WASM = Uint8Array.from(atob("${readFileSync("bindings/web/teqli.wasm").toString("base64")}"), (c) => c.charCodeAt(0));
${core}
return loadTeqli; })();
{ ${player}
}
const el = document.querySelector("teqli-player"), tell = (m) => window.ReactNativeWebView?.postMessage(JSON.stringify(m));
el.addEventListener("teqli", (e) => tell({ event: e.detail }));
el.addEventListener("teqli-buzz", (e) => tell({ buzz: e.detail.pattern }));
window.teqli = {
  load: (doc) => el.load(doc).then(() => tell({ loaded: true }), (e) => tell({ error: String(e?.message ?? e) })),
  inputs: (all) => { for (const [k, v] of Object.entries(all)) el.setInput(k, v); },
  play: (t) => el.play(t), stop: (t) => el.stop(t),
  // Answers go back as messages, under the number the question came with.
  ask: (id, name, ...args) => tell({ answer: id, value: el[name](...args) }),
  theme: (t) => (t ? el.setAttribute("theme", t) : el.removeAttribute("theme")),
};
tell({ ready: true });
</script>`;
writeFileSync("bindings/react-native/page.js", `// Made by scripts/build-react-native.mjs.\nexport default ${JSON.stringify(page).replace(/\u2028|\u2029/g, "")};\n`);
console.log(`bindings/react-native/page.js, ${Math.round(page.length / 1024)} KB`);
