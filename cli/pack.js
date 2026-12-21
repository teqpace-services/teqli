// Puts the runtimes the tool needs inside its package, so it has no dependencies.
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
const here = (p) => new URL(p, import.meta.url);
rmSync(here("lib"), { recursive: true, force: true });
for (const [from, files] of [["web", ["teqli.js", "teqli.wasm", "player.js"]], ["render", ["render.js", "print.js", "merge.js", "lottie.js", "frames.js", "zip.js", "render.wasm", "fonts"]]]) {
  mkdirSync(here(`lib/${from}`), { recursive: true });
  for (const f of files) cpSync(here(`../bindings/${from}/${f}`), here(`lib/${from}/${f}`), { recursive: true });
}
// diff and merge use the editor's own comparing, built into one file.
execSync("pnpm build:vcs", { cwd: here("../editor"), stdio: "inherit" });
