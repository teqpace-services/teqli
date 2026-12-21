// Pieces anyone can offer, kept in community/ at the top of the repository and checked like Teqli's own.
import { troublesOf } from "./element-checks";
import { asLibrary, type Library } from "./library";
import type { Doc } from "./model";

export interface About { name: string; maker: string; licence: string; about: string; link?: string }
export interface Piece { id: string; about: About; doc: Doc }

/** Licences that let anyone use, change and share a piece. */
export const OPEN = ["MIT", "Apache-2.0", "MIT OR Apache-2.0", "BSD-3-Clause", "CC0-1.0", "CC-BY-4.0"];

const docs = import.meta.glob<Doc>("../../../community/*/piece.teq.json", { eager: true, import: "default" });
const abouts = import.meta.glob<About>("../../../community/*/about.json", { eager: true, import: "default" });
const folder = (path: string) => path.split("/").at(-2)!;

export const COMMUNITY: Piece[] = Object.entries(abouts)
  .map(([path, about]) => ({ id: folder(path), about, doc: docs[path.replace("about.json", "piece.teq.json")] }))
  .filter((p) => p.doc)
  .sort((a, b) => a.about.name.localeCompare(b.about.name));

/** The same file always gives the same library, so people who added it are told when it changes. */
export const asCommunityLibrary = (p: Piece): Library => asLibrary({ ...structuredClone(p.doc), name: p.about.name, library: `community_${p.id}` });

/** What keeps a piece from being listed, in words. Empty when it can be. */
export function problemsOf(p: Piece): string[] {
  const out: string[] = [], a = p.about ?? ({} as About);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id)) out.push(`The folder "${p.id}" should be small letters and dashes`);
  for (const k of ["name", "maker", "about"] as const) if (typeof a[k] !== "string" || !a[k].trim()) out.push(`about.json needs its ${k}`);
  if (!OPEN.includes(a.licence)) out.push(`The licence "${a.licence ?? ""}" isn't one of ${OPEN.join(", ")}`);
  if (a.link && !/^https:\/\//.test(a.link)) out.push("The link should start with https://");
  if (!p.doc) return [...out, "There is no piece.teq.json"];
  try { asCommunityLibrary(p); } catch (e) { out.push(e instanceof Error ? e.message : String(e)); }
  for (const t of troublesOf(p.doc)) out.push(`${t.part}: ${t.says}`);
  return out;
}
