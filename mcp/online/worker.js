// Draws, checks and changes designs, away from the part that answers the web: a design that takes too long is stopped
// without anybody else noticing. One job at a time, for one person, and nothing is kept after it.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { parentPort } from "node:worker_threads";
import { change } from "../panel.js";
import { jobs, load, ONLINE_FORMATS, slug, text, writeOut, Wrong } from "../tools.js";
import { driveStore, SignedOut } from "./drive.js";

const kit = async () => (await load()).kit;
const TYPES = { png: "image/png", jpg: "image/jpeg", svg: "image/svg+xml", pdf: "application/pdf", lottie: "application/zip", json: "application/json" };

async function exported(store, { path, format, screen, scale }) {
  if (!ONLINE_FORMATS.includes(format)) throw new Wrong(`Ask for ${ONLINE_FORMATS.join(", ")}.`);
  const { doc } = await store.read(path), side = Math.max(doc.board.width, doc.board.height), folder = mkdtempSync(join(tmpdir(), "teqli-"));
  if (scale !== undefined && !(scale > 0 && scale * side <= 8000)) throw new Wrong(`With this design, scale can be up to ${Math.floor(80000 / side) / 10}.`);
  try {
    const file = join(folder, `${slug(doc.name)}.teq.json`), out = [];
    writeFileSync(file, JSON.stringify(doc));
    for (const { out: made } of await writeOut({ file, doc, screen, format, scale: scale ?? (["png", "jpg"].includes(format) ? Math.min(2, 8000 / side) : undefined), timeout: 60_000 })) {
      const put = await store.drive.put(basename(made), readFileSync(made), TYPES[made.split(".").at(-1)] ?? "application/octet-stream");
      out.push(`${basename(made)}: ${put.view ?? `https://drive.google.com/file/d/${put.id}/view`}`);
    }
    return [text(`Saved in the Teqli folder in the person's Google Drive:\n${out.join("\n")}`)];
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

parentPort.on("message", async ({ id, name, args, token }) => {
  try {
    const store = driveStore(token, kit), { DO, writeDoc } = jobs(store, true);
    const r = name === "teqli_export" ? await exported(store, args) : name === "save" ? await change({ store, writeDoc, kit }, args) : Object.hasOwn(DO, name) ? await DO[name](args) : null;
    if (!r) throw new Wrong(`There is no tool called ${name}`);
    parentPort.postMessage({ id, result: r });
  } catch (e) { parentPort.postMessage({ id, error: String(e.message ?? e), out: e instanceof SignedOut }); }
});
await load();
parentPort.postMessage({ ready: true });
