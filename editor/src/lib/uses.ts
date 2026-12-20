// What a layer does when someone uses the design: typing, dragging, following a number.
import type { Action, Condition, Doc, FieldKind, Input, TeqNode } from "./model";

export const KINDS: [FieldKind, string, string][] = [
  ["text", "Words", "Ada Obi"], ["email", "Email", "ada@me.com"], ["password", "Password", "8 letters or more"], ["phone", "Phone number", "0803 555 0142"], ["number", "A number", "0"], ["amount", "An amount of money", "0"], ["code", "A code", "0000"], ["search", "A search", "Search"], ["date", "A date", "Choose a date"], ["long", "A long answer", "Tell us more"],
];
/** What the library's elements and fields call their own inputs. */
export const OWN = /\.(focused|filled|wrong|shown|off|on|value|open|stage)$/;

const conditions = (n: TeqNode): Condition[] => (n.behavior?.rules ?? []).flatMap((r) => [r.when, ...(r.if ?? [])]);
const actions = (n: TeqNode): Action[] => (n.behavior?.rules ?? []).flatMap((r) => r.then);

/** Inputs layers make for themselves are there while something listens or sets them, and go when their layer does. */
export function ownInputs(doc: Doc) {
  const ids = new Set((doc.nodes ?? []).map((n) => n.id)), from = (id: string) => id.replace(OWN, "");
  const heard = new Map<string, Input["type"]>();
  for (const n of doc.nodes ?? []) {
    for (const c of conditions(n)) if ("input" in c && OWN.test(c.input) && ids.has(from(c.input))) heard.set(c.input, typeof c.is === "number" ? "number" : heard.get(c.input) ?? "boolean");
    for (const a of actions(n)) if ("set" in a && OWN.test(a.set) && ids.has(from(a.set)) && !heard.has(a.set)) heard.set(a.set, "by" in a || typeof a.to === "number" ? "number" : "boolean");
    for (const id of [n.drag?.input, n.counts?.input, n.access?.value, ...(n.bind ?? []).map((b) => b.input)]) if (id && OWN.test(id) && ids.has(from(id))) heard.set(id, "number");
  }
  const kept = (doc.inputs ?? []).filter((i) => !OWN.test(i.id) || (ids.has(from(i.id)) && heard.has(i.id)));
  for (const [id, type] of heard) if (!kept.some((i) => i.id === id)) kept.push({ id, type, default: type === "number" ? 0 : false });
  if (kept.length !== (doc.inputs ?? []).length || kept.some((i, k) => i !== doc.inputs![k])) doc.inputs = kept;
}

/** Point what a layer listens to and sets at other inputs. */
export function reinput(n: TeqNode, to: (id: string) => string) {
  for (const c of conditions(n)) if ("input" in c) c.input = to(c.input);
  for (const a of actions(n)) if ("set" in a) a.set = to(a.set);
  for (const b of n.bind ?? []) b.input = to(b.input);
  if (n.drag?.input) n.drag.input = to(n.drag.input);
  if (n.counts) n.counts.input = to(n.counts.input);
  if (n.access?.value) n.access.value = to(n.access.value);
  if (n.access?.checked) n.access.checked = to(n.access.checked);
  if (n.access?.off) n.access.off = to(n.access.off);
}
