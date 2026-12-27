// What Claude is told when somebody comments on a design: which layer, by the id its tools know, and what they said.
import { find, type Doc } from "./model";

export interface Ask {
  id: string; screen: string;
  /** What it is about. None: a place on the screen where nothing is. */
  nodes: string[];
  /** The part of an element that was pressed, like the words on a button. */
  piece?: string;
  /** Where it was pressed, on the screen's board. */
  x: number; y: number;
  words: string;
}
type Screen = Pick<Doc, "nodes" | "board">;

/** Names and words in a design may be anyone's, so they are always in quotation marks, and short. */
const quoted = (s: string, most = 60) => JSON.stringify(s.length > most ? `${s.slice(0, most)}…` : s);
const KINDS: Record<string, string> = { text: "text", image: "picture", frame: "frame", group: "group" };

export function about(ask: Pick<Ask, "nodes" | "piece" | "x" | "y">, p: Screen): string {
  const named = ask.nodes.flatMap((id) => {
    const n = find(p as Doc, id);
    if (!n) return [];
    const piece = ask.piece && find(p as Doc, ask.piece), says = (piece || n).look.text;
    return [`the ${n.element ? "element" : KINDS[n.type] ?? "shape"} ${quoted(n.name || id)} (id ${id})${piece ? `, at its part ${quoted(piece.name || ask.piece!)}` : ""}${says ? `, which says ${quoted(says, 80)}` : ""}`];
  });
  return named.length ? `On ${named.join(" and ")}${ask.nodes.length === 1 ? `, pressed at ${Math.round(ask.x)}, ${Math.round(ask.y)} on the board` : ""}` : `At ${Math.round(ask.x)}, ${Math.round(ask.y)} on the board, where no layer is`;
}
export function message(design: string, asks: Ask[], part: (screen: string) => Screen | undefined, many: boolean): string {
  const lines = asks.flatMap((a) => { const p = part(a.screen); return p ? [`${about(a, p)}${many ? `, on the screen ${quoted(p.board.name || "Screen 1")} (id ${a.screen})` : ""}: ${a.words}`] : []; });
  return `Please change this in the Teqli design ${design}\n\n${lines.length > 1 ? lines.map((l, i) => `${i + 1}. ${l}`).join("\n") : lines[0] ?? ""}`;
}
