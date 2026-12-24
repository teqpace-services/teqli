// The few pages a person sees here, in Teqli's own look. No scripts, and nothing from anywhere else.
import { readFileSync } from "node:fs";
const mark = readFileSync(new URL("../../brand/teqli-mark-small.svg", import.meta.url), "utf8").replace(/<\?xml[^>]*>/, "");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const page = ({ title, words, ask, code }) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} · Teqli</title>
<style>
:root { --ground: #f7eff4; --card: #fff; --ink: #2a1730; --soft: #6e5c74; --line: #f0e4ed; --go: #ff7a5c; --go-ink: #3b0f05; } @media (prefers-color-scheme: dark) { :root { --ground: #1c1524; --card: #2d2339; --ink: #f7f0f4; --soft: #a99cb0; --line: #3a2f48; } }
* { box-sizing: border-box; } body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.25rem; background: var(--ground); color: var(--ink); font: 1rem/1.5 system-ui, sans-serif; }
main { width: 100%; max-width: 27rem; background: var(--card); border-radius: 1.75rem; padding: 2rem; box-shadow: 0 0 0 1px var(--line); } .mark svg { height: 3rem; width: auto; display: block; } h1 { font-size: 1.5rem; line-height: 1.2; margin: 1.25rem 0 0.5rem; } p { margin: 0 0 1rem; color: var(--soft); } ul { margin: 0 0 1.5rem; padding: 0; list-style: none; display: grid; gap: 0.75rem; } li { padding-left: 1.75rem; position: relative; } li::before { content: "✓"; position: absolute; left: 0; font-weight: 700; color: var(--go); }
button { width: 100%; min-height: 3rem; border: 0; border-radius: 2rem; background: var(--go); color: var(--go-ink); font: 700 1rem system-ui, sans-serif; cursor: pointer; } button:focus-visible, a:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; } small { display: block; margin-top: 1rem; color: var(--soft); } a { color: inherit; }
</style>
<main><div class="mark">${mark}</div><h1>${esc(title)}</h1>
${ask ? `<p>${code ? "Claude Code on this computer" : "Your Claude"} is asking to use Teqli. Connect it only if you just asked for this yourself.</p>
<ul><li>Claude can make, open and change your Teqli designs.</li><li>They are kept in your own Google Drive. Teqli keeps no copy.</li><li>Teqli can't see any other file in your Drive.</li></ul>
<form method="post" action="/authorize"><input type="hidden" name="ask" value="${esc(ask)}"><button>Continue with Google</button></form>
<small>To stop, take Teqli out of Claude, or out of your <a href="https://myaccount.google.com/connections">Google account</a>. <a href="https://teqli.teqpace.com/privacy/">Privacy</a> · <a href="https://teqli.teqpace.com/terms/">Terms</a></small>` : `<p>${esc(words)}</p>`}
</main></html>`;
