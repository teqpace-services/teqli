// Three screens people always need: sign up, the code from an email, and welcome. Made only of library elements.
import { settle } from "./compose";
import type { Props } from "./element-kit";
import { newElement } from "./element-samples";
import { kindOf } from "./elements";
import { blankDoc, type Doc, type Link, type TeqNode } from "./model";
import type { Part } from "./project";
import type { Sheet } from "./style";

const W = 390, H = 844, M = 24;
export const FLOW_NAMES = ["Sign up", "Code", "Welcome"];
/** What screens are put together with, from library elements in one style. */
export function maker(sheet: Pick<Sheet, "style" | "tokens">) {
  const screen = (id: string, build: (d: Doc) => void): Part => {
    const d: Doc = { ...blankDoc(W, H, "app"), style: sheet.style, tokens: structuredClone(sheet.tokens) };
    d.board.id = id; d.board.tokens = { background: "paper" }; d.nodes = [];
    build(d); settle(d);
    return { board: d.board, nodes: d.nodes, inputs: d.inputs ?? [], ...(d.timelines?.length && { timelines: d.timelines }) };
  };
  /** Adds it at a height, and says where it ends. */
  const put = (d: Doc, kind: string, id: string, y: number, props: Props, more: Partial<TeqNode> = {}, width = W - M * 2) => {
    d.nodes!.push({ ...newElement(kindOf(kind)!, id, W / 2, y + 24, width, props), ...more });
    settle(d);
    const k = d.nodes!.find((n) => n.id === id)!.look;
    return k.y + k.height / 2;
  };
  const words = (d: Doc, id: string, text: string, y: number, as: string, color: string) => {
    d.nodes!.push({ id, type: "text", name: text, look: { x: W / 2, y, width: W - M * 2, height: 20, text, wrap: true, align: "left" }, tokens: { words: as, textColor: color } });
    settle(d);
    const k = d.nodes!.find((n) => n.id === id)!.look;
    k.y = y + k.height / 2; settle(d);
    return y + k.height;
  };
  const low = (d: Doc, id: string, text: string, link: Link, kind = "main") => { put(d, "button", id, H - 100, { text, hug: false, kind }, { name: text, link }); };
  return { screen, put, words, low };
}
/** `back` gives the later ones a way back, and `end` is where the code leads instead of the welcome screen. */
export function signUp(sheet: Pick<Sheet, "style" | "tokens">, { back = false, end = "flow3" } = {}): Part[] {
  const { screen, put, words, low } = maker(sheet);
  const top = (d: Doc) => {
    if (!back) return 64;
    put(d, "icon-button", "back", 48, { icon: "arrow-left", kind: "plain", keeps: false, aloud: "Back" }, { name: "Back", link: { back: true } }, 48);
    d.nodes!.find((n) => n.id === "back")!.look.x = 40; settle(d);
    return 104;
  };
  return [
    screen("flow1", (d) => {
      let y = put(d, "progress", "step", top(d), { label: "Step 1 of 3", value: 0.33 });
      y = words(d, "title", "Make your account", y + 24, "words-h3", "ink");
      y = words(d, "more", "It takes about a minute.", y + 8, "words-body", "quiet");
      y = put(d, "field", "name", y + 24, { kind: "text", label: "Your name", hint: "Ada Obi", help: "", wrong: "Tell us what to call you" });
      y = put(d, "field", "email", y + 16, {});
      put(d, "switch", "remind", y + 12, { text: "Remind me to water", on: true });
      low(d, "send", "Send my code", { to: "flow2", how: "slide", check: true });
    }),
    screen("flow2", (d) => {
      let y = put(d, "progress", "step", top(d), { label: "Step 2 of 3", value: 0.66 });
      y = words(d, "title", "Check your email", y + 24, "words-h3", "ink");
      y = words(d, "more", "We sent you four numbers. Any four will do here, except 0000.", y + 8, "words-body", "quiet");
      y = put(d, "field", "code", y + 24, { kind: "code", label: "Your code", hint: "4207", help: "", wrong: "That isn't the code we sent", max: "4", pattern: "(?!0000)[0-9]{4}" });
      put(d, "button", "again", y + 8, { text: "Send it again", kind: "plain", small: true });
      low(d, "check", "Check it", { to: end, how: "slide", check: true });
    }),
    screen("flow3", (d) => {
      let y = put(d, "hooray", "welcome", 96, { title: "You're in", text: "Your first plant is waiting" }, {}, 300);
      y = put(d, "card", "plant", y + 32, {});
      put(d, "switch", "remind", y + 12, { text: "Remind me to water", on: true });
      low(d, "start", "Start again", { to: "flow1", how: "fade" }, "second");
    }),
  ];
}
/** What it is made of, and how many of each. */
export const madeFrom = (parts: Part[]): [string, number][] => { const m = new Map<string, number>(); for (const p of parts) for (const n of p.nodes ?? []) if (n.element) m.set(n.element.kind, (m.get(n.element.kind) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
