// "Fit the design to another size". A design made from a template is drawn again by
// its own layout, keeping what the person changed; any other is laid out by resize.ts.
import { settle } from "./compose";
import { clone, type Doc, type Look, type TeqNode } from "./model";
import { resizeBoard, scaleNode } from "./resize";
import { TEMPLATES } from "./template-list";
import { build, PRINT_WIDTH, type Size, SIZES, type Words } from "./templates";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** What the layout decides. Everything else about a layer belongs to the person. */
const PLACED = ["x", "y", "width", "height", "fontSize", "text", "lines", "path", "wrap"];

/** The words as they read now, found by comparing each text with the one the template wrote. */
function edited(words: Words, base: Doc, now: Doc): Words {
  const out = clone(words), texts = new Map((now.nodes ?? []).map((n) => [n.id, n.look.text]));
  const spots: { was: string; set: (v: string) => void }[] = [];
  for (const key of ["over", "title", "sub", "big", "unit", "button", "foot"] as const) if (words[key]) spots.push({ was: words[key]!, set: (v) => { out[key] = v; } });
  words.by?.split("|").forEach((was, i) => spots.push({ was, set: (v) => { const all = out.by!.split("|"); all[i] = v.replaceAll("|", "/"); out.by = all.join("|"); } }));
  words.rows?.forEach((r, i) => ([0, 1] as const).forEach((j) => spots.push({ was: r[j], set: (v) => { out.rows![i][j] = v; } })));
  for (const n of base.nodes ?? []) {
    const was = n.look.text, at = was ? spots.findIndex((s) => s.was === was || s.was.toUpperCase() === was) : -1;
    if (at < 0) continue;
    const [spot] = spots.splice(at, 1), is = texts.get(n.id);
    if (is && is !== was) spot.set(is);
  }
  return out;
}

async function redraw(doc: Doc, size: Size): Promise<Doc | null> {
  const t = TEMPLATES.find((x) => x.id === doc.madeFrom?.template);
  const from = (Object.keys(SIZES) as Size[]).find((s) => SIZES[s][1] === doc.board.width && SIZES[s][2] === doc.board.height);
  // Once parts have been grouped or attached, the template no longer knows them.
  if (!t || !from || doc.nodes?.some((n) => n.rig || n.instance || n.component || n.type === "group" || n.type === "frame")) return null;
  const base = await build({ ...t, words: doc.madeFrom!.words }, from), words = edited(doc.madeFrom!.words, base, doc);
  const next = await build({ ...t, words }, size);
  const was = new Map(base.nodes!.map((n) => [n.id, n])), now = new Map((doc.nodes ?? []).map((n) => [n.id, n]));
  const k = Math.min(next.board.width / doc.board.width, next.board.height / doc.board.height);
  const nodes: TeqNode[] = [];
  for (const n of next.nodes!) {
    const a = was.get(n.id), b = now.get(n.id);
    if (a && !b) continue; // the person deleted it
    if (a && b) {
      const look = n.look as unknown as Record<string, unknown>, p = a.look as unknown as Record<string, unknown>, q = b.look as unknown as Record<string, unknown>;
      for (const key of new Set([...Object.keys(p), ...Object.keys(q)])) {
        if (PLACED.includes(key) || same(p[key], q[key])) continue;
        if (q[key] === undefined) delete look[key]; else look[key] = q[key];
      }
      if (!same(a.look.text, b.look.text) && !n.look.text) n.look.text = b.look.text;
      if (a.look.fontSize && b.look.fontSize && a.look.fontSize !== b.look.fontSize) n.look.fontSize = +((n.look.fontSize! * b.look.fontSize) / a.look.fontSize).toFixed(1);
      if (a.type !== "text") for (const key of ["width", "height"] as const) n.look[key] = +((n.look[key] * b.look[key]) / a.look[key]).toFixed(1);
      // Something that was pushed aside stays pushed aside.
      if (a.type !== "text" || same(a.look.text, b.look.text)) for (const key of ["x", "y"] as const) n.look[key] = +(n.look[key] + (b.look[key] - a.look[key]) * k).toFixed(1);
      for (const key of ["type", "name", "tokens", "behavior", "states", "tracks", "mask"] as const) {
        if (b[key] === undefined) delete n[key]; else Object.assign(n, { [key]: clone(b[key]) });
      }
    }
    nodes.push(n);
  }
  // Anything the person added keeps its place on the board.
  for (const n of doc.nodes ?? []) if (!was.has(n.id)) {
    const c = clone(n), look: Look = c.look, at = [look.x / doc.board.width, look.y / doc.board.height];
    scaleNode(c, k);
    look.x = Math.round(at[0] * next.board.width); look.y = Math.round(at[1] * next.board.height);
    nodes.push(c);
  }
  const { width, height, type } = next.board;
  return { ...clone(doc), board: { ...clone(doc.board), width, height, type }, nodes, madeFrom: { template: t.id, words } };
}

export async function refit(doc: Doc, size: Size): Promise<Doc> {
  const out = (await redraw(doc, size)) ?? clone(doc);
  if (out.board.width !== SIZES[size][1] || out.board.height !== SIZES[size][2]) {
    resizeBoard(out, SIZES[size][1], SIZES[size][2]);
    out.board.type = SIZES[size][3];
    delete out.madeFrom;
  }
  delete out.board.print;
  if (PRINT_WIDTH[size]) out.board.print = { width: PRINT_WIDTH[size]!, ...(doc.board.print?.bleed !== undefined && { bleed: doc.board.print.bleed }) };
  settle(out);
  return out;
}
