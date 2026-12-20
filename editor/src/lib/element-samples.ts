// One element by itself, on a small board in a given style: what the library shows.
import { draw, elementId, type Kind, type Props, syncElements } from "./element-kit";
import { settle } from "./compose";
import { blankDoc, clone, type Doc, type ElementInfo, type TeqNode, type Token } from "./model";
import { type Sheet } from "./style";

export interface Shown { look?: ElementInfo["look"]; props?: Props; state?: Kind["states"][0]; width?: number; pad?: number; tall?: number; fits?: boolean; /** Without what lies over the rest of the screen. */ alone?: boolean }
export const newElement = (kind: Kind, id: string, x: number, y: number, width = kind.width, props: Props = {}): TeqNode => ({
  id, type: "frame", name: kind.name, look: { x, y, width, height: 48 }, element: { kind: kind.id, props: { ...clone(kind.start), ...props } },
  ...(kind.says ? { behavior: { personality: { preset: "playful" }, behaviors: [{ type: "squash" }], rules: [{ when: { press: true }, then: [{ pop: 0.6 }, { emit: "pressed" }] }] } } : {}),
});
/** `fits` makes the board only as big as the element. */
export function sample(kind: Kind, sheet: Pick<Sheet, "style" | "tokens">, o: Shown = {}): Doc {
  const pad = o.pad ?? 16, width = o.width ?? kind.width, doc: Doc = { ...blankDoc(width + pad * 2, o.tall ?? 120, "component"), style: sheet.style, tokens: sheet.tokens };
  doc.board.tokens = { background: "paper" };
  const top = newElement(kind, kind.id, doc.board.width / 2, doc.board.height / 2, width, { ...o.props, ...o.state?.props });
  if (o.look) top.element!.look = o.look;
  doc.nodes = [top];
  settle(doc);
  const now = () => doc.nodes!.find((n) => n.id === kind.id)!;
  if (!o.tall) { doc.board.height = Math.round(now().look.height + pad * 2); now().look.y = doc.board.height / 2; }
  if (o.fits) { doc.board.width = Math.round(now().look.width + pad * 2); now().look.x = doc.board.width / 2; }
  settle(doc);
  if (o.state) {
    if (o.state.typed) {
      const made = draw(doc, now(), new Map(doc.tokens!.map((t) => [t.id, t.value])), o.state.typed)!;
      doc.nodes = [now(), ...made.parts];
    }
    for (const [k, v] of Object.entries(o.state.set ?? {})) {
      if (k === "~hover") { for (const n of doc.nodes!) if (n.states?.hover) { n.states = { ...n.states, idle: { ...n.states.idle, ...n.states.hover } }; for (const [k, id] of Object.entries(n.tokens ?? {})) if (k.startsWith("states.hover.")) n.tokens![k.replace("hover", "idle")] = id; } continue; }
      const id = `${kind.id}.${k}`, i = doc.inputs?.find((x) => x.id === id);
      if (i) i.default = v;
    }
  }
  if (o.alone) doc.nodes = doc.nodes!.filter((n) => n.id !== `${kind.id}.dim`);
  return doc;
}
/** A style as it is in the light, or in the dark, and only that. */
export const inLight = <T extends { tokens: Token[] }>(sheet: T, dark = false): T => ({ ...sheet, tokens: sheet.tokens.map(({ dark: d, ofDark, ...t }) => (dark && d !== undefined ? { ...t, value: d, ...(ofDark && { of: ofDark }) } : t) as Token) });
/** How an element is shown on a small card. */
export const tileOf = (kind: Kind): Shown => ({
  pad: 10, fits: true, alone: true, width: { card: 240, dialog: 290, row: 290, tabs: 320, toast: 300, search: 220, field: 220, switch: 190, progress: 230 }[kind.id] ?? kind.width,
  state: kind.states[{ checkbox: 1, switch: 1, progress: 1, "icon-button": 0 }[kind.id] ?? 0],
  ...({ card: { props: { button: "" } }, field: { props: { help: "" } }, excited: { props: QUIET }, fear: { props: QUIET }, patient: { props: QUIET }, done: { props: { title: "", text: "" } }, hooray: { props: { title: "", text: "" } }, sorry: { props: { title: "", text: "" } } } as Record<string, Shown>)[kind.id],
});
const QUIET = { say1: "", say2: "", say3: "", say4: "", say5: "", again: "" };
export { elementId, syncElements };
