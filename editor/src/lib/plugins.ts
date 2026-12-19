// Small tools other people make. Each is one .html file that runs in a box of its own:
// it can't reach this page, the files on the computer or the saved designs, only ask for what is listed in `answer`.
import { setLook } from "./compose";
import { editor } from "./editor.svelte";
import { clone, find, type Look, type NodeType, type TeqNode, uid, withParts } from "./model";
import { store } from "./store";

export interface Plugin { name: string; html: string }
const KEY = "teqli.plugins", KINDS: NodeType[] = ["rect", "ellipse", "path", "text", "group", "frame"];
export async function loadPlugins(): Promise<Plugin[]> {
  try { return JSON.parse((await store.load(KEY)) ?? "[]"); } catch { return []; }
}
export const savePlugins = (list: Plugin[]) => store.save(KEY, JSON.stringify(list));

export function readPlugin(html: string): Plugin {
  const name = new DOMParser().parseFromString(html, "text/html").querySelector('meta[name="teqli-plugin"]')?.getAttribute("content")?.trim();
  if (!name) throw new Error("That isn't a Teqli plugin. A plugin is an .html file that says what it's called.");
  if (html.length > 2_000_000) throw new Error("That plugin is too large.");
  return { name: name.slice(0, 40), html };
}

/** What the plugin's page gets before its own code: no network, the editor's look, and the `teqli` object. */
const START = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:">
<style>:root{color-scheme:light}body{margin:0;padding:14px;font:13px/1.45 Inter,system-ui,sans-serif;color:#011b33}button{font:inherit;padding:6px 12px;border:1px solid #d4dbe3;border-radius:6px;background:#fff;color:inherit;cursor:pointer}button.main{background:#bc2229;border-color:#bc2229;color:#fff;font-weight:600}input,select{font:inherit;padding:5px 8px;border:0;border-radius:6px;background:#eef2f5;color:inherit;max-width:100%;box-sizing:border-box}label{display:block;margin:0 0 10px}p{margin:0 0 10px}</style>
<script>{const wait=new Map,when={};let n=0;const call=name=>(...args)=>new Promise((ok,no)=>{wait.set(++n,[ok,no]);parent.postMessage({teqli:n,name,args},"*")});
addEventListener("message",e=>{if(e.source!==parent)return;const m=e.data;if(m.event){(when[m.event]||[]).forEach(f=>f(m.value));return}const w=wait.get(m.teqli);if(!w)return;wait.delete(m.teqli);m.error?w[1](new Error(m.error)):w[0](m.value)});
window.teqli=Object.freeze({design:call("design"),selection:call("selection"),add:call("add"),change:call("change"),remove:call("remove"),select:call("select"),say:call("say"),close:call("close"),on(e,f){(when[e]||=[]).push(f)}})}</script>`;
export const page = (p: Plugin) => START + p.html;

const isLook = (v: unknown): v is Partial<Look> => !!v && typeof v === "object" && !Array.isArray(v);
const numbers = ["x", "y", "width", "height", "rotation", "opacity", "strokeWidth", "fontSize", "cornerRadius"];
/** The parts of a look that are safe to take: the rest of the editor counts on these being right. */
function clean(look: unknown): Partial<Look> {
  if (!isLook(look)) throw new Error("A look has to be an object.");
  const out = clone(look) as Record<string, unknown>;
  for (const k of numbers) if (k in out && !(typeof out[k] === "number" && Number.isFinite(out[k]))) throw new Error(`"${k}" has to be a number.`);
  for (const k of ["width", "height"]) if (k in out && (out[k] as number) < 0) throw new Error(`"${k}" can't be below 0.`);
  for (const k of ["fill", "stroke", "textColor"]) if (out[k] !== undefined && !/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(out[k]))) throw new Error(`"${k}" has to be a colour like #BC2229.`);
  for (const k of ["text", "path", "font"]) if (out[k] !== undefined && typeof out[k] !== "string") throw new Error(`"${k}" has to be text.`);
  for (const k of ["image", "mesh", "icon"]) delete out[k];
  return out as Partial<Look>;
}
const list = (v: unknown) => (Array.isArray(v) ? v : [v]).map(String);

/** Do what a plugin asks. Throws, with a message for its author, when it can't be done. */
export function answer(name: string, args: unknown[], close: () => void): unknown {
  switch (name) {
    case "design": { const { assets: _, fonts: __, ...d } = $snapshot(editor.doc); return d; }
    case "selection": return withParts(editor.doc, editor.selection).map((n) => $snapshot(n));
    case "say": return editor.say(String(args[0]).slice(0, 200));
    case "close": return close();
    case "select": return editor.select(list(args[0]).filter((id) => find(editor.doc, id)));
    case "add": {
      const given = Array.isArray(args[0]) ? args[0] : [args[0]];
      if (given.length > 2000) throw new Error("That's too many layers at once.");
      const ids = new Map<string, string>(given.map((n) => [String(n?.id), uid()]));
      const nodes = given.map((n): TeqNode => {
        if (!KINDS.includes(n?.type)) throw new Error(`A layer's type has to be one of ${KINDS.join(", ")}.`);
        const look = { x: 0, y: 0, width: 100, height: 100, ...clean(n.look ?? {}) } as Look, parent = ids.get(String(n.parent));
        return { id: ids.get(String(n.id)) && given.filter((m) => m?.id === n.id).length === 1 ? ids.get(String(n.id))! : uid(), type: n.type, name: String(n.name ?? "Layer").slice(0, 80), look, ...(parent && { rig: { parent } }) };
      });
      editor.change((d) => { d.nodes = [...(d.nodes ?? []), ...nodes]; }, "plugin");
      editor.select(nodes.filter((n) => !n.rig).map((n) => n.id));
      return nodes.map((n) => n.id);
    }
    case "change": {
      const id = String(args[0]), look = clean(args[1]);
      if (!find(editor.doc, id)) throw new Error("There's no such layer.");
      return editor.change((d) => setLook(d, [id], look), "plugin");
    }
    case "remove": { const ids = list(args[0]); editor.change((d) => { const gone = new Set(withParts(d, ids).map((n) => n.id)); d.nodes = d.nodes!.filter((n) => !gone.has(n.id)); }, "plugin"); return editor.select(editor.selection.filter((id) => find(editor.doc, id))); }
  }
  throw new Error(`Teqli has no "${name}".`);
}
const $snapshot = <T>(v: T): T => JSON.parse(JSON.stringify(v));
