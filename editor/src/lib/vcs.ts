// Comparing and joining designs for Git and the command line: `teqli diff` and `teqli merge`.
// The same comparing that History uses in the editor, told in words, and the same joining as "Bring it in".
import { bring, compare, type Change, mend, offers, summary } from "./compare";
import { clone, type Doc } from "./model";
import { join, split } from "./project";

const SIGN = { added: "+", removed: "-", changed: "~" } as const;

/** What changed from `a` to `b`, one line each, as a person would say it. Empty when nothing did. */
export function diffLines(a: Doc, b: Doc): string[] {
  const pa = split(a), pb = split(b), screens = new Map([...Object.entries(pa.parts), ...Object.entries(pb.parts)].map(([id, p]) => [id, p.board.name || ""]));
  const many = screens.size > 1;
  return compare(pa, pb).map((c) => {
    const where = many && c.screen && c.what !== "screen" ? ` (${screens.get(c.screen) || "a screen"})` : "";
    const how = c.was && c.now ? `: ${c.was} → ${c.now}` : c.now ? `: ${c.now}` : "";
    return `${SIGN[c.kind]} ${c.short}${where}${how}`;
  });
}
export const diffSummary = (a: Doc, b: Doc) => summary(compare(split(a), split(b)));

export interface Joined { doc: Doc; taken: Change[]; clashes: { theirs: Change; ours?: Change }[] }
/**
 * Joins two people's work on the same design, given where both started. What only one side changed is taken. Where both
 * changed the same thing differently, ours stays and the clash is listed, so the person can choose in the editor.
 */
export function joinThree(base: Doc, ours: Doc, theirs: Doc): Joined {
  const b = split(base), mine = split(clone(ours)), other = split(theirs), taken: Change[] = [], clashes: Joined["clashes"] = [];
  for (const o of offers(b, mine, other)) {
    if (o.clash) { clashes.push({ theirs: o.change, ...(o.mine && { ours: o.mine }) }); continue; }
    bring(mine, other, o.change);
    taken.push(o.change);
  }
  return { doc: join(mend(mine)), taken, clashes };
}
